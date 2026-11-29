'use client';

import { useId } from 'react';
import { CheckIcon, PlusIcon, XIcon } from '@/components/ui/icons';
import { num } from '@/lib/format';
import { DOOR_NAME, ESCAPE_SPOTS, HINT_SEC, MAX_LOCKS, newEscapeLock, PENALTY_SEC, type EscapeContent, type EscapeLock } from '@/lib/games/defs/escape';
import type { EditorProps } from '../types';
import { ItemList } from './parts';

const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const toDigits = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '').slice(0, 6);

export default function EscapeEditor({ value, onChange }: EditorProps<EscapeContent>) {
  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>
        الطالب بيلاقي نفسه في أوضة مقفولة. كل مكان في الأوضة عليه قفل بسؤال، ولما يفتح الأقفال كلها يجمع مفتاح الباب ويجاوب سؤال الباب عشان يهرب. كل غلطة
        بتخصم {num(PENALTY_SEC)} ثانية من الوقت الكلي، وكل تلميح بـ{num(HINT_SEC)} ثانية. الوقت الكلي بتختاره من الإعدادات.
      </p>
      <div className="row">
        <label className="field-label" htmlFor="esc-hints" style={{ margin: 0 }}>
          عدد التلميحات المسموحة
        </label>
        <select id="esc-hints" className="select input-sm" style={{ width: 'auto' }} value={value.hints} onChange={(e) => onChange({ ...value, hints: Number(e.target.value) })}>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n ? num(n) : 'من غير تلميحات'}
            </option>
          ))}
        </select>
      </div>
      <ItemList
        items={value.locks}
        onChange={(locks) => onChange({ ...value, locks })}
        make={() => newEscapeLock()}
        noun="القفل"
        addLabel="ضيف قفل"
        max={MAX_LOCKS}
        render={(l, update, i) => <LockEditor lock={l} update={update} place={ESCAPE_SPOTS[i]?.name ?? ''} />}
      />
      <div className="ad-item">
        <div className="ad-item-head">
          <span className="ad-item-n">قفل الباب (السؤال الأخير)</span>
        </div>
        <LockEditor lock={value.door} update={(patch) => onChange({ ...value, door: { ...value.door, ...patch } })} place={DOOR_NAME} />
      </div>
    </div>
  );
}

function LockEditor({ lock: l, update, place }: { lock: EscapeLock; update: (patch: Partial<EscapeLock>) => void; place: string }) {
  const domId = useId();

  function setMode(mode: EscapeLock['mode']) {
    if (mode === l.mode) return;
    update(mode === 'choice' && l.options.length < 2 ? { mode, options: ['', '', '', ''], correct: 0 } : { mode });
  }

  function removeOption(oi: number) {
    update({ options: l.options.filter((_, k) => k !== oi), correct: l.correct === oi ? 0 : l.correct > oi ? l.correct - 1 : l.correct });
  }

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8 }}>
        <span className="badge">مكانه في الأوضة: {place}</span>
        <span className="spacer" />
        <div className="tabs" role="group" aria-label="نوع القفل">
          <button type="button" className={l.mode === 'choice' ? 'on' : ''} onClick={() => setMode('choice')}>
            اختيارات
          </button>
          <button type="button" className={l.mode === 'code' ? 'on' : ''} onClick={() => setMode('code')}>
            رقم سري
          </button>
        </div>
      </div>
      <div className="ad-two">
        <input className="input input-sm" placeholder="نوع السؤال، مثلًا: إعراب" maxLength={30} value={l.topic} onChange={(e) => update({ topic: e.target.value })} aria-label="نوع السؤال" />
        <input className="input input-sm" placeholder="المطلوب، مثلًا: أعرب الكلمة اللي تحتها خط" maxLength={200} value={l.prompt} onChange={(e) => update({ prompt: e.target.value })} aria-label="المطلوب" />
      </div>
      <div className="field">
        <textarea
          id={`${domId}-passage`}
          className="textarea"
          rows={2}
          style={{ minHeight: 70 }}
          placeholder="الجملة: نجحَ الطالبُ [المجتهدُ]"
          maxLength={400}
          value={l.passage}
          onChange={(e) => update({ passage: e.target.value })}
          aria-label="الجملة"
        />
        <span className="hint">الكلمة اللي بين [ ] هيتحط تحتها خط، واللي بين « » هتتلوّن. لو الجملة قصيرة في قفل اللوحة، هتظهر مكتوبة على اللوحة.</span>
      </div>

      {l.mode === 'choice' ? (
        <div className="ad-options">
          {l.options.map((opt, oi) => (
            <div key={oi} className={`ad-option${l.correct === oi ? ' on' : ''}`}>
              <label className="ad-correct" title="دي الإجابة الصح">
                <input type="radio" name={`${domId}-correct`} checked={l.correct === oi} onChange={() => update({ correct: oi })} />
                <CheckIcon size={16} />
                <span className="visually-hidden">الإجابة الصح</span>
              </label>
              <input
                className="input input-sm"
                value={opt}
                maxLength={120}
                placeholder={`الاختيار ${LETTERS[oi]}`}
                onChange={(e) => update({ options: l.options.map((o, k) => (k === oi ? e.target.value : o)) })}
              />
              <button type="button" className="icon-btn danger" disabled={l.options.length <= 2} aria-label="امسح الاختيار" onClick={() => removeOption(oi)}>
                <XIcon size={16} />
              </button>
            </div>
          ))}
          {l.options.length < 6 && (
            <button type="button" className="btn btn-ghost btn-sm ad-add-inline" onClick={() => update({ options: [...l.options, ''] })}>
              <PlusIcon size={16} /> ضيف اختيار
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="row">
            <label className="field-label" htmlFor={`${domId}-code`} style={{ margin: 0 }}>
              الرقم اللي يفتح القفل
            </label>
            <input
              id={`${domId}-code`}
              className="input input-sm ltr"
              dir="ltr"
              inputMode="numeric"
              style={{ width: 140, letterSpacing: 6, textAlign: 'center' }}
              placeholder="331"
              value={l.code}
              onChange={(e) => update({ code: toDigits(e.target.value) })}
            />
          </div>
          <textarea
            className="textarea"
            rows={3}
            placeholder={'كل رقم معناه إيه، كل واحد في سطر:\nالرقم الأول: عدد حروف الجر\nالرقم التاني: عدد الأسماء المجرورة'}
            value={l.clues.join('\n')}
            onChange={(e) => update({ clues: e.target.value.split('\n').slice(0, 6) })}
            aria-label="وصف الأرقام"
          />
        </>
      )}

      <div className="ad-two">
        <div className="field">
          <label className="field-label" htmlFor={`${domId}-hint`}>
            التلميح <span className="muted">(اختياري)</span>
          </label>
          <textarea id={`${domId}-hint`} className="textarea" rows={2} maxLength={300} placeholder="جملة تساعد الطالب من غير ما تقول الإجابة" value={l.hint} onChange={(e) => update({ hint: e.target.value })} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${domId}-why`}>
            الشرح بعد ما القفل يتفتح <span className="muted">(اختياري)</span>
          </label>
          <textarea id={`${domId}-why`} className="textarea" rows={2} maxLength={600} placeholder="ليه دي الإجابة الصح" value={l.explanation} onChange={(e) => update({ explanation: e.target.value })} />
        </div>
      </div>
    </div>
  );
}
