import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AdminTop } from '@/components/admin/AdminShell';
import { FilterForm } from '@/components/admin/Filters';
import { Pager } from '@/components/admin/Pager';
import { ChevronStart, EditIcon, GiftIcon, TrophyIcon } from '@/components/ui/icons';
import { isUuid, pageParam, requireAdmin, strParam } from '@/lib/admin';
import { displayContact } from '@/lib/auth/identifier';
import { getCatalog, gradeName } from '@/lib/data';
import { countLabel, durationText, formatDateTime, formatWhen, num } from '@/lib/format';
import { composedOf } from '@/lib/games/defs/mcq';
import { adminHref, contestPhase, kindOf } from '@/lib/kinds';

export const metadata = { title: 'نتائج المسابقة' };

const PAGE = 50;
const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

interface ResultRow {
  rank: number;
  user_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  grade_id: string | null;
  score: number;
  max_score: number;
  duration_ms: number;
  created_at: string;
  composed: unknown;
  participants: number;
  total: number;
}

const studentsLabel = (n: number) => countLabel(n, { one: 'طالب واحد', two: 'طالبين', few: 'طلاب', many: 'طالب' });

export default async function ContestResults({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const q = strParam(sp.q);
  const page = pageParam(sp.page);

  const [{ data: game }, catalog, { data, error }] = await Promise.all([
    supabase.from('games').select('id, slug, title, kind, starts_at, ends_at, content').eq('id', id).maybeSingle(),
    getCatalog(),
    supabase.rpc('admin_contest_results', { p_game_id: id, p_q: q, p_limit: PAGE, p_offset: (page - 1) * PAGE }),
  ]);
  if (!game) notFound();
  if (kindOf(game.kind) !== 'contest') redirect(adminHref(kindOf(game.kind), id));

  const rows = (data ?? []) as ResultRow[];
  const participants = rows[0]?.participants ?? 0;
  const total = rows[0]?.total ?? 0;
  const phase = game.starts_at ? contestPhase(game.starts_at, game.ends_at) : null;
  const hasCompose = Boolean((game.content as { compose?: unknown } | null)?.compose);

  return (
    <>
      <AdminTop
        title={`نتائج: ${game.title}`}
        sub={
          <>
            {phase === 'live' ? 'شغالة دلوقتي' : phase === 'ended' ? `خلصت ${formatWhen(game.ends_at)}` : phase === 'upcoming' ? `هتبدأ ${formatWhen(game.starts_at)}` : 'من غير ميعاد'}
            {' · '}
            {participants ? `شارك ${studentsLabel(participants)}` : 'لسه محدش شارك'}. الترتيب بالدرجة وبعدين الوقت، وأول محاولة بس هي اللي بتتحسب.
          </>
        }
      >
        <Link href={`/admin/contests/${id}`} className="btn btn-sm btn-ghost">
          <EditIcon size={16} /> عدّل المسابقة
        </Link>
        <Link href={`/admin/contests/draw?ids=${id}`} className="btn btn-sm btn-gold">
          <GiftIcon size={16} /> اسحب فايزين
        </Link>
      </AdminTop>

      <section className="ad-panel">
        <FilterForm action={`/admin/contests/${id}/results`}>
          <input className="input grow" type="search" name="q" defaultValue={q} placeholder="دوّر باسم الطالب أو رقمه" aria-label="بحث" />
          {q && (
            <Link href={`/admin/contests/${id}/results`} className="btn btn-sm btn-ghost">
              شيل البحث
            </Link>
          )}
        </FilterForm>
      </section>

      {error ? (
        <section className="ad-panel">
          <div className="form-error">معرفناش نجيب النتائج. اتأكد إن آخر تحديث لقاعدة البيانات اتطبّق.</div>
        </section>
      ) : rows.length === 0 ? (
        <section className="ad-panel empty">
          <div className="e-ic">
            <TrophyIcon size={30} />
          </div>
          <h3>{q ? 'مفيش حد بالاسم ده' : 'لسه محدش شارك'}</h3>
          <p>{q ? 'جرّب تدوّر بطريقة تانية.' : 'أول ما الطلاب يحلوا هتلاقي نتايجهم هنا.'}</p>
        </section>
      ) : (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>الترتيب</th>
                <th>الطالب</th>
                <th>المرحلة</th>
                <th>الدرجة</th>
                <th>الوقت</th>
                <th>سلّم</th>
                {hasCompose && <th>سؤاله</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const own = composedOf({ composed: r.composed });
                return (
                  <tr key={r.user_id}>
                    <td className="num">
                      <b>{num(r.rank)}</b>
                    </td>
                    <td>
                      <Link href={`/admin/students/${r.user_id}`} className="t-title">
                        {r.full_name}
                      </Link>
                      <span className="t-sub" dir="ltr" style={{ textAlign: 'right' }}>
                        {displayContact(r.email, r.phone)}
                      </span>
                    </td>
                    <td>{gradeName(catalog, r.grade_id) || '—'}</td>
                    <td className="num">
                      {num(r.score)}/{num(r.max_score)}
                    </td>
                    <td className="num">{durationText(r.duration_ms)}</td>
                    <td className="num">{formatDateTime(r.created_at)}</td>
                    {hasCompose && (
                      <td className="cr-own">
                        {own ? (
                          <details>
                            <summary>{own.prompt}</summary>
                            <ol>
                              {own.options.map((o, i) => (
                                <li key={i} className={i === own.correct ? 'ok' : undefined}>
                                  ({LETTERS[i]}) {o}
                                </li>
                              ))}
                            </ol>
                            {own.why && <p>{own.why}</p>}
                          </details>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pager page={page} total={total} pageSize={PAGE} path={`/admin/contests/${id}/results`} params={{ q }} />
      <p className="muted" style={{ marginTop: 12 }}>
        <Link href="/admin/contests" className="btn btn-sm btn-ghost">
          <ChevronStart size={16} /> كل المسابقات
        </Link>
      </p>
    </>
  );
}
