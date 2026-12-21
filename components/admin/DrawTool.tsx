'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { GiftIcon, TrashIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { deleteDraw, drawWinners } from '@/lib/actions/contests';
import { countLabel, num } from '@/lib/format';

export interface DrawContest {
  id: string;
  title: string;
  /** e.g. "تالتة ثانوي · خلصت ٢٠ ديسمبر". */
  sub: string;
  ended: boolean;
  players: number;
}

const winnersLabel = (n: number) => countLabel(n, { one: 'فايز واحد', two: 'فايزين اتنين', few: 'فايزين', many: 'فايز' });

export function DrawTool({ contests, initial }: { contests: DrawContest[]; initial: string[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initial.filter((id) => contests.some((c) => c.id === id && c.ended))));
  const [count, setCount] = useState(10);
  const [excludePrevious, setExcludePrevious] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = (id: string, on: boolean) =>
    setPicked((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const players = contests.filter((c) => picked.has(c.id)).reduce((n, c) => n + c.players, 0);

  function run() {
    setError(null);
    if (picked.size === 0) return setError('اختار المسابقة اللي هتسحب منها.');
    startTransition(async () => {
      const [res] = await Promise.all([
        drawWinners({ gameIds: [...picked], count, excludePrevious }),
        new Promise((r) => setTimeout(r, 1200)),
      ]);
      if (!res.ok) return setError(res.error);
      router.replace(`/admin/contests/draw?draw=${res.id}&ids=${[...picked].join(',')}`, { scroll: false });
      router.refresh();
    });
  }

  return (
    <section className="ad-panel stack dr-tool">
      <h2>سحبة جديدة</h2>
      <p className="muted" style={{ marginTop: -6 }}>
        اختار المسابقة (أو أكتر) وعدد الفايزين. السحب عشوائي بالكامل بين الطلاب اللي شاركوا، وكل طالب ليه فرصة واحدة مهما كانت درجته.
      </p>
      {contests.length === 0 ? (
        <p className="muted">لسه مفيش مسابقات.</p>
      ) : (
        <div className="dr-list" role="group" aria-label="المسابقات">
          {contests.map((c) => (
            <label key={c.id} className={`dr-item${picked.has(c.id) ? ' on' : ''}${c.ended ? '' : ' off'}`}>
              <input type="checkbox" checked={picked.has(c.id)} disabled={!c.ended || pending} onChange={(e) => toggle(c.id, e.target.checked)} />
              <span>
                <b>{c.title}</b>
                <small>
                  {c.sub}
                  {c.players > 0 && ` · شارك ${num(c.players)}`}
                </small>
              </span>
              {!c.ended && <span className="badge">لسه مخلصتش</span>}
            </label>
          ))}
        </div>
      )}
      <div className="dr-row">
        <label className="field" style={{ maxWidth: 180 }}>
          <span className="field-label">عدد الفايزين</span>
          <input
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            value={count}
            disabled={pending}
            onChange={(e) => setCount(Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 1))))}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={excludePrevious} disabled={pending} onChange={(e) => setExcludePrevious(e.target.checked)} />
          متدخلش اللي كسبوا قبل كده في سحبة على نفس المسابقات
        </label>
      </div>
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <button type="button" className={`btn btn-gold btn-lg dr-go${pending ? ' rolling' : ''}`} disabled={pending || picked.size === 0} onClick={run}>
        <GiftIcon size={20} />
        {pending ? 'بنسحب...' : `اسحب ${winnersLabel(count)}`}
      </button>
      {picked.size > 0 && players > 0 && players < count && (
        <span className="muted">عدد المشاركين ({num(players)}) أقل من عدد الفايزين، فكلهم هيكسبوا.</span>
      )}
    </section>
  );
}

export function DeleteDrawButton({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-sm btn-ghost"
      disabled={pending}
      onClick={() => {
        if (!window.confirm('تمسح السحبة دي؟ الفايزين فيها هيرجعوا يدخلوا السحبات الجاية.')) return;
        startTransition(async () => {
          const res = await deleteDraw(id);
          if (!res.ok) toast(res.error ?? 'معرفناش نمسحها.');
          else router.refresh();
        });
      }}
    >
      <TrashIcon size={16} /> امسح السحبة
    </button>
  );
}
