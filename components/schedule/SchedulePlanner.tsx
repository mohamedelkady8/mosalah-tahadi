'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { saveSchedule } from '@/lib/actions/schedule';
import { DAY, alignWeek, ar, arrange, compile, cutoff, dayName, nextSaturday, weekStart, type PlacedEvent, type PlanInput } from '@/lib/schedule/planner';
import { GRADE_BY_SLUG, STEP_COUNT, demoState, ensureWeekClasses, freshState, newId, readState, stepIssues, type PlannerState } from '@/lib/schedule/state';
import { Steps, type Edit } from './Steps';
import { Btn, Dialog, IssuesContext } from './ui';
import { PrintWeek, ReviewWeek, Week, eventName } from './Week';

const GUEST_KEY = 'hm-schedule-v1';

type DialogState = { kind: 'carry'; id: string } | { kind: 'review' } | { kind: 'rebuild' } | null;
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** A draft always covers a Saturday-to-Friday week. */
function alignDraft(p: PlanInput) {
  if (weekStart(p.start) !== p.start) alignWeek(p, nextSaturday(p.start));
}

function readLocal(key: string): PlannerState | null {
  try {
    return readState(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch {
    return null;
  }
}

function todayIndex(p: PlanInput): number {
  const minute = cutoff(p);
  return minute > 0 && minute < 7 * DAY ? Math.floor(minute / DAY) : 0;
}

/** The first unanswered step up to `last`, or null when they're all complete. */
function firstIncomplete(st: PlannerState, last: number): number | null {
  for (let step = 0; step <= last; step++) {
    if (step === 3) ensureWeekClasses(st.p);
    if (stepIssues(st.p, step).size) return step;
  }
  return null;
}

export function SchedulePlanner({ userId, initial, gradeSlug }: { userId: string | null; initial: unknown; gradeSlug: string | null }) {
  const localKey = userId ? `${GUEST_KEY}:${userId}` : GUEST_KEY;
  const [real, setReal] = useState<PlannerState | null>(null);
  const [demo, setDemo] = useState<PlannerState | null>(null);
  const [showDemo, setShowDemo] = useState(false);
  const [errorsStep, setErrorsStep] = useState<number | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [carryValue, setCarryValue] = useState('');
  const [carryError, setCarryError] = useState('');
  const [save, setSave] = useState<SaveStatus>('idle');
  const skipSave = useRef(true);
  const rootRef = useRef<HTMLDivElement>(null);

  // Dates depend on the student's clock, so the plan only loads in the browser.
  useEffect(() => {
    const server = readState(initial);
    const local = readLocal(localKey);
    const guest = userId ? readLocal(GUEST_KEY) : null;
    const newest = [server, local].filter((s): s is PlannerState => s !== null).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0];
    const state = newest ?? guest ?? freshState(GRADE_BY_SLUG[gradeSlug ?? ''] ?? '');
    skipSave.current = !userId || state === server || (!newest && !guest);
    if (userId && !newest && guest) localStorage.removeItem(GUEST_KEY);
    if (!state.plan || state.editing) alignDraft(state.p);
    else state.day = todayIndex(state.p);
    setReal(state);
  }, [initial, localKey, userId, gradeSlug]);

  useEffect(() => {
    if (!real) return;
    try {
      localStorage.setItem(localKey, JSON.stringify(real));
    } catch {
      // Private browsing can refuse storage; the plan still works for this visit.
    }
    if (!userId) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    setSave('saving');
    const timer = setTimeout(() => {
      saveSchedule(real)
        .then((r) => setSave(r.ok ? 'saved' : 'error'))
        .catch(() => setSave('error'));
    }, 1200);
    return () => clearTimeout(timer);
  }, [real, userId, localKey]);

  useEffect(() => {
    if (!focusToken) return;
    const first = rootRef.current?.querySelector<HTMLElement>('[data-issue]');
    if (!first) return;
    first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    first.querySelector<HTMLElement>('select,input,button')?.focus({ preventScroll: true });
  }, [focusToken]);

  const st = showDemo ? demo : real;

  const commit = useCallback(
    (next: PlannerState) => {
      next.at = Date.now();
      if (showDemo) setDemo(next);
      else setReal(next);
    },
    [showDemo],
  );

  const edit: Edit = useCallback(
    (fn) => {
      const apply = (prev: PlannerState | null) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        fn(next.p, next);
        next.at = Date.now();
        return next;
      };
      if (showDemo) setDemo(apply);
      else setReal(apply);
    },
    [showDemo],
  );

  if (!st) {
    return (
      <div className="sc">
        <div className="sc-card sc-loading">بنجهّز جدولك…</div>
      </div>
    );
  }

  const top = () => rootRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  const draft = () => structuredClone(st);
  const showIssues = (next: PlannerState, step: number) => {
    next.step = step;
    commit(next);
    setErrorsStep(step);
    setFocusToken((n) => n + 1);
    setFeedback('');
  };

  const next = () => {
    const d = draft();
    const bad = firstIncomplete(d, d.step);
    if (bad !== null) return showIssues(d, bad);
    d.step = Math.min(STEP_COUNT - 1, d.step + 1);
    if (d.step === 3) ensureWeekClasses(d.p);
    commit(d);
    setErrorsStep(null);
    setFeedback('');
    top();
  };

  const prev = () => {
    const d = draft();
    d.step = Math.max(0, d.step - 1);
    commit(d);
    setErrorsStep(null);
    setFeedback('');
  };

  const build = (force = false) => {
    const d = draft();
    alignDraft(d.p);
    const bad = firstIncomplete(d, STEP_COUNT - 1);
    if (bad !== null) return showIssues(d, bad);
    if (!force && d.plan && !d.example && (Object.keys(d.done).length || Object.keys(d.remaining).length)) {
      setDialog({ kind: 'rebuild' });
      return;
    }
    d.plan = arrange(d.p, { ranks: d.ranks });
    d.done = {};
    d.remaining = {};
    d.after = {};
    d.editing = false;
    d.day = todayIndex(d.p);
    commit(d);
    setErrorsStep(null);
    setFeedback('');
    top();
  };

  const editAnswers = (step: number) => {
    const d = draft();
    alignDraft(d.p);
    d.editing = true;
    d.step = step;
    if (step === 3) ensureWeekClasses(d.p);
    commit(d);
    setFeedback('');
    top();
  };

  const backToPlan = () => {
    const d = draft();
    d.editing = false;
    commit(d);
    setErrorsStep(null);
    setFeedback('');
  };

  const openCarry = (e: PlacedEvent) => {
    setCarryValue(String(e.duration));
    setCarryError('');
    setDialog({ kind: 'carry', id: e.id });
  };

  /** Keeps what's done, then places what's left of a task on the reserve day or the nearest day that fits. */
  const applyCarry = (id: string) => {
    const e = st.plan?.placed.find((x) => x.id === id);
    if (!e) return;
    const remaining = Number(carryValue);
    if (!Number.isInteger(remaining) || remaining < 1 || remaining > e.duration) {
      setCarryError(`اكتب الباقي من دقيقة لحد ${ar(e.duration)} دقيقة.`);
      return;
    }
    const d = draft();
    const finished = e.duration - remaining;
    const dependents = new Set([e.id]);
    for (const t of compile(d.p).tasks) if (t.deps.some((x) => dependents.has(x))) dependents.add(t.id);
    const locked = d.plan!.placed.filter((x) => x.type !== 'fixed' && (!dependents.has(x.id) || d.done[x.id]));
    if (finished > 0) locked.push({ ...e, id: newId(), duration: finished, end: e.start + finished, type: 'history', carried: false });
    d.after[e.id] = Math.max((e.day + 1) * DAY, d.after[e.id] ?? 0);
    d.remaining = { ...d.remaining, [e.id]: remaining };
    d.plan = arrange(d.p, { ranks: d.ranks, locked, after: d.after, catchup: true, remaining: d.remaining });
    for (const x of d.plan.placed) if (d.remaining[x.id] !== undefined && x.type !== 'history') x.carried = true;
    const moved = d.plan.placed.find((x) => x.id === e.id);
    commit(d);
    setDialog(null);
    setFeedback(moved ? `اتنقل الباقي ليوم ${dayName(d.p.start, moved.day)}.` : 'الباقي ظاهر في «محتاج مراجعة» عشان الوقت أو الموعد مش سامح.');
  };

  const toggleDemo = () => {
    if (!demo) setDemo(demoState());
    setShowDemo((v) => !v);
    setErrorsStep(null);
    setFeedback('');
    setDialog(null);
  };

  const issues = errorsStep === st.step && (st.editing || !st.plan) ? stepIssues(st.p, st.step) : null;
  const inForm = st.editing || !st.plan;
  const carried = dialog?.kind === 'carry' ? st.plan?.placed.find((x) => x.id === dialog.id) : undefined;
  const saveText = { idle: '', saving: 'بنحفظ جدولك…', saved: 'جدولك اتحفظ على حسابك.', error: 'مقدرناش نحفظ على حسابك دلوقتي، بس جدولك محفوظ على الجهاز ده.' }[save];

  return (
    <div className="sc" ref={rootRef}>
      <div className="sc-top">
        <span className="sc-status" role="status">
          {userId && !showDemo ? saveText : ''}
        </span>
        <button type="button" className="sc-btn sc-sample" onClick={toggleDemo}>
          {showDemo ? 'ارجع لبياناتي' : 'شوف جدول تجريبي'}
        </button>
      </div>

      <IssuesContext.Provider value={issues}>
        {inForm ? (
          <>
            <Steps st={st} edit={edit} />
            <div className="sc-actions">
              {st.step === 0 ? (
                st.plan ? (
                  <Btn kind="quiet light" onClick={backToPlan}>
                    ارجع لجدولي
                  </Btn>
                ) : (
                  <span />
                )
              ) : (
                <Btn kind="quiet light" onClick={prev}>
                  رجوع
                </Btn>
              )}
              <Btn kind="primary" onClick={st.step === STEP_COUNT - 1 ? () => build() : next}>
                {st.step === STEP_COUNT - 1 ? 'اعمل جدولي' : 'كمّل'}
              </Btn>
            </div>
          </>
        ) : (
          <Week
            st={st}
            onDay={(day) => edit((_, s) => void (s.day = day))}
            onEdit={editAnswers}
            onPrint={() => window.print()}
            onReview={() => setDialog({ kind: 'review' })}
            onDone={(id) => edit((_, s) => void (s.done[id] = true))}
            onCarry={openCarry}
            onTryReal={showDemo ? toggleDemo : undefined}
          />
        )}
      </IssuesContext.Provider>

      <p className={`sc-feedback ${issues?.size ? 'error' : ''}`} role="status">
        {issues?.size ? 'كمّل الخانات المحددة بالأحمر.' : feedback}
      </p>
      <p className="sc-foot">
        {userId ? (
          'جدولك بيتحفظ على حسابك، وتقدر تفتحه من أي جهاز.'
        ) : (
          <>
            جدولك بيتحفظ على المتصفح ده. <Link href="/login?next=/schedule">سجّل دخول</Link> عشان يتحفظ على حسابك وتفتحه من أي جهاز.
          </>
        )}
      </p>

      {st.plan && <PrintWeek st={st} />}

      {dialog?.kind === 'review' && st.plan && (
        <Dialog title="مراجعة ترتيب مهامي" onClose={() => setDialog(null)}>
          <ReviewWeek st={st} />
        </Dialog>
      )}
      {dialog?.kind === 'rebuild' && (
        <Dialog title="تحديث الجدول" onClose={() => setDialog(null)}>
          <p>تغيير الإجابات هيعمل أسبوع جديد ويمسح علامات «خلّصتها» من الجدول الحالي.</p>
          <Btn
            kind="primary"
            onClick={() => {
              setDialog(null);
              build(true);
            }}
          >
            اعمل الجدول الجديد
          </Btn>
        </Dialog>
      )}
      {carried && (
        <Dialog title="فاضل قد إيه من المهمة؟" onClose={() => setDialog(null)}>
          <p>{eventName(carried)}</p>
          <div className="sc-row">
            <label className="sc-field">
              <span>الوقت المتبقي بالتقريب</span>
              <input type="number" min={1} max={carried.duration} value={carryValue} onChange={(e) => setCarryValue(e.target.value)} autoFocus />
            </label>
            <span>دقيقة</span>
          </div>
          <p className="sc-hint">هنحاول نحط الباقي في اليوم الاحتياطي أو أقرب يوم مناسب قبل التسليم.</p>
          <Btn kind="primary" onClick={() => applyCarry(carried.id)}>
            وزّع الباقي
          </Btn>
          {carryError && <p className="sc-error">{carryError}</p>}
        </Dialog>
      )}
    </div>
  );
}
