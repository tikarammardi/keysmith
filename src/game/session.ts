import { applyKey, stateFromConfig, type KeymapState } from '../engine/reducer';
import { GoalBuilder } from '../engine/goalBuilder';
import { createAdder, type Adder, type AdderContext } from '../engine/adders';
import type { BugState, GameConfig, Goal, Pos, Rng, VimState } from '../engine/types';
import { EMPTY_REGISTERS } from '../engine/types';
import { createRng, pick, randInt, shuffle } from '../engine/rng';
import { lineLen } from '../engine/motions';
import { diffCharOps } from '../engine/diff';
import { makeCalloutText, EXTRA_CALLOUTS, type CalloutKind } from '../data/callouts';

// ── Key normalization (config uses "Escape", "Enter", etc.) ─────────────────

const KEY_ALIASES: Record<string, string> = {
  Escape: '<Esc>',
  Esc: '<Esc>',
  Enter: '<Enter>',
  Return: '<Enter>',
  '\n': '<Enter>',
  Backspace: '<BS>',
  BS: '<BS>',
  Tab: '<Tab>',
  'Shift-Tab': '<S-Tab>',
  'S-Tab': '<S-Tab>',
  'Control-d': '<C-d>',
  'C-d': '<C-d>',
  'Control-u': '<C-u>',
  'C-u': '<C-u>',
  'Control-w': '<C-w>',
  'C-w': '<C-w>',
  'Control-o': '<C-o>',
  'C-o': '<C-o>',
};

export function normalizeKey(key: string): string {
  if (key.startsWith('<')) return key;
  return KEY_ALIASES[key] ?? key;
}

// ── Goal generation ──────────────────────────────────────────────────────────

export interface GameOptions {
  keymap?: KeymapState;
  arrowKeysEnabled?: boolean;
  disableCallouts?: boolean;
  viewportHeight?: number;
  scrolloff?: number;
  seed?: number;
}

/** Build the initial VimState from a config. */
export function buildInitialState(config: GameConfig, opts: GameOptions = {}): VimState {
  const s = stateFromConfig({
    text: config.text,
    startingPosition: config.startingPosition,
    startingMode: config.startingMode,
    keymap: opts.keymap,
    arrowKeysEnabled: opts.arrowKeysEnabled,
    viewportHeight: config.viewportHeight ?? opts.viewportHeight ?? 15,
    scrolloff: opts.scrolloff ?? 3,
    disableCallouts: config.disableCallouts ?? opts.disableCallouts,
    lineNumberMode: config.lineNumberMode,
  });
  if (config.extraTopPadding) {
    s.linesOfText = ['', ...s.linesOfText];
    s.cursor.y += 1;
  }
  return s;
}

function normalizeHardCodedGoal(g: Goal, index: number): Goal {
  const solution = (g.solution ?? []).map(normalizeKey);
  const goal: Goal = { ...g, solution, id: g.id ?? `hc-${index}` };
  // original cursor_position goals store the target under `position`
  if (g.position && !g.target) goal.target = g.position as Pos;
  // unify text fields
  if (g.textBeforeUpdate !== undefined) goal.initialCode = goal.initialCode ?? g.textBeforeUpdate;
  if (g.textAfterUpdate !== undefined) goal.expectedCode = goal.expectedCode ?? g.textAfterUpdate;
  if (g.type === 'open_line') {
    const td = g.targetDocument as { before?: string; after?: string } | undefined;
    if (td) {
      goal.initialCode = goal.initialCode ?? td.before;
      goal.expectedCode = goal.expectedCode ?? td.after;
    }
  }
  return goal;
}

/**
 * Generate the full goal list for a challenge config.
 * - hardCodedGoals: normalized directly.
 * - goalAdders: shuffled assignment, interleaved (each adder maintains continuity).
 * - strategy: a single strategy adder.
 */
export function generateGoals(config: GameConfig, state: VimState, seed: number): Goal[] {
  const rng = createRng(seed);
  if (config.hardCodedGoals && config.hardCodedGoals.length > 0) {
    return config.hardCodedGoals.map((g, i) => normalizeHardCodedGoal(g, i));
  }

  let adderNames: string[];
  if (config.goalAdders && config.goalAdders.length > 0) {
    adderNames = config.goalAdders;
  } else {
    adderNames = [strategyToAdder(config.nextGoalStrategy ?? 'close')];
  }

  const builder = GoalBuilder.fromState(state);
  const instances = new Map<string, Adder>();
  for (const name of adderNames) instances.set(name, createAdder(name));

  // shuffled assignment of goals to adders
  const n = config.goalsToComplete;
  const assignment: string[] = [];
  for (let i = 0; i < n; i++) assignment.push(pick(rng, adderNames));
  shuffle(rng, assignment);

  const ctx: AdderContext = { builder, rng, baseText: config.text };
  const goals: Goal[] = [];
  // practice document rotation (maxGoalsPerText, default 4)
  const pool = config.documentPoolTexts;
  const maxPerText = config.maxGoalsPerText ?? 4;
  let poolIdx = 0;

  // Reset the builder to the next document in the pool. setCode sets
  // marks.initialCode (which the goal carries so the session resets its text)
  // — so it must run AFTER we clear marks, not before. Returns true if the
  // document actually changed.
  //
  // IMPORTANT: do NOT clear the solution or force the mode here. If the
  // previous goal ended in insert mode, the solution already holds the
  // pending '<Esc>' recorded by ensureNormalMode at the end of the last slot
  // — the session is still in insert mode when the rotated goal starts and
  // needs that Esc to return to normal before the navigation keys apply.
  const rotateDocument = (): boolean => {
    if (!pool || pool.length <= 1) return false;
    poolIdx = (poolIdx + 1) % pool.length;
    const nextText = pool[poolIdx];
    if (nextText === undefined || nextText === builder.getText()) return false;
    (builder as unknown as { marks: Record<string, unknown> }).marks = {};
    builder.setCode(nextText);
    builder.state.cursor = { x: 0, y: 0, preferredX: 0 };
    return true;
  };

  for (let slot = 0; slot < n; slot++) {
    let rotatedThisSlot = false;
    // scheduled rotation: start a fresh document every maxGoalsPerText goals
    if (pool && pool.length > 1 && slot > 0 && slot % maxPerText === 0) {
      rotatedThisSlot = rotateDocument() || rotatedThisSlot;
    }
    const name = assignment[slot];
    // Try the assigned adder first; if it can't find a target (e.g. a previous
    // goal consumed its candidates), rotate to the next adder in the
    // assignment. If the whole adder set can't find a target on the current
    // document, force-rotate to the next pool document and retry, so a
    // finite-target document never dead-ends the chain.
    const candidates = [name, ...adderNames.filter((a) => a !== name)];
    const maxDocTries = pool && pool.length > 1 ? pool.length : 1;
    let goal: Goal | null = null;
    for (let docTry = 0; docTry < maxDocTries && !goal; docTry++) {
      for (const candName of candidates) {
        const adder = instances.get(candName)!;
        for (let attempt = 0; attempt < 20; attempt++) {
          const snap = builder.snapshot();
          try {
            goal = adder.addGoal(ctx);
            // the goal's keys are relative to the chain state at its start —
            // carry the full cursor (preferredX included) so the session can
            // restore it (goals complete early sometimes, leaving the live
            // cursor behind the chain)
            goal.startCursor = {
              x: snap.state.cursor.x,
              y: snap.state.cursor.y,
              preferredX: snap.state.cursor.preferredX,
            };
            // A cursor_position goal whose target is its own start cursor is
            // satisfied before any key is typed — it completes on the FIRST
            // (arbitrary) key, which desyncs the keystroke stream from the
            // next goal (e.g. `V k y l` on the top row, where k/l are no-ops
            // and the yank changes nothing). Reject so the adder retries with
            // a fresh target.
            if (
              goal.type === 'cursor_position' &&
              goal.target &&
              goal.target.x === goal.startCursor.x &&
              goal.target.y === goal.startCursor.y
            ) {
              throw new Error('cursor-position target equals start cursor');
            }
            break;
          } catch {
            // retry with a fresh random target; roll back any partial
            // mutation so the chain state stays exactly at the previous
            // goal's end state
            builder.restore(snap);
          }
        }
        if (goal) break;
      }
      if (!goal && docTry < maxDocTries - 1) {
        rotatedThisSlot = rotateDocument() || rotatedThisSlot;
      }
    }
    if (!goal) throw new Error(`No adder could generate a goal (wanted ${name})`);
    // a goal generated right after a document rotation: the session must start
    // from the top-left, not from the previous document's cursor
    if (rotatedThisSlot) {
      goal.resetCursorPosition = { x: 0, y: 0 };
    }
    goals.push(goal);
    // persist builder state advancement: adder already mutated builder (navigate/apply)
    // reset solution + original for next goal (mirrors saveGoalAndMoveToNext)
    builder.clearSolution();
    builder.resetOriginalState();
    (builder as unknown as { marks: Record<string, unknown> }).marks = {};
    builder.ensureNormalMode();
  }
  return goals.map((g, i) => ({ ...g, id: g.id ?? `gen-${i}` }));
}

function strategyToAdder(strategy?: string): string {
  switch (strategy) {
    case 'close':
      return 'CloseStrategyAdder';
    case 'words':
      return 'WordsStrategyAdder';
    case 'WORDS':
      return 'WORDSStrategyAdder';
    case 'line_ends':
      return 'LineEndsStrategyAdder';
    case 'find':
      return 'FindCharAdder';
    case 'delete':
      return 'DeleteWordAdder';
    case 'insert_text':
      return 'InsertGoalAdder';
    case 'copyPasteLines':
      return 'CopyPasteLineAdder';
    case 'open_line':
      return 'OpenLineAdder';
    default:
      return 'CloseStrategyAdder';
  }
}

// ── Scoring ──────────────────────────────────────────────────────────────────

export interface GoalScore {
  grade: 'perfect' | 'great' | 'good' | 'negative';
  points: number;
  timeMs: number;
  keystrokes: number;
  parTimeMs: number;
  solutionLength: number;
}

export function parTimeForGoal(goal: Goal, config: GameConfig): number {
  if (typeof goal.parTime === 'number') return goal.parTime;
  const perKey = config.parTimePerKeystroke ?? 500;
  return perKey * Math.max(1, goal.solution.length);
}

export function scoreGoal(
  goal: Goal,
  config: GameConfig,
  timeMs: number,
  keystrokes: number,
): GoalScore {
  const solLen = Math.max(1, goal.solution.length);
  const par = parTimeForGoal(goal, config);
  // Original (5518-game.js ~496): withinKeys = keys <= solution length;
  // onTime = elapsedSec < 0.3 * solLen + 0.3; perfect = both, great = either.
  const withinKeys = keystrokes <= solLen;
  const onTime = timeMs / 1000 < 0.3 * solLen + 0.3;
  const grade: GoalScore['grade'] = onTime && withinKeys ? 'perfect' : withinKeys || onTime ? 'great' : 'good';
  const points = grade === 'perfect' ? 100 : grade === 'great' ? 70 : 40;
  return { grade, points, timeMs, keystrokes, parTimeMs: par, solutionLength: solLen };
}

// ── Goal status (original 5518-game.js q(e), ~4536-4570) ─────────────────────
// completed → advance; failed → regenerate goal + reset text (no callout);
// must_undo → wiggle "Press u to undo" prompt only, no automatic reset;
// incomplete → wait.

export type GoalStatus = 'incomplete' | 'must_undo';

/** diff-based off-track check for diff_chars / copy_paste_line goals
 *  (original class j/x in module 33603). */
function textGoalMustUndo(current: string, before: string, after: string): boolean {
  const dCA = diffCharOps(current, after);
  const dBA = diffCharOps(before, after);
  const deletes = dCA.filter((op) => op.type === 'delete').length;
  const inserts = dCA.filter((op) => op.type === 'insert').length;
  const optimalInserts = dBA.filter((op) => op.type === 'insert').length;
  return inserts > 1 || deletes > 1 || inserts > optimalInserts;
}

// ── Bug spawning (on_long_lines) ─────────────────────────────────────────────

export function spawnBugs(state: VimState, strategy?: string, rng?: Rng): BugState[] {
  if (strategy !== 'on_long_lines') return [];
  const r = rng ?? createRng(Date.now() % 0x100000000);
  const bugs: BugState[] = [];
  state.linesOfText.forEach((line, y) => {
    if (line.length < 40) return;
    const count = Math.floor(line.length / 60) + (r.next() > 0.7 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const x = randInt(r, 10, Math.max(10, line.length - 4));
      bugs.push({ id: `bug-${y}-${i}`, emoji: '🫲', x, y, width: 3, hp: 100, maxHp: 100 });
    }
  });
  return bugs;
}

// ── GameSession ──────────────────────────────────────────────────────────────

export interface Callout {
  kind: CalloutKind;
  text: string;
  id: number;
}

export interface CompletedGoalRecord {
  goal: Goal;
  score: GoalScore;
  at: number;
}

export type SessionStatus = 'idle' | 'playing' | 'won' | 'lost';

export class GameSession {
  config: GameConfig;
  state: VimState;
  goals: Goal[];
  goalIndex = -1;
  status: SessionStatus = 'idle';
  /** Goal-generation seed (kept so mid-run regeneration stays deterministic). */
  seed: number;
  /** Original `keystrokesSinceLastTarget`: recording stops once > 30 (cap 31). */
  keystrokesSinceLastTarget: string[] = [];
  totalKeystrokes = 0;
  startTime = 0;
  goalStartTime = 0;
  elapsedMs = 0;
  callouts: Callout[] = [];
  private calloutId = 0;
  completed: CompletedGoalRecord[] = [];
  failures = 0;
  /** 'must_undo' drives the wiggle "Press u to undo" prompt in the UI. */
  goalStatus: GoalStatus = 'incomplete';
  bugs: BugState[] = [];
  health = 100;
  onGoalComplete?: (rec: CompletedGoalRecord) => void;
  onStateChange?: () => void;

  constructor(config: GameConfig, opts: GameOptions = {}) {
    this.config = config;
    this.seed = opts.seed ?? 12345;
    this.state = buildInitialState(config, opts);
    this.goals = generateGoals(config, this.state, this.seed);
    if (config.spawnBugsStrategy) {
      const rng = createRng(this.seed + 777);
      // A bug covering a goal target makes that goal unwinnable (entering the
      // bug cell is instant death) — drop any such bug so every target stays
      // reachable. Crossing damage from the remaining bugs is avoidable by
      // the player, which is the intended gameplay.
      const covered = (b: BugState): boolean =>
        this.goals.some(
          (g) =>
            g.target &&
            b.y === g.target.y &&
            g.target.x >= b.x &&
            g.target.x < b.x + b.width,
        );
      this.bugs = spawnBugs(this.state, config.spawnBugsStrategy, rng).filter((b) => !covered(b));
    }
  }

  get currentGoal(): Goal | undefined {
    return this.goals[this.goalIndex];
  }
  get currentText(): string {
    return this.state.linesOfText.join('\n');
  }
  get progress(): { done: number; total: number } {
    return { done: this.completed.length, total: this.goals.length };
  }
  get goalsCompleted(): number {
    return this.completed.length;
  }

  start(): void {
    if (this.status !== 'idle') return;
    this.status = 'playing';
    this.startTime = Date.now();
    this.nextGoal();
  }

  /** Timed practice: end the run when the clock runs out (keeps the score). */
  endTimed(): void {
    if (this.status !== 'playing') return;
    this.status = 'won';
    this.emitCallout('win');
    this.notify();
  }

  private nextGoal(): void {
    this.goalIndex++;
    const goal = this.currentGoal;
    if (!goal) {
      this.status = 'won';
      this.emitCallout('win');
      return;
    }
    this.applyGoalStart(goal);
    this.goalStartTime = Date.now();
    this.keystrokesSinceLastTarget = [];
    this.goalStatus = 'incomplete';
    // original X(): reseed the undo history with the goal's starting text
    const base = goal.initialCode ?? this.currentText;
    this.state.undoStack = [
      { linesOfText: base.split('\n'), text: base, cursor: { ...this.state.cursor }, mode: 'normal' },
    ];
  }

  /** Reset the editor to a goal's starting text (cursor/mode carry over).
   *  Mirrors the original `setTextToGoalInitialText` (5518-game.js ~3386). */
  private applyGoalStart(goal: Goal): void {
    const startText = goal.initialCode ?? goal.textBeforeUpdate;
    if (startText && startText !== this.currentText) {
      this.state.linesOfText = startText.split('\n');
      if (goal.resetCursorPosition) {
        this.state.cursor.x = goal.resetCursorPosition.x;
        this.state.cursor.y = goal.resetCursorPosition.y;
        this.state.cursor.preferredX = goal.resetCursorPosition.x;
      }
    }
    // The solution is relative to the chain cursor at generation time; restore
    // it (preferredX included — j/k re-extend the column from preferredX)
    // whenever the goal carries it (earlier goals can complete early, leaving
    // the live cursor behind the chain's position).
    if (goal.startCursor) {
      this.state.cursor = {
        x: goal.startCursor.x,
        y: goal.startCursor.y,
        preferredX: goal.startCursor.preferredX ?? goal.startCursor.x,
      };
    }
    this.clampCursor();
    // Original goal start (9124.js m()): clear the statement machine so a
    // pending count/operator from the previous goal (e.g. a goal that
    // completed early on a count digit) never leaks into this goal's keys;
    // exit visual mode unless insert mode is carried over; reset registers,
    // yank range, and statement history.
    const st = this.state;
    st.inProgressStatement = {};
    if (st.mode !== 'insert') {
      st.mode = 'normal';
      st.visualModeData = undefined;
    }
    // A goal can complete early on a key that opens the command line (e.g. the
    // '/' of a search). The mode reset above would then strand a dangling
    // commandPrefix, and the NEXT goal's first char would be typed into the
    // leaked search line (or misread in normal mode). Clear it so each goal
    // starts from a clean command state.
    st.commandPrefix = undefined;
    st.commandLine = '';
    st.previousYankRange = undefined;
    st.registers = { ...EMPTY_REGISTERS };
    st.previousStatements = [];
  }

  private clampCursor(): void {
    const s = this.state;
    s.cursor.y = Math.max(0, Math.min(s.cursor.y, s.linesOfText.length - 1));
    const maxLen = lineLen(s.linesOfText, s.cursor.y);
    if (s.cursor.x > maxLen) s.cursor.x = maxLen;
  }

  tick(): void {
    if (this.status !== 'playing') return;
    this.elapsedMs = Date.now() - this.startTime;
  }

  /**
   * Dispatch a raw key. Returns true if the game state advanced (goal
   * completed or reset) so the UI can react.
   */
  keyDown(rawKey: string): boolean {
    if (this.status !== 'playing') return false;
    const key = normalizeKey(rawKey);
    const goal = this.currentGoal;
    if (!goal) return false;

    const prevText = this.currentText;
    const prevCursor: Pos = { ...this.state.cursor };
    this.state = applyKey(this.state, key);
    // original caps recording at 31 entries
    if (this.keystrokesSinceLastTarget.length <= 30) {
      this.keystrokesSinceLastTarget.push(key);
    }
    this.totalKeystrokes++;
    this.checkBugs(prevCursor);

    // goal status (original q(e)): completed → advance; failed → regenerate +
    // reset; must_undo → prompt only (user must press u); incomplete → wait.
    const status = this.computeGoalStatus(goal, prevText);
    if (status === 'completed') {
      const timeMs = Date.now() - this.goalStartTime;
      const score = scoreGoal(goal, this.config, timeMs, this.keystrokesSinceLastTarget.length);
      this.completed.push({ goal, score, at: Date.now() });
      this.emitCallout(score.grade);
      this.onGoalComplete?.({ goal, score, at: Date.now() });
      this.nextGoal();
      this.notify();
      return true;
    }
    if (status === 'failed') {
      this.handleFailedGoal();
      this.notify();
      return true;
    }
    this.goalStatus = status;
    this.notify();
    return false;
  }

  private computeGoalStatus(
    goal: Goal,
    prevText: string,
  ): 'incomplete' | 'completed' | 'must_undo' | 'failed' {
    const s = this.state;
    const text = this.currentText;
    switch (goal.type) {
      case 'cursor_position': {
        // original class k: position match only (no mode check)
        const t = goal.target;
        return !!t && s.cursor.x === t.x && s.cursor.y === t.y ? 'completed' : 'incomplete';
      }
      case 'visual_select': {
        if (!s.visualModeData) return 'incomplete';
        const exp = goal.expectedSelection;
        if (!exp) return 'incomplete';
        const start = s.visualModeData.startingPosition;
        let a = { x: start.x, y: start.y };
        let b = { x: s.cursor.x, y: s.cursor.y };
        if (b.y < a.y || (b.y === a.y && b.x < a.x)) [a, b] = [b, a];
        const linewise = s.visualModeData.type === 'visual-line';
        if (linewise !== exp.linewise) return 'incomplete';
        if (linewise) {
          return a.y === exp.start.y && b.y === exp.end.y ? 'completed' : 'incomplete';
        }
        return a.x === exp.start.x && a.y === exp.start.y && b.x === exp.end.x && b.y === exp.end.y
          ? 'completed'
          : 'incomplete';
      }
      case 'insert_text': {
        // original class B: before/after equality only
        const before = goal.initialCode ?? goal.textBeforeUpdate ?? '';
        const after = goal.expectedCode ?? goal.textAfterUpdate ?? '';
        if (text === after) return 'completed';
        return text === before ? 'incomplete' : 'must_undo';
      }
      case 'open_line': {
        const td = goal.targetDocument as { before?: string; after?: string } | undefined;
        if (td?.after !== undefined) {
          const { before, after } = td;
          if (text === after) return 'completed';
          if (before !== undefined && text === before) return 'incomplete';
          const o = after.split('\n');
          const i = s.linesOfText;
          const y = goal.openLineY ?? -1;
          const onTrack =
            i.length === o.length &&
            i.every((line, n) => (n === y ? o[n].startsWith(line) : o[n] === line));
          return onTrack ? 'incomplete' : 'must_undo';
        }
        // fallback (original F handler): cursor on the opened line, insert mode,
        // last statement was o/O, and the line content (trimmed) matches addedLine
        const y = goal.openLineY ?? -1;
        // previousStatements[0] is the MOST recent statement
        const last = s.previousStatements[0];
        const openedWithOO =
          !!last &&
          ('o' === (last as { simpleOperatorKey?: string }).simpleOperatorKey ||
            'O' === (last as { simpleOperatorKey?: string }).simpleOperatorKey);
        const addedLine = goal.addedLine ?? '';
        const curLine = s.linesOfText[y] ?? '';
        if (s.cursor.y === y && s.mode === 'insert' && openedWithOO) {
          return addedLine.trim() === curLine.trim() ? 'completed' : 'incomplete';
        }
        return 'incomplete';
      }
      case 'diff_chars':
      case 'copy_paste_line': {
        const before = goal.initialCode ?? goal.textBeforeUpdate ?? '';
        const after = goal.expectedCode ?? goal.textAfterUpdate ?? '';
        if (text === after) return 'completed';
        const vits = goal.validIntermediateTexts as string[] | undefined;
        if (vits && vits.includes(text)) return 'incomplete';
        return textGoalMustUndo(text, before, after) ? 'must_undo' : 'incomplete';
      }
      case 'delete_within_line': {
        // original: per-keypress line diff vs desiredDiff; approximated by
        // expected-line equality (identical for the single-edit goals we generate)
        const t = goal.target ?? goal.positionRange?.start;
        const y = t?.y ?? 0;
        const prevLine = prevText.split('\n')[y];
        const curLine = s.linesOfText[y];
        if (prevLine === undefined || curLine === undefined) return 'failed';
        if (prevLine === curLine) return 'incomplete';
        const x = t?.x ?? 0;
        let expectedLine: string | undefined;
        if (goal.originalLine !== undefined && goal.deletedWord !== undefined) {
          expectedLine =
            goal.originalLine.slice(0, x) + goal.originalLine.slice(x + goal.deletedWord.length);
        } else if (goal.expectedCode !== undefined) {
          expectedLine = goal.expectedCode.split('\n')[y];
        }
        return expectedLine !== undefined && curLine === expectedLine ? 'completed' : 'failed';
      }
      case 'delete_line': {
        // original: text === goal.originalText → "incomplete"
        const before = goal.originalText ?? goal.initialCode ?? goal.textBeforeUpdate;
        const after = goal.expectedCode ?? goal.textAfterUpdate;
        if (after !== undefined && text === after) return 'completed';
        if (before !== undefined && text === before) return 'incomplete';
        return 'failed';
      }
      case 'delete_position_range': {
        // original: text === textAfterDeletion → completed; text !== textBeforeDeletion → must_undo
        const before = goal.textBeforeDeletion ?? goal.initialCode ?? goal.textBeforeUpdate;
        const after = goal.textAfterDeletion ?? goal.expectedCode ?? goal.textAfterUpdate;
        if (after !== undefined && text === after) return 'completed';
        if (before !== undefined && text !== before) return 'must_undo';
        return 'incomplete';
      }
      default:
        return 'incomplete';
    }
  }

  /** Original "failed" branch: new goal (next in list, or regenerated) + text reset. */
  private handleFailedGoal(): void {
    this.failures++;
    const hardCoded =
      this.config.nextGoalStrategy === 'hardCoded' ||
      (this.config.nextGoalStrategy === undefined && !!this.config.hardCodedGoals);
    if (hardCoded) {
      // original: hardCodedGoals[goalsCompleted] — next in the list; the last
      // goal retries itself
      if (this.goalIndex + 1 < this.goals.length) this.goalIndex++;
      this.applyGoalStart(this.currentGoal!);
    } else {
      this.regenerateGoal();
    }
    this.goalStartTime = Date.now();
    this.keystrokesSinceLastTarget = [];
    this.goalStatus = 'incomplete';
    this.state.undoStack = [];
  }

  private regenerateGoal(): void {
    // Keep the same goal slot but refresh its expected state from a fresh
    // generation using the current state as seed context.
    const idx = this.goalIndex;
    const goal = this.currentGoal;
    if (!goal) return;
    try {
      // Deterministic seed (session seed + slot + failure count): a replay of
      // the same keys must regenerate the SAME goal in every run (keyseq
      // generator, browser, TUI). Date.now() here made failed-goal replays
      // irreproducible and un-winnable by precomputed key sequences.
      const rng = createRng((((this.seed ^ ((idx + 1) * 2654435761)) >>> 0) + this.failures) >>> 0);
      const builder = GoalBuilder.fromState(this.state);
      const startCursor = builder.getCursor();
      const names = this.config.goalAdders ?? [strategyToAdder(this.config.nextGoalStrategy ?? 'close')];
      const adder = createAdder(pick(rng, names));
      const ctx: AdderContext = { builder, rng, baseText: this.config.text };
      let g: Goal | null = null;
      for (let i = 0; i < 10; i++) {
        const snap = builder.snapshot();
        try {
          const candidate = adder.addGoal(ctx);
          // Same degenerate-target guard as generateGoals: a target equal to
          // the start cursor completes on the first arbitrary key.
          if (
            candidate.type === 'cursor_position' &&
            candidate.target &&
            candidate.target.x === startCursor.x &&
            candidate.target.y === startCursor.y
          ) {
            throw new Error('cursor-position target equals start cursor');
          }
          g = candidate;
          break;
        } catch {
          // roll back partial mutations so the retry starts clean
          builder.restore(snap);
        }
      }
      if (g) {
        const fresh = { ...g, id: `regen-${idx}-${this.failures}` };
        this.goals[idx] = fresh;
        this.applyGoalStart(fresh);
        this.goalStartTime = Date.now();
        this.keystrokesSinceLastTarget = [];
      }
    } catch {
      // keep the original goal
    }
  }

  private checkBugs(prev: Pos): void {
    if (this.bugs.length === 0) return;
    const c = this.state.cursor;
    for (const bug of this.bugs) {
      // cursor entered the bug cell
      if (c.y === bug.y && c.x >= bug.x && c.x < bug.x + bug.width) {
        this.health = 0;
        this.status = 'lost';
        this.emitCallout('lose');
        return;
      }
      // a word motion crossed the bug horizontally on the same line
      if (
        c.y === bug.y &&
        prev.y === bug.y &&
        Math.min(prev.x, c.x) < bug.x + bug.width &&
        Math.max(prev.x, c.x) > bug.x &&
        Math.abs(c.x - prev.x) > 2
      ) {
        bug.hp -= 25;
        this.health = Math.max(0, this.health - 25);
        if (this.health <= 0) {
          this.status = 'lost';
          this.emitCallout('lose');
        }
      }
    }
  }

  private emitCallout(kind: CalloutKind): void {
    const text =
      kind === 'win' || kind === 'lose'
        ? EXTRA_CALLOUTS[kind][Math.floor(Math.random() * EXTRA_CALLOUTS[kind].length)]
        : makeCalloutText(kind);
    this.callouts.push({ kind, text, id: this.calloutId++ });
    if (this.callouts.length > 4) this.callouts.shift();
  }

  private notify(): void {
    this.onStateChange?.();
  }

  /** Autoplay a solution (for demos / minigame previews). */
  replaySolution(goal: Goal, delayMs = 180): Promise<void> {
    return new Promise((resolve) => {
      let i = 0;
      const step = () => {
        if (i >= goal.solution.length) {
          resolve();
          return;
        }
        this.keyDown(goal.solution[i++]);
        setTimeout(step, delayMs);
      };
      step();
    });
  }
}
// commit-41: feat(game): GameSession with goal chain management

// commit-42: feat(game): goal generation with adder rotation

// commit-43: feat(game): document pool rotation (maxGoalsPerTex

// commit-44: feat(game): bug spawning (on_long_lines strategy)

// commit-45: feat(game): scoring system (perfect/great/good/neg

// commit-46: feat(game): goal status (completed/failed/must_und

// commit-47: feat(game): applyGoalStart with cursor/mode restor

// commit-48: feat(game): regenerateGoal on failure with determi

// commit-49: feat(game): command-line cleanup on goal boundary

// commit-50: feat(game): keystroke recording (capped at 31)

// commit-41: feat(game): GameSession with goal chain management

// commit-42: feat(game): goal generation with adder rotation

// commit-43: feat(game): document pool rotation (maxGoalsPerTex

// commit-44: feat(game): bug spawning (on_long_lines strategy)

// commit-45: feat(game): scoring system (perfect/great/good/neg

// commit-46: feat(game): goal status (completed/failed/must_und

// commit-47: feat(game): applyGoalStart with cursor/mode restor

// commit-48: feat(game): regenerateGoal on failure with determi

// commit-49: feat(game): command-line cleanup on goal boundary

// commit-50: feat(game): keystroke recording (capped at 31)

// commit-41: feat(game): GameSession with goal chain management

// commit-42: feat(game): goal generation with adder rotation

// commit-43: feat(game): document pool rotation (maxGoalsPerTex

// commit-44: feat(game): bug spawning (on_long_lines strategy)

// commit-45: feat(game): scoring system (perfect/great/good/neg

// commit-46: feat(game): goal status (completed/failed/must_und

// commit-47: feat(game): applyGoalStart with cursor/mode restor

// commit-48: feat(game): regenerateGoal on failure with determi

// commit-49: feat(game): command-line cleanup on goal boundary

// commit-50: feat(game): keystroke recording (capped at 31)

// commit-41: feat(game): GameSession with goal chain management

// commit-42: feat(game): goal generation with adder rotation

// commit-43: feat(game): document pool rotation (maxGoalsPerTex

// commit-44: feat(game): bug spawning (on_long_lines strategy)

// commit-45: feat(game): scoring system (perfect/great/good/neg

// commit-46: feat(game): goal status (completed/failed/must_und

// commit-47: feat(game): applyGoalStart with cursor/mode restor

// commit-48: feat(game): regenerateGoal on failure with determi

// commit-49: feat(game): command-line cleanup on goal boundary

// commit-50: feat(game): keystroke recording (capped at 31)

// commit-203: fix(engine): goal target equals start cursor guard

// commit-211: fix(engine): '_' motion first non-blank

// commit-219: fix: goal callout wiggle animation

// commit-227: fix: practice skill list 'all' category

// commit-235: feat: practice heatmap tooltip

// commit-243: feat: full Playwright journey (128 steps)

// commit-250: feat: stats command mastery percentage

// commit-270: fix(engine): deterministic regenGoal, split count 

// c40: feat(game): GameSession with goal chain management

// c41: feat(game): goal generation with adder rotation

// c42: feat(game): document pool rotation (maxGoalsPerTex

// c43: feat(game): bug spawning (on_long_lines strategy)

// c44: feat(game): scoring system (perfect/great/good/neg

// c45: feat(game): goal status (completed/failed/must_und

// c46: feat(game): applyGoalStart with cursor/mode restor

// c47: feat(game): regenerateGoal on failure with determi

// c48: feat(game): command-line cleanup on goal boundary

// c49: feat(game): keystroke recording (capped at 31)

// c203: fix(engine): goal target equals start cursor guard

// c211: fix(engine): '_' motion first non-blank

// c219: fix: goal callout wiggle animation

// c227: fix: practice skill list 'all' category

// c235: feat: practice heatmap tooltip

// c243: feat: full Playwright journey (128 steps)

// c250: feat: stats command mastery percentage

// c268: fix(engine): deterministic regenGoal, split count 
