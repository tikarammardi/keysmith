// Core vim engine types. Pure TypeScript, no React.
// Semantics mirror the original vim-hero engine (research/beautified/5518-game.js).

export interface Pos {
  x: number;
  y: number;
}

export type Mode = 'normal' | 'insert' | 'visual' | 'command';

export type OperatorKind = 'delete' | 'change' | 'yank' | 'replace';

export interface Cursor extends Pos {
  /** Preferred column for vertical motions. -2 (PREFERREDX_EOL) means "end of line" (after $). */
  preferredX: number;
}

/**
 * Registers, mirroring the original's three register types:
 * - charwise_chars: yank of a motion range (first line only) / text-object yank
 * - charwise_lines: charwise yanks stored line-wise (v...y, yw)
 * - linewise_lines: linewise yanks (yy, dd, V...y)
 */
export type RegisterType = 'charwise_chars' | 'charwise_lines' | 'linewise_lines';

export interface Registers {
  type: RegisterType;
  /** for charwise_chars */
  chars: string;
  /** for charwise_lines / linewise_lines */
  lines: string[];
}

export const EMPTY_REGISTERS: Registers = { type: 'charwise_chars', chars: '', lines: [] };

export interface InProgressStatement {
  operator?: OperatorKind;
  textObject?: { around: boolean; type?: string };
  motion?: string; // pending motion key (e.g. 'w', 'f', 'g')
  char?: string; // char for f/t/r
  count?: number;
  /** set on execution so completed statements can be recorded (original
   *  simpleOperatorKey / motionKey fields, used by stats + open_line checks) */
  simpleOperatorKey?: string;
  motionKey?: string;
}

export interface VisualModeData {
  type: 'visual-char' | 'visual-line';
  startingPosition: Pos;
}

export interface SearchState {
  pattern: string;
  direction: 1 | -1;
  caseSensitive: boolean;
}

export interface Viewport {
  width: number;
  height: number;
  topLine: number;
}

export type LineNumberMode = 'absolute' | 'relative' | 'none';

export interface UndoSnapshot {
  linesOfText: string[];
  text: string;
  cursor: Cursor;
  mode: Mode;
}

export interface VimState {
  linesOfText: string[];
  text: string;
  cursor: Cursor;
  mode: Mode;
  registers: Registers;
  previousYankRange?: { start: Pos; end: Pos };
  inProgressStatement: InProgressStatement;
  visualModeData?: VisualModeData;
  search?: SearchState;
  commandLine: string; // for : and / ? input
  commandPrefix?: '/' | '?' | ':';
  viewport: Viewport;
  scrolloff: number;
  lastRepeat: string[]; // keys for `.`
  undoStack: UndoSnapshot[]; // snapshot-based undo
  previousStatements: InProgressStatement[]; // last 5, for stats/skills
  keymap: {
    normal: Record<string, string>;
    insertSequences: { seq: string; target: string }[];
  };
  insertEscapeSequences: string[]; // 2-char pairs that act as <Esc> (e.g. ["jk","kj"])
  /** first char of a pending insert-escape pair */
  insertSeqBuffer?: string;
  arrowKeysEnabled: boolean;
  disableCallouts: boolean;
  lineNumberMode: LineNumberMode;
  /** game-config gates (original 82249.U) */
  motionsOnly?: boolean;
  readonly?: boolean;
  gameConfig?: GameConfig;
  /** game-specific */
  bugs?: BugState[];
  health?: number;
  /** last executed search match for n/N highlight */
  lastSearchMatch?: { x: number; y: number };
  /** last f/F/t/T for ; */
  lastFind?: { char: string; dir: 1 | -1; till: boolean };
  /** transient UI callout */
  callout?: { text: string; messageType: string; key: number | string } | null;
}

export interface BugState {
  id: string;
  emoji: string;
  x: number;
  y: number;
  width: number;
  hp: number;
  maxHp: number;
  status?: 'alive' | 'dead';
  direction?: 1 | -1;
  movementStrategy?: string;
}

export const DEFAULT_VIEWPORT: Viewport = { width: 80, height: 15, topLine: 0 };

export function createDefaultState(): VimState {
  return {
    linesOfText: [''],
    text: '',
    cursor: { x: 0, y: 0, preferredX: 0 },
    mode: 'normal',
    registers: { ...EMPTY_REGISTERS },
    inProgressStatement: {},
    commandLine: '',
    viewport: { ...DEFAULT_VIEWPORT },
    scrolloff: 3,
    lastRepeat: [],
    undoStack: [],
    previousStatements: [],
    keymap: { normal: {}, insertSequences: [] },
    insertEscapeSequences: [],
    arrowKeysEnabled: false,
    disableCallouts: false,
    lineNumberMode: 'absolute',
    health: 100,
  };
}

export interface GameConfig {
  id: string;
  version: string;
  text: string;
  goalsToComplete: number;
  targetSecondsToComplete?: number;
  parTime?: number;
  startingPosition?: Pos;
  startingMode?: Mode;
  nextGoalStrategy?:
    | 'close'
    | 'words'
    | 'WORDS'
    | 'line_ends'
    | 'find'
    | 'hardCoded'
    | 'delete'
    | 'insert_text'
    | 'copyPasteLines'
    | 'open_line';
  goalAdders?: string[];
  useSetBasedRotation?: boolean;
  motionsOnly?: boolean;
  readonly?: boolean;
  hardCodedGoals?: Goal[];
  parTimePerKeystroke?: number;
  spawnBugsStrategy?: string; // e.g. 'on_long_lines'
  mustEliminateAllBugs?: boolean;
  extraTopPadding?: boolean;
  disableCallouts?: boolean;
  autoplay?: boolean;
  timeBetweenKeystrokes?: number;
  codeAreaClassName?: string;
  lineNumberMode?: LineNumberMode;
  viewportHeight?: number;
  review?: PracticeReview;
  /**
   * Practice document rotation: when set (and length > 1), the goal chain
   * resets to the next document in this pool every `maxGoalsPerText` goals —
   * mirroring the original practice's maxGoalsPerText behaviour.
   */
  documentPoolTexts?: string[];
  maxGoalsPerText?: number;
}

export interface PracticeReview {
  mode: 'goals' | 'timed' | 'endless';
  durationSeconds?: number;
  selectedSkills: string[];
  seed: number;
  maxGoalsPerText: number;
}

export type GoalType =
  | 'cursor_position'
  | 'insert_text'
  | 'delete_within_line'
  | 'delete_position_range'
  | 'delete_line'
  | 'open_line'
  | 'visual_select'
  | 'copy_paste_line'
  | 'diff_chars';

export interface PositionRange {
  start: Pos;
  end: Pos;
}

export interface Goal {
  id?: string;
  type: GoalType;
  solution: string[];
  /** editor text to display when the goal starts (may equal textBeforeUpdate) */
  initialCode?: string;
  /** where the cursor should be (cursor_position / delete goals) */
  target?: Pos;
  /** the text the editor must reach to complete the goal */
  expectedCode?: string;
  /** for insert goals */
  textToInsert?: string;
  startInsertPosition?: Pos;
  /** for update-text goals */
  textBeforeUpdate?: string;
  textAfterUpdate?: string;
  /** for visual goals */
  expectedSelection?: { start: Pos; end: Pos; linewise: boolean };
  /** for delete goals */
  positionRange?: PositionRange;
  deletedWord?: string;
  originalLine?: string;
  lineY?: number;
  deletedLine?: string;
  /** full document text at goal start (original `originalText`, delete_line) */
  originalText?: string;
  /** original `textBeforeDeletion` / `textAfterDeletion` (delete_position_range) */
  textBeforeDeletion?: string;
  textAfterDeletion?: string;
  /** for open_line */
  openLineY?: number;
  addedLine?: string;
  /** for copy_paste_line */
  lineAdded?: string;
  parTimeMs?: number;
  /** if present, the cursor resets to this position when the goal starts */
  resetCursorPosition?: Pos;
  /**
   * The chain cursor when this goal was generated (pre-solution). Restored at
   * goal start so the recorded solution stays valid even when the previous
   * goal completed mid-solution (real users often reach the target early,
   * leaving the live cursor behind the chain's position). preferredX matters:
   * j/k restore the column from it, so dropping it breaks motion solutions.
   */
  startCursor?: { x: number; y: number; preferredX?: number };
  [key: string]: unknown;
}

export interface Rng {
  next(): number;
  readonly state: number;
}

// commit-9: feat(engine): core type definitions (Pos, Mode, Go

// commit-9: feat(engine): core type definitions (Pos, Mode, Go

// commit-9: feat(engine): core type definitions (Pos, Mode, Go

// commit-9: feat(engine): core type definitions (Pos, Mode, Go

// c8: feat(engine): core type definitions (Pos, Mode, Go
