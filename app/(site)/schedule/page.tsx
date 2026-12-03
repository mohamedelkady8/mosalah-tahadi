import type { Metadata } from 'next';
import { SchedulePlanner } from '@/components/schedule/SchedulePlanner';
import { SitePage } from '@/components/site/SiteHeader';
import { getCatalog, getSession } from '@/lib/data';
import { homeFor } from '@/lib/roles';
import { pageMeta } from '@/lib/site';
import { createClient } from '@/lib/supabase/server';
import './schedule.css';

export const metadata: Metadata = pageMeta({
  title: 'ظبّط جدولك',
  description: 'اعمل جدول مذاكرة لأسبوعك: دروسك وواجباتك ومواعيد السنتر والامتحانات في جدول واحد من السبت للجمعة، من تيم حمثلاح مع مستر محمد صلاح.',
  path: '/schedule',
});

export default async function SchedulePage() {
  const { userId, profile } = await getSession();
  let initial: unknown = null;
  let gradeSlug: string | null = null;
  if (userId) {
    const supabase = await createClient();
    const [{ data }, catalog] = await Promise.all([supabase.from('study_plans').select('data').eq('user_id', userId).maybeSingle(), getCatalog()]);
    initial = data?.data ?? null;
    gradeSlug = catalog.grades.find((g) => g.id === profile?.grade_id)?.slug ?? null;
  }
  const back = !profile
    ? { href: '/', label: 'الرئيسية' }
    : profile.role === 'student'
      ? { href: '/wheel', label: 'العجلة' }
      : { href: homeFor(profile.role), label: 'لوحة التحكم' };

  return (
    <SitePage back={back} schedulePill={false}>
      <h1 className="gp-title sc-title">ظبّط جدولك</h1>
      <p className="gp-sub">دروسك وواجباتك ومواعيدك في جدول أسبوع واحد.</p>
      <SchedulePlanner userId={userId} initial={initial} gradeSlug={gradeSlug} />
    </SitePage>
  );
}
