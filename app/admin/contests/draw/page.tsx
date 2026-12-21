import Link from 'next/link';
import { AdminTop } from '@/components/admin/AdminShell';
import { DeleteDrawButton, DrawTool, type DrawContest } from '@/components/admin/DrawTool';
import { ShareButton } from '@/components/hub/ShareButton';
import { ChevronStart, GiftIcon } from '@/components/ui/icons';
import { isUuid, requireAdmin, strParam } from '@/lib/admin';
import { displayContact } from '@/lib/auth/identifier';
import { getCatalog, gradeName } from '@/lib/data';
import { countLabel, formatDateTime, formatWhen, num } from '@/lib/format';
import { contestPhase } from '@/lib/kinds';
import { describeTargets } from '@/lib/targets';
import type { GameTarget } from '@/lib/types';

export const metadata = { title: 'سحب على الفايزين' };

interface Winner {
  user_id: string;
  full_name: string;
  game_id: string;
  score: number;
  max_score: number;
}

interface Draw {
  id: string;
  game_ids: string[];
  requested: number;
  participants: number;
  eligible: number;
  exclude_previous: boolean;
  winners: Winner[];
  created_at: string;
}

export default async function DrawPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const initial = strParam(sp.ids).split(',').filter(isUuid);
  const highlight = strParam(sp.draw);

  const [catalog, { data: games }, { data: drawRows }] = await Promise.all([
    getCatalog(),
    supabase.from('games').select('id, title, starts_at, ends_at').eq('kind', 'contest').order('ends_at', { ascending: false, nullsFirst: false }).limit(40),
    supabase.from('contest_draws').select('id, game_ids, requested, participants, eligible, exclude_previous, winners, created_at').order('created_at', { ascending: false }).limit(20),
  ]);
  const contestRows = (games ?? []) as { id: string; title: string; starts_at: string | null; ends_at: string | null }[];
  const draws = (drawRows ?? []) as Draw[];

  const gameIds = [...new Set([...contestRows.map((g) => g.id), ...draws.flatMap((d) => d.game_ids)])];
  const winnerIds = [...new Set(draws.flatMap((d) => d.winners.map((w) => w.user_id)))];
  const [{ data: targets }, { data: stats }, { data: titles }, { data: people }] = await Promise.all([
    gameIds.length ? supabase.from('game_targets').select('game_id, grade_id, track_id').in('game_id', gameIds) : Promise.resolve({ data: [] }),
    gameIds.length ? supabase.from('game_stats').select('game_id, players').in('game_id', gameIds) : Promise.resolve({ data: [] }),
    gameIds.length ? supabase.from('games').select('id, title').in('id', gameIds) : Promise.resolve({ data: [] }),
    winnerIds.length ? supabase.from('profiles').select('id, phone, email, grade_id').in('id', winnerIds) : Promise.resolve({ data: [] }),
  ]);
  const titleOf = new Map(((titles ?? []) as { id: string; title: string }[]).map((g) => [g.id, g.title]));
  const playersOf = new Map(((stats ?? []) as { game_id: string; players: number }[]).map((s) => [s.game_id, s.players]));
  const personOf = new Map(((people ?? []) as { id: string; phone: string | null; email: string | null; grade_id: string | null }[]).map((p) => [p.id, p]));
  const targetsOf = (id: string) => ((targets ?? []) as GameTarget[]).filter((t) => t.game_id === id);

  const contests: DrawContest[] = contestRows.map((g) => {
    const phase = g.starts_at ? contestPhase(g.starts_at, g.ends_at) : 'upcoming';
    const who = describeTargets(catalog, targetsOf(g.id)).join('، ');
    const when = !g.starts_at || !g.ends_at ? 'من غير ميعاد' : phase === 'ended' ? `خلصت ${formatWhen(g.ends_at)}` : phase === 'live' ? `بتقفل ${formatWhen(g.ends_at)}` : `بتبدأ ${formatWhen(g.starts_at)}`;
    return { id: g.id, title: g.title, sub: [who, when].filter(Boolean).join(' · '), ended: phase === 'ended', players: playersOf.get(g.id) ?? 0 };
  });

  return (
    <>
      <AdminTop title="سحب على الفايزين" sub="بعد ما المسابقة تخلص، اسحب عدد من الطلاب المشاركين بشكل عشوائي، وكل سحبة بتتسجل هنا بالأسماء والأرقام.">
        <Link href="/admin/contests" className="btn btn-sm btn-ghost">
          <ChevronStart size={16} /> كل المسابقات
        </Link>
      </AdminTop>

      <DrawTool key={initial.join(',')} contests={contests} initial={initial} />

      <h2 className="dr-h">السحبات اللي فاتت</h2>
      {draws.length === 0 ? (
        <section className="ad-panel empty">
          <div className="e-ic">
            <GiftIcon size={30} />
          </div>
          <h3>لسه مفيش سحبات</h3>
          <p>أول سحبة هتعملها هتظهر هنا بأسماء الفايزين وأرقامهم.</p>
        </section>
      ) : (
        draws.map((d) => {
          const names = d.game_ids.map((id) => titleOf.get(id) ?? 'مسابقة اتمسحت');
          const copyText = [
            `الفايزين في ${names.join(' و')}:`,
            ...d.winners.map((w, i) => {
              const p = personOf.get(w.user_id);
              return `${num(i + 1)}. ${w.full_name}${p ? ` - ${displayContact(p.email, p.phone)}` : ''}`;
            }),
          ].join('\n');
          return (
            <section key={d.id} className={`ad-panel dr-draw${d.id === highlight ? ' fresh' : ''}`}>
              <div className="ad-panel-head">
                <div>
                  <h3 style={{ margin: 0 }}>{names.join(' + ')}</h3>
                  <span className="muted" style={{ fontSize: 14 }}>
                    {formatDateTime(d.created_at)} · {countLabel(d.winners.length, { one: 'فايز واحد', two: 'فايزين', few: 'فايزين', many: 'فايز' })} من{' '}
                    {countLabel(d.eligible, { one: 'مشارك واحد', two: 'مشاركين', few: 'مشاركين', many: 'مشارك' })}
                    {d.exclude_previous && d.eligible < d.participants && ` (اتستبعد ${num(d.participants - d.eligible)} كسبوا قبل كده)`}
                  </span>
                </div>
                <span className="row" style={{ gap: 6 }}>
                  <ShareButton text={copyText} label="انسخ الأسماء" copy className="btn btn-sm btn-ghost" />
                  <DeleteDrawButton id={d.id} />
                </span>
              </div>
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>الطالب</th>
                      <th>رقمه</th>
                      <th>المرحلة</th>
                      {d.game_ids.length > 1 && <th>المسابقة</th>}
                      <th>درجته</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.winners.map((w, i) => {
                      const p = personOf.get(w.user_id);
                      return (
                        <tr key={w.user_id} className="dr-win" style={{ animationDelay: d.id === highlight ? `${i * 0.18}s` : undefined }}>
                          <td className="num">
                            <b>{num(i + 1)}</b>
                          </td>
                          <td>
                            <Link href={`/admin/students/${w.user_id}`} className="t-title">
                              {w.full_name}
                            </Link>
                          </td>
                          <td className="num" dir="ltr" style={{ textAlign: 'right' }}>
                            {p ? displayContact(p.email, p.phone) : 'الحساب اتمسح'}
                          </td>
                          <td>{(p && gradeName(catalog, p.grade_id)) || '—'}</td>
                          {d.game_ids.length > 1 && <td>{titleOf.get(w.game_id) ?? '—'}</td>}
                          <td className="num">
                            {num(w.score)}/{num(w.max_score)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })
      )}
    </>
  );
}
