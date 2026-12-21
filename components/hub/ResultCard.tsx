'use client';

import { useEffect, useState } from 'react';
import { DownloadIcon, FacebookIcon, ShareIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { num, percent } from '@/lib/format';
import { FACEBOOK_GROUP } from '@/lib/sections';

export interface ResultCardData {
  /** The contest's name. */
  title: string;
  name: string;
  grade?: string | null;
  score: number;
  max: number;
  /** Final or current place in the ranking, when known. */
  rank?: number | null;
  /** The question the student wrote, for «من تأليفكم» contests. */
  composed?: string | null;
  /** The contest's own logo (its cover), drawn instead of the site's. */
  logo?: string | null;
}

const W = 1080;
const H = 1350;
const BURG = '#6E1F2E';
const DEEP = '#651A29';
const GOLD = '#E8C46F';
const INK = '#2E2E30';
const CREAM = '#FFF8EC';

/** Within one of full marks on a short quiz, 85%+ on a long exam. */
export function nearFull(score: number, max: number): boolean {
  return max > 0 && score >= Math.min(max - 1, Math.ceil(max * 0.85));
}

function verdict(score: number, max: number): string {
  if (max > 0 && score >= max) return 'الدرجة النهائية!';
  if (nearFull(score, max)) return 'ممتاز، قربت جدًا';
  if (percent(score, max) >= 60) return 'شغل حلو، كمّل';
  return 'شاركت وجربت نفسك';
}

/** next/font gives each font a generated family name; the CSS variables hold it. */
function fontFamily(varName: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return v ? `${v}, ${fallback}` : fallback;
}

/** Goes through a blob so a picture from the media bucket doesn't taint the canvas. */
async function loadPicture(src: string): Promise<HTMLImageElement | null> {
  try {
    const res = await fetch(src, { mode: 'cors' });
    if (!res.ok) return null;
    const img = new Image();
    img.src = URL.createObjectURL(await res.blob());
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

/** The logo has a viewBox but no size, which some browsers refuse to draw on a canvas. */
async function loadLogo(): Promise<HTMLImageElement | null> {
  try {
    const svg = await (await fetch('/assets/logo.svg')).text();
    const sized = svg.replace('<svg ', '<svg width="1335" height="400" ');
    const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.split(' ').slice(0, -1).join(' ');
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function draw(d: ResultCardData): Promise<Blob | null> {
  const display = fontFamily('--font-lalezar', 'serif');
  const body = fontFamily('--font-plex', 'Tahoma, sans-serif');
  await Promise.all([
    document.fonts.load(`80px ${display}`, 'مسابقة ١٢٣'),
    document.fonts.load(`700 40px ${body}`, 'مسابقة ١٢٣'),
    document.fonts.load(`400 30px ${body}`, 'مسابقة ١٢٣'),
  ]).catch(() => undefined);
  const cover = d.logo ? await loadPicture(d.logo) : null;
  const logo = cover ? null : await loadLogo();

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, BURG);
  bg.addColorStop(1, DEEP);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(232,196,111,.08)';
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.arc(i % 2 ? 80 : W - 80, 140 + i * 140, 36 + (i % 3) * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  const cx = 60;
  const cy = 60;
  const cw = W - 120;
  const ch = H - 170;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.35)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  roundRect(ctx, cx, cy, cw, ch, 48);
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, cx + 14, cy + 14, cw - 28, ch - 28, 38);
  ctx.strokeStyle = 'rgba(122,42,58,.22)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.stroke();
  ctx.setLineDash([]);

  let y = cy + 50;
  if (cover) {
    const scale = Math.min(520 / cover.naturalWidth, 210 / cover.naturalHeight);
    const lw = cover.naturalWidth * scale;
    const lh = cover.naturalHeight * scale;
    ctx.drawImage(cover, W / 2 - lw / 2, y - 14, lw, lh);
    y += lh + 10;
  } else if (logo) {
    const lw = 400;
    const lh = (lw * 400) / 1335;
    ctx.drawImage(logo, W / 2 - lw / 2, y, lw, lh);
    y += lh + 30;
  } else {
    ctx.font = `64px ${display}`;
    ctx.fillStyle = BURG;
    ctx.fillText('تيم حمثلاح', W / 2, y + 50);
    y += 120;
  }

  ctx.font = `62px ${display}`;
  ctx.fillStyle = BURG;
  for (const line of wrap(ctx, d.title, cw - 120, 2)) {
    ctx.fillText(line, W / 2, y + 34);
    y += 78;
  }
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(W / 2 + 150, y + 4);
  ctx.bezierCurveTo(W / 2 + 60, y - 10, W / 2 - 40, y + 18, W / 2 - 150, y + 2);
  ctx.stroke();
  y += 52;

  ctx.font = `700 52px ${body}`;
  ctx.fillStyle = INK;
  ctx.fillText(wrap(ctx, d.name, cw - 140, 1)[0] ?? '', W / 2, y + 26);
  y += 70;
  if (d.grade) {
    ctx.font = `400 32px ${body}`;
    ctx.fillStyle = '#6A4438';
    ctx.fillText(`طالب ${d.grade}`, W / 2, y + 14);
    y += 50;
  }

  const r = cover ? 122 : 150;
  const ringY = y + r + 30;
  const p = percent(d.score, d.max) / 100;
  ctx.lineWidth = 34;
  ctx.strokeStyle = 'rgba(122,42,58,.12)';
  ctx.beginPath();
  ctx.arc(W / 2, ringY, r, 0, Math.PI * 2);
  ctx.stroke();
  if (p > 0) {
    const arc = ctx.createLinearGradient(W / 2 - r, ringY - r, W / 2 + r, ringY + r);
    arc.addColorStop(0, GOLD);
    arc.addColorStop(1, '#C8963E');
    ctx.strokeStyle = arc;
    ctx.beginPath();
    ctx.arc(W / 2, ringY, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p));
    ctx.stroke();
  }
  ctx.fillStyle = BURG;
  ctx.font = `${cover ? 90 : 108}px ${display}`;
  ctx.fillText(`${num(d.score)}/${num(d.max)}`, W / 2, ringY - 8);
  ctx.font = `700 ${cover ? 30 : 34}px ${body}`;
  ctx.fillStyle = '#6A4438';
  ctx.fillText(`${num(Math.round(p * 100))}٪`, W / 2, ringY + r * 0.47);
  y = ringY + r + (cover ? 52 : 60);

  ctx.font = `700 42px ${body}`;
  ctx.fillStyle = BURG;
  ctx.fillText(verdict(d.score, d.max), W / 2, y);
  y += 50;

  if (d.rank) {
    const label = `ترتيبي: ${num(d.rank)}`;
    ctx.font = `700 32px ${body}`;
    const tw = ctx.measureText(label).width + 56;
    roundRect(ctx, W / 2 - tw / 2, y, tw, 56, 28);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillText(label, W / 2, y + 30);
    y += 76;
  }

  const bottom = cy + ch - 90;
  if (d.composed && bottom - y > 150) {
    const boxX = cx + 60;
    const boxW = cw - 120;
    ctx.font = `400 30px ${body}`;
    const maxLines = Math.max(1, Math.min(3, Math.floor((bottom - y - 100) / 44)));
    const lines = wrap(ctx, d.composed, boxW - 60, maxLines);
    const boxH = 84 + lines.length * 44;
    roundRect(ctx, boxX, y, boxW, boxH, 26);
    ctx.fillStyle = '#F4E6CF';
    ctx.fill();
    ctx.font = `700 28px ${body}`;
    ctx.fillStyle = BURG;
    ctx.fillText('سؤالي اللي ألّفته في الامتحان', W / 2, y + 38);
    ctx.font = `400 30px ${body}`;
    ctx.fillStyle = INK;
    lines.forEach((line, i) => ctx.fillText(line, W / 2, y + 86 + i * 44));
  }

  ctx.font = `700 30px ${body}`;
  ctx.fillStyle = '#6A4438';
  ctx.fillText('تيم حمثلاح مع مستر محمد صلاح', W / 2, cy + ch - 52);

  ctx.font = `700 34px ${body}`;
  ctx.fillStyle = GOLD;
  ctx.direction = 'ltr';
  ctx.fillText(window.location.host, W / 2, H - 56);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** A picture of the student's result to post on the Facebook group: download it, or share it straight from the phone. */
export function ResultCard({ data, className = '' }: { data: ResultCardData; className?: string }) {
  const toast = useToast();
  const [file, setFile] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const key = JSON.stringify(data);

  useEffect(() => {
    let url = '';
    let alive = true;
    setFile(null);
    setFailed(false);
    draw(JSON.parse(key) as ResultCardData)
      .then((blob) => {
        if (!alive) return;
        if (!blob) return setFailed(true);
        url = URL.createObjectURL(blob);
        setFile({ blob, url });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key]);

  const fileName = 'بطاقة-نتيجتي.png';
  const shareText = `جبت ${num(data.score)}/${num(data.max)} في «${data.title}» مع تيم حمثلاح`;
  const canShareFile =
    file !== null && typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([file.blob], fileName, { type: 'image/png' })] });

  async function share() {
    if (!file) return;
    try {
      await navigator.share({ files: [new File([file.blob], fileName, { type: 'image/png' })], text: shareText });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('معرفناش نفتح المشاركة، نزّل البطاقة وارفعها على الجروب.');
    }
  }

  if (failed) return null;

  return (
    <section className={`rc ${className}`} aria-label="بطاقة نتيجتك">
      <h3 className="rc-h">بطاقتك جاهزة، انشرها على الجروب</h3>
      <div className="rc-frame">
        {file ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file.url} alt={`بطاقة نتيجة ${data.name}: ${num(data.score)} من ${num(data.max)}`} width={W} height={H} className="rc-img" />
        ) : (
          <span className="spinner" />
        )}
      </div>
      <div className="rc-actions">
        {canShareFile && (
          <button type="button" className="btn btn-gold" onClick={share}>
            <ShareIcon size={18} /> شارك البطاقة
          </button>
        )}
        {file ? (
          <a href={file.url} download={fileName} className={canShareFile ? 'btn btn-ghost' : 'btn btn-gold'}>
            <DownloadIcon size={18} /> نزّل البطاقة
          </a>
        ) : (
          <span className="btn btn-ghost" aria-disabled="true">
            <DownloadIcon size={18} /> بنجهزها...
          </span>
        )}
        <a href={FACEBOOK_GROUP} target="_blank" rel="noopener noreferrer" className="btn btn-fb">
          <FacebookIcon size={18} /> افتح الجروب
        </a>
      </div>
      <p className="rc-tip">نزّل الصورة، وبعدين افتح الجروب واعمل بوست وارفعها فيه.</p>
    </section>
  );
}
