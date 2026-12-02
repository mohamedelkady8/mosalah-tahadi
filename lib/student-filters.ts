import 'server-only';
import { isUuid, strParam } from '@/lib/admin';
import { gradeName, trackName } from '@/lib/data';
import { normalizeDigits } from '@/lib/auth/identifier';
import type { Catalog, UserRole } from '@/lib/types';

/** Filters for the admin students list. The page and the Excel export read the same URL params. */
export interface StudentFilters {
  q: string;
  grade: string;
  track: string;
  role: string;
  activity: string;
  from: string;
  to: string;
  min: string;
  max: string;
  sort: string;
}

export const STUDENT_SORTS: Record<string, string> = {
  new: 'الأحدث',
  old: 'الأقدم',
  points: 'الأكتر نقط',
  games: 'الأكتر لعب',
  active: 'آخر لعب',
  name: 'بالاسم',
};

export const STUDENT_ACTIVITY: Record<string, string> = {
  played: 'لعب ولو مرة',
  never: 'عمره ما لعب',
  week: 'لعب آخر ٧ أيام',
  month: 'لعب آخر ٣٠ يوم',
  idle: 'بطّل يلعب (٣٠ يوم+)',
};

export const STUDENT_ROLES: Record<string, string> = { student: 'الطلاب بس', admin: 'الأدمن بس', support: 'الدعم بس' };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function intParam(value: string | string[] | undefined): string {
  const s = normalizeDigits(strParam(value));
  return /^\d{1,9}$/.test(s) ? String(Number(s)) : '';
}

export function parseStudentFilters(sp: Record<string, string | string[] | undefined>): StudentFilters {
  const grade = strParam(sp.grade);
  const track = strParam(sp.track);
  const from = strParam(sp.from);
  const to = strParam(sp.to);
  return {
    q: strParam(sp.q).slice(0, 100),
    grade: grade === 'none' || isUuid(grade) ? grade : '',
    track: isUuid(track) ? track : '',
    role: STUDENT_ROLES[strParam(sp.role)] ? strParam(sp.role) : '',
    activity: STUDENT_ACTIVITY[strParam(sp.activity)] ? strParam(sp.activity) : '',
    from: DATE_RE.test(from) ? from : '',
    to: DATE_RE.test(to) ? to : '',
    min: intParam(sp.min),
    max: intParam(sp.max),
    sort: STUDENT_SORTS[strParam(sp.sort)] ? strParam(sp.sort) : 'new',
  };
}

export function isFiltered(f: StudentFilters): boolean {
  return Boolean(f.q || f.grade || f.track || f.role || f.activity || f.from || f.to || f.min || f.max);
}

/** URL params with the defaults left out, for the pager and the export link. */
export function filterParams(f: StudentFilters): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(f)) {
    if (value && !(key === 'sort' && value === 'new')) params[key] = value;
  }
  return params;
}

export function rpcArgs(f: StudentFilters, limit: number, offset: number, count: boolean) {
  return {
    p_q: f.q,
    p_grade: f.grade,
    p_track: f.track || null,
    p_role: f.role,
    p_activity: f.activity,
    p_joined_from: f.from || null,
    p_joined_to: f.to || null,
    p_min_points: f.min ? Number(f.min) : null,
    p_max_points: f.max ? Number(f.max) : null,
    p_sort: f.sort,
    p_limit: limit,
    p_offset: offset,
    p_count: count,
  };
}

/** The applied filters in words, for the export's info sheet. */
export function describeFilters(f: StudentFilters, catalog: Catalog): [string, string][] {
  const rows: [string, string][] = [];
  if (f.q) rows.push(['بحث', f.q]);
  if (f.grade) rows.push(['المرحلة', f.grade === 'none' ? 'من غير مرحلة' : gradeName(catalog, f.grade)]);
  if (f.track) rows.push(['الشعبة', trackName(catalog, f.track)]);
  if (f.role) rows.push(['النوع', STUDENT_ROLES[f.role]]);
  if (f.activity) rows.push(['النشاط', STUDENT_ACTIVITY[f.activity]]);
  if (f.from) rows.push(['اتسجّل من', f.from]);
  if (f.to) rows.push(['اتسجّل لحد', f.to]);
  if (f.min) rows.push(['نقط من', f.min]);
  if (f.max) rows.push(['نقط لحد', f.max]);
  rows.push(['الترتيب', STUDENT_SORTS[f.sort]]);
  return rows;
}

export interface StudentRow {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  grade_id: string | null;
  track_id: string | null;
  role: UserRole;
  points: number;
  created_at: string;
  attempts: number;
  games: number;
  last_played: string | null;
  total: number | null;
}
