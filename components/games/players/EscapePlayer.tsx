'use client';

import { useEffect, useRef, useState } from 'react';
import { BulbIcon, CheckIcon, ChevronEnd, KeyIcon, LockIcon, XIcon } from '@/components/ui/icons';
import { countLabel, num } from '@/lib/format';
import {
  DOOR_NAME,
  ESCAPE_SPOTS,
  HINT_SEC,
  isRight,
  MAX_TRIES,
  PENALTY_SEC,
  plainText,
  type EscapeAnswers,
  type EscapeContent,
  type EscapeLock,
  type EscapeTry,
} from '@/lib/games/defs/escape';
import { shuffle } from '@/lib/games/random';
import { Feedback, OPTION_LETTERS, optionKey, RichText } from '../parts';
import type { PlayerProps } from '../types';

type Spot = { lock: EscapeLock; key: string; name: string; door: boolean };

const PIECES = { one: 'قطعة واحدة', two: 'قطعتين', few: 'قطع', many: 'قطعة' };
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export default function EscapePlayer({ content, settings, timeUp, onFinish, onProgress, onPenalty }: PlayerProps<EscapeContent, EscapeAnswers>) {
  const [spots] = useState<Spot[]>(() => [
    ...content.locks.map((lock, i) => ({ lock, key: ESCAPE_SPOTS[i].key, name: ESCAPE_SPOTS[i].name, door: false })),
    { lock: content.door, key: 'door', name: DOOR_NAME, door: true },
  ]);
  const [orders] = useState(() =>
    Object.fromEntries(spots.map(({ lock }) => [lock.id, settings.shuffle ? shuffle(lock.options.map((_, i) => i)) : lock.options.map((_, i) => i)])),
  );
  const [tries, setTries] = useState<Record<string, EscapeTry[]>>({});
  const [hinted, setHinted] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [note, setNote] = useState<{ text: string; n: number } | null>(null);
  const [tip, setTip] = useState('');
  const done = useRef(false);
  const state = useRef({ tries, hinted });
  state.current = { tries, hinted };

  const timed = settings.timeLimitSec > 0;
  const solved = (l: EscapeLock) => (tries[l.id] ?? []).some((t) => isRight(l, t));
  const keysNeeded = content.locks.length;
  const keys = content.locks.filter(solved).length;
  const hintsLeft = Math.max(0, content.hints - Object.values(hinted).filter(Boolean).length);
  const current = spots.find((s) => s.lock.id === open) ?? null;

  function finish() {
    if (done.current) return;
    done.current = true;
    const { tries: t, hinted: h } = state.current;
    onFinish({ locks: spots.map(({ lock }) => ({ id: lock.id, tries: t[lock.id] ?? [], hint: Boolean(h[lock.id]) })) });
  }

  useEffect(() => {
    if (timeUp) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp]);

  function flash(text: string) {
    setTip(text);
    window.setTimeout(() => setTip((t) => (t === text ? '' : t)), 2400);
  }

  function enter(s: Spot) {
    if (done.current) return;
    if (s.door && keys < keysNeeded && !solved(s.lock)) {
      flash(`الباب محتاج المفتاح كامل. فاضلك ${countLabel(keysNeeded - keys, PIECES)}.`);
      return;
    }
    setOpen(s.lock.id);
    setCode('');
    setNote(null);
  }

  function leave() {
    setOpen(null);
    setNote(null);
  }

  function attempt(l: EscapeLock, t: EscapeTry) {
    if (done.current || solved(l)) return;
    const right = isRight(l, t);
    const list = tries[l.id] ?? [];
    if (right || list.length < MAX_TRIES - 1) setTries({ ...tries, [l.id]: [...list, t] });
    if (right) {
      setNote(null);
      const opened = spots.filter((s) => (s.lock.id === l.id ? true : solved(s.lock))).length;
      onProgress?.(opened, spots.length);
      return;
    }
    if (timed) onPenalty?.(PENALTY_SEC);
    setNote((n) => ({
      n: (n?.n ?? 0) + 1,
      text: l.mode === 'code' ? (timed ? `القفل ما اتفتحش! اتخصم ${num(PENALTY_SEC)} ثانية. عدّ تاني.` : 'القفل ما اتفتحش! عدّ تاني.') : timed ? `غلط! اتخصم ${num(PENALTY_SEC)} ثانية. جرّب تاني.` : 'غلط! جرّب تاني.',
    }));
  }

  function takeHint(l: EscapeLock) {
    if (hinted[l.id] || hintsLeft <= 0 || solved(l)) return;
    setHinted({ ...hinted, [l.id]: true });
    if (timed) onPenalty?.(HINT_SEC);
  }

  function press(k: string) {
    if (!current || current.lock.mode !== 'code' || solved(current.lock)) return;
    const len = current.lock.code.length;
    if (k === 'del') setCode((c) => c.slice(0, -1));
    else if (k === 'ok') {
      if (code.length < len) {
        setNote((n) => ({ n: (n?.n ?? 0) + 1, text: `الرقم ${countLabel(len, { one: 'رقم واحد', two: 'رقمين', few: 'أرقام', many: 'رقم' })}. كمّله الأول.` }));
        return;
      }
      attempt(current.lock, code);
      setCode('');
    } else if (code.length < len) setCode((c) => c + k);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!current) return;
      if (e.key === 'Escape') {
        leave();
        return;
      }
      if (solved(current.lock)) return;
      if (current.lock.mode === 'code') {
        const t = e.target as HTMLElement | null;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
        const d = ARABIC_DIGITS.indexOf(e.key);
        const digit = d >= 0 ? String(d) : /^[0-9]$/.test(e.key) ? e.key : '';
        const key = digit || (e.key === 'Backspace' ? 'del' : e.key === 'Enter' ? 'ok' : '');
        if (!key) return;
        // Otherwise Enter also clicks the "continue" button that appears once the lock opens.
        e.preventDefault();
        press(key);
        return;
      }
      const n = optionKey(e);
      const order = orders[current.lock.id];
      const wrong = tries[current.lock.id] ?? [];
      if (n && n <= order.length && !wrong.includes(order[n - 1])) attempt(current.lock, order[n - 1]);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="gm-board gm-esc">
      <div className="gm-esc-hud">
        <span className="gm-chip" aria-label={`قطع المفتاح: ${num(keys)} من ${num(keysNeeded)}`}>
          <KeyIcon size={16} />
          <span className="gm-esc-keys" aria-hidden="true">
            {Array.from({ length: keysNeeded }, (_, i) => (
              <i key={i} className={i < keys ? 'on' : ''} />
            ))}
          </span>
        </span>
        {content.hints > 0 && (
          <span className="gm-chip">
            <BulbIcon size={16} /> {hintsLeft ? countLabel(hintsLeft, { one: 'تلميح واحد', two: 'تلميحين', few: 'تلميحات', many: 'تلميح' }) : 'التلميحات خلصت'}
          </span>
        )}
      </div>

      {!current && (
        <>
          <div className="gm-esc-room" role="group" aria-label="الأوضة">
            <div className="gm-esc-lamp" aria-hidden="true" />
            {spots.map((s) => {
              const ok = solved(s.lock);
              const sign = s.key === 'painting' ? plainText(s.lock.passage) : '';
              const status = ok
                ? 'اتفتح'
                : s.door
                  ? keys < keysNeeded
                    ? `محتاج ${countLabel(keysNeeded - keys, PIECES)}`
                    : 'جاهز'
                  : 'مقفول';
              return (
                <button
                  key={s.lock.id}
                  type="button"
                  className={`gm-esc-obj gm-esc-${s.key}${ok ? ' done' : ''}${s.door && keys < keysNeeded && !ok ? ' shut' : ''}`}
                  onClick={() => enter(s)}
                  aria-label={`${s.name}: ${status}`}
                >
                  {s.key === 'shelf' && (
                    <span className="gm-esc-books" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  {s.key === 'painting' && <span className="gm-esc-sign">{sign && sign.length <= 16 ? sign : '؟'}</span>}
                  <span className="gm-esc-lock" aria-hidden="true">
                    {ok ? <CheckIcon size={15} /> : <LockIcon size={15} />}
                  </span>
                  <span className="gm-esc-tag" aria-hidden="true">
                    {s.name} <em>{status}</em>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="gm-esc-tip" role="status">
            {tip ||
              (keys < keysNeeded
                ? `${keysNeeded === 1 ? 'افتح القفل' : 'افتح كل الأقفال'} عشان تجمع مفتاح الباب.${timed ? ` كل غلطة بتخصم ${num(PENALTY_SEC)} ثانية.` : ''}`
                : 'معاك المفتاح كامل! روح للباب وجاوب السؤال الأخير.')}
          </p>
        </>
      )}

      {current && lockView(current)}
    </div>
  );

  function lockView(spot: Spot) {
    const l = spot.lock;
    const ok = solved(l);
    const wrong = tries[l.id] ?? [];
    const order = orders[l.id];
    const all = keys === keysNeeded;
    return (
      <div key={l.id} className="gm-esc-lockview a-fadeup">
        <div className="gm-esc-head">
          <span className="badge badge-wine">
            {spot.name}
            {l.topic ? ` · ${l.topic}` : ''}
          </span>
          <button type="button" className="icon-btn" onClick={leave} aria-label="ارجع للأوضة">
            <XIcon size={18} />
          </button>
        </div>
        <h2 className="gm-prompt">{l.prompt}</h2>
        {l.passage && (
          <p className="gm-passage gm-esc-passage">
            <RichText text={l.passage} />
          </p>
        )}

        {l.mode === 'code' ? (
          <>
            {l.clues.some(Boolean) && (
              <ol className="gm-esc-clues">
                {l.clues.filter(Boolean).map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ol>
            )}
            <div className={`gm-esc-code${ok ? ' ok' : ''}`} aria-label={`الرقم اللي كتبته: ${code || 'لسه'}`}>
              {Array.from({ length: l.code.length }, (_, i) => (
                <span key={i}>{ok ? l.code[i] : (code[i] ?? '')}</span>
              ))}
            </div>
            {!ok && (
              <div className="gm-esc-pad">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button key={d} type="button" className="gm-tile" onClick={() => press(d)}>
                    {num(Number(d))}
                  </button>
                ))}
                <button type="button" className="gm-tile placed" onClick={() => press('del')} aria-label="امسح">
                  ⌫
                </button>
                <button type="button" className="gm-tile" onClick={() => press('0')}>
                  {num(0)}
                </button>
                <button type="button" className="gm-tile placed" onClick={() => press('ok')}>
                  افتح
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="gm-options">
            {order.map((oi, k) => {
              const bad = oi !== l.correct && wrong.includes(oi);
              const right = ok && oi === l.correct;
              const cls = `gm-opt${right ? ' ok' : bad ? ' bad' : ok ? ' dim' : ''}`;
              return (
                <button key={oi} type="button" className={cls} disabled={ok || bad} onClick={() => attempt(l, oi)}>
                  <span className="k">{OPTION_LETTERS[k]}</span>
                  <span>{l.options[oi]}</span>
                  {right && <CheckIcon className="mark" size={22} />}
                  {bad && <XIcon className="mark" size={22} />}
                </button>
              );
            })}
          </div>
        )}

        {note && !ok && (
          <p key={note.n} className="gm-esc-note a-shake" role="status">
            {note.text}
          </p>
        )}
        {hinted[l.id] && l.hint && (
          <div className="gm-hint gm-esc-hint">
            <BulbIcon size={18} style={{ flex: 'none' }} /> {l.hint}
          </div>
        )}

        {ok ? (
          <Feedback ok title={spot.door ? 'الباب اتفتح!' : 'اتفتح!'}>
            {!spot.door && (
              <p>
                لقيت قطعة من مفتاح الباب ({num(keys)} من {num(keysNeeded)}).
              </p>
            )}
            {settings.showExplanations && l.explanation && (
              <p>
                <b>ليه؟</b> {l.explanation}
              </p>
            )}
            <button type="button" className="btn btn-ink" onClick={spot.door ? finish : leave} autoFocus>
              {spot.door ? 'شوف النتيجة' : all ? 'روح للباب' : 'كمّل'} <ChevronEnd size={18} />
            </button>
          </Feedback>
        ) : (
          <div className="gm-esc-actions">
            {l.hint && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={hinted[l.id] || hintsLeft <= 0} onClick={() => takeHint(l)}>
                <BulbIcon size={16} />
                {hinted[l.id] ? 'استخدمت التلميح' : hintsLeft <= 0 ? 'التلميحات خلصت' : `تلميح${timed ? ` (−${num(HINT_SEC)} ثانية)` : ''}`}
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={leave}>
              ارجع للأوضة
            </button>
          </div>
        )}
      </div>
    );
  }
}
