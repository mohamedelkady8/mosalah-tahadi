import { z } from 'zod';
import { NOT_ANSWERED, type GameDef } from '../def';
import { GAME_META } from '../meta';
import { countLabel, num } from '../../format';
import { uid } from '../random';
import { richParts } from '../text';

/** Seconds taken off the room's clock for a wrong answer and for a hint. */
export const PENALTY_SEC = 30;
export const HINT_SEC = 45;

/** The room's hiding places, in the order the locks fill them. The door is always last. */
export const ESCAPE_SPOTS = [
  { key: 'desk', name: 'درج المكتب' },
  { key: 'painting', name: 'اللوحة' },
  { key: 'shelf', name: 'المكتبة' },
  { key: 'safe', name: 'الخزنة' },
] as const;
export const DOOR_NAME = 'باب الخروج';
export const MAX_LOCKS = ESCAPE_SPOTS.length;
/** Tries kept per lock. A number lock can be guessed forever, so the player stops recording wrong ones here. */
export const MAX_TRIES = 100;

const lock = z
  .object({
    id: z.string().min(1).max(40),
    /** Short label shown above the question, e.g. "إعراب". */
    topic: z.string().trim().max(30, 'نوع السؤال طويل أوي.').default(''),
    prompt: z.string().trim().min(1, 'اكتب المطلوب في القفل.').max(200, 'المطلوب طويل أوي.'),
    /** The sentence the question is about. Words in [ ] are underlined, words in « » highlighted. */
    passage: z.string().trim().max(400, 'الجملة طويلة أوي.').default(''),
    mode: z.enum(['choice', 'code']).default('choice'),
    options: z.array(z.string().trim().max(120, 'اختيار طويل أوي.')).max(6, 'أقصى عدد اختيارات ٦.').default([]),
    correct: z.number().int().min(0).default(0),
    /** For a number lock: the digits that open it. */
    code: z.string().trim().max(6).default(''),
    /** For a number lock: what each digit stands for. */
    clues: z.array(z.string().trim().max(160, 'وصف الرقم طويل أوي.')).max(6).default([]),
    hint: z.string().trim().max(300, 'التلميح طويل أوي.').default(''),
    explanation: z.string().trim().max(600, 'الشرح طويل أوي.').default(''),
  })
  .superRefine((l, ctx) => {
    if (l.mode === 'code') {
      if (!/^\d{1,6}$/.test(l.code)) ctx.addIssue({ code: 'custom', message: 'الرقم السري لازم يكون من رقم لـ٦ أرقام.', path: ['code'] });
      return;
    }
    if (l.options.length < 2) ctx.addIssue({ code: 'custom', message: 'القفل محتاج اختيارين على الأقل.', path: ['options'] });
    else if (l.options.some((o) => !o)) ctx.addIssue({ code: 'custom', message: 'فيه اختيار فاضي.', path: ['options'] });
    if (l.correct >= l.options.length) ctx.addIssue({ code: 'custom', message: 'اختار الإجابة الصح.', path: ['correct'] });
  });

export const escapeContent = z.object({
  hints: z.number().int().min(0).max(5).default(3),
  locks: z.array(lock).min(1, 'ضيف قفل واحد على الأقل.').max(MAX_LOCKS, `الأوضة فيها ${num(MAX_LOCKS)} أماكن بس.`),
  door: lock,
});

export const escapeAnswers = z.object({
  locks: z
    .array(
      z.object({
        id: z.string().max(40),
        tries: z.array(z.union([z.number().int().min(0).max(10), z.string().max(6)])).max(MAX_TRIES),
        hint: z.boolean().default(false),
      }),
    )
    .max(MAX_LOCKS + 1),
});

export type EscapeContent = z.output<typeof escapeContent>;
export type EscapeLock = EscapeContent['door'];
export type EscapeAnswers = z.output<typeof escapeAnswers>;
export type EscapeTry = EscapeAnswers['locks'][number]['tries'][number];

export function isRight(l: EscapeLock, t: EscapeTry): boolean {
  return l.mode === 'code' ? String(t) === l.code : t === l.correct;
}

export function answerText(l: EscapeLock, t: EscapeTry): string {
  if (l.mode === 'code') return String(t);
  return typeof t === 'number' ? (l.options[t] ?? NOT_ANSWERED) : NOT_ANSWERED;
}

/** A lock opened late or with a hint is worth less, but never nothing. */
export function lockPoints(pts: number, wrong: number, hinted: boolean): number {
  const step = Math.max(1, Math.round(pts / 5));
  return Math.max(step, pts - step * (wrong + (hinted ? 1 : 0)));
}

export const plainText = (text: string) =>
  richParts(text)
    .map((p) => p.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

export function newEscapeLock(mode: EscapeLock['mode'] = 'choice'): EscapeLock {
  return { id: uid(), topic: '', prompt: '', passage: '', mode, options: mode === 'choice' ? ['', '', '', ''] : [], correct: 0, code: '', clues: [], hint: '', explanation: '' };
}

const MISTAKES = { one: 'غلطة واحدة', two: 'غلطتين', few: 'غلطات', many: 'غلطة' };
const HINTS = { one: 'تلميح واحد', two: 'تلميحين', few: 'تلميحات', many: 'تلميح' };

export const escapeDef: GameDef<EscapeContent, EscapeAnswers> = {
  type: 'escape',
  label: GAME_META.escape.label,
  description: 'أوضة مقفولة، كل حاجة فيها عليها قفل بسؤال. الطالب يفتح الأقفال ويجمع المفتاح ويهرب قبل الوقت ما يخلص.',
  howTo: `افتح الأقفال اللي في الأوضة عشان تجمع قطع مفتاح الباب، وبعدين جاوب سؤال الباب واهرب قبل الوقت ما يخلص. كل غلطة بتخصم ${num(PENALTY_SEC)} ثانية، وكل تلميح بـ${num(HINT_SEC)} ثانية.`,
  accent: '#E8C46F',
  itemForms: GAME_META.escape.itemForms,
  contentSchema: escapeContent,
  answersSchema: escapeAnswers,
  pointsUnit: 'قفل',
  defaultContent: () => ({
    hints: 3,
    locks: [newEscapeLock(), newEscapeLock(), newEscapeLock(), newEscapeLock('code')],
    door: newEscapeLock(),
  }),
  itemCount: (c) => c.locks.length + 1,
  score(content, answers, settings) {
    const given = new Map(answers.locks.map((a) => [a.id, a]));
    const pts = settings.pointsPerItem;
    const all = [...content.locks, content.door];
    let score = 0;
    let opened = 0;
    let mistakes = 0;
    let hints = 0;
    const review = all.map((l, i) => {
      const door = i === content.locks.length;
      const a = given.get(l.id);
      // The door only opens once every other lock is open.
      const reachable = !door || opened === content.locks.length;
      const tries = reachable ? (a?.tries ?? []) : [];
      const at = tries.findIndex((t) => isRight(l, t));
      const hinted = reachable && Boolean(a?.hint);
      const wrong = at === -1 ? tries.length : at;
      mistakes += wrong;
      if (hinted) hints++;
      if (at !== -1) {
        opened++;
        score += lockPoints(pts, wrong, hinted);
      }
      const place = door ? DOOR_NAME : ESCAPE_SPOTS[i].name;
      const passage = plainText(l.passage);
      return {
        prompt: `${place}: ${l.prompt}${passage ? ` «${passage}»` : ''}`,
        correct: at !== -1,
        given: at !== -1 ? answerText(l, tries[at]) : tries.length ? answerText(l, tries[tries.length - 1]) : NOT_ANSWERED,
        expected: l.mode === 'code' ? l.code : l.options[l.correct],
        explanation: l.explanation || undefined,
      };
    });
    const escaped = opened === all.length;
    const how = `${mistakes ? `بعد ${countLabel(mistakes, MISTAKES)}` : 'من غير ولا غلطة'}${hints ? ` واستخدمت ${countLabel(hints, HINTS)}` : ''}`;
    return {
      score,
      maxScore: all.length * pts,
      correctCount: opened,
      totalCount: all.length,
      summary: escaped
        ? `هربت من الأوضة! فتحت الأقفال كلها ${how}.`
        : `الحارس قفل المبنى قبل ما تهرب. فتحت ${num(opened)} من ${num(all.length)} أقفال.`,
      review,
    };
  },
};
