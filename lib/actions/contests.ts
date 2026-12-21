'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getSession } from '@/lib/data';
import { createClient } from '@/lib/supabase/server';

export type DrawResult = { ok: true; id: string } | { ok: false; error: string };

const drawInput = z.object({
  gameIds: z.array(z.uuid()).min(1, 'اختار مسابقة واحدة على الأقل.').max(20, 'اختار ٢٠ مسابقة بالكتير.'),
  count: z.number().int().min(1, 'اسحب طالب واحد على الأقل.').max(100, 'أقصى عدد في السحبة ١٠٠ طالب.'),
  excludePrevious: z.boolean(),
});

const DRAW_ERRORS: Record<string, string> = {
  not_ended: 'السحب بيبقى بعد ما المسابقة تخلص. فيه مسابقة من اللي اخترتها لسه مخلصتش.',
  no_participants: 'مفيش طلاب مشاركين ينفع يدخلوا السحب (أو كلهم كسبوا في سحبة قبل كده).',
  pick_contests: 'اختار مسابقة واحدة على الأقل.',
  bad_count: 'عدد الفايزين لازم يبقى من ١ لـ ١٠٠.',
};

async function adminClient() {
  const { userId, profile } = await getSession();
  if (!userId || profile?.role !== 'admin') return null;
  return createClient();
}

export async function drawWinners(raw: z.input<typeof drawInput>): Promise<DrawResult> {
  const supabase = await adminClient();
  if (!supabase) return { ok: false, error: 'العملية دي للأدمن بس.' };
  const parsed = drawInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'فيه بيانات مش مظبوطة.' };
  const { gameIds, count, excludePrevious } = parsed.data;

  const { data, error } = await supabase.rpc('draw_contest_winners', { p_game_ids: [...new Set(gameIds)], p_count: count, p_exclude_previous: excludePrevious });
  if (error || typeof data !== 'string') {
    const known = error ? DRAW_ERRORS[error.message] : undefined;
    if (!known) console.error('draw failed', error);
    return { ok: false, error: known ?? 'حصلت مشكلة في السحب، جرّب تاني.' };
  }
  revalidatePath('/admin/contests/draw');
  return { ok: true, id: data };
}

export async function deleteDraw(id: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await adminClient();
  if (!supabase) return { ok: false, error: 'العملية دي للأدمن بس.' };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: 'السحبة دي مش موجودة.' };
  const { error } = await supabase.from('contest_draws').delete().eq('id', id);
  if (error) return { ok: false, error: 'معرفناش نمسح السحبة، جرّب تاني.' };
  revalidatePath('/admin/contests/draw');
  return { ok: true };
}
