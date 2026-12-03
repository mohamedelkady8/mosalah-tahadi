'use client';

import { DAY, ar, dayName, minutes, type MissingTask, type PlacedEvent } from '@/lib/schedule/planner';
import type { PlannerState } from '@/lib/schedule/state';
import { Btn, dateLabel, dayOptions, period, stamp } from './ui';

type AnyEvent = PlacedEvent | MissingTask;

const WEEK = 7 * DAY;

function allowedReasons(e: AnyEvent): string[] {
  const options: string[] = [];
  if (e.nextDayOnly) options.push('حل الواجب في يوم بعد الشرح');
  if (e.nextLessonDay != null) options.push('حل الواجب قبل حصة السنتر الجاية');
  if (e.type === 'old') options.push('القديم قبل الجديد');
  if (e.type === 'extra') options.push('تدريب إضافي مرن');
  if ((e.due ?? WEEK) < WEEK) options.push('ليه ميعاد محدد في جدولك');
  if (e.deps?.length) options.push('بعد ما تخلّص المهمة اللي قبله');
  if (e.type === 'record') options.push('المحاضرة المسجّلة ليها ميعاد مرن');
  options.push('من مهام الأسبوع');
  return options;
}

export function reason(e: AnyEvent, st: PlannerState): string {
  const start = st.p.start;
  if (e.type === 'fixed') return 'ميعاد ثابت';
  if (e.type === 'history') return 'جزء خلّصته قبل إعادة التوزيع';
  const due = e.due ?? WEEK;
  if (e.lessonId) {
    const next = e.nextLessonDay ?? 0;
    const rule = e.nextDayOnly ? 'بعد يوم الشرح' : `قبل سنتر ${dayName(start, next)}${next >= 7 ? ' الجاي' : ''}`;
    return due < WEEK && due !== next * DAY ? `${rule} · التسليم ${dayName(start, Math.floor(due / DAY))} ${stamp(due)}` : rule;
  }
  if (due < WEEK) return `له ميعاد ${dayName(start, Math.floor(due / DAY))} ${stamp(due)}`;
  return allowedReasons(e)[0];
}

const taskHeading = (e: AnyEvent) => (e.carried ? 'كمّل الباقي من ' : '') + e.name;
export const eventName = (e: AnyEvent) => taskHeading(e) + (e.sequence ? ` (${e.sequence})` : '');

export function alertsOf(st: PlannerState): string[] {
  const plan = st.plan!;
  return [...plan.issues, ...plan.missing.map((t) => `${eventName(t)} — ${t.why}`)];
}

export function MorningRoutine({ st }: { st: PlannerState }) {
  const r = st.plan?.routine;
  if (!r) return null;
  return (
    <div className="sc-morning">
      <strong>اصحى {stamp(minutes(r.wake))} وافطر الأول.</strong> وقت الفطار لحد {stamp(minutes(r.breakfastEnd))}، وميعاد نومك {stamp(minutes(r.bed))}.
    </div>
  );
}

export function DayList({ st, d, forPrint, onDone, onCarry }: { st: PlannerState; d: number; forPrint?: boolean; onDone?: (id: string) => void; onCarry?: (e: PlacedEvent) => void }) {
  const list = st.plan!.placed.filter((e) => e.day === d);
  const reserved = d === st.p.reserve;
  if (!list.length)
    return (
      <p className="sc-note">
        {reserved ? 'النهارده إجازتك. لو فضل جزء من مهمة في جدول الأسبوع ده، تقدر تنقله هنا من زر «وزّع الباقي» في يوم المهمة.' : 'يوم خفيف. مفيش مهمة متوزّعة هنا.'}
      </p>
    );
  let reserveNote: React.ReactNode = null;
  if (reserved) {
    const stillOwed = list.some((e) => e.carried && e.type !== 'history' && !st.done[e.id]);
    const savedWork = list.some((e) => !e.carried && !['fixed', 'history'].includes(e.type) && !st.done[e.id]);
    const fixed = list.some((e) => e.type === 'fixed');
    const message = savedWork
      ? 'اليوم ده فيه مهام من جدولك المحفوظ. لما تعمل جدول جديد، هنسيبه إجازة للتعويض.'
      : stillOwed
        ? 'النهارده يوم التعويض. خلّص بس اللي فاضل من مهام الأسبوع، وباقي اليوم إجازتك.'
        : 'النهارده إجازتك. مفيش حاجة محتاج تعوّضها من جدول الأسبوع.';
    reserveNote = (
      <p className="sc-note">
        {message}
        {fixed ? ' عندك ميعاد ثابت النهارده، هتلاقيه تحت.' : ''}
      </p>
    );
  }
  return (
    <>
      {reserveNote}
      <ul className="sc-list">
        {list.map((e, i) => {
          const fixed = e.type === 'fixed';
          const finished = Boolean(st.done[e.id]) || e.type === 'history';
          const when = fixed ? `${stamp(e.start)} – ${stamp(e.end)}` : period(e.start);
          const prev = list[i - 1];
          const rest = prev ? e.start - prev.end - (e.travel ?? 0) - (prev.travel ?? 0) : 0;
          return (
            <li key={e.id} className="sc-li">
              {rest > 0 && <div className="sc-rest">{rest >= 60 ? 'راحة طويلة ووقت للأكل أو لنفسك' : 'خد راحة قبل المهمة الجاية'}</div>}
              <div className={`sc-event ${finished ? 'done' : ''} ${fixed ? 'fixed' : ''}`}>
                <div>
                  <span className="sc-badge">{when}</span>
                  <strong>{taskHeading(e)}</strong>
                  {e.sequence && <span className="sc-seq">{e.sequence}</span>}
                  <small>
                    {reason(e, st)} · {ar(e.duration)} دقيقة{fixed ? '' : ' تقريبًا'}
                    {e.travel ? ` · مواصلات ${ar(e.travel)} دقيقة لكل اتجاه` : ''}
                  </small>
                </div>
                {!forPrint && !fixed && !finished && onDone && onCarry && (
                  <div className="sc-actions tight">
                    <Btn kind="small" onClick={() => onDone(e.id)}>
                      خلّصتها
                    </Btn>
                    <Btn kind="small" onClick={() => onCarry(e)}>
                      وزّع الباقي
                    </Btn>
                  </div>
                )}
                {finished && <span className="sc-badge ok">✓ خلصت</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function Week({
  st,
  onDay,
  onEdit,
  onPrint,
  onReview,
  onDone,
  onCarry,
  onTryReal,
}: {
  st: PlannerState;
  onDay: (d: number) => void;
  onEdit: (step: number) => void;
  onPrint: () => void;
  onReview: () => void;
  onDone: (id: string) => void;
  onCarry: (e: PlacedEvent) => void;
  onTryReal?: () => void;
}) {
  const p = st.p;
  const plan = st.plan!;
  const d = st.day;
  const today = plan.placed.filter((e) => e.day === d);
  const load = today.reduce((v, e) => v + e.duration, 0);
  const count = new Set(today.map((e) => e.s)).size;
  const alerts = alertsOf(st);
  const upcoming = today.find((e) => !['history', 'fixed'].includes(e.type) && !st.done[e.id]);
  return (
    <>
      <div className="sc-card sc-panel">
        <div className="sc-entry-head">
          <div>
            <div className="sc-over">{st.example ? 'مثال تجريبي' : 'جدولي'} · قواعد التيم</div>
            <h2>
              {dayName(p.start, 0)} {dateLabel(p, 0)} – {dayName(p.start, 6)} {dateLabel(p, 6)}
            </h2>
          </div>
          <div className="sc-choices">
            <Btn kind="small" onClick={() => onEdit(0)}>
              تعديل الإجابات
            </Btn>
            <Btn kind="small" onClick={onPrint}>
              طباعة الأسبوع / PDF
            </Btn>
          </div>
        </div>
        <nav className="sc-days" aria-label="أيام الأسبوع">
          {dayOptions(p).map(([i, t]) => (
            <button type="button" key={i} aria-pressed={d === i} className={`sc-btn ${d === i ? 'sel' : ''}`} onClick={() => onDay(i)}>
              {t}
              <small>{i === p.reserve ? 'احتياطي' : dateLabel(p, i)}</small>
            </button>
          ))}
        </nav>
        {!plan.routine && (
          <div className="sc-sheet">
            أضف مواعيد الصحيان والنوم والفطار لجدولك.{' '}
            <Btn kind="small" onClick={() => onEdit(2)}>
              حدّد مواعيد يومي
            </Btn>
          </div>
        )}
        {alerts.length > 0 && (
          <div className="sc-notice">
            <strong>محتاج مراجعة</strong>
            <ul>
              {alerts.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="sc-entry-head">
          <h3>
            {dayName(p.start, d)} · {dateLabel(p, d)}
          </h3>
          <small>
            {ar(count)} مواد · {ar(Math.floor(load / 60))} س و{ar(load % 60)} د
          </small>
        </div>
        <MorningRoutine st={st} />
        {upcoming && (
          <p className="sc-note">
            <b>أول مهمة دراسية عندك هي {eventName(upcoming)}.</b> {reason(upcoming, st)}.
          </p>
        )}
        <DayList st={st} d={d} onDone={onDone} onCarry={onCarry} />
        <div className="sc-actions end">
          <Btn kind="small" onClick={onReview}>
            راجع ترتيب مهامي
          </Btn>
          {onTryReal && (
            <Btn kind="primary small" onClick={onTryReal}>
              جرّب ببياناتك
            </Btn>
          )}
        </div>
      </div>
      <div className="sc-sheet sc-word">
        <strong>كلمة من التيم</strong>
        <div>خد الوقت اللي تحتاجه عشان تخلّص مهمتك بفهم. ابدأ بأول حاجة في يومك وعلّم على اللي خلّصته. ولو يومك اتغيّر، وزّع الباقي وارجع لخطتك تاني يوم.</div>
      </div>
    </>
  );
}

export function ReviewWeek({ st }: { st: PlannerState }) {
  const plan = st.plan!;
  const alerts = alertsOf(st);
  return (
    <>
      <p>ترتيب الأسبوع ده محسوب بقواعد التيم. اختار يوم عشان تشوف هتبدأ بإيه وليه.</p>
      {dayOptions(st.p).map(([d, label]) => {
        const events = plan.placed.filter((e) => e.day === d);
        return (
          <details className="sc-review-day" key={d} open={d === st.day}>
            <summary>
              {label} · {dateLabel(st.p, d)}
            </summary>
            <MorningRoutine st={st} />
            {events.length ? (
              <ol>
                {events.map((e) => (
                  <li key={e.id}>
                    <strong>{eventName(e)}</strong>
                    <small>
                      {e.type === 'fixed' ? stamp(e.start) : period(e.start)} · {reason(e, st)}
                      {e.type === 'history' || st.done[e.id] ? ' · خلصت' : ''}
                    </small>
                  </li>
                ))}
              </ol>
            ) : (
              <p>{d === st.p.reserve ? 'إجازتك الاحتياطي.' : 'مفيش مهام في الجدول لليوم ده.'}</p>
            )}
          </details>
        );
      })}
      {alerts.length > 0 && (
        <div className="sc-notice">
          <strong>مهام ومواعيد محتاجة مراجعة</strong>
          <ul>
            {alerts.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** The whole week on paper; only visible when printing. */
export function PrintWeek({ st }: { st: PlannerState }) {
  const p = st.p;
  const alerts = [...st.plan!.issues, ...st.plan!.missing.map((t) => eventName(t))];
  return (
    <div className="sc-print" aria-hidden="true">
      <h1>
        ظبّط جدولك · {dateLabel(p, 0)} – {dateLabel(p, 6)}
      </h1>
      {dayOptions(p).map(([i, name]) => (
        <section className="sc-printday" key={i}>
          <h3>
            {name} · {dateLabel(p, i)} {p.reserve === i ? '· احتياطي' : ''}
          </h3>
          <MorningRoutine st={st} />
          <DayList st={st} d={i} forPrint />
        </section>
      ))}
      <p>محتاج مراجعة: {alerts.join('، ') || 'مفيش'}</p>
    </div>
  );
}
