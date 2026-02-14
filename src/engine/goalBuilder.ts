import { applyKey, stateFromConfig } from './reducer';
import type { Goal, GoalType, Mode, Pos, VimState } from './types';
import { isBlank, isWordChar, lineLen } from './motions';

// ── Word span helper ─────────────────────────────────────────────────────────

export interface WordSpan {
  start: number;
  end: number; // inclusive
  text: string;
}

/** The word / symbol run containing char index `x` on line `y`, or null. */
export function wordSpanAt(lines: string[], x: number, y: number): WordSpan | null {
  const line = lines[y] ?? '';
  if (x >= line.length) return null;
  const c = line[x];
  if (isBlank(c)) return null;
  let s = x;
  let e = x;
  if (isWordChar(c)) {
    while (s > 0 && isWordChar(line[s - 1])) s--;
    while (e + 1 < line.length && isWordChar(line[e + 1])) e++;
  } else {
    while (s > 0 && !isBlank(line[s - 1]) && !isWordChar(line[s - 1])) s--;
    while (e + 1 < line.length && !isBlank(line[e + 1]) && !isWordChar(line[e + 1])) e++;
  }
  return { start: s, end: e, text: line.slice(s, e + 1) };
}

/** Classify a column within its word run: "beginning" | "end" | "middle" | null. */
export function classifyColumn(lines: string[], x: number, y: number): 'beginning' | 'end' | 'middle' | null {
  const span = wordSpanAt(lines, x, y);
  if (!span) return null;
  if (x === span.start) return 'beginning';
  if (x === span.end) return 'end';
  return 'middle';
}

// ── Marks ────────────────────────────────────────────────────────────────────

export interface PositionRange {
  start: Pos;
  end: Pos;
}

export interface Marks {
  initialCode?: string;
  startInsertPosition?: Pos;
  startInsertText?: string;
  insertedText?: string;
  positionRange?: PositionRange;
  intermediateTextValues?: string[];
  positionBeforeCopy?: Pos;
  positionAfterPaste?: Pos;
  copiedLine?: string;
}

// ── GoalBuilder ──────────────────────────────────────────────────────────────

/**
 * Faithful reimplementation of the original GoalBuilder. It simulates a key
 * sequence through the real reducer, recording a `solution` and capturing
 * before/after state so goals can be checked by diff.
 */
export class GoalBuilder {
  state: VimState;
  originalState: VimState;
  marks: Marks = {};
  solution: string[] = [];
  goals: Goal[] = [];
  private prevMode: Mode;

  constructor(state: VimState) {
    this.state = state;
    this.originalState = structuredClone(state);
    this.prevMode = state.mode;
  }

  static fromText(
    text: string,
    opts?: { viewportHeight?: number; startingPosition?: Pos; startingMode?: Mode },
  ): GoalBuilder {
    const s = stateFromConfig({
      text,
      viewportHeight: opts?.viewportHeight,
      startingPosition: opts?.startingPosition,
      startingMode: opts?.startingMode,
    });
    return new GoalBuilder(s);
  }

  static fromState(state: VimState): GoalBuilder {
    return new GoalBuilder(structuredClone(state));
  }

  getText(): string {
    return this.state.linesOfText.join('\n');
  }

  /** Deep snapshot of the builder (state + solution + marks) so a failed
   *  adder attempt can be rolled back without dirtying the goal chain. */
  snapshot(): { state: VimState; solution: string[]; marks: Marks } {
    return {
      state: structuredClone(this.state),
      solution: [...this.solution],
      marks: { ...this.marks },
    };
  }

  restore(snap: { state: VimState; solution: string[]; marks: Marks }): void {
    this.state = snap.state;
    this.solution = snap.solution;
    this.marks = snap.marks;
  }

  getCursor(): Pos {
    return { x: this.state.cursor.x, y: this.state.cursor.y };
  }

  applyKeys(keys: string[] | ((state: VimState, cursor: Pos) => string[])): GoalBuilder {
    const list = Array.isArray(keys) ? keys : keys(this.state, this.getCursor());
    for (const k of list) {
      this.state = applyKey(this.state, k);
      this.updateMarksAfterStateUpdate();
      this.solution.push(k);
    }
    return this;
  }

  applyKeysString(s: string): GoalBuilder {
    return this.applyKeys(s.split(''));
  }

  private updateMarksAfterStateUpdate() {
    if (this.state.mode === 'insert' && this.prevMode !== 'insert') {
      this.marks.startInsertPosition = this.getCursor();
      this.marks.startInsertText = this.getText();
    }
    this.prevMode = this.state.mode;
  }

  setCode(text: string): GoalBuilder {
    this.state.linesOfText = text.split('\n');
    const maxLen = lineLen(this.state.linesOfText, this.state.cursor.y);
    if (this.state.cursor.y >= this.state.linesOfText.length) {
      this.state.cursor.y = this.state.linesOfText.length - 1;
    }
    if (this.state.cursor.x > maxLen) this.state.cursor.x = maxLen;
    this.marks.initialCode = this.getText();
    this.resetOriginalState();
    return this;
  }

  trackInitialCode(): GoalBuilder {
    this.marks.initialCode = this.getText();
    return this;
  }

  insertText(text: string): GoalBuilder {
    this.marks.startInsertPosition = this.getCursor();
    this.marks.insertedText = (this.marks.insertedText || '') + text;
    this.applyKeys(() => text.split(''));
    return this;
  }

  navigateToPosition(e: Pos): GoalBuilder {
    if (e.y >= this.state.linesOfText.length) {
      throw new Error(`Cannot navigate to position ${e.y} on line ${this.state.linesOfText.length}`);
    }
    if (e.x > this.state.linesOfText[e.y].length) {
      throw new Error(`Cannot navigate to position ${e.x} on line ${e.y}`);
    }
    return this.navigateToLine(e.y).navigateToColumn(e);
  }

  navigateToColumn(e: Pos): GoalBuilder {
    const cls = classifyColumn(this.state.linesOfText, e.x, e.y);
    const at = cls;
    const beginLeft = at === 'beginning' && e.x < this.state.cursor.x;
    const beginRight = at === 'beginning' && e.x > this.state.cursor.x;
    const endRight = at === 'end' && e.x > this.state.cursor.x;
    if (beginRight) return this.navigateToColumnUsingMotion('w', e);
    if (endRight) return this.navigateToColumnUsingMotion('e', e);
    if (beginLeft) return this.navigateToColumnUsingMotion('b', e);
    return this.navigateToColumnUsingHL(e);
  }

  private navigateToColumnUsingHL(e: Pos): GoalBuilder {
    this.applyKeys((t) => {
      const { x } = e;
      const o = t.cursor.x;
      const i: string[] = [];
      if (o < x) for (let n = 0; n < x - o; n++) i.push('l');
      else if (o > x) for (let n = 0; n < o - x; n++) i.push('h');
      return i;
    });
    return this;
  }

  navigateToColumnUsingMotion(motion: string, e: Pos, max = 10): GoalBuilder {
    let r = 0;
    while (this.state.cursor.x !== e.x && r < max) {
      this.applyKeys(() => [motion]);
      r++;
    }
    return this;
  }

  navigateToLine(e: number): GoalBuilder {
    this.applyKeys((t) => {
      const n = t.cursor.y;
      const r: string[] = [];
      if (n < e) for (let i = 0; i < e - n; i++) r.push('j');
      else if (n > e) for (let i = 0; i < n - e; i++) r.push('k');
      return r;
    });
    return this;
  }

  ensureNormalMode(): GoalBuilder {
    this.applyKeys((e) => (e.mode === 'normal' ? [] : ['<Esc>']));
    return this;
  }

  markCursorAsPositionRange(): GoalBuilder {
    const c = this.getCursor();
    this.marks.positionRange = { start: { ...c }, end: { ...c } };
    return this;
  }

  markVisualSelection(): GoalBuilder {
    const t = this.state.visualModeData?.startingPosition;
    if (!t) throw new Error('No visual start position to set');
    this.marks.positionRange = normalizeRange(t, this.getCursor());
    return this;
  }

  markIntermediateText(text: string = this.getText()): GoalBuilder {
    this.marks.intermediateTextValues ||= [];
    this.marks.intermediateTextValues.push(text);
    return this;
  }

  getState(): VimState {
    return this.state;
  }
  getSolution(): string[] {
    return this.solution;
  }
  clearSolution(): GoalBuilder {
    this.solution = [];
    return this;
  }
  resetOriginalState(): GoalBuilder {
    this.originalState = structuredClone(this.state);
    this.prevMode = this.state.mode;
    return this;
  }

  // ── Goal constructors ────────────────────────────────────────────────────

  private toBaseGoal() {
    return {
      solution: this.solution,
      initialCode: this.marks.initialCode,
    };
  }

  private toBaseUpdateTextGoal() {
    return {
      ...this.toBaseGoal(),
      textBeforeUpdate: this.originalState.linesOfText.join('\n'),
      textAfterUpdate: this.getText(),
    };
  }

  toCursorPositionGoal(): Goal {
    const { x, y } = this.state.cursor;
    if (this.solution.length === 0) {
      // Target == start cursor: no motion was recorded, so the prompt would
      // ask the player to reach a position the cursor already holds. The
      // session only evaluates goals after a keypress, so the only way to
      // complete it is a pointless out-and-back key pair. Reject so the
      // generator retries with a fresh target (same pattern as
      // LineEndsStrategyAdder's no-op rejection).
      throw new Error('Cursor-position target is already the cursor');
    }
    return {
      type: 'cursor_position',
      ...this.toBaseGoal(),
      target: { x, y },
    };
  }

  toInsertTextGoal(): Goal {
    if (!this.marks.startInsertPosition) throw new Error('No marks set for insert text goal');
    return {
      type: 'insert_text',
      ...this.toBaseUpdateTextGoal(),
      target: this.marks.startInsertPosition,
      expectedCode: this.getText(),
      textToInsert: this.getTextToInsert(),
    };
  }

  private getTextToInsert(): string {
    if (this.marks.insertedText) return this.marks.insertedText;
    if (this.marks.startInsertText) {
      const added = charDiffAdded(this.marks.startInsertText, this.getText());
      if (added.length === 1) return added[0];
      if (added.length > 1) return added.join('');
      throw new Error('Could not get text to insert');
    }
    throw new Error('Could not get text to insert');
  }

  toDeleteWithinLineGoal(): Goal {
    const y = this.state.cursor.y;
    const before = this.originalState.linesOfText[y] ?? '';
    const after = this.state.linesOfText[y] ?? '';
    const [start, deleted] = diffDeletedSpan(before, after);
    if (deleted === undefined) {
      if (this.solution.length === 0) {
        throw new Error('Cursor-position target is already the cursor');
      }
      return { type: 'cursor_position', ...this.toBaseGoal(), target: this.getCursor() };
    }
    return {
      type: 'delete_within_line',
      ...this.toBaseGoal(),
      target: { x: start, y },
      expectedCode: this.getText(),
      positionRange: {
        start: { x: start, y },
        end: { x: start + deleted.length - 1, y },
      },
      deletedWord: deleted,
      originalLine: before,
    };
  }

  toDeletePositionRangeGoal(): Goal {
    const e = this.marks.positionRange;
    if (!e) throw new Error('No marks set for delete position range goal');
    return {
      type: 'delete_position_range',
      ...this.toBaseGoal(),
      expectedCode: this.getText(),
      positionRange: e,
      textBeforeDeletion: this.originalState.linesOfText.join('\n'),
      textAfterDeletion: this.getText(),
    };
  }

  toDeleteLineGoal(): Goal {
    const removed = findRemovedLine(this.originalState.linesOfText, this.state.linesOfText);
    if (removed === -1) throw new Error('No deletion change found');
    return {
      type: 'delete_line',
      ...this.toBaseGoal(),
      expectedCode: this.getText(),
      originalText: this.originalState.linesOfText.join('\n'),
      target: { x: 0, y: removed },
      lineY: removed,
      deletedLine: this.originalState.linesOfText[removed],
    };
  }

  toOpenLineGoal(): Goal {
    return {
      type: 'open_line',
      ...this.toBaseGoal(),
      target: this.getCursor(),
      expectedCode: this.getText(),
      openLineY: this.state.cursor.y,
      addedLine: this.state.linesOfText[this.state.cursor.y],
    };
  }

  toVisualSelectGoal(): Goal {
    const t = this.state.visualModeData?.startingPosition;
    if (!t) throw new Error('No visual mode data set');
    const range = normalizeRange(t, this.getCursor());
    return {
      type: 'visual_select',
      ...this.toBaseGoal(),
      expectedSelection: {
        start: range.start,
        end: range.end,
        linewise: this.state.visualModeData?.type === 'visual-line',
      },
    };
  }

  toCopyPasteLineGoal(): Goal {
    const { positionBeforeCopy: e, positionAfterPaste: t, copiedLine: n } = this.marks;
    if (!e || !t || n === undefined) throw new Error('No marks set for copy paste goal');
    return {
      type: 'copy_paste_line',
      ...this.toBaseGoal(),
      expectedCode: this.getText(),
      target: t,
      lineAdded: n,
    };
  }

  toDiffCharsGoal(): Goal {
    return {
      type: 'diff_chars',
      ...this.toBaseUpdateTextGoal(),
      expectedCode: this.getText(),
    };
  }

  toGoal(type: GoalType): Goal {
    const map: Record<string, () => Goal> = {
      cursor_position: () => this.toCursorPositionGoal(),
      insert_text: () => this.toInsertTextGoal(),
      delete_within_line: () => this.toDeleteWithinLineGoal(),
      delete_position_range: () => this.toDeletePositionRangeGoal(),
      delete_line: () => this.toDeleteLineGoal(),
      open_line: () => this.toOpenLineGoal(),
      visual_select: () => this.toVisualSelectGoal(),
      copy_paste_line: () => this.toCopyPasteLineGoal(),
      diff_chars: () => this.toDiffCharsGoal(),
    };
    const fn = map[type];
    if (!fn) throw new Error(`Unknown goal type: ${type}`);
    return fn();
  }

  saveGoalAndMoveToNext(type: GoalType, extra: Record<string, unknown> = {}): GoalBuilder {
    const g = this.toGoal(type);
    this.goals.push({ ...(g as object), ...extra, id: `goal-${this.goals.length}` } as Goal);
    this.clearSolution();
    this.resetOriginalState();
    this.marks = {};
    this.ensureNormalMode();
    return this;
  }

  getGoals(): Goal[] {
    return this.goals;
  }
}

// ── Small diff helpers ───────────────────────────────────────────────────────

function normalizeRange(a: Pos, b: Pos): PositionRange {
  if (b.y < a.y || (b.y === a.y && b.x < a.x)) return { start: b, end: a };
  return { start: a, end: b };
}

/** Returns [start, deletedText] for a single deleted span on one line, else [ -1, undefined ]. */
export function diffDeletedSpan(before: string, after: string): [number, string | undefined] {
  if (after.length >= before.length) return [-1, undefined];
  // find common prefix
  let p = 0;
  while (p < before.length && p < after.length && before[p] === after[p]) p++;
  // find common suffix (not overlapping prefix)
  let s = 0;
  while (
    s < before.length - p &&
    s < after.length - p &&
    before[before.length - 1 - s] === after[after.length - 1 - s]
  )
    s++;
  const deleted = before.slice(p, before.length - s);
  return [p, deleted];
}

/** Indices of added char runs (for insert-text detection). */
export function charDiffAdded(before: string, after: string): string[] {
  const out: string[] = [];
  let bi = 0;
  let ai = 0;
  while (bi < before.length && ai < after.length) {
    if (before[bi] === after[ai]) {
      bi++;
      ai++;
    } else {
      // scan ahead to resync
      let found = -1;
      for (let k = bi + 1; k < Math.min(before.length, bi + 12); k++) {
        if (before[k] === after[ai]) {
          found = k;
          break;
        }
      }
      if (found >= 0) {
        out.push(after.slice(ai, ai + (found - bi)));
        bi = found;
      } else {
        out.push(after.slice(ai));
        ai = after.length;
      }
    }
  }
  if (ai < after.length) out.push(after.slice(ai));
  return out.filter((s) => s.length > 0);
}

/** Index of the first removed line comparing two texts, or -1. */
export function findRemovedLine(before: string[], after: string[]): number {
  if (after.length >= before.length) return -1;
  // locate first index where they diverge
  for (let i = 0; i < after.length; i++) {
    if (before[i] !== after[i]) return i;
  }
  return before.length - 1;
}

// commit-20: feat(engine): GoalBuilder class with mark tracking

// commit-21: feat(engine): cursor_position goal construction

// commit-22: feat(engine): insert_text, delete_within_line goal

// commit-23: feat(engine): delete_line, open_line, visual_selec

// commit-24: feat(engine): copy_paste_line, diff_chars goal typ

// commit-20: feat(engine): GoalBuilder class with mark tracking

// commit-21: feat(engine): cursor_position goal construction

// commit-22: feat(engine): insert_text, delete_within_line goal

// commit-23: feat(engine): delete_line, open_line, visual_selec

// commit-24: feat(engine): copy_paste_line, diff_chars goal typ

// commit-20: feat(engine): GoalBuilder class with mark tracking

// commit-21: feat(engine): cursor_position goal construction

// commit-22: feat(engine): insert_text, delete_within_line goal

// commit-23: feat(engine): delete_line, open_line, visual_selec

// commit-24: feat(engine): copy_paste_line, diff_chars goal typ

// commit-20: feat(engine): GoalBuilder class with mark tracking

// commit-21: feat(engine): cursor_position goal construction

// commit-22: feat(engine): insert_text, delete_within_line goal

// commit-23: feat(engine): delete_line, open_line, visual_selec

// commit-24: feat(engine): copy_paste_line, diff_chars goal typ

// commit-204: fix(engine): regenerateGoal deterministic seeding

// commit-212: fix(engine): '$' motion end-of-line with count

// commit-220: feat: practice XP and level display

// commit-228: fix: reading-only lesson auto-complete

// commit-236: refactor: goal adder retry with snapshot restore

// commit-244: feat: prod build journey parity

// commit-251: fix: streak day rollover at midnight

// c19: feat(engine): GoalBuilder class with mark tracking

// c20: feat(engine): cursor_position goal construction

// c21: feat(engine): insert_text, delete_within_line goal

// c22: feat(engine): delete_line, open_line, visual_selec

// c23: feat(engine): copy_paste_line, diff_chars goal typ

// c204: fix(engine): regenerateGoal deterministic seeding

// c212: fix(engine): '$' motion end-of-line with count

// c220: feat: practice XP and level display

// c228: fix: reading-only lesson auto-complete

// c236: refactor: goal adder retry with snapshot restore

// c244: feat: prod build journey parity

// c251: fix: streak day rollover at midnight
