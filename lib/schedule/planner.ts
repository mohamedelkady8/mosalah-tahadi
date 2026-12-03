/* The weekly study planner. All times are minutes from the start of the seven-day plan (Saturday 00:00). */

export const DAY = 1440;
const CAP = 420;
const REST = 30;
export const BREAKFAST = 30;
const WEEK = 7 * DAY;

export type SubjectMode = 'record' | 'center' | 'both' | 'self' | '';
export type OnlineTiming = 'live' | 'record' | 'mixed';
export type OldType = 'oldRecord' | 'oldStudy' | 'study' | 'homework';
export type WorkType = 'study' | 'homework' | 'review' | 'exam' | 'extra';
export type ClassMode = 'record' | 'live' | 'center';
export type TaskType = 'old' | 'record' | WorkType;
export type EventType = TaskType | 'fixed' | 'history';
export type TimeWindow = [string, string];

export interface OldRow {
  id: string;
  s: string;
  type: OldType;
  name: string;
  count: number;
  duration: number;
}

export interface Meeting {
  id: string;
  day: number | null;
  time: string | null;
}

export interface ClassRow {
  id: string;
  s: string;
  mode: ClassMode;
  duration: number;
  homeworkDuration?: number;
  /** Flexible online lectures per week. */
  weeklyCount?: number;
  day?: number | null;
  time?: string;
  travel?: number;
  moreDays?: Meeting[];
  skipWeek?: boolean;
}

export interface WorkRow {
  id: string;
  s: string;
  type: WorkType;
  name: string;
  duration: number;
  useLessonDuration?: boolean;
  dueDay: number | null;
  dueTime: string;
  examLength: number;
  lessonId?: string;
}

export interface PlanInput {
  /** Saturday of the planned week, YYYY-MM-DD. */
  start: string;
  grade: string;
  subjects: Record<string, SubjectMode>;
  onlineTiming: Record<string, OnlineTiming>;
  backlog: boolean | null;
  old: OldRow[];
  classes: ClassRow[];
  work: WorkRow[];
  wakeTime: string | null;
  bedTime: string | null;
  windows: TimeWindow[][];
  /** The day off, also used to catch up on unfinished work. */
  reserve: number;
}

interface EventBase {
  id: string;
  s: string;
  name: string;
  duration: number;
  sequence?: string;
  travel?: number;
  carried?: boolean;
}

export interface Task extends EventBase {
  type: TaskType;
  release: number;
  due: number;
  limit: number;
  deps: string[];
  lessonId?: string;
  lessonLabel?: string;
  homeworkDuration?: number;
  nextDayOnly?: boolean;
  nextLessonDay?: number | null;
}

export interface PlacedEvent extends EventBase {
  type: EventType;
  day: number;
  start: number;
  end: number;
  due?: number;
  limit?: number;
  release?: number;
  deps?: string[];
  lessonId?: string;
  nextDayOnly?: boolean;
  nextLessonDay?: number | null;
}

export interface MissingTask extends Task {
  why: string;
}

export interface Plan {
  routine: { wake: string; bed: string; breakfastEnd: string } | null;
  placed: PlacedEvent[];
  missing: MissingTask[];
  issues: string[];
}

export interface Rank {
  id: string;
  preferredDay?: number;
}

export const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
/** Midnight at the end of a window belongs to the next calendar day. */
const windowEnd = (time: string) => (time === '00:00' ? DAY : minutes(time));
export const clockTime = (n: number) => String(Math.floor((n % DAY) / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');

/** Calendar-day windows between waking up and bedtime, even when the waking day crosses midnight. */
export function dailyWindows(wake: string | null, bed: string | null, afterWake = 0): TimeWindow[] {
  if (!wake || !bed) return [];
  const start = minutes(wake);
  const length = (minutes(bed) - start + DAY) % DAY;
  if (length <= afterWake) return [];
  const a = (start + afterWake) % DAY;
  const b = minutes(bed);
  if (a < b || b === 0) return [[clockTime(a), bed]];
  return [
    ['00:00', bed],
    [clockTime(a), '00:00'],
  ];
}

function studyWindows(p: PlanInput): TimeWindow[][] {
  if (!p.wakeTime || !p.bedTime) return p.windows;
  const available = dailyWindows(p.wakeTime, p.bedTime, BREAKFAST);
  return p.windows.map((day) =>
    day.flatMap(([start, end]) =>
      available.flatMap(([wake, bed]): TimeWindow[] => {
        const a = Math.max(minutes(start), minutes(wake));
        const b = Math.min(windowEnd(end), windowEnd(bed));
        return a < b ? [[clockTime(a), clockTime(b)]] : [];
      }),
    ),
  );
}

const fromDate = (iso: string) => new Date(`${iso}T12:00:00`);
export const dateAt = (iso: string, offset: number) => {
  const d = fromDate(iso);
  d.setDate(d.getDate() + offset);
  return d;
};
export const localIso = (d: Date) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
export const weekStart = (iso: string) => localIso(dateAt(iso, -((fromDate(iso).getDay() + 1) % 7)));
export const nextSaturday = (iso: string) => localIso(dateAt(iso, (6 - fromDate(iso).getDay() + 7) % 7));

/** Moves a draft to the week starting on `saturday`, keeping every weekday the same. */
export function alignWeek(p: PlanInput, saturday: string) {
  const offset = (fromDate(p.start).getDay() + 1) % 7;
  const shifted = (day: number) => (day + offset) % 7;
  if (offset) {
    for (const c of p.classes)
      for (const m of [c, ...(c.moreDays ?? [])]) if (Number.isInteger(m.day)) m.day = shifted(m.day as number);
    for (const t of p.work) if (Number.isInteger(t.dueDay)) t.dueDay = shifted(t.dueDay as number);
    const windows = p.windows.slice();
    windows.forEach((w, d) => {
      p.windows[shifted(d)] = w;
    });
    p.reserve = shifted(p.reserve);
  }
  p.start = saturday;
}

export const ar = (x: number) => Number(x).toLocaleString('ar-EG');
export const dayName = (iso: string, d: number) => dateAt(iso, d).toLocaleDateString('ar-EG', { weekday: 'long' });
export const homeworkDuration = (c: ClassRow) => c.homeworkDuration ?? 60;

export function classMeetings(c: ClassRow): Meeting[] {
  return [
    { id: c.id, day: c.day ?? null, time: c.time ?? null },
    ...(c.moreDays ?? []).map((m) => ({ id: m.id, day: m.day, time: m.time ?? c.time ?? null })),
  ];
}

type TitleType = OldType | TaskType;

export function title(type: TitleType, s: string): string {
  const titles: Record<TitleType, string> = {
    record: `شاهد محاضرة ${s}`,
    oldRecord: `شوف محاضرة ${s === 'عربي' ? 'العربي' : s} اللي فاتتك`,
    oldStudy: `ذاكر الدرس اللي فاتك في ${s} من كتابك أو ملاحظاتك`,
    homework: `حل واجب ${s}`,
    study: `ذاكر درس ${s}`,
    review: `مراجعة ${s}`,
    exam: `استعد لامتحان ${s}`,
    extra: `خلّص التدريب الإضافي في ${s}`,
    old: `ذاكر اللي فاتك في ${s}`,
  };
  return titles[type];
}

function sequenceLabel(type: TitleType, number: number, total: number): string {
  if (total <= 1) return '';
  const lecture = type === 'record' || type === 'oldRecord';
  const unit = lecture ? 'المحاضرة' : type === 'homework' ? 'الواجب' : 'الدرس';
  if (total === 2) {
    const ordinal = lecture ? ['الأولى', 'التانية'] : ['الأول', 'التاني'];
    const dual = lecture ? 'محاضرتين' : type === 'homework' ? 'واجبين' : 'درسين';
    return `${unit} ${ordinal[number - 1]} من ${dual}`;
  }
  return `${unit} رقم ${ar(number)} من ${ar(total)}`;
}

interface Lesson {
  id: string;
  s: string;
  mode: ClassMode;
  homeworkDuration: number;
  label: string;
  day?: number;
  start?: number;
  end?: number;
}

export function compile(p: PlanInput) {
  const tasks: Task[] = [];
  const fixed: PlacedEvent[] = [];
  const issues: string[] = [];
  const lessons: Lesson[] = [];
  const linkedWork = new Set<string>();
  const oldBySubject = new Map<string, string>();

  for (const r of p.backlog ? p.old : []) {
    let previous = oldBySubject.get(r.s);
    for (let n = 0; n < r.count; n++) {
      const id = `${r.id}#${n}`;
      tasks.push({
        id,
        s: r.s,
        name: r.name || title(r.type, r.s),
        sequence: sequenceLabel(r.type, n + 1, r.count),
        type: 'old',
        duration: r.duration,
        release: 0,
        due: WEEK,
        limit: WEEK,
        deps: previous ? [previous] : [],
      });
      previous = id;
    }
    if (previous) oldBySubject.set(r.s, previous);
  }

  const task = (r: { id: string; s: string; name?: string; duration: number }, type: TaskType, release: number, due: number, prev = oldBySubject.get(r.s)) => {
    const entry: Task = { id: r.id, s: r.s, name: r.name || title(type, r.s), type, duration: r.duration, release, due, limit: due, deps: prev ? [prev] : [] };
    tasks.push(entry);
    return entry;
  };

  for (const c of p.classes) {
    if (c.skipWeek) continue;
    const info = { s: c.s, mode: c.mode, homeworkDuration: homeworkDuration(c) };
    if (c.mode === 'record') {
      const count = c.weeklyCount ?? 1;
      let previous = oldBySubject.get(c.s);
      for (let i = 0; i < count; i++) {
        const id = i === 0 ? c.id : `${c.id}#week${i + 1}`;
        const lecture = task({ id, s: c.s, duration: c.duration }, 'record', 0, WEEK, previous);
        lecture.sequence = sequenceLabel('record', i + 1, count);
        lessons.push({ ...info, id, label: `محاضرة ${c.s}${count > 1 ? ` رقم ${ar(i + 1)}` : ''}` });
        previous = id;
      }
      continue;
    }
    for (const meeting of classMeetings(c)) {
      if (meeting.day == null || !meeting.time) continue;
      const start = meeting.day * DAY + minutes(meeting.time);
      fixed.push({
        id: meeting.id,
        s: c.s,
        name: (c.mode === 'center' ? 'سنتر ' : 'أونلاين ثابت · ') + c.s,
        day: meeting.day,
        start,
        end: start + c.duration,
        travel: c.mode === 'center' ? (c.travel ?? 0) : 0,
        type: 'fixed',
        duration: c.duration,
      });
      lessons.push({
        ...info,
        id: meeting.id,
        day: meeting.day,
        start,
        end: start + c.duration,
        label: `${c.mode === 'center' ? 'سنتر ' : 'محاضرة أونلاين '}${c.s} يوم ${dayName(p.start, meeting.day)}`,
      });
    }
  }

  const workDue = (r: { dueDay?: number | null; dueTime?: string }) => (r.dueDay == null ? WEEK : r.dueDay * DAY + minutes(r.dueTime ?? '00:00'));

  for (const lesson of lessons) {
    const manual = p.work.find((r) => r.type === 'homework' && r.s === lesson.s && r.lessonId === lesson.id);
    const row = manual ?? { id: `${lesson.id}:hw`, s: lesson.s, name: '' };
    const duration = manual && !manual.useLessonDuration ? manual.duration : lesson.homeworkDuration;
    if (manual) linkedWork.add(manual.id);
    let due = workDue(manual ?? {});
    let nextDay: number | null = null;
    if (lesson.mode === 'center') {
      const meetings = lessons.filter((l) => l.mode === 'center' && l.s === lesson.s).sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
      const following = meetings[meetings.indexOf(lesson) + 1];
      nextDay = following?.day ?? (meetings[0].day ?? 0) + 7;
      due = Math.min(due, nextDay * DAY);
    }
    const nextDayOnly = lesson.mode !== 'center';
    const release = lesson.mode === 'live' ? ((lesson.day ?? 0) + 1) * DAY : (lesson.end ?? 0);
    const entry = task({ ...row, duration, name: row.name || `حل واجب ${lesson.label}` }, 'homework', release, due, lesson.id);
    Object.assign(entry, { lessonId: lesson.id, lessonLabel: lesson.label, homeworkDuration: lesson.homeworkDuration, nextDayOnly, nextLessonDay: nextDay });
  }

  for (const r of p.work) {
    if (linkedWork.has(r.id)) continue;
    const due = workDue(r);
    task(r, r.type, 0, due);
    if (r.type === 'exam' && r.dueDay !== null)
      fixed.push({ id: `${r.id}:exam`, s: r.s, name: `امتحان ${r.s}`, day: r.dueDay, start: due, end: due + r.examLength, travel: 0, type: 'fixed', duration: r.examLength });
  }

  const map = new Map(tasks.map((t) => [t.id, t]));
  // A prerequisite inherits the earliest deadline of what depends on it.
  for (const t of tasks.slice().reverse())
    for (const id of t.deps) {
      const prerequisite = map.get(id);
      if (prerequisite) prerequisite.limit = Math.min(prerequisite.limit, t.limit);
    }
  for (const f of fixed) {
    if (f.end > (f.day + 1) * DAY) issues.push(`ميعاد ${f.name} ممتد لليوم التالي. راجع مدته.`);
    for (const g of fixed)
      if (f.id < g.id && f.start - (f.travel ?? 0) < g.end + (g.travel ?? 0) && g.start - (g.travel ?? 0) < f.end + (f.travel ?? 0))
        issues.push(`فيه تعارض بين ${f.name} و${g.name} أو مواصلاتهم.`);
  }
  return { tasks, fixed, issues };
}

/** Minutes already gone in the planned week, so nothing is scheduled in the past. */
export function cutoff(p: PlanInput): number {
  const now = new Date();
  const today = localIso(now);
  if (today < p.start) return 0;
  for (let i = 0; i < 7; i++) if (localIso(dateAt(p.start, i)) === today) return i * DAY + now.getHours() * 60 + now.getMinutes();
  return WEEK;
}

interface ArrangeOptions {
  ranks?: Rank[];
  locked?: PlacedEvent[];
  after?: Record<string, number>;
  floor?: number;
  catchup?: boolean;
  remaining?: Record<string, number>;
}

interface Slot {
  score: number;
  day: number;
  start: number;
  end: number;
}

export function arrange(p: PlanInput, { ranks = [], locked = [], after = {}, floor = cutoff(p), catchup = false, remaining = {} }: ArrangeOptions = {}): Plan {
  const { tasks, fixed, issues } = compile(p);
  const windows = studyWindows(p);
  const routine = p.wakeTime && p.bedTime ? { wake: p.wakeTime, bed: p.bedTime, breakfastEnd: clockTime(minutes(p.wakeTime) + BREAKFAST) } : null;
  if (routine) {
    // Count travel, and let an appointment cross midnight while still inside the waking day.
    const wake = minutes(routine.wake);
    const awake = (minutes(routine.bed) - wake + DAY) % DAY;
    for (const f of fixed) {
      const departure = f.start - (f.travel ?? 0);
      const sinceWake = (((departure - wake) % DAY) + DAY) % DAY;
      const occupied = f.end + (f.travel ?? 0) - departure;
      if (sinceWake < BREAKFAST || sinceWake + occupied > awake)
        issues.push(`راجع ميعاد ${f.name} يوم ${dayName(p.start, f.day)}. الميعاد أو المواصلات بيتداخلوا مع النوم أو الفطار.`);
    }
  }
  for (const t of tasks) if (Object.hasOwn(remaining, t.id)) t.duration = remaining[t.id];
  const order = new Map(ranks.map((x, i) => [x.id, i]));
  const preferredDays = new Map(ranks.map((r) => [r.id, r.preferredDay]));
  const rank = (t: Task) => order.get(t.id) ?? tasks.length;
  const pending = tasks.filter((t) => !locked.some((x) => x.id === t.id));
  const placed: PlacedEvent[] = [...fixed, ...locked.map((x) => ({ ...x }))];
  const missing: MissingTask[] = [];
  const reserve = p.reserve;
  const priority = (t: Task) => (t.limit < WEEK ? 0 : t.type === 'old' ? 1 : t.type === 'extra' ? 3 : 2);
  const eventById = (id: string) => placed.find((e) => e.id === id);
  const findFinish = (id: string) => eventById(id)?.end;
  const prerequisites = new Set(tasks.flatMap((t) => t.deps));
  const homeworkFor = new Map(tasks.filter((t) => t.nextDayOnly).map((t) => [t.lessonId, t]));

  function fit(t: Task, earliest: number): Slot | null {
    let best: Slot | null = null;
    const homework = homeworkFor.get(t.id);
    const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== reserve);
    if (catchup && Object.hasOwn(after, t.id)) days.unshift(reserve);
    for (const d of days) {
      if ((d + 1) * DAY <= earliest || d * DAY >= t.limit) continue;
      const events = placed.filter((x) => x.day === d);
      const dayLoad = events.reduce((v, x) => v + x.duration, 0);
      if (dayLoad + t.duration > CAP) continue;
      const subjects = new Set(events.map((x) => x.s));
      const third = !subjects.has(t.s) && subjects.size >= 2;
      const noHomeworkDay = Boolean(homework) && !fit(homework!, Math.max((d + 1) * DAY, after[homework!.id] ?? 0));
      const busy = placed.map((x) => [x.start - (x.travel ?? 0) - REST, x.end + (x.travel ?? 0) + REST]).sort((a, b) => a[0] - b[0]);
      for (const w of windows[d] ?? []) {
        const a = Math.max(d * DAY + minutes(w[0]), earliest);
        const b = Math.min(d * DAY + windowEnd(w[1]), t.limit);
        let cur = a;
        for (const [l, r] of [...busy, [b, b]]) {
          if (r <= cur) continue;
          const end = Math.min(b, l);
          if (end - cur >= t.duration) {
            const group = events.filter((x) => x.type !== 'history').length;
            // A broad part of the day; exact times are only shown for fixed appointments.
            const anchors =
              group === 0
                ? [540, 850, 1170]
                : [540, 850, 1170].sort((x, y) => {
                    const distance = (k: number) => Math.min(...events.map((e) => Math.abs((e.start + e.end) / 2 - d * DAY - k)));
                    return distance(y) - distance(x);
                  });
            const ideal = prerequisites.has(t.id) ? d * DAY + 540 : d * DAY + anchors[0];
            const start = Math.max(cur, Math.min(end - t.duration, ideal));
            const addition = t.type === 'extra' && t.due === WEEK ? (6 - d) * 125 : 0;
            const urgency = prerequisites.has(t.id) ? 135 : t.limit < WEEK ? 38 : 4;
            const suggested = preferredDays.get(t.id);
            const preference = Number.isInteger(suggested) ? Math.abs(d - (suggested as number)) * 65 : 0;
            const score =
              (noHomeworkDay ? 100000 : 0) + (third ? 1000 : 0) + dayLoad + d * urgency + addition + preference + (subjects.has(t.s) ? -42 : 0) + Math.abs(start - ideal) / 18;
            if (!best || score < best.score) best = { score, day: d, start, end: start + t.duration };
          }
          cur = Math.max(cur, r);
          if (cur >= b) break;
        }
      }
      if (d === reserve && best && !noHomeworkDay) return best;
    }
    return best;
  }

  while (pending.length) {
    const available = pending.filter((t) => t.deps.every((id) => findFinish(id) !== undefined));
    if (!available.length) {
      missing.push(...pending.map((t) => ({ ...t, why: t.lessonId ? 'محتاج تخلّص شرح الحصة الأول.' : 'محتاج تخلّص الدرس الأقدم في المادة الأول.' })));
      break;
    }
    available.sort((a, b) => priority(a) - priority(b) || a.limit - b.limit || rank(a) - rank(b) || b.duration - a.duration);
    const t = available[0];
    pending.splice(pending.indexOf(t), 1);
    const lesson = t.nextDayOnly && t.lessonId ? eventById(t.lessonId) : undefined;
    const earliest = Math.max(floor, t.release, after[t.id] ?? 0, lesson ? (lesson.day + 1) * DAY : 0, ...t.deps.map((id) => findFinish(id) ?? 0));
    const slot = fit(t, earliest);
    if (slot) {
      placed.push({ ...t, day: slot.day, start: slot.start, end: slot.end });
      continue;
    }
    let why = t.due < WEEK ? 'الوقت المتاح قبل الموعد مش كفاية.' : 'محتاج وقت متاح يكفي المهمة والراحة.';
    if (t.nextLessonDay != null) why = 'محتاج وقت بعد الحصة وقبل يوم السنتر الجاي.';
    if (t.nextDayOnly)
      why = lesson?.day === 6 && t.due === WEEK ? 'يوم الشرح في آخر الأسبوع. حطّ الحل في أول يوم متاح من الأسبوع الجاي.' : 'محتاج يوم متاح بعد يوم الشرح وقبل التسليم.';
    missing.push({ ...t, why });
  }

  for (const f of fixed) {
    if (tasks.some((t) => t.s === f.s && t.type === 'old' && !((findFinish(t.id) ?? Infinity) <= f.start)))
      issues.push(`فيه متراكم في ${f.s} ممكن ما تلحقش تخلّصه قبل ${f.name} يوم ${dayName(p.start, f.day)}.`);
  }
  for (let d = 0; d < 7; d++) {
    const daily = fixed.filter((e) => e.day === d).reduce((v, e) => v + e.duration, 0);
    if (daily > CAP) issues.push(`المواعيد الثابتة يوم ${dayName(p.start, d)} لوحدها أكتر من ٧ ساعات.`);
  }
  return { routine, placed: placed.sort((a, b) => a.start - b.start), missing, issues: [...new Set(issues)] };
}
