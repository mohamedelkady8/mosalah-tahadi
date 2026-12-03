import {
  BREAKFAST,
  DAY,
  arrange,
  classMeetings,
  dailyWindows,
  localIso,
  minutes,
  nextSaturday,
  type ClassMode,
  type OldType,
  type Plan,
  type PlanInput,
  type Rank,
  type SubjectMode,
  type WorkRow,
  type WorkType,
} from './planner';

export const STEP_COUNT = 5;
export const GRADES = ['أولى ثانوي', 'تانية ثانوي — عام', 'تانية ثانوي — بكالوريا', 'تالتة ثانوي'];
export const GRADE_BY_SLUG: Record<string, string> = { sec1: GRADES[0], 'sec2-general': GRADES[1], 'sec2-bac': GRADES[2], sec3: GRADES[3] };
export const MODES: Record<Exclude<SubjectMode, ''>, string> = { record: 'أونلاين', center: 'سنتر', both: 'الاتنين', self: 'بذاكر لوحدي' };
export const KINDS: Record<WorkType, string> = { study: 'مذاكرة درس', homework: 'حل واجب', review: 'مراجعة', exam: 'امتحان', extra: 'حاجة إضافية' };
export const CLASS_KINDS: Record<ClassMode, string> = { record: 'أونلاين مرن', live: 'أونلاين بميعاد ثابت', center: 'سنتر' };

export function subjectMenu(grade: string): string[] {
  return grade === GRADES[0]
    ? ['عربي', 'لغة أجنبية أولى', 'رياضيات', 'تاريخ', 'علوم متكاملة', 'فلسفة ومنطق']
    : ['عربي', 'لغة أجنبية أولى', 'رياضيات', 'فيزياء', 'كيميا', 'أحياء', 'تاريخ', 'جغرافيا', 'لغة أجنبية تانية', 'علم نفس', 'برمجة', 'إدارة أعمال', 'محاسبة'];
}

export function oldKinds(mode: SubjectMode): Partial<Record<OldType, string>> {
  const out: Partial<Record<OldType, string>> = {};
  if (mode === 'record' || mode === 'both') out.oldRecord = 'محاضرة أونلاين قديمة';
  if (mode === 'center' || mode === 'both') out.oldStudy = 'درس سنتر فاتني — أذاكره بنفسي';
  return { ...out, study: 'مذاكرة درس', homework: 'واجب متراكم' };
}

export interface PlannerState {
  v: 1;
  p: PlanInput;
  plan: Plan | null;
  step: number;
  /** The day shown in the week view. */
  day: number;
  done: Record<string, true>;
  ranks: Rank[];
  remaining: Record<string, number>;
  after: Record<string, number>;
  editing?: boolean;
  example?: boolean;
  /** Last change, to pick the newer copy between this device and the account. */
  at?: number;
}

export const newId = () => globalThis.crypto?.randomUUID?.() ?? `t${Date.now()}${Math.random().toString(36).slice(2)}`;
const FULL_DAY = () => Array.from({ length: 7 }, () => [['00:00', '00:00'] as [string, string]]);

export function freshState(grade = ''): PlannerState {
  return {
    v: 1,
    p: {
      start: nextSaturday(localIso(new Date())),
      grade,
      subjects: {},
      onlineTiming: {},
      backlog: null,
      old: [],
      classes: [],
      work: [],
      wakeTime: '05:00',
      bedTime: '00:00',
      windows: FULL_DAY(),
      reserve: 6,
    },
    plan: null,
    step: 0,
    day: 0,
    done: {},
    ranks: [],
    remaining: {},
    after: {},
  };
}

/** Saved data comes from the browser or the account; anything that doesn't look like a plan starts fresh. */
export function readState(value: unknown): PlannerState | null {
  if (!value || typeof value !== 'object') return null;
  const s = value as Partial<PlannerState>;
  const p = s.p as Partial<PlanInput> | undefined;
  if (s.v !== 1 || !p || typeof p.start !== 'string' || !Array.isArray(p.classes) || !Array.isArray(p.work) || !Array.isArray(p.old)) return null;
  if (!p.subjects || typeof p.subjects !== 'object' || !Array.isArray(p.windows) || p.windows.length !== 7) return null;
  return {
    ...freshState(),
    ...s,
    done: s.done ?? {},
    ranks: s.ranks ?? [],
    remaining: s.remaining ?? {},
    after: s.after ?? {},
    step: Math.min(Math.max(Number(s.step) || 0, 0), STEP_COUNT - 1),
  } as PlannerState;
}

export function demoState(): PlannerState {
  const state = freshState(GRADES[3]);
  const x = state.p;
  x.subjects = { عربي: 'record', فيزياء: 'center', كيميا: 'self' };
  x.onlineTiming = { عربي: 'record' };
  x.backlog = true;
  x.old = [
    { id: 'oldA', s: 'عربي', type: 'oldRecord', name: '', count: 2, duration: 100 },
    { id: 'oldP', s: 'فيزياء', type: 'oldStudy', name: '', count: 1, duration: 90 },
  ];
  x.classes = [
    { id: 'center1', s: 'فيزياء', mode: 'center', day: 1, time: '16:00', duration: 120, travel: 30, moreDays: [{ id: 'center2', day: 4, time: null }] },
    { id: 'online1', s: 'عربي', mode: 'record', duration: 135 },
  ];
  const item = (id: string, s: string, type: WorkType, duration: number, dueDay: number | null = null, dueTime = '20:00'): WorkRow => ({
    id,
    s,
    type,
    name: '',
    duration,
    dueDay,
    dueTime,
    examLength: 60,
  });
  x.work = [
    item('w1', 'فيزياء', 'homework', 90, 2, '18:00'),
    item('w2', 'كيميا', 'exam', 120, 4, '10:00'),
    item('w3', 'عربي', 'study', 75),
    item('w4', 'كيميا', 'study', 105),
    item('w5', 'عربي', 'extra', 45),
    item('w6', 'فيزياء', 'review', 75),
    item('w7', 'كيميا', 'study', 120),
    item('w8', 'فيزياء', 'study', 120),
    item('w9', 'عربي', 'homework', 90),
    item('w10', 'كيميا', 'review', 120),
    item('w11', 'فيزياء', 'homework', 90),
    item('w12', 'عربي', 'review', 90),
    item('w13', 'كيميا', 'homework', 75),
    item('w14', 'فيزياء', 'review', 30),
  ];
  for (const [workId, lessonId] of [
    ['w1', 'center1'],
    ['w11', 'center2'],
    ['w9', 'online1'],
  ])
    x.work.find((r) => r.id === workId)!.lessonId = lessonId;
  state.ranks = ['oldP#0', 'w1', 'w2', 'oldA#0', 'oldA#1', 'online1', 'w3', 'w4', 'w6', 'w7', 'w8', 'w9', 'w10', 'w11', 'w12', 'w13', 'w14', 'w5'].map((id) => ({ id }));
  state.example = true;
  state.plan = arrange(x, { ranks: state.ranks, floor: 0 });
  return state;
}

/** What still needs an answer on a step, keyed by the field it belongs to. */
export function stepIssues(p: PlanInput, step: number): Map<string, string> {
  const issues = new Map<string, string>();
  const add = (key: string, message: string) => {
    if (!issues.has(key)) issues.set(key, message);
  };
  const subjects = Object.keys(p.subjects);
  switch (step) {
    case 0:
      if (!p.grade) add('grade', 'اختار سنتك الدراسية.');
      break;
    case 1:
      if (!subjects.length) add('subjects', 'اختار مادة واحدة على الأقل.');
      for (const s of subjects) {
        if (!p.subjects[s]) add(`mode:${s}`, `بتاخد ${s} إزاي؟ اختار طريقة الدراسة.`);
        else if (['record', 'both'].includes(p.subjects[s]) && !p.onlineTiming[s]) add(`timing:${s}`, 'اختار ميعاد ثابت أو أي وقت.');
      }
      break;
    case 2:
      if (p.backlog === null) add('backlog', 'اختار آه أو لا.');
      if (p.backlog && !p.old.length) add('addOld', 'اختار المادة اللي عليك فيها متراكم.');
      if (p.backlog) for (const r of p.old) if (!Number.isInteger(r.count) || r.count < 1 || r.count > 35) add(`old:${r.id}:count`, 'اختار عدد من ١ لـ٣٥.');
      if (!p.start) add('start', 'اختار الأسبوع اللي هتبدأ فيه.');
      if (!p.wakeTime) add('wakeTime', 'اختار هتصحى إمتى.');
      if (!p.bedTime) add('bedTime', 'اختار هتنام إمتى.');
      if (p.bedTime && p.wakeTime && p.bedTime === p.wakeTime) add('bedTime', 'اختار ميعاد نوم مختلف عن ميعاد الصحيان.');
      else if (p.bedTime && p.wakeTime && !dailyWindows(p.wakeTime, p.bedTime, BREAKFAST).length) add('bedTime', 'راجع الميعادين عشان يبقى فيه وقت بعد الفطار.');
      break;
    case 3:
      for (const c of p.classes) {
        if (c.mode === 'record' || c.skipWeek) continue;
        const used = new Set<number>();
        for (const m of classMeetings(c)) {
          const day = `classes:${m.id}:day`;
          if (!Number.isInteger(m.day) || (m.day as number) < 0 || (m.day as number) > 6) add(day, 'اختار يوم الحصة.');
          else if (used.has(m.day as number)) add(day, 'اليوم ده متحدّد بالفعل. اختار يوم تاني.');
          else used.add(m.day as number);
          const inherited = (c.moreDays ?? []).some((r) => r.id === m.id && r.time == null);
          const time = `classes:${inherited ? c.id : m.id}:time`;
          if (!m.time) add(time, 'اختار ساعة بداية الحصة.');
          else if (minutes(m.time) + c.duration > DAY) add(time, 'ميعاد الحصة ومدتها بيعدّوا آخر اليوم. راجعهم.');
        }
      }
      break;
    case 4:
      for (const r of p.work) if (r.dueDay !== null && !r.dueTime) add(`work:${r.id}:dueTime`, 'اختار ساعة الموعد.');
      if (!p.work.length && !p.classes.some((c) => !c.skipWeek) && !(p.backlog && p.old.length)) add('addWork', 'اختار مادة وأضف المطلوب عشان نعمل جدولك.');
  }
  return issues;
}

/** Each subject gets the classes its study mode needs before the classes step. */
export function ensureWeekClasses(p: PlanInput) {
  for (const s of Object.keys(p.subjects)) {
    const mode = p.subjects[s];
    const timing = p.onlineTiming[s];
    const addMissing = (kind: ClassMode) => {
      if (!p.classes.some((c) => c.s === s && c.mode === kind)) p.classes.push(defaultClass(s, kind));
    };
    if (mode === 'center' || mode === 'both') addMissing('center');
    if (mode === 'record' || mode === 'both') {
      if (timing === 'record' || timing === 'mixed') addMissing('record');
      if (timing === 'live' || timing === 'mixed') addMissing('live');
    }
  }
}

export function defaultClass(s: string, mode: ClassMode) {
  return mode === 'record' ? { id: newId(), s, mode, duration: 90 } : { id: newId(), s, mode, duration: 90, day: null, time: '', travel: 0 };
}

/** Switches a subject's online classes between fixed-time and anytime lectures. */
export function chooseTiming(p: PlanInput, s: string, timing: 'live' | 'record') {
  p.onlineTiming[s] = timing;
  const online = p.classes.filter((c) => c.s === s && c.mode !== 'center');
  if (!online.length) {
    p.classes.push(defaultClass(s, timing));
    return;
  }
  for (const c of online) {
    if (c.mode === timing) continue;
    c.mode = timing;
    if (timing === 'live') {
      c.moreDays = Array.from({ length: (c.weeklyCount ?? 1) - 1 }, () => ({ id: newId(), day: null, time: null }));
      Object.assign(c, { day: null, time: '', travel: 0 });
      delete c.weeklyCount;
    } else {
      c.weeklyCount = 1 + (c.moreDays ?? []).length;
      delete c.moreDays;
      delete c.day;
      delete c.time;
      delete c.travel;
    }
  }
}
