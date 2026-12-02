import Link from 'next/link';
import { AdminTop } from '@/components/admin/AdminShell';
import { FilterForm } from '@/components/admin/Filters';
import { Pager } from '@/components/admin/Pager';
import { NewStudentButton } from '@/components/admin/StudentTools';
import { ArrowDownIcon, UsersIcon } from '@/components/ui/icons';
import { PAGE_SIZE, pageParam, requireAdmin } from '@/lib/admin';
import { displayContact } from '@/lib/auth/identifier';
import { getCatalog, gradeName, trackName } from '@/lib/data';
import { formatDate, num, timeAgo } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/roles';
import {
  filterParams,
  isFiltered,
  parseStudentFilters,
  rpcArgs,
  STUDENT_ACTIVITY,
  STUDENT_ROLES,
  STUDENT_SORTS,
  type StudentRow,
} from '@/lib/student-filters';
import { createAdminClient } from '@/lib/supabase/admin';

export const metadata = { title: 'الطلاب' };

export default async function AdminStudents({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const f = parseStudentFilters(sp);
  const page = pageParam(sp.page);
  const catalog = await getCatalog();

  const { data, error } = await supabase.rpc('admin_students', rpcArgs(f, PAGE_SIZE, (page - 1) * PAGE_SIZE, true));
  if (error) console.error('admin_students failed', error);
  const students = (data ?? []) as StudentRow[];
  const count = Number(students[0]?.total ?? 0);
  const filtered = isFiltered(f);
  const params = filterParams(f);
  const exportHref = `/admin/students/export${Object.keys(params).length ? `?${new URLSearchParams(params)}` : ''}`;

  return (
    <>
      <AdminTop title="الطلاب" sub={`${num(count)} حساب${filtered ? ' بالفلتر ده' : ''}`}>
        {count > 0 && (
          <a href={exportHref} className="btn btn-ink" download>
            <ArrowDownIcon size={18} /> نزّل Excel{filtered ? ` (${num(count)})` : ''}
          </a>
        )}
        <NewStudentButton catalog={catalog} canCreate={createAdminClient() !== null} />
      </AdminTop>

      <section className="ad-panel">
        <FilterForm action="/admin/students">
          <input className="input grow" type="search" name="q" defaultValue={f.q} placeholder="دوّر بالاسم أو الموبايل أو الإيميل" aria-label="بحث" />
          <select className="select" name="grade" defaultValue={f.grade} aria-label="المرحلة">
            <option value="">كل المراحل</option>
            {catalog.grades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
            <option value="none">من غير مرحلة</option>
          </select>
          {catalog.tracks.length > 0 && (
            <select className="select" name="track" defaultValue={f.track} aria-label="الشعبة">
              <option value="">كل الشعب</option>
              {catalog.tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <select className="select" name="activity" defaultValue={f.activity} aria-label="النشاط">
            <option value="">أي نشاط</option>
            {Object.entries(STUDENT_ACTIVITY).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <select className="select" name="role" defaultValue={f.role} aria-label="النوع">
            <option value="">كل الحسابات</option>
            {Object.entries(STUDENT_ROLES).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <select className="select" name="sort" defaultValue={f.sort} aria-label="الترتيب">
            {Object.entries(STUDENT_SORTS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <div className="ad-range">
            <span>اتسجّل من</span>
            <input className="input" type="date" name="from" defaultValue={f.from} aria-label="اتسجّل من" />
            <span>لحد</span>
            <input className="input" type="date" name="to" defaultValue={f.to} aria-label="اتسجّل لحد" />
          </div>
          <div className="ad-range">
            <span>النقط من</span>
            <input className="input num" type="number" name="min" min={0} defaultValue={f.min} placeholder="٠" aria-label="أقل نقط" />
            <span>لحد</span>
            <input className="input num" type="number" name="max" min={0} defaultValue={f.max} placeholder="أي عدد" aria-label="أكتر نقط" />
          </div>
          <button type="submit" className="btn btn-sm btn-gold">
            طبّق
          </button>
          {filtered && (
            <Link href="/admin/students" className="btn btn-sm btn-ghost">
              شيل الفلتر
            </Link>
          )}
        </FilterForm>
      </section>

      {error ? (
        <section className="ad-panel empty">
          <h3>القايمة مش راضية تحمّل</h3>
          <p>جرّب تاني كمان شوية.</p>
        </section>
      ) : students.length === 0 ? (
        <section className="ad-panel empty">
          <div className="e-ic">
            <UsersIcon size={30} />
          </div>
          <h3>{filtered ? 'مفيش حد بالفلتر ده' : 'لسه محدش سجّل'}</h3>
          <p>{filtered ? 'جرّب تدوّر بطريقة تانية.' : 'أول ما الطلاب يعملوا حسابات هيظهروا هنا.'}</p>
        </section>
      ) : (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>الاسم</th>
                <th>بيدخل بـ</th>
                <th>المرحلة</th>
                <th>النقط</th>
                <th>لعب</th>
                <th>آخر لعب</th>
                <th>اتسجّل</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link href={`/admin/students/${s.id}`} className="t-title">
                      {s.full_name}
                    </Link>
                    {s.role !== 'student' && (
                      <>
                        {' '}
                        <span className="badge badge-wine">{ROLE_LABELS[s.role]}</span>
                      </>
                    )}
                  </td>
                  <td className="num" dir="ltr" style={{ textAlign: 'right' }}>
                    {displayContact(s.email, s.phone)}
                  </td>
                  <td>
                    {gradeName(catalog, s.grade_id) || '—'}
                    {s.track_id && catalog.grades.find((g) => g.id === s.grade_id)?.trackIds.length !== 1 && (
                      <span className="t-sub">{trackName(catalog, s.track_id)}</span>
                    )}
                  </td>
                  <td className="num">{num(s.points)}</td>
                  <td className="num">
                    {num(s.attempts)}
                    {s.games > 0 && <span className="t-sub">{num(s.games)} لعبة</span>}
                  </td>
                  <td className="num">{s.last_played ? timeAgo(s.last_played) : '—'}</td>
                  <td className="num">{formatDate(s.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager page={page} total={count} pageSize={PAGE_SIZE} path="/admin/students" params={params} />
    </>
  );
}
