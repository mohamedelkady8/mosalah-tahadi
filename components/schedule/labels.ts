import { DAY, ar, dateAt, dayName, type PlacedEvent, type PlanInput, type Task } from '@/lib/schedule/planner';

const WEEK = 7 * DAY;
const arDigits = (s: string) => s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** 12-hour clock in Arabic digits, e.g. «٤:٣٠ م». */
export function stamp(m: number): string {
  const t = m % DAY;
  const h = Math.floor(t / 60);
  return `${ar(h % 12 || 12)}:${arDigits(String(t % 60).padStart(2, '0'))} ${h < 12 ? 'ص' : 'م'}`;
}

export const twoDigits = (n: number) => arDigits(String(n).padStart(2, '0'));
export const period = (t: number) => (t % DAY < 300 ? 'بعد نص الليل' : t % DAY < 720 ? 'الصبح' : t % DAY < 1020 ? 'بعد الضهر' : 'بالليل');
export const dateLabel = (p: PlanInput, d: number) => dateAt(p.start, d).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
export const dayOptions = (p: PlanInput): [string, string][] => Array.from({ length: 7 }, (_, i) => [String(i), dayName(p.start, i)]);

type AnyEvent = PlacedEvent | Task;

export const taskHeading = (e: AnyEvent) => (e.carried ? 'كمّل الباقي من ' : '') + e.name;
export const eventName = (e: AnyEvent) => taskHeading(e) + (e.sequence ? ` (${e.sequence})` : '');

/** Why a task sits where it does, in the student's words. */
export function reason(p: PlanInput, e: AnyEvent): string {
  if (e.type === 'fixed') return 'ميعاد ثابت';
  if (e.type === 'history') return 'جزء خلّصته قبل إعادة التوزيع';
  const due = e.due ?? WEEK;
  if (e.lessonId) {
    const next = e.nextLessonDay ?? 0;
    const rule = e.nextDayOnly ? 'بعد يوم الشرح' : `قبل سنتر ${dayName(p.start, next)}${next >= 7 ? ' الجاي' : ''}`;
    return due < WEEK && due !== next * DAY ? `${rule} · التسليم ${dayName(p.start, Math.floor(due / DAY))} ${stamp(due)}` : rule;
  }
  if (due < WEEK) return `له ميعاد ${dayName(p.start, Math.floor(due / DAY))} ${stamp(due)}`;
  if (e.type === 'old') return 'القديم قبل الجديد';
  if (e.type === 'extra') return 'تدريب إضافي مرن';
  if (e.deps?.length) return 'بعد ما تخلّص المهمة اللي قبله';
  if (e.type === 'record') return 'المحاضرة المسجّلة ليها ميعاد مرن';
  return 'من مهام الأسبوع';
}
