'use server';

import { getSession } from '@/lib/data';
import { readState } from '@/lib/schedule/state';
import { createClient } from '@/lib/supabase/server';

const MAX_BYTES = 150_000;

/** Saves the signed-in student's study plan. Visitors keep theirs in the browser only. */
export async function saveSchedule(data: unknown): Promise<{ ok: boolean }> {
  const { userId } = await getSession();
  if (!userId) return { ok: false };
  const state = readState(data);
  if (!state || JSON.stringify(state).length > MAX_BYTES) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from('study_plans').upsert({ user_id: userId, data: state, updated_at: new Date().toISOString() });
  if (error) console.error('saveSchedule failed', error);
  return { ok: !error };
}
