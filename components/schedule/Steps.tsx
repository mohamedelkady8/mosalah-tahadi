'use client';

import { useState } from 'react';
import { alignWeek, ar, classMeetings, compile, homeworkDuration, weekStart, type ClassRow, type OldType, type PlanInput, type SubjectMode, type WorkRow, type WorkType } from '@/lib/schedule/planner';
import { CLASS_KINDS, GRADES, KINDS, MODES, STEP_COUNT, chooseTiming, defaultClass, newId, oldKinds, subjectMenu, type PlannerState } from '@/lib/schedule/state';
import { Btn, Choice, Choices, Clock, Field, Select, dateLabel, dayOptions, durationOptions } from './ui';

export type Edit = (fn: (p: PlanInput, st: PlannerState) => void) => void;

function Card({ step, title, help, children }: { step: number; title: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="sc-card">
      <div className="sc-over">
        خطوة {ar(step + 1)} من {ar(STEP_COUNT)}
      </div>
      <h2>{title}</h2>
      {help && <p className="sc-hint">{help}</p>}
      {children}
    </div>
  );
}

function Entry({ title, action, children, extra }: { title: string; action?: React.ReactNode; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="sc-entry">
      <div className="sc-entry-head">
        <strong>{title}</strong>
        {action}
      </div>
      <div className="sc-row">{children}</div>
      {extra}
    </div>
  );
}

function RemoveBtn({ onClick }: { onClick: () => void }) {
  return (
    <Btn kind="quiet small danger" onClick={onClick}>
      إزالة
    </Btn>
  );
}

function AddBySubject({ label, k, subjects, onAdd }: { label: string; k: string; subjects: string[]; onAdd: (s: string) => void }) {
  if (!subjects.length) return null;
  return (
    <div className="sc-sheet">
      <strong>{label}</strong>
      <Choices k={k}>
        {subjects.map((s) => (
          <Choice key={s} small onClick={() => onAdd(s)}>
            + {s}
          </Choice>
        ))}
      </Choices>
    </div>
  );
}

function Who({ st, edit }: { st: PlannerState; edit: Edit }) {
  return (
    <Card step={0} title="إنت في سنة كام؟" help="اختار مرحلتك عشان نجهّز اختيارات المواد.">
      <Choices k="grade">
        {GRADES.map((g) => (
          <Choice key={g} on={st.p.grade === g} onClick={() => edit((p) => void (p.grade = g))}>
            {g}
          </Choice>
        ))}
      </Choices>
    </Card>
  );
}

function dropSubject(p: PlanInput, s: string) {
  delete p.subjects[s];
  delete p.onlineTiming[s];
  p.classes = p.classes.filter((r) => r.s !== s);
  p.old = p.old.filter((r) => r.s !== s);
  p.work = p.work.filter((r) => r.s !== s);
}

function setMode(p: PlanInput, s: string, m: SubjectMode) {
  p.subjects[s] = m;
  p.classes = p.classes.filter((c) => c.s !== s || m === 'both' || (m === 'center' && c.mode === 'center') || (m === 'record' && c.mode !== 'center'));
  if (!['record', 'both'].includes(m)) delete p.onlineTiming[s];
  if (['center', 'both'].includes(m) && !p.classes.some((c) => c.s === s && c.mode === 'center')) p.classes.push(defaultClass(s, 'center'));
  const kinds = oldKinds(m);
  for (const r of p.old.filter((r) => r.s === s)) if (!Object.hasOwn(kinds, r.type)) r.type = Object.keys(kinds)[0] as OldType;
}

function Subjects({ st, edit }: { st: PlannerState; edit: Edit }) {
  const [custom, setCustom] = useState('');
  const p = st.p;
  const chosen = Object.keys(p.subjects);
  const menu = [...new Set([...subjectMenu(p.grade), ...chosen])];
  const addCustom = () => {
    const s = custom.trim().slice(0, 40);
    if (!s || Object.hasOwn(Object.prototype, s)) return;
    edit((p) => {
      if (!(s in p.subjects)) p.subjects[s] = '';
    });
    setCustom('');
  };
  return (
    <Card step={1} title="إيه موادك وبتاخد كل مادة إزاي؟" help="اختار كل المواد اللي عايز تحطّها في الجدول.">
      <Choices k="subjects">
        {menu.map((s) => (
          <Choice key={s} on={s in p.subjects} onClick={() => edit((p) => (s in p.subjects ? dropSubject(p, s) : void (p.subjects[s] = '')))}>
            {s}
          </Choice>
        ))}
      </Choices>
      <div className="sc-row">
        <label className="sc-field grow">
          <span>مادة تانية</span>
          <input
            maxLength={40}
            value={custom}
            placeholder="اسم المادة"
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustom();
              }
            }}
          />
        </label>
        <Btn onClick={addCustom}>أضف المادة</Btn>
      </div>
      {chosen.map((s) => {
        const mode = p.subjects[s];
        const timing = p.onlineTiming[s];
        return (
          <div className="sc-entry" key={s}>
            <strong>{s}</strong>
            <Choices k={`mode:${s}`}>
              {(Object.entries(MODES) as [SubjectMode, string][]).map(([k, t]) => (
                <Choice key={k} small on={mode === k} onClick={() => edit((p) => setMode(p, s, k))}>
                  {t}
                </Choice>
              ))}
            </Choices>
            {(mode === 'record' || mode === 'both') && (
              <div className="sc-sheet">
                <strong>محاضرة {s} الأونلاين لازم تشوفها في ميعاد معين، ولا تقدر تشوفها في أي وقت؟</strong>
                <Choices k={`timing:${s}`}>
                  <Choice small on={timing === 'live'} onClick={() => edit((p) => chooseTiming(p, s, 'live'))}>
                    لازم في ميعاد معين
                  </Choice>
                  <Choice small on={timing === 'record'} onClick={() => edit((p) => chooseTiming(p, s, 'record'))}>
                    أقدر أشوفها في أي وقت
                  </Choice>
                </Choices>
                {timing === 'mixed' && <small>عندك محاضرات ثابتة ومحاضرات مرنة في المادة دي.</small>}
              </div>
            )}
          </div>
        );
      })}
    </Card>
  );
}

function DailySettings({ st, edit }: { st: PlannerState; edit: Edit }) {
  const p = st.p;
  return (
    <section className="sc-sheet">
      <h3>مواعيد يومك</h3>
      <div className="sc-row">
        <Clock label="هتصحى إمتى؟" k="wakeTime" value={p.wakeTime} onChange={(v) => edit((p) => void (p.wakeTime = v || null))} />
        <Clock label="هتنام إمتى؟" k="bedTime" value={p.bedTime} onChange={(v) => edit((p) => void (p.bedTime = v || null))} />
        <Field label="تحب يوم إجازتك يكون إمتى؟">
          <Select value={p.reserve} options={dayOptions(p)} onChange={(v) => edit((p) => void (p.reserve = Number(v)))} />
        </Field>
      </div>
      <p className="sc-hint">هنسيب لك نص ساعة تفطر أول ما تصحى.</p>
      <p className="sc-note">
        يوم إجازتك للراحة. لو ما خلّصتش مهمة من جدول الأسبوع ده، تقدر تنقل الباقي لليوم ده من «وزّع الباقي». أي حصة أو امتحان ثابت بيفضل في ميعاده.
      </p>
      <div className="sc-row">
        <Field label="الأسبوع اللي هتبدأ فيه (من السبت للجمعة)" k="start">
          <input
            type="date"
            value={p.start}
            onChange={(e) => {
              const value = e.target.value;
              if (value) edit((p) => alignWeek(p, weekStart(value)));
            }}
          />
        </Field>
      </div>
      <small>
        من السبت {dateLabel(p, 0)} للجمعة {dateLabel(p, 6)}.
      </small>
    </section>
  );
}

function Backlog({ st, edit }: { st: PlannerState; edit: Edit }) {
  const p = st.p;
  const setOld = (id: string, fn: (r: PlanInput['old'][number]) => void) =>
    edit((p) => {
      const r = p.old.find((x) => x.id === id);
      if (r) fn(r);
    });
  return (
    <Card step={2} title="إنت مراكم ولا لأ؟" help="احسب بس الجزء اللي لسه عليك. المدة تقدير لكل محاضرة أو مهمة.">
      <Choices k="backlog">
        <Choice small on={p.backlog === true} onClick={() => edit((p) => void (p.backlog = true))}>
          آه
        </Choice>
        <Choice small on={p.backlog === false} onClick={() => edit((p) => void (p.backlog = false))}>
          لأ
        </Choice>
      </Choices>
      {p.backlog === true && (
        <>
          {p.old.map((r) => (
            <Entry key={r.id} title={r.s} action={<RemoveBtn onClick={() => edit((p) => void (p.old = p.old.filter((x) => x.id !== r.id)))} />}>
              <Field label="اللي فاتك">
                <Select value={r.type} options={Object.entries(oldKinds(p.subjects[r.s])) as [OldType, string][]} onChange={(v) => setOld(r.id, (x) => void (x.type = v as OldType))} />
              </Field>
              <Field label="العدد المتبقي" k={`old:${r.id}:count`}>
                <input type="number" min={1} max={35} value={Number.isFinite(r.count) ? r.count : ''} onChange={(e) => setOld(r.id, (x) => void (x.count = e.target.value === '' ? NaN : Number(e.target.value)))} />
              </Field>
              <Field label="المدة المتوقعة">
                <Select value={r.duration} options={durationOptions(r.duration)} onChange={(v) => setOld(r.id, (x) => void (x.duration = Number(v)))} />
              </Field>
              <Field label="اسم الدرس (اختياري)">
                <input type="text" maxLength={80} value={r.name} onChange={(e) => setOld(r.id, (x) => void (x.name = e.target.value))} />
              </Field>
            </Entry>
          ))}
          <AddBySubject
            label="اختار مادة عليها متراكم"
            k="addOld"
            subjects={Object.keys(p.subjects)}
            onAdd={(s) => edit((p) => void p.old.push({ id: newId(), s, type: Object.keys(oldKinds(p.subjects[s]))[0] as OldType, count: 1, duration: 60, name: '' }))}
          />
        </>
      )}
      <DailySettings st={st} edit={edit} />
    </Card>
  );
}

function ClassForm({ r, st, edit }: { r: ClassRow; st: PlannerState; edit: Edit }) {
  const p = st.p;
  const set = (fn: (c: ClassRow) => void) =>
    edit((p) => {
      const c = p.classes.find((x) => x.id === r.id);
      if (c) fn(c);
    });
  const title = `${r.s} · ${CLASS_KINDS[r.mode]}`;
  const toggle = (
    <Btn kind="quiet small" onClick={() => set((c) => void (c.skipWeek = !c.skipWeek))}>
      {r.skipWeek ? 'رجّع الدرس' : 'مفيش حصة الأسبوع ده'}
    </Btn>
  );
  if (r.skipWeek)
    return (
      <Entry title={title} action={toggle}>
        <small>الدرس متوقّف الأسبوع ده.</small>
      </Entry>
    );
  const dayPicker = (meetingId: string, value: number | null | undefined, onChange: (day: number | null) => void) => {
    const used = new Set(classMeetings(r).filter((m) => m.id !== meetingId).map((m) => m.day));
    return <Select value={value ?? ''} options={[['', 'اختار اليوم'], ...dayOptions(p).filter(([d]) => !used.has(d))]} onChange={(v) => onChange(v === '' ? null : Number(v))} />;
  };
  const repeats =
    r.mode === 'record' ? null : (
      <>
        {(r.moreDays ?? []).map((m, i) => (
          <div className="sc-row sc-sheet" key={m.id}>
            <Field label={`يوم الحصة ${ar(i + 2)}`} k={`classes:${m.id}:day`}>
              {dayPicker(m.id, m.day, (day) => set((c) => void (c.moreDays!.find((x) => x.id === m.id)!.day = day)))}
            </Field>
            <Field label="ميعاد الحصة">
              <Select
                value={m.time == null ? 'same' : 'different'}
                options={[
                  ['same', 'نفس ساعة الحصة الأولى'],
                  ['different', 'ساعة مختلفة'],
                ]}
                onChange={(v) => set((c) => void (c.moreDays!.find((x) => x.id === m.id)!.time = v === 'same' ? null : c.time || ''))}
              />
            </Field>
            {m.time != null && <Clock label="ميعاد البداية" k={`classes:${m.id}:time`} value={m.time} onChange={(v) => set((c) => void (c.moreDays!.find((x) => x.id === m.id)!.time = v))} />}
            <Btn kind="small quiet" onClick={() => set((c) => void (c.moreDays = (c.moreDays ?? []).filter((x) => x.id !== m.id)))}>
              شيل اليوم ده
            </Btn>
          </div>
        ))}
        {(r.moreDays ?? []).length < 6 && (
          <div className="sc-choices">
            <Btn kind="small" onClick={() => set((c) => void (c.moreDays ??= []).push({ id: newId(), day: null, time: null }))}>
              + أضف يوم تاني لنفس الدرس
            </Btn>
          </div>
        )}
      </>
    );
  return (
    <Entry title={title} action={toggle} extra={repeats}>
      {r.mode === 'record' ? (
        <Field label="عدد المحاضرات في الأسبوع">
          <Select value={r.weeklyCount ?? 1} options={Array.from({ length: 7 }, (_, i): [number, string] => [i + 1, ar(i + 1)])} onChange={(v) => set((c) => void (c.weeklyCount = Number(v)))} />
        </Field>
      ) : (
        <>
          <Field label="اليوم" k={`classes:${r.id}:day`}>
            {dayPicker(r.id, r.day, (day) => set((c) => void (c.day = day)))}
          </Field>
          <Clock label="ميعاد البداية" k={`classes:${r.id}:time`} value={r.time} onChange={(v) => set((c) => void (c.time = v))} />
        </>
      )}
      <Field label="مدة كل حصة">
        <Select value={r.duration} options={durationOptions(r.duration)} onChange={(v) => set((c) => void (c.duration = Number(v)))} />
      </Field>
      <Field label="بتحل واجب الحصة في قد إيه؟">
        <Select value={homeworkDuration(r)} options={durationOptions(homeworkDuration(r), true)} onChange={(v) => set((c) => void (c.homeworkDuration = Number(v)))} />
      </Field>
      {r.mode === 'center' && (
        <Field label="مواصلات لكل اتجاه">
          <Select value={r.travel ?? 0} options={[0, 15, 30, 45, 60, 90].map((x): [number, string] => [x, `${ar(x)} دقيقة`])} onChange={(v) => set((c) => void (c.travel = Number(v)))} />
        </Field>
      )}
    </Entry>
  );
}

function Classes({ st, edit }: { st: PlannerState; edit: Edit }) {
  const list = st.p.classes;
  return (
    <Card
      step={3}
      title="دروسك الأسبوع ده"
      help={list.length ? 'هنضيف واجب لكل حصة تلقائيًا. الأونلاين ليه يوم للشرح ويوم تاني للحل، وواجب السنتر هتخلّصه قبل يوم الحصة اللي بعدها.' : undefined}
    >
      {list.length ? list.map((r) => <ClassForm key={r.id} r={r} st={st} edit={edit} />) : <p className="sc-hint">إنت اخترت مذاكرة ذاتية لموادك. كمّل عشان تضيف مهام الأسبوع.</p>}
    </Card>
  );
}

function Work({ st, edit }: { st: PlannerState; edit: Edit }) {
  const p = st.p;
  const homework = compile(p).tasks.filter((t) => t.lessonId);
  const set = (id: string, fn: (r: WorkRow) => void) =>
    edit((p) => {
      const r = p.work.find((x) => x.id === id);
      if (r) fn(r);
    });
  return (
    <Card step={4} title="إيه المطلوب منك الأسبوع ده؟" help="أضف أي مذاكرة أو مراجعة أو امتحان عندك.">
      {homework.length > 0 && (
        <div className="sc-sheet">
          <strong>واجبات الحصص اللي هتدخل جدولك تلقائيًا</strong>
          <ul>
            {homework.map((t) => (
              <li key={t.id}>
                {t.lessonLabel} · {ar(t.duration)} دقيقة
              </li>
            ))}
          </ul>
          <small>لو واجب معيّن هياخد وقت مختلف أو له ميعاد تسليم، أضف واجب واختار الحصة بتاعته.</small>
        </div>
      )}
      {p.work.map((r) => {
        const linked = r.type === 'homework' ? homework.find((t) => t.lessonId === r.lessonId && t.s === r.s) : undefined;
        const lessons = homework.filter((t) => t.s === r.s && !p.work.some((w) => w.type === 'homework' && w.lessonId === t.lessonId && w.id !== r.id));
        const durations: [number | 'class', string][] = durationOptions(r.duration, r.type === 'homework');
        if (linked) durations.unshift(['class', `زي باقي واجبات المادة (${ar(linked.homeworkDuration ?? 60)} دقيقة)`]);
        return (
          <Entry key={r.id} title={r.s} action={<RemoveBtn onClick={() => edit((p) => void (p.work = p.work.filter((x) => x.id !== r.id)))} />}>
            <Field label="نوع المهمة">
              <Select
                value={r.type}
                options={Object.entries(KINDS) as [WorkType, string][]}
                onChange={(v) =>
                  set(r.id, (x) => {
                    x.type = v as WorkType;
                    if (x.type === 'exam' && x.dueDay === null) x.dueDay = 5;
                  })
                }
              />
            </Field>
            <Field label="اسم الدرس أو المطلوب (اختياري)">
              <input type="text" maxLength={80} value={r.name} onChange={(e) => set(r.id, (x) => void (x.name = e.target.value))} />
            </Field>
            <Field label="المدة المتوقعة">
              <Select
                value={linked && r.useLessonDuration ? 'class' : r.duration}
                options={durations}
                onChange={(v) =>
                  set(r.id, (x) => {
                    x.useLessonDuration = v === 'class';
                    if (v !== 'class') x.duration = Number(v);
                  })
                }
              />
            </Field>
            <Field label={r.type === 'exam' ? 'يوم الامتحان' : 'آخر ميعاد'}>
              <Select
                value={r.dueDay ?? ''}
                options={[...(r.type === 'exam' ? [] : [['', 'مرن'] as ['', string]]), ...dayOptions(p)]}
                onChange={(v) => set(r.id, (x) => void (x.dueDay = v === '' ? null : Number(v)))}
              />
            </Field>
            {r.dueDay !== null && <Clock label="الساعة" k={`work:${r.id}:dueTime`} value={r.dueTime} onChange={(v) => set(r.id, (x) => void (x.dueTime = v))} />}
            {r.type === 'homework' && lessons.length > 0 && (
              <Field label="الواجب تابع لأنهي حصة؟">
                <Select
                  value={r.lessonId ?? ''}
                  options={[['', 'واجب إضافي مستقل'], ...lessons.map((t): [string, string] => [t.lessonId!, t.lessonLabel!])]}
                  onChange={(v) => set(r.id, (x) => void (x.lessonId = v || undefined))}
                />
              </Field>
            )}
            {r.type === 'exam' && (
              <Field label="مدة حضور الامتحان">
                <Select value={r.examLength} options={[30, 60, 90, 120, 180].map((x): [number, string] => [x, `${ar(x)} دقيقة`])} onChange={(v) => set(r.id, (x) => void (x.examLength = Number(v)))} />
              </Field>
            )}
          </Entry>
        );
      })}
      <AddBySubject
        label="أضف مهمة لمادة"
        k="addWork"
        subjects={Object.keys(p.subjects)}
        onAdd={(s) => edit((p) => void p.work.push({ id: newId(), s, type: 'study', name: '', duration: 60, useLessonDuration: true, dueDay: null, dueTime: '18:00', examLength: 60 }))}
      />
      <p className="sc-hint">{p.work.length ? 'تقدر تستخدم «راجع ترتيب مهامي» من الجدول.' : 'لو كده أسبوعك كامل، دوس «اعمل جدولي».'}</p>
    </Card>
  );
}

export function Steps({ st, edit }: { st: PlannerState; edit: Edit }) {
  const steps = [Who, Subjects, Backlog, Classes, Work];
  const Step = steps[st.step];
  return (
    <>
      <div className="sc-progress" aria-hidden="true">
        {steps.map((_, i) => (
          <i key={i} className={i <= st.step ? 'on' : ''} />
        ))}
      </div>
      <Step st={st} edit={edit} />
    </>
  );
}
