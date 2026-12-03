'use client';

import { createContext, useContext, useEffect, useRef } from 'react';
import { DAY, ar, dateAt, dayName, type PlanInput } from '@/lib/schedule/planner';

/** Unanswered fields of the current step, shown only after the student tries to move on. */
export const IssuesContext = createContext<Map<string, string> | null>(null);

export function useIssue(key: string): string | undefined {
  return useContext(IssuesContext)?.get(key);
}

const arDigits = (s: string) => s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** Minutes -> "٤:٣٠ م". */
export function stamp(m: number): string {
  const t = m % DAY;
  const h = Math.floor(t / 60);
  return `${ar(h % 12 || 12)}:${arDigits(String(t % 60).padStart(2, '0'))} ${h < 12 ? 'ص' : 'م'}`;
}

export const dateLabel = (p: PlanInput, d: number) => dateAt(p.start, d).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
export const period = (t: number) => (t % DAY < 300 ? 'بعد نص الليل' : t % DAY < 720 ? 'الصبح' : t % DAY < 1020 ? 'بعد الضهر' : 'بالليل');
export const dayOptions = (p: PlanInput): [number, string][] => Array.from({ length: 7 }, (_, i) => [i, dayName(p.start, i)]);

export function Choice({ on, onClick, children, small, className = '' }: { on?: boolean; onClick: () => void; children: React.ReactNode; small?: boolean; className?: string }) {
  return (
    <button type="button" className={`sc-btn ${small ? 'small' : 'choice'} ${on ? 'sel' : ''} ${className}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

export function Btn({ onClick, children, kind = '', disabled }: { onClick: () => void; children: React.ReactNode; kind?: string; disabled?: boolean }) {
  return (
    <button type="button" className={`sc-btn ${kind}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

/** A group of choice buttons; outlined in red when its question is unanswered. */
export function Choices({ k, children }: { k?: string; children: React.ReactNode }) {
  const message = useIssue(k ?? '');
  return (
    <>
      <div className={`sc-choices ${message ? 'needs' : ''}`} data-issue={message ? '' : undefined}>
        {children}
      </div>
      {message && <small className="sc-error">{message}</small>}
    </>
  );
}

export function Field({ label, k, children }: { label: string; k?: string; children: React.ReactNode }) {
  const message = useIssue(k ?? '');
  return (
    <label className={`sc-field ${message ? 'needs' : ''}`} data-issue={message ? '' : undefined}>
      <span>{label}</span>
      {children}
      {message && <small className="sc-error">{message}</small>}
    </label>
  );
}

export function Select<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T | '';
  options: [T | '', string][];
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <select value={String(value)} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {options.map(([k, t]) => (
        <option key={String(k)} value={String(k)}>
          {t}
        </option>
      ))}
    </select>
  );
}

const HOURS: [number | '', string][] = [['', 'ساعة'], ...Array.from({ length: 12 }, (_, i): [number, string] => [i + 1, ar(i + 1)])];
const MINUTES: [number, string][] = Array.from({ length: 12 }, (_, i): [number, string] => [i * 5, arDigits(String(i * 5).padStart(2, '0'))]);

/** A 12-hour clock as three selects; the value is "HH:mm" or ''. */
export function Clock({ label, value, onChange, k }: { label: string; value: string | null | undefined; onChange: (value: string) => void; k?: string }) {
  const message = useIssue(k ?? '');
  const h = value ? Number(value.slice(0, 2)) : null;
  const m = value ? Number(value.slice(3, 5)) : 0;
  const pm = h === null ? true : h >= 12;
  const minutes: [number, string][] = MINUTES.some(([x]) => x === m) ? MINUTES : [...MINUTES, [m, arDigits(String(m).padStart(2, '0'))] as [number, string]].sort((a, b) => a[0] - b[0]);
  const emit = (hour: number | '', minute: number, isPm: boolean) => {
    if (hour === '') return onChange('');
    const h24 = (hour % 12) + (isPm ? 12 : 0);
    onChange(`${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
  };
  const hour12 = h === null ? '' : h % 12 || 12;
  return (
    <fieldset className={`sc-clock ${message ? 'needs' : ''}`} data-issue={message ? '' : undefined}>
      <legend>{label}</legend>
      <span className="sc-clock-row">
        <Select value={hour12} options={HOURS} label={`${label}، الساعة`} onChange={(v) => emit(v === '' ? '' : Number(v), m, pm)} />
        <span aria-hidden="true">:</span>
        <Select value={m} options={minutes} label={`${label}، الدقيقة`} onChange={(v) => emit(hour12, Number(v), pm)} />
        <Select
          value={pm ? 'pm' : 'am'}
          options={[
            ['am', 'ص'],
            ['pm', 'م'],
          ]}
          label={`${label}، صباحًا أو مساءً`}
          onChange={(v) => emit(hour12, m, v === 'pm')}
        />
      </span>
      {message && <small className="sc-error">{message}</small>}
    </fieldset>
  );
}

const BASE_DURATIONS = [30, 45, 60, 90, 120, 150, 180, 240];

export function durationOptions(value: number, homework = false): [number, string][] {
  const values = new Set([...BASE_DURATIONS, value]);
  if (homework) values.add(15);
  return [...values].sort((a, b) => a - b).map((n) => [n, `${ar(n)} دقيقة`]);
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className="sc-dialog" onClose={onClose} onCancel={onClose}>
      <h3>{title}</h3>
      {children}
      <div className="sc-actions end">
        <Btn kind="quiet small" onClick={onClose}>
          إغلاق
        </Btn>
      </div>
    </dialog>
  );
}
