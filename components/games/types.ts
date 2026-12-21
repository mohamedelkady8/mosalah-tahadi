import type { GameRow } from '@/lib/types';
import type { GameSettings } from '@/lib/games/types';
import type { GameKind } from '@/lib/kinds';

export type PlayableGame = Pick<
  GameRow,
  'id' | 'slug' | 'title' | 'description' | 'type' | 'content' | 'settings' | 'item_count' | 'cover_url' | 'topic' | 'difficulty'
>;

export interface PlayerProps<C, A> {
  content: C;
  settings: GameSettings;
  /** The whole-game time limit ran out; the player should hand in what it has. */
  timeUp: boolean;
  onFinish: (answers: A) => void;
  onProgress?: (done: number, total: number) => void;
  /** Takes seconds off the whole-game time limit, e.g. for a wrong answer. Does nothing without a limit. */
  onPenalty?: (seconds: number) => void;
}

export interface EditorProps<C> {
  value: C;
  onChange: (value: C) => void;
  /** What's being edited; some options only make sense in a contest. */
  kind?: GameKind;
}
