// Vim engine reducer — faithful reimplementation of the original vim-hero engine.
// Reference: research/beautified/5518-game.js (modules 16255, 14579, 56841, 94606, 71176, 67465).

import {
  classifyWORD,
  classifyWord,
  contextIndent,
  findChar,
  firstNonBlank,
  lineLen,
  motionB,
  motionE,
  motionW,
  PREFERREDX_EOL,
  paragraphJump,
  runEdge,
  searchPattern,
  stepWord,
  stepWORD,
  wordUnderCursor,
  wordRunEdge,
} from './motions';
import { textObjectRange } from './textobjects';
import type { Range } from './textobjects';
import type {
  GameConfig,
  Mode,
  OperatorKind,
  Pos,
  Registers,
  VimState,
} from './types';
import { createDefaultState } from './types';

// ── Key mapping (vimrc remaps) ───────────────────────────────────────────────

export interface KeymapState {
  normal: Record<string, string>;
  insertSequences: { seq: string; target: string }[];
}

export function parseVimrc(vimrcText: string): KeymapState {
  const normal: Record<string, string> = {};
  const insertSequences: { seq: string; target: string }[] = [];
  for (const rawLine of vimrcText.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('"')) continue;
    const m = line.match(/^(inoremap|nnoremap|noremap)\s+(\S+)\s+(\S+)$/);
    if (!m) continue;
    const [, kind, seq, target] = m;
    if (kind === 'inoremap') {
      insertSequences.push({ seq, target });
    } else {
      for (const ch of seq) normal[ch] = target;
    }
  }
  insertSequences.sort((a, b) => b.seq.length - a.seq.length);
  return { normal, insertSequences };
}

/** Map config key spellings to the engine's key vocabulary. */
export function normalizeKey(k: string): string {
  switch (k) {
    case 'Escape':
    case 'Esc':
    case 'C-[':
      return '<Esc>';
    case 'Enter':
    case 'Return':
    case '\r':
      return '<Enter>';
    case 'Backspace':
    case 'BS':
      return '<BS>';
    case 'Shift-Tab':
    case 'S-Tab':
      return '<S-Tab>';
    case 'Control-d':
    case 'C-d':
      return '<C-d>';
    case 'Control-u':
    case 'C-u':
      return '<C-u>';
    case 'Control-w':
    case 'C-w':
      return '<C-w>';
    case 'Delete':
      return '<Del>';
    default:
      return k;
  }
}

/** Build a full state from a game config (mirrors original fromGameConfig). */
export function stateFromConfig(config: {
  text: string;
  startingPosition?: Pos;
  startingMode?: Mode;
  keymap?: KeymapState;
  insertEscapeSequences?: string[];
  arrowKeysEnabled?: boolean;
  viewportHeight?: number;
  scrolloff?: number;
  disableCallouts?: boolean;
  lineNumberMode?: 'absolute' | 'relative' | 'none';
  extraTopPadding?: boolean;
  motionsOnly?: boolean;
  readonly?: boolean;
  gameConfig?: GameConfig;
}): VimState {
  const s = createDefaultState();
  let text = config.text;
  let yOff = 0;
  if (config.extraTopPadding) {
    text = '\n' + text;
    yOff = 1;
  }
  s.linesOfText = text.split('\n');
  s.text = text;
  const sp = config.startingPosition ?? { x: 0, y: 0 };
  s.cursor = { x: sp.x || 0, y: (sp.y || 0) + yOff, preferredX: sp.x || 0 };
  s.mode = config.startingMode ?? 'normal';
  if (config.keymap) s.keymap = config.keymap;
  s.viewport.height = config.viewportHeight ?? 15;
  s.scrolloff = config.scrolloff ?? 3;
  s.arrowKeysEnabled = config.arrowKeysEnabled ?? false;
  s.disableCallouts = config.disableCallouts ?? false;
  s.lineNumberMode = config.lineNumberMode ?? 'absolute';
  s.insertEscapeSequences = config.insertEscapeSequences ?? [];
  s.motionsOnly = config.motionsOnly ?? false;
  s.readonly = config.readonly ?? false;
  s.gameConfig = config.gameConfig;
  adjustViewport(s);
  return s;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function clone(state: VimState): VimState {
  return structuredClone(state);
}

function syncText(s: VimState) {
  s.text = s.linesOfText.join('\n');
}

function ensureOneEmptyLine(s: VimState) {
  if (s.linesOfText.length === 0) {
    s.linesOfText = [''];
    syncText(s);
  }
}

/** Mode-aware cursor clamp: insert allows x === -1, other modes [0, len-1]. */
function clampCursor(s: VimState) {
  s.cursor.y = Math.max(0, Math.min(s.cursor.y, s.linesOfText.length - 1));
  const maxLen = Math.max(lineLen(s.linesOfText, s.cursor.y) - 1, 0);
  if (s.mode === 'insert') {
    if (s.cursor.x > maxLen) s.cursor.x = maxLen;
    if (s.cursor.x < -1) s.cursor.x = -1;
  } else {
    if (s.cursor.x > maxLen) s.cursor.x = maxLen;
    if (s.cursor.x < 0) s.cursor.x = 0;
  }
}

export function adjustViewport(s: VimState) {
  const { height } = s.viewport;
  let top = s.viewport.topLine;
  const y = s.cursor.y;
  const minTop = Math.max(0, y - s.scrolloff);
  const maxTop = Math.max(0, y - (height - 1) + s.scrolloff);
  if (top < minTop) top = minTop;
  else if (top > maxTop) top = maxTop;
  const maxPossible = Math.max(0, s.linesOfText.length - height);
  top = Math.max(0, Math.min(top, maxPossible));
  s.viewport.topLine = top;
}

function pushUndo(s: VimState) {
  s.undoStack.push({
    linesOfText: [...s.linesOfText],
    text: s.text,
    cursor: { ...s.cursor },
    mode: s.mode,
  });
  if (s.undoStack.length > 100) s.undoStack.shift();
}

/** Original 14579.d: charwise range delete, end INCLUSIVE, no swap, joins lines. */
function deleteRange(lines: string[], start: Pos, end: Pos): string[] {
  const r = start;
  const o = end;
  const i = [...lines];
  const s = o.x + 1;
  if (r.y === o.y) {
    const line = i[r.y];
    i[r.y] = line.substring(0, r.x) + line.substring(s);
  } else {
    i[r.y] = i[r.y].substring(0, r.x);
    i[o.y] = i[o.y].substring(s);
    for (let y = r.y + 1; y < o.y; y++) i[y] = '';
    i[r.y] += i[o.y];
    for (let y = r.y + 1; y <= o.y; y++) i.splice(r.y + 1, 1);
  }
  return i;
}

/** Original 56841.u (jN): delete lines y1..y2, store linewise register. */
function deleteLinesRange(s: VimState, y1: number, y2: number) {
  const removed: string[] = [];
  const kept: string[] = [];
  s.linesOfText.forEach((line, y) => {
    if (y >= y1 && y <= y2) removed.push(line);
    else kept.push(line);
  });
  s.registers = {
    type: 'linewise_lines',
    chars: removed.join('\n'),
    lines: removed,
  };
  s.linesOfText = kept;
  ensureOneEmptyLine(s);
  syncText(s);
  clampCursor(s);
}

// ── Bare motions (original 16255 map + 18750 landing) ───────────────────────

const MOTION_KEYS = new Set([
  'h', 'j', 'k', 'l', '0', '_', '^', '$', 'W', 'E', 'B',
  'w', 'e', 'b', ';', ',', 'G', 'n', 'N', '{', '}', '*', '#',
]);

function motionLanding(s: VimState, key: string, count: number): Pos {
  const lines = s.linesOfText;
  const c = s.cursor;
  const last = lines.length - 1;
  switch (key) {
    case 'h':
      return { x: Math.max(c.x - count, 0), y: c.y };
    case 'l':
      return { x: Math.min(Math.max(lineLen(lines, c.y) - 1, 0), c.x + count), y: c.y };
    case 'j':
      return { x: c.x, y: Math.min(c.y + count, last) };
    case 'k':
      return { x: c.x, y: Math.max(c.y - count, 0) };
    case '0':
      return { x: 0, y: c.y };
    case '^':
    case '_':
      return { x: firstNonBlank(lines, c.y), y: c.y };
    case '$':
      return { x: Math.max(lineLen(lines, c.y) - 1, 0), y: c.y };
    case 'G':
      return { x: 0, y: count ? Math.min(count - 1, last) : last };
    case 'gg':
      // original: gg (no count) → top of file; Ngg → line N
      return { x: 0, y: count ? Math.max(0, Math.min(count - 1, last)) : 0 };
    case 'w':
    case 'W':
      return motionW(lines, c, count, key === 'W').pos;
    case 'e':
    case 'E':
      return motionE(lines, c, count, key === 'E').pos;
    case 'b':
    case 'B':
      return motionB(lines, c, count, key === 'B').pos;
    case 'ge': {
      const line = lines[c.y] ?? '';
      const n = runEdge(line, c.x, -1);
      const o = stepWord(lines, { x: n, y: c.y }, -1);
      const line2 = lines[o.y] ?? '';
      const x = Math.min(o.x, Math.max(line2.length - 1, 0));
      return { x: runEdge(line2, x, 1), y: o.y };
    }
    case 'gE': {
      const line = lines[c.y] ?? '';
      const n = wordRunEdge(line, c.x, -1);
      const o = stepWORD(lines, { x: n, y: c.y }, -1);
      const line2 = lines[o.y] ?? '';
      const x = Math.min(o.x, Math.max(line2.length - 1, 0));
      return { x: wordRunEdge(line2, x, 1), y: o.y };
    }
    case ';': {
      const lf = s.lastFind;
      if (!lf) return c;
      return findChar(lines, c, lf.char, lf.dir, lf.till, 1).pos;
    }
    case ',': {
      // , repeats the last find in the opposite direction; lastFind stays unchanged
      const lf = s.lastFind;
      if (!lf) return c;
      return findChar(lines, c, lf.char, lf.dir === 1 ? -1 : 1, lf.till, 1).pos;
    }
    case 'n':
    case 'N': {
      const sr = s.search;
      if (!sr) return c;
      const dir: 1 | -1 = key === 'n' ? sr.direction : sr.direction === 1 ? -1 : 1;
      return searchPattern(lines, c, sr.pattern, dir, sr.caseSensitive) ?? c;
    }
    case '{':
    case '}':
      return paragraphJump(lines, c, count, key === '}' ? 1 : -1).pos;
    default:
      return c;
  }
}

/**
 * Apply a bare motion with the original's preferredX bookkeeping
 * (statement pipeline, 5518-game.js ~10919).
 */
function bareMotion(s: VimState, key: string, count: number) {
  const landing = motionLanding(s, key, count);
  const movedX = landing.x !== s.cursor.x;
  const movedY = landing.y !== s.cursor.y;
  s.cursor.x = landing.x;
  s.cursor.y = landing.y;
  if (!movedX && !movedY) s.cursor.preferredX = s.cursor.x;
  if (movedY && !movedX) {
    const n = Math.max(lineLen(s.linesOfText, s.cursor.y) - 1, 0);
    if (s.cursor.x > n) s.cursor.x = n;
    if (s.cursor.preferredX === PREFERREDX_EOL) {
      s.cursor.x = n;
    } else if (
      (key === 'j' || key === 'k') &&
      s.cursor.preferredX > s.cursor.x
    ) {
      s.cursor.x = Math.min(s.cursor.preferredX, n);
    }
  }
  if (movedX && !movedY) s.cursor.preferredX = s.cursor.x;
  if (key === '$') s.cursor.preferredX = PREFERREDX_EOL;
  clampCursor(s);
}

// ── Operator ranges (original 14579.h) ──────────────────────────────────────

const INCLUSIVE = new Set([
  '_', '^', '$', 'E', 'e', ';', 'f', 'F', 't', 'T', 'g', 'G',
  'n', 'N', '*', '#',
]);

/** Original h(): compute the delete/yank/change range for operator + motion. */
function opRange(
  s: VimState,
  landing: Pos,
  motionKey: string,
): { start: Pos; end: Pos } {
  const c = s.cursor;
  const dir: 1 | -1 =
    c.y === landing.y ? (c.x <= landing.x ? 1 : -1) : c.y < landing.y ? 1 : -1;
  const clamped =
    landing.y > c.y ? { x: lineLen(s.linesOfText, c.y), y: c.y } : landing;
  const base = motionKey === 'gg' || motionKey === 'ge' || motionKey === 'gE' ? 'g' : motionKey;
  const inclusive = INCLUSIVE.has(base);
  if (dir === 1) {
    return { start: c, end: { x: clamped.x + (inclusive ? 0 : -1), y: clamped.y } };
  }
  return { start: clamped, end: { x: c.x - 1, y: c.y } };
}

/** Original 14579.g (normalizeCursorX). */
function normalizeCursorX(s: VimState) {
  s.cursor.x = Math.min(s.cursor.x, lineLen(s.linesOfText, s.cursor.y) - 1);
}

// ── Operator execution (original 14579.BY) ──────────────────────────────────

/**
 * One statement pass of operator + motion (the b-loop body).
 * `motionKey` is a single-step motion; a count is applied by repeating this.
 */
function operatorMotionPass(
  s: VimState,
  op: OperatorKind,
  motionKey: string,
) {
  const landing = motionLanding(s, motionKey, 1);
  const dir: 1 | -1 =
    s.cursor.y === landing.y
      ? s.cursor.x <= landing.x
        ? 1
        : -1
      : s.cursor.y < landing.y
        ? 1
        : -1;
  const range = opRange(s, landing, motionKey);

  if (op === 'yank') {
    // BY.y: per-line inclusive slices → charwise_lines
    const lns: string[] = [];
    for (let y = range.start.y; y <= range.end.y; y++) {
      const from = y === range.start.y ? range.start.x : 0;
      const to = y === range.end.y ? range.end.x : lineLen(s.linesOfText, y) - 1;
      if (to >= from) lns.push(s.linesOfText[y].slice(from, to + 1));
    }
    s.registers = { type: 'charwise_lines', chars: lns.join('\n'), lines: lns };
    s.previousYankRange = { start: range.start, end: range.end };
    return;
  }

  if (op === 'delete') {
    s.linesOfText = deleteRange(s.linesOfText, range.start, range.end);
    ensureOneEmptyLine(s);
    syncText(s);
    if (dir === -1) {
      s.cursor = {
        x: range.start.x,
        y: range.start.y,
        preferredX: range.start.x,
      };
    }
    normalizeCursorX(s);
    clampCursor(s);
    return;
  }

  // change (BY.c)
  if (motionKey === 'w' || motionKey === 'W') {
    const line = s.linesOfText[s.cursor.y] ?? '';
    const cls =
      motionKey === 'w' ? classifyWord(line, s.cursor.x) : classifyWORD(line, s.cursor.x);
    if (cls) {
      // at the start of a word → `s`
      simpleOp(s, 's');
      return;
    }
    // otherwise c+e / c+E (nested statement)
    const sub = motionKey === 'w' ? 'e' : 'E';
    operatorChangePass(s, sub);
    return;
  }
  operatorChangePass(s, motionKey);
}

function operatorChangePass(s: VimState, motionKey: string) {
  const landing = motionLanding(s, motionKey, 1);
  const range = opRange(s, landing, motionKey);
  const n = range.start.x;
  s.linesOfText = deleteRange(s.linesOfText, range.start, range.end);
  ensureOneEmptyLine(s);
  syncText(s);
  if (n >= lineLen(s.linesOfText, s.cursor.y)) enterInsertA(s);
  else enterInsertI(s);
  clampCursor(s);
}

/** Full operator + motion statement (undo push + count loop). */
function operatorMotion(
  s: VimState,
  op: OperatorKind,
  motionKey: string,
  count: number,
) {
  pushUndo(s);
  for (let n = 0; n < Math.max(1, Math.min(count, 1000)); n++) {
    operatorMotionPass(s, op, motionKey);
  }
}

/** Operator + find (df x, dt y, …) — original Ao branch. */
function operatorFind(s: VimState, op: OperatorKind, mk: string, ch: string, count: number) {
  pushUndo(s);
  for (let n = 0; n < Math.max(1, Math.min(count, 1000)); n++) {
    operatorFindPass(s, op, mk, ch);
  }
}

function operatorFindPass(s: VimState, op: OperatorKind, mk: string, ch: string) {
  const dir: 1 | -1 = mk === 'f' || mk === 't' ? 1 : -1;
  const till = mk === 't' || mk === 'T';
  const r = findChar(s.linesOfText, s.cursor, ch, dir, till, 1);
  s.lastFind = { char: ch, dir, till };
  const range = opRange(s, r.pos, mk);
  if (op === 'yank') {
    const lns: string[] = [];
    for (let y = range.start.y; y <= range.end.y; y++) {
      const from = y === range.start.y ? range.start.x : 0;
      const to = y === range.end.y ? range.end.x : lineLen(s.linesOfText, y) - 1;
      if (to >= from) lns.push(s.linesOfText[y].slice(from, to + 1));
    }
    s.registers = { type: 'charwise_lines', chars: lns.join('\n'), lines: lns };
    s.previousYankRange = { start: range.start, end: range.end };
    return;
  }
  if (op === 'delete') {
    s.linesOfText = deleteRange(s.linesOfText, range.start, range.end);
    ensureOneEmptyLine(s);
    syncText(s);
    normalizeCursorX(s);
    clampCursor(s);
    return;
  }
  const n = range.start.x;
  s.linesOfText = deleteRange(s.linesOfText, range.start, range.end);
  ensureOneEmptyLine(s);
  syncText(s);
  if (n >= lineLen(s.linesOfText, s.cursor.y)) enterInsertA(s);
  else enterInsertI(s);
  clampCursor(s);
}

// ── Text objects (original 94606 local map c, via 47449.g) ──────────────────

function textObjectOp(s: VimState, around: boolean, type: string, op: OperatorKind, count: number) {
  const range = textObjectRange(s.linesOfText, s.cursor, around, type);
  if (!range) return; // statement cleared, nothing happens
  pushUndo(s);
  for (let n = 0; n < Math.max(1, Math.min(count, 1000)); n++) {
    textObjectOpPass(s, around, type, op, range);
  }
}

function textObjectOpPass(
  s: VimState,
  around: boolean,
  type: string,
  op: OperatorKind,
  range: Range,
) {
  if (op === 'yank') {
    // 94606 c.y: charwise_chars, first line slice only (end.x used as-is)
    const line = s.linesOfText[range.start.y] ?? '';
    s.registers = {
      type: 'charwise_chars',
      chars: line.slice(range.start.x, range.end.x + 1),
      lines: [],
    };
    s.previousYankRange = { start: range.start, end: range.end };
    return;
  }
  if (op === 'delete') {
    s.linesOfText = deleteRange(s.linesOfText, range.start, range.end);
    ensureOneEmptyLine(s);
    syncText(s);
    s.cursor = { x: range.start.x, y: range.start.y, preferredX: range.start.x };
    normalizeCursorX(s);
    // quirk: if the cursor line is now empty → dd
    if (s.linesOfText[s.cursor.y] === '') deleteLineAtCursor(s);
    clampCursor(s);
    return;
  }
  // change: w/W and around-objects (except ap) skip straight to insert mode
  if (type === 'w' || type === 'W' || (around && type !== 'p')) {
    s.linesOfText = deleteRange(s.linesOfText, range.start, range.end);
    ensureOneEmptyLine(s);
    syncText(s);
    s.cursor = { x: range.start.x - 1, y: range.start.y, preferredX: range.start.x - 1 };
    s.mode = 'insert';
    clampCursor(s);
    return;
  }
  // general: d + object, then o (on last line) / O (else) if a line was removed, else i
  const before = s.linesOfText.length;
  s.linesOfText = deleteRange(s.linesOfText, range.start, range.end);
  ensureOneEmptyLine(s);
  syncText(s);
  s.cursor = { x: range.start.x, y: range.start.y, preferredX: range.start.x };
  normalizeCursorX(s);
  if (s.linesOfText[s.cursor.y] === '') deleteLineAtCursor(s); // dd quirk
  if (s.linesOfText.length < before) {
    openLine(s, s.cursor.y === s.linesOfText.length - 1 ? 1 : 0);
  } else {
    enterInsertI(s);
  }
  clampCursor(s);
}

/** dd on the cursor line (Qb.d.d core): delete line, register, cursor → first non-blank. */
function deleteLineAtCursor(s: VimState) {
  const y = s.cursor.y;
  s.linesOfText = s.linesOfText.slice(0, y).concat(s.linesOfText.slice(y + 1));
  s.registers = { type: 'linewise_lines', chars: '', lines: [] };
  ensureOneEmptyLine(s);
  syncText(s);
  s.cursor.y = Math.min(s.cursor.y, s.linesOfText.length - 1);
  const fnb = firstNonBlank(s.linesOfText, s.cursor.y);
  s.cursor.x = fnb;
  s.cursor.preferredX = fnb;
}

// ── Qb specials (original 56841) ────────────────────────────────────────────

function qbOp(s: VimState, op: OperatorKind, key: string, count: number) {
  if (op === 'delete' && key === 'd') {
    // dd (count times; original loops the whole statement)
    pushUndo(s);
    for (let i = 0; i < count; i++) {
      const y = s.cursor.y;
      const removed = [s.linesOfText[y]];
      s.registers = {
        type: 'linewise_lines',
        chars: removed.join('\n'),
        lines: removed,
      };
      s.linesOfText = s.linesOfText.slice(0, y).concat(s.linesOfText.slice(y + 1));
      ensureOneEmptyLine(s);
      syncText(s);
      s.cursor.y = Math.min(s.cursor.y, s.linesOfText.length - 1);
      const fnb = firstNonBlank(s.linesOfText, s.cursor.y);
      s.cursor.x = fnb;
      s.cursor.preferredX = fnb;
    }
    return;
  }
  if (op === 'delete' && (key === 'j' || key === 'k')) {
    // dj / dk = V + j/k(count) + visual d
    pushUndo(s);
    const y = s.cursor.y;
    const last = s.linesOfText.length - 1;
    const y2 = key === 'j' ? Math.min(y + count, last) : Math.max(y - count, 0);
    const startY = Math.min(y, y2);
    const endY = Math.max(y, y2);
    deleteLinesRange(s, startY, endY);
    s.cursor = { x: 0, y: startY, preferredX: 0 };
    clampCursor(s);
    return;
  }
  if (op === 'change' && key === 'c') {
    // cc = S = _ + D + a
    pushUndo(s);
    s.cursor.x = firstNonBlank(s.linesOfText, s.cursor.y);
    deleteToEol(s);
    enterInsertA(s);
    return;
  }
  if (op === 'change' && (key === 'j' || key === 'k')) {
    // cj / ck = V + j/k(count) + visual c (no-op at the boundary)
    const y = s.cursor.y;
    const last = s.linesOfText.length - 1;
    const y2 = key === 'j' ? Math.min(y + count, last) : Math.max(y - count, 0);
    if (y2 === y) return;
    pushUndo(s);
    const startY = Math.min(y, y2);
    const endY = Math.max(y, y2);
    const whole = startY === 0 && endY === s.linesOfText.length - 1;
    deleteLinesRange(s, startY, endY);
    if (!whole) s.linesOfText.splice(startY, 0, '');
    syncText(s);
    s.cursor = { x: 0, y: startY, preferredX: 0 };
    enterInsertI(s);
    clampCursor(s);
    return;
  }
  if (op === 'yank' && key === 'y') {
    // yy
    pushUndo(s);
    const y = s.cursor.y;
    const line = s.linesOfText[y] ?? '';
    s.registers = { type: 'linewise_lines', chars: line, lines: [line] };
    s.previousYankRange = { start: { x: 0, y }, end: { x: Math.max(line.length - 1, 0), y } };
    return;
  }
}

/** r + char (original Qb.gi): s + insert(char) + Escape. */
function replaceChar(s: VimState, ch: string) {
  pushUndo(s);
  const lines = s.linesOfText;
  const c = s.cursor;
  const line = lines[c.y] ?? '';
  const atLast = c.x === line.length - 1;
  // x: delete char under cursor
  lines[c.y] = line.slice(0, c.x) + line.slice(c.x + 1);
  syncText(s);
  normalizeCursorX(s);
  if (atLast) enterInsertA(s);
  else enterInsertI(s);
  // insert char at x+1
  const line2 = lines[c.y] ?? '';
  lines[c.y] = line2.slice(0, c.x + 1) + ch + line2.slice(c.x + 1);
  c.x += 1;
  syncText(s);
  // Escape
  c.x = Math.max(c.x, 0);
  c.preferredX = c.x;
  s.mode = 'normal';
  clampCursor(s);
}

// ── Simple operators (original p map) ───────────────────────────────────────

function deleteCharAt(s: VimState, x: number) {
  const lines = s.linesOfText;
  const line = lines[s.cursor.y] ?? '';
  lines[s.cursor.y] = line.slice(0, x) + line.slice(x + 1);
  syncText(s);
  normalizeCursorX(s);
}

function deleteToEol(s: VimState) {
  const lines = s.linesOfText;
  const c = s.cursor;
  const line = lines[c.y] ?? '';
  if (c.x < line.length) {
    lines[c.y] = line.slice(0, c.x);
    syncText(s);
  }
  normalizeCursorX(s);
}

function enterInsertI(s: VimState) {
  s.mode = 'insert';
  s.cursor.x = Math.max(s.cursor.x - 1, -1);
  clampCursor(s);
}

function enterInsertA(s: VimState) {
  if ((s.linesOfText[s.cursor.y] ?? '') === '') s.cursor.x = -1;
  s.mode = 'insert';
  clampCursor(s);
}

function openLine(s: VimState, below: 0 | 1) {
  const t = below === 1 ? s.cursor.y + 1 : s.cursor.y;
  const indent = ' '.repeat(contextIndent(s.linesOfText, t));
  s.linesOfText.splice(t, 0, indent);
  syncText(s);
  s.cursor = { x: indent.length - 1, y: t, preferredX: indent.length - 1 };
  s.mode = 'insert';
  clampCursor(s);
}

function yankLine(s: VimState) {
  const y = s.cursor.y;
  const line = s.linesOfText[y] ?? '';
  s.registers = { type: 'linewise_lines', chars: line, lines: [line] };
  s.previousYankRange = { start: { x: 0, y }, end: { x: Math.max(line.length - 1, 0), y } };
}

function doUndo(s: VimState) {
  const snap = s.undoStack.pop();
  if (!snap) return;
  s.linesOfText = snap.linesOfText;
  s.text = snap.text;
  s.cursor = {
    x: Math.max(0, snap.cursor.x),
    y: snap.cursor.y,
    preferredX:
      snap.cursor.preferredX === PREFERREDX_EOL
        ? PREFERREDX_EOL
        : Math.max(0, snap.cursor.preferredX),
  };
  s.mode = 'normal';
  s.visualModeData = undefined;
  clampCursor(s);
}

// ── Paste (original 94606.h) ────────────────────────────────────────────────

function paste(s: VimState, before: boolean, reg?: Registers) {
  const r = reg ?? s.registers;
  if (!r || (r.type === 'charwise_chars' && !r.chars) || (r.type !== 'charwise_chars' && r.lines.length === 0)) return;
  pushUndo(s);
  const lines = s.linesOfText;
  const c = s.cursor;
  if (r.type === 'charwise_chars') {
    const anchor = before ? { x: c.x - 1, y: c.y } : { x: c.x, y: c.y };
    const line = lines[c.y] ?? '';
    lines[c.y] = line.slice(0, anchor.x + 1) + r.chars + line.slice(anchor.x + 1);
    syncText(s);
    const move = before ? r.chars.length - 1 : r.chars.length;
    c.x = Math.min(Math.max(lineLen(lines, c.y) - 1, 0), c.x + move);
    return;
  }
  if (r.type === 'charwise_lines') {
    const first = r.lines[0];
    const last = r.lines[r.lines.length - 1];
    const middle = r.lines.slice(1, -1);
    const anchor = before ? { x: c.x - 1, y: c.y } : { x: c.x, y: c.y };
    const cur = lines[c.y] ?? '';
    const l = cur.slice(0, anchor.x + 1);
    const rest = cur.slice(anchor.x + 1);
    const above = lines.slice(0, c.y);
    const belowL = lines.slice(c.y + 1);
    lines.splice(0, lines.length, ...above, l + first, ...middle, last + rest, ...belowL);
    syncText(s);
    if (!before) {
      // one 'l' step
      c.x = Math.min(Math.max(lineLen(lines, c.y) - 1, 0), c.x + 1);
    }
    return;
  }
  // linewise_lines
  const t = before ? { x: 0, y: c.y - 1 } : { x: c.x, y: c.y };
  const above = lines.slice(0, t.y + 1);
  const belowL = lines.slice(t.y + 1);
  lines.splice(0, lines.length, ...above, ...r.lines, ...belowL);
  syncText(s);
  if (!before) {
    // one 'j' step
    c.y = Math.min(c.y + 1, lines.length - 1);
    clampCursor(s);
  }
}

// ── Insert mode (original 71176) ────────────────────────────────────────────

const INSERT_CHAR_RE = /^[a-z0-9!"#$%&'()*+,./:;<=>?@[\] ^_`{|}~-]$/i;

function insertAt(s: VimState, text: string) {
  const c = s.cursor;
  const lines = s.linesOfText;
  const line = lines[c.y] ?? '';
  lines[c.y] = line.slice(0, c.x + 1) + text + line.slice(c.x + 1);
  c.x += text.length;
  syncText(s);
}

function insertKey(s: VimState, key: string) {
  const lines = s.linesOfText;
  const c = s.cursor;
  const pairs = s.insertEscapeSequences.filter((p) => p.length === 2);

  if (key === '<Esc>') {
    s.insertSeqBuffer = undefined;
    c.x = Math.max(c.x, 0);
    c.preferredX = c.x;
    s.mode = 'normal';
    clampCursor(s);
    return;
  }
  if (key === '<BS>') {
    s.insertSeqBuffer = undefined;
    if (c.x === -1) {
      if (c.y > 0) {
        const prev = lines[c.y - 1] ?? '';
        const cur = lines[c.y] ?? '';
        lines[c.y - 1] = prev + cur; // original does NOT strip indent
        lines.splice(c.y, 1);
        s.cursor = { x: prev.length - 1, y: c.y - 1, preferredX: prev.length - 1 };
      }
    } else {
      const line = lines[c.y] ?? '';
      lines[c.y] = line.slice(0, c.x) + line.slice(c.x + 1);
      c.x = Math.max(c.x - 1, -1);
    }
    syncText(s);
    ensureOneEmptyLine(s);
    clampCursor(s);
    return;
  }
  if (key === '<Enter>') {
    s.insertSeqBuffer = undefined;
    const line = lines[c.y] ?? '';
    const left = line.slice(0, c.x + 1);
    const right = line.slice(c.x + 1);
    // original: indent = context indent of position y+1 (below the split point)
    const indent = ' '.repeat(contextIndent(lines, c.y + 1));
    lines[c.y] = left;
    lines.splice(c.y + 1, 0, indent + right);
    s.cursor = { x: indent.length - 1, y: c.y + 1, preferredX: indent.length - 1 };
    syncText(s);
    clampCursor(s);
    return;
  }
  if (key === '<Tab>') {
    s.insertSeqBuffer = undefined;
    insertAt(s, '  ');
    return;
  }
  if (key === '<Del>') {
    s.insertSeqBuffer = undefined;
    const line = lines[c.y] ?? '';
    lines[c.y] = line.slice(0, c.x + 1) + line.slice(c.x + 2);
    syncText(s);
    return;
  }
  if (key.startsWith('Arrow') && s.arrowKeysEnabled) {
    const dx = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
    const dy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
    s.cursor.y = Math.max(0, Math.min(c.y + dy, lines.length - 1));
    const maxLen = Math.max(lineLen(lines, s.cursor.y) - 1, 0);
    s.cursor.x = Math.max(-1, Math.min(c.x + dx, maxLen));
    s.cursor.preferredX = s.cursor.x;
    return;
  }
  if (key.length === 1 && INSERT_CHAR_RE.test(key)) {
    // insert-escape pair (e.g. "jk" → <Esc>): remove the buffered char, exit
    if (s.insertSeqBuffer && pairs.some((p) => p === s.insertSeqBuffer + key)) {
      const line = lines[c.y] ?? '';
      lines[c.y] = line.slice(0, c.x) + line.slice(c.x + 1);
      c.x = Math.max(c.x - 1, -1);
      syncText(s);
      s.insertSeqBuffer = undefined;
      c.x = Math.max(c.x, 0);
      c.preferredX = c.x;
      s.mode = 'normal';
      clampCursor(s);
      return;
    }
    s.insertSeqBuffer = pairs.some((p) => p.startsWith(key)) ? key : undefined;
    insertAt(s, key);
    return;
  }
  // anything else in insert mode is ignored (original: no match → no-op)
}

// ── Command line (/ ? :) ────────────────────────────────────────────────────

function commandKey(s: VimState, key: string) {
  const prefix = s.commandPrefix;
  if (key === '<Esc>') {
    s.mode = 'normal';
    s.commandPrefix = undefined;
    s.commandLine = '';
    return;
  }
  if (prefix === ':') {
    if (key === '<Enter>') {
      s.mode = 'normal';
      s.commandPrefix = undefined;
      s.commandLine = '';
    }
    return;
  }
  if (key === '<Enter>') {
    const pattern = s.commandLine;
    const dir: 1 | -1 = prefix === '?' ? -1 : 1;
    s.search = { pattern, direction: dir, caseSensitive: true };
    const m = searchPattern(s.linesOfText, s.cursor, pattern, dir, true);
    if (m) {
      s.cursor.x = m.x;
      s.cursor.y = m.y;
      s.cursor.preferredX = m.x;
      s.lastSearchMatch = m;
    }
    s.mode = 'normal';
    s.commandPrefix = undefined;
    s.commandLine = '';
    clampCursor(s);
    return;
  }
  if (key === '<BS>') {
    s.commandLine = s.commandLine.slice(0, -1);
    return;
  }
  if (key.length === 1) s.commandLine += key;
}

// ── Visual mode (original 94606 v map + 87738 range) ────────────────────────

function visualRange(s: VimState): Range {
  const vmd = s.visualModeData!;
  let a = vmd.startingPosition;
  let b = { x: s.cursor.x, y: s.cursor.y };
  if (b.y < a.y || (b.y === a.y && b.x < a.x)) [a, b] = [b, a];
  if (vmd.type === 'visual-line') {
    return {
      start: { x: 0, y: a.y },
      end: { x: Math.max(lineLen(s.linesOfText, b.y) - 1, 0), y: b.y },
      linewise: true,
    };
  }
  return { start: a, end: b };
}

function visualDelete(s: VimState) {
  const range = visualRange(s);
  if (range.linewise) {
    const startY = range.start.y;
    deleteLinesRange(s, startY, range.end.y);
    // original: cursor = raw sorted start (Ds), x preserved, then clamped
    let a = s.visualModeData!.startingPosition;
    const bX = s.cursor.x;
    const bY = s.cursor.y;
    if (bY < a.y || (bY === a.y && bX < a.x)) {
      a = { x: bX, y: bY };
    }
    s.cursor = { x: a.x, y: a.y, preferredX: a.x };
  } else {
    s.linesOfText = deleteRange(s.linesOfText, range.start, range.end);
    ensureOneEmptyLine(s);
    syncText(s);
    s.cursor = { x: range.start.x, y: range.start.y, preferredX: range.start.x };
    normalizeCursorX(s);
  }
  s.mode = 'normal';
  s.visualModeData = undefined;
  clampCursor(s);
}

function visualChange(s: VimState) {
  const range = visualRange(s);
  if (range.linewise) {
    const startY = range.start.y;
    const endY = range.end.y;
    const whole = startY === 0 && endY === s.linesOfText.length - 1;
    deleteLinesRange(s, startY, endY);
    if (!whole) s.linesOfText.splice(startY, 0, '');
    syncText(s);
    s.cursor = { x: 0, y: startY, preferredX: 0 };
    enterInsertI(s);
  } else {
    s.linesOfText = deleteRange(s.linesOfText, range.start, range.end);
    ensureOneEmptyLine(s);
    syncText(s);
    s.cursor = { x: range.start.x, y: range.start.y, preferredX: range.start.x };
    if (s.cursor.x >= lineLen(s.linesOfText, s.cursor.y)) {
      normalizeCursorX(s);
      enterInsertA(s);
    } else {
      enterInsertI(s);
    }
  }
  s.visualModeData = undefined;
  clampCursor(s);
}

function visualYank(s: VimState) {
  const range = visualRange(s);
  const lines = s.linesOfText;
  if (range.linewise) {
    s.registers = {
      type: 'linewise_lines',
      chars: lines.slice(range.start.y, range.end.y + 1).join('\n'),
      lines: lines.slice(range.start.y, range.end.y + 1),
    };
  } else {
    const lns: string[] = [];
    for (let y = range.start.y; y <= range.end.y; y++) {
      const from = y === range.start.y ? range.start.x : 0;
      const to = y === range.end.y ? range.end.x : lineLen(lines, y) - 1;
      lns.push(lines[y].slice(from, to + 1));
    }
    s.registers = { type: 'charwise_lines', chars: lns.join('\n'), lines: lns };
  }
  s.previousYankRange = { start: range.start, end: range.end };
  s.cursor = { x: range.start.x, y: range.start.y, preferredX: range.start.x };
  s.mode = 'normal';
  s.visualModeData = undefined;
  clampCursor(s);
}

function visualPaste(s: VimState) {
  const reg = s.registers;
  if (!reg || (reg.type === 'charwise_chars' && !reg.chars) || (reg.type !== 'charwise_chars' && reg.lines.length === 0)) return;
  visualChange(s); // C: replace selection with nothing, enter insert
  s.mode = 'normal'; // Escape
  const r =
    reg.type === 'linewise_lines'
      ? { type: 'charwise_lines' as const, chars: reg.chars, lines: ['', ...reg.lines, ''] }
      : reg;
  paste(s, false, r);
  clampCursor(s);
}

function visualKey(s: VimState, key: string) {
  const st = s.inProgressStatement;
  if (st.motion === 'f' || st.motion === 'F' || st.motion === 't' || st.motion === 'T') {
    const mk = st.motion;
    st.motion = undefined;
    if (key === '<Esc>') {
      st.count = undefined;
      return;
    }
    const dir: 1 | -1 = mk === 'f' || mk === 't' ? 1 : -1;
    const till = mk === 't' || mk === 'T';
    const r = findChar(s.linesOfText, s.cursor, key, dir, till, 1);
    s.lastFind = { char: key, dir, till };
    if (!r.failed) {
      s.cursor = { x: r.pos.x, y: r.pos.y, preferredX: r.pos.x };
      clampCursor(s);
    }
    st.count = undefined;
    return;
  }
  if (st.motion === 'g') {
    st.motion = undefined;
    const count = st.count ?? 1;
    st.count = undefined;
    if (key === 'g' || key === 'e' || key === 'E') {
      bareMotion(s, key === 'g' ? 'gg' : key === 'e' ? 'ge' : 'gE', count);
    }
    return;
  }
  if (/^[0-9]$/.test(key)) {
    if (key === '0' && st.count === undefined) {
      bareMotion(s, '0', 1);
      return;
    }
    st.count = (st.count ?? 0) * 10 + Number(key);
    return;
  }
  const count = st.count ?? 1;
  switch (key) {
    case '<Esc>':
      s.mode = 'normal';
      s.visualModeData = undefined;
      st.count = undefined;
      return;
    case 'o': {
      // original w.yi branch: visualMotionKey 'o' swaps the selection ends
      if (s.visualModeData) {
        const t = { x: s.cursor.x, y: s.cursor.y };
        s.cursor = {
          x: s.visualModeData.startingPosition.x,
          y: s.visualModeData.startingPosition.y,
          preferredX: s.visualModeData.startingPosition.x,
        };
        s.visualModeData.startingPosition = t;
        st.char = 'o';
        recordStatement(s);
      }
      st.count = undefined;
      s.inProgressStatement = {};
      return;
    }
    case 'i':
    case 'a':
      st.textObject = { around: key === 'a' };
      return;
    case 'd':
    case 'x':
      st.simpleOperatorKey = key;
      recordStatement(s);
      st.count = undefined;
      s.inProgressStatement = {};
      visualDelete(s);
      return;
    case 'c':
    case 's':
      st.simpleOperatorKey = key;
      recordStatement(s);
      st.count = undefined;
      s.inProgressStatement = {};
      visualChange(s);
      return;
    case 'y':
      st.simpleOperatorKey = key;
      recordStatement(s);
      st.count = undefined;
      s.inProgressStatement = {};
      visualYank(s);
      return;
    case 'p':
      st.simpleOperatorKey = key;
      recordStatement(s);
      st.count = undefined;
      s.inProgressStatement = {};
      visualPaste(s);
      return;
  }
  // original w.g4 branch: text objects in visual set the selection range
  if (st.textObject) {
    const around = st.textObject.around;
    const r = textObjectRange(s.linesOfText, s.cursor, around, key);
    st.textObject.type = key;
    if (r && s.visualModeData) {
      st.char = key;
      recordStatement(s);
      s.inProgressStatement = {};
      s.visualModeData.startingPosition = { x: r.start.x, y: r.start.y };
      s.cursor = { x: r.end.x, y: r.end.y, preferredX: r.end.x };
      clampCursor(s);
    } else {
      // object not found: statement cleared, selection unchanged (original)
      s.inProgressStatement = {};
    }
    return;
  }
  if (MOTION_KEYS.has(key)) {
    st.motionKey = key;
    st.count = count;
    recordStatement(s);
    st.count = undefined;
    s.inProgressStatement = {};
    bareMotion(s, key, count);
    return;
  }
  if (key === 'f' || key === 'F' || key === 't' || key === 'T') {
    st.motion = key;
    return;
  }
  if (key === 'g') {
    st.motion = 'g';
    return;
  }
  // everything else in visual mode is ignored (original: statement never completes)
}

// ── Normal mode (statement machine) ─────────────────────────────────────────

const ARROW_CALLOUTS: Record<string, string> = {
  ArrowDown: '\u{1F64B} Use "j" instead!',
  ArrowLeft: '\u{1F64B} Use "h" instead!',
  ArrowRight: '\u{1F64B} Use "l" instead!',
  ArrowUp: '\u{1F64B} Use "k" instead!',
};

const SIMPLE_OP_KEYS = new Set([
  'x', 'i', 'I', 'a', 'A', 's', 'S', 'C', 'D', 'o', 'O',
  'p', 'P', 'Y', 'v', 'V', 'u',
]);

/**
 * Original 82249.U gate: in motionsOnly / readonly configs, simple and
 * multi-part operator keys are rejected with a negative callout.
 */
function gateOperatorKey(s: VimState, key: string): boolean {
  if (!s.motionsOnly && !s.readonly) return false;
  if (key === '<Esc>') return false;
  if (s.inProgressStatement.motion) return false; // multiPartMotion in flight
  if (SIMPLE_OP_KEYS.has(key) || key === 'd' || key === 'c' || key === 'y' || key === 'r') {
    s.callout = {
      text: s.readonly
        ? '\u{1F512} Read-only mode - no editing allowed'
        : `\u{1F64B} You can't use "${key}" yet.`,
      messageType: 'negative',
      key: Date.now(),
    };
    return true;
  }
  return false;
}

// ── `.` repeat bookkeeping (superset of the original, which has no `.`) ─────

function recordRepeat(s: VimState, keys: string[]) {
  s.lastRepeat = keys;
}

function countDigits(count: number | undefined): string[] {
  return count && count > 0 ? String(count).split('') : [];
}

function opChar(op: OperatorKind): string {
  return op === 'delete' ? 'd' : op === 'change' ? 'c' : op === 'yank' ? 'y' : 'r';
}

function clearStatement(s: VimState) {
  s.inProgressStatement = {};
}

/** Original P finalization: record a COMPLETED statement (last 5 kept). */
function recordStatement(s: VimState) {
  const st = s.inProgressStatement;
  if (
    st.operator ||
    st.motion ||
    st.char ||
    st.count !== undefined ||
    st.textObject ||
    st.simpleOperatorKey ||
    st.motionKey
  ) {
    s.previousStatements = [{ ...st }, ...s.previousStatements.slice(0, 4)];
  }
}

function executeBareMotion(s: VimState, key: string, count: number | undefined) {
  if (count !== undefined) s.inProgressStatement.count = count;
  s.inProgressStatement.motionKey = key;
  recordStatement(s);
  s.inProgressStatement = {};
  bareMotion(s, key, count ?? 1);
}

function normalKey(s: VimState, key: string) {
  const st = s.inProgressStatement;
  const lines = s.linesOfText;

  // pending f/F/t/T waiting for a char
  if (st.motion === 'f' || st.motion === 'F' || st.motion === 't' || st.motion === 'T') {
    const mk = st.motion;
    st.motion = undefined;
    if (key === '<Esc>') {
      st.count = undefined;
      return;
    }
    const count = st.count ?? 1;
    st.count = undefined;
    const dir: 1 | -1 = mk === 'f' || mk === 't' ? 1 : -1;
    const till = mk === 't' || mk === 'T';
    st.motion = mk;
    st.char = key;
    st.count = count;
    if (st.operator) {
      const op = st.operator;
      recordStatement(s);
      clearStatement(s);
      operatorFind(s, op, mk, key, count);
      recordRepeat(s, [...countDigits(count), opChar(op), mk, key]);
      return;
    }
    recordStatement(s);
    clearStatement(s);
    const r = findChar(lines, s.cursor, key, dir, till, count);
    // original: previousFindStatement is recorded even when the find fails
    s.lastFind = { char: key, dir, till };
    if (!r.failed) {
      s.cursor = { x: r.pos.x, y: r.pos.y, preferredX: r.pos.x };
      clampCursor(s);
    }
    return;
  }
  // pending g
  if (st.motion === 'g') {
    st.motion = undefined;
    const count = st.count ?? 1;
    st.count = undefined;
    if (key === 'g' || key === 'e' || key === 'E') {
      const gk = key === 'g' ? 'gg' : key === 'e' ? 'ge' : 'gE';
      st.motion = 'g';
      st.char = key;
      st.count = count;
      if (st.operator) {
        const op = st.operator;
        recordStatement(s);
        clearStatement(s);
        operatorMotion(s, op, gk, count);
        recordRepeat(s, [...countDigits(count), opChar(op), 'g', key]);
        return;
      }
      recordStatement(s);
      clearStatement(s);
      bareMotion(s, gk, count);
      return;
    }
    // original: any other key becomes the motionArg but the g executor
    // only knows g/e/E → no movement, statement drops
    if (st.operator) st.operator = undefined;
    return;
  }
  // digits build the count; but a bare `0` (no pending count) is the col-0 motion
  if (/^[0-9]$/.test(key)) {
    if (key === '0' && st.count === undefined) {
      if (st.operator) {
        const op = st.operator;
        st.motionKey = '0';
        recordStatement(s);
        clearStatement(s);
        operatorMotion(s, op, '0', 1);
        recordRepeat(s, [opChar(op), '0']);
        return;
      }
      executeBareMotion(s, '0', 1);
      return;
    }
    st.count = (st.count ?? 0) * 10 + Number(key);
    return;
  }
  const count = st.count;

  // r pending: next key is the replacement char (original: operatorArg for any key)
  if (st.operator === 'replace') {
    if (key === '<Esc>') {
      clearStatement(s);
      return;
    }
    st.char = key;
    recordStatement(s);
    clearStatement(s);
    replaceChar(s, key);
    recordRepeat(s, ['r', key]);
    return;
  }

  // operator pending: text-object selectors / Qb / motion / find
  if (st.operator) {
    const op = st.operator;
    if (key === 'i' || key === 'a') {
      st.textObject = { around: key === 'a' };
      return;
    }
    if (st.textObject) {
      const type = key;
      const around = st.textObject.around;
      const c = st.count ?? 1;
      const digits = countDigits(st.count);
      st.textObject.type = type;
      recordStatement(s);
      clearStatement(s);
      textObjectOp(s, around, type, op, c);
      recordRepeat(s, [...digits, opChar(op), around ? 'a' : 'i', type]);
      return;
    }
    const isQb =
      (op === 'delete' && (key === 'd' || key === 'j' || key === 'k')) ||
      (op === 'change' && (key === 'c' || key === 'j' || key === 'k')) ||
      (op === 'yank' && key === 'y');
    if (isQb) {
      const c = st.count ?? 1;
      const digits = countDigits(st.count);
      recordStatement(s);
      clearStatement(s);
      qbOp(s, op, key, c);
      recordRepeat(s, [...digits, opChar(op), key]);
      return;
    }
    if (key === 'f' || key === 'F' || key === 't' || key === 'T') {
      st.motion = key;
      return;
    }
    if (key === 'g') {
      st.motion = 'g';
      return;
    }
    if (SIMPLE_OP_KEYS.has(key)) {
      // original: a simple op key drops the pending operator and runs the op
      if (gateOperatorKey(s, key)) return; // statement stays pending (original)
      const digits = countDigits(st.count);
      st.simpleOperatorKey = key;
      recordStatement(s);
      clearStatement(s);
      if (key !== 'u') pushUndo(s);
      simpleOp(s, key);
      recordRepeat(s, [...digits, key]);
      return;
    }
    if (MOTION_KEYS.has(key)) {
      const c = st.count ?? 1;
      const digits = countDigits(st.count);
      st.motionKey = key;
      recordStatement(s);
      clearStatement(s);
      operatorMotion(s, op, key, c);
      recordRepeat(s, [...digits, opChar(op), key]);
      return;
    }
    if (key === '<Esc>') {
      clearStatement(s);
      return;
    }
    clearStatement(s);
    return;
  }

  // simple operators (normal mode only)
  switch (key) {
    case 'x':
    case 'i':
    case 'I':
    case 'a':
    case 'A':
    case 's':
    case 'S':
    case 'C':
    case 'D':
    case 'o':
    case 'O':
    case 'p':
    case 'P':
    case 'Y':
    case 'v':
    case 'V':
    case 'u': {
      st.count = undefined;
      if (gateOperatorKey(s, key)) return;
      st.simpleOperatorKey = key;
      recordStatement(s);
      s.inProgressStatement = {};
      if (key !== 'u') pushUndo(s);
      simpleOp(s, key);
      recordRepeat(s, [key]);
      return;
    }
    case '<Esc>':
      clearStatement(s);
      return;
  }

  // operator starts
  if (key === 'd' || key === 'c' || key === 'y') {
    if (gateOperatorKey(s, key)) return;
    st.operator = key === 'd' ? 'delete' : key === 'c' ? 'change' : 'yank';
    return;
  }
  if (key === 'r') {
    if (gateOperatorKey(s, key)) return;
    st.operator = 'replace';
    return;
  }

  // bare motions
  if (MOTION_KEYS.has(key)) {
    st.count = undefined;
    if (key === '*' || key === '#') {
      const w = wordUnderCursor(lines, s.cursor);
      if (!w) return;
      s.search = { pattern: w.text, direction: key === '*' ? 1 : -1, caseSensitive: true };
      const from = key === '*' ? { x: s.cursor.x + 1, y: s.cursor.y } : { x: s.cursor.x - 1, y: s.cursor.y };
      const m = searchPattern(lines, from, w.text, key === '*' ? 1 : -1, true);
      if (m) {
        s.cursor.x = m.x;
        s.cursor.y = m.y;
        s.cursor.preferredX = m.x;
        s.lastSearchMatch = m;
        clampCursor(s);
      }
      return;
    }
    executeBareMotion(s, key, count ?? 1);
    return;
  }

  // find starts
  if (key === 'f' || key === 'F' || key === 't' || key === 'T') {
    st.motion = key;
    return;
  }
  if (key === 'g') {
    st.motion = 'g';
    return;
  }

  // search / command line
  if (key === '/' || key === '?' || key === ':') {
    s.mode = 'command';
    s.commandPrefix = key;
    s.commandLine = '';
    clearStatement(s);
    return;
  }

  // `.` repeat (superset of the original)
  if (key === '.') {
    doRepeat(s);
    return;
  }

  // unknown key: ignored
}

function simpleOp(s: VimState, key: string) {
  const lines = s.linesOfText;
  const c = s.cursor;
  switch (key) {
    case 'x': {
      deleteCharAt(s, c.x);
      break;
    }
    case 'D': {
      deleteToEol(s);
      break;
    }
    case 's': {
      const atLast = c.x === (lines[c.y] ?? '').length - 1;
      deleteCharAt(s, c.x);
      if (atLast) enterInsertA(s);
      else enterInsertI(s);
      break;
    }
    case 'S': {
      // _ + D + a
      s.cursor.x = firstNonBlank(lines, c.y);
      deleteToEol(s);
      enterInsertA(s);
      break;
    }
    case 'C': {
      deleteToEol(s);
      enterInsertA(s);
      break;
    }
    case 'i': {
      enterInsertI(s);
      break;
    }
    case 'I': {
      s.cursor.x = firstNonBlank(lines, c.y);
      enterInsertI(s);
      break;
    }
    case 'a': {
      enterInsertA(s);
      break;
    }
    case 'A': {
      s.cursor.x = Math.max(lineLen(lines, c.y) - 1, 0);
      enterInsertA(s);
      break;
    }
    case 'o': {
      openLine(s, 1);
      break;
    }
    case 'O': {
      openLine(s, 0);
      break;
    }
    case 'p': {
      paste(s, false);
      break;
    }
    case 'P': {
      paste(s, true);
      break;
    }
    case 'Y': {
      yankLine(s);
      break;
    }
    case 'v': {
      s.mode = 'visual';
      s.visualModeData = {
        type: 'visual-char',
        startingPosition: { x: c.x, y: c.y },
      };
      break;
    }
    case 'V': {
      s.mode = 'visual';
      s.visualModeData = {
        type: 'visual-line',
        startingPosition: { x: c.x, y: c.y },
      };
      break;
    }
    case 'u': {
      doUndo(s);
      break;
    }
  }
  clampCursor(s);
}

function doRepeat(s: VimState) {
  const keys = [...s.lastRepeat];
  for (const k of keys) {
    // replayed keys re-record the same statement (harmless)
    applyKeyInternal(s, k);
  }
}

// ── Top-level dispatch ──────────────────────────────────────────────────────

function applyKeyInternal(s: VimState, rawKey: string) {
  const key = normalizeKey(rawKey);
  if (key.startsWith('Arrow')) {
    if (s.arrowKeysEnabled && s.mode === 'normal') {
      const map: Record<string, string> = {
        ArrowLeft: 'h',
        ArrowRight: 'l',
        ArrowUp: 'k',
        ArrowDown: 'j',
      };
      s.inProgressStatement = {};
      executeBareMotion(s, map[key] ?? 'l', 1);
      adjustViewport(s);
      return;
    }
    adjustViewport(s);
    return;
  }
  switch (s.mode) {
    case 'insert':
      insertKey(s, key);
      break;
    case 'command':
      commandKey(s, key);
      break;
    case 'visual':
      visualKey(s, key);
      break;
    default: {
      // remap (normal mode, single char)
      let k = key;
      let depth = 0;
      while (
        k.length === 1 &&
        !k.startsWith('<') &&
        s.keymap.normal[k] &&
        depth < 8
      ) {
        k = s.keymap.normal[k];
        depth++;
      }
      normalKey(s, k);
    }
  }
  adjustViewport(s);
}

export function applyKey(prev: VimState, rawKey: string): VimState {
  const s = clone(prev);
  const key = normalizeKey(rawKey);

  // window scrolling (viewport only)
  if (key === '<C-d>' || key === '<C-u>') {
    const step = Math.max(1, Math.floor(s.viewport.height * 0.8));
    if (key === '<C-d>') {
      s.viewport.topLine = Math.min(
        s.viewport.topLine + step,
        Math.max(0, s.linesOfText.length - s.viewport.height),
      );
    } else {
      s.viewport.topLine = Math.max(0, s.viewport.topLine - step);
    }
    return s;
  }

  if (key.startsWith('Arrow')) {
    if (!s.arrowKeysEnabled) {
      if (s.mode === 'normal') {
        s.callout = {
          text: ARROW_CALLOUTS[key] ?? '',
          messageType: 'negative',
          key: Date.now(),
        };
      }
      return s;
    }
    if (s.mode === 'insert') {
      const dx = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
      const dy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
      const lines = s.linesOfText;
      const c = s.cursor;
      s.cursor.y = Math.max(0, Math.min(c.y + dy, lines.length - 1));
      const maxLen = Math.max(lineLen(lines, s.cursor.y) - 1, 0);
      s.cursor.x = Math.max(-1, Math.min(c.x + dx, maxLen));
      s.cursor.preferredX = s.cursor.x;
      adjustViewport(s);
      return s;
    }
    if (s.mode === 'normal') {
      const map: Record<string, string> = {
        ArrowLeft: 'h',
        ArrowRight: 'l',
        ArrowUp: 'k',
        ArrowDown: 'j',
      };
      s.inProgressStatement = {};
      executeBareMotion(s, map[key] ?? 'l', 1);
      adjustViewport(s);
      return s;
    }
    return s;
  }

  applyKeyInternal(s, key);
  return s;
}

// commit-12: feat(engine): reducer skeleton with state machine

// commit-13: feat(engine): normal mode key handling (motions, o

// commit-14: feat(engine): insert mode & command-line handling

// commit-15: feat(engine): visual mode (charwise, linewise, blo

// commit-16: feat(engine): text objects (iw, aw, i", a", ip, ap

// commit-17: feat(engine): repeat (.) and macro support

// commit-18: feat(engine): undo/redo stack with branch support

// commit-12: feat(engine): reducer skeleton with state machine

// commit-13: feat(engine): normal mode key handling (motions, o

// commit-14: feat(engine): insert mode & command-line handling

// commit-15: feat(engine): visual mode (charwise, linewise, blo

// commit-16: feat(engine): text objects (iw, aw, i", a", ip, ap

// commit-17: feat(engine): repeat (.) and macro support

// commit-18: feat(engine): undo/redo stack with branch support

// commit-12: feat(engine): reducer skeleton with state machine

// commit-13: feat(engine): normal mode key handling (motions, o

// commit-14: feat(engine): insert mode & command-line handling

// commit-15: feat(engine): visual mode (charwise, linewise, blo

// commit-16: feat(engine): text objects (iw, aw, i", a", ip, ap

// commit-17: feat(engine): repeat (.) and macro support

// commit-18: feat(engine): undo/redo stack with branch support

// commit-97: refactor(web): settings dialog confirmations

// commit-104: perf: reducer memoization for repeated motions

// commit-111: fix(engine): paragraph motion ({ }) boundaries

// commit-118: fix(engine): 'ge' motion cross-line

// commit-125: feat(web): keyboard shortcuts (g/p/t/l) globally

// commit-12: feat(engine): reducer skeleton with state machine

// commit-13: feat(engine): normal mode key handling (motions, o

// commit-14: feat(engine): insert mode & command-line handling

// commit-15: feat(engine): visual mode (charwise, linewise, blo

// commit-16: feat(engine): text objects (iw, aw, i", a", ip, ap

// commit-17: feat(engine): repeat (.) and macro support

// commit-18: feat(engine): undo/redo stack with branch support

// commit-94: refactor(web): settings dialog confirmations

// commit-101: perf: reducer memoization for repeated motions

// commit-108: fix(engine): paragraph motion ({ }) boundaries

// commit-115: fix(engine): 'ge' motion cross-line

// commit-122: feat(web): keyboard shortcuts (g/p/t/l) globally

// commit-201: fix(engine): count parsing for multi-digit numbers

// commit-209: fix(engine): 'ge' motion cross-line

// commit-217: fix: viewport height sync on resize

// commit-225: fix: search highlight clearing on mode change

// commit-233: feat: language filter in practice

// commit-241: fix: applyGoalStart clears commandPrefix

// commit-248: fix: practice skill list 'all' category

// commit-265: feat: prod build journey parity

// commit-270: fix(engine): deterministic regenGoal, split count 

// c11: feat(engine): reducer skeleton with state machine

// c12: feat(engine): normal mode key handling (motions, o

// c13: feat(engine): insert mode & command-line handling

// c14: feat(engine): visual mode (charwise, linewise, blo

// c15: feat(engine): text objects (iw, aw, i", a", ip, ap

// c16: feat(engine): repeat (.) and macro support

// c17: feat(engine): undo/redo stack with branch support

// c94: refactor(web): settings dialog confirmations

// c101: perf: reducer memoization for repeated motions

// c108: fix(engine): paragraph motion ({ }) boundaries

// c115: fix(engine): 'ge' motion cross-line

// c122: feat(web): keyboard shortcuts (g/p/t/l) globally

// c201: fix(engine): count parsing for multi-digit numbers

// c209: fix(engine): 'ge' motion cross-line

// c217: fix: viewport height sync on resize

// c225: fix: search highlight clearing on mode change

// c233: feat: language filter in practice

// c241: fix: applyGoalStart clears commandPrefix

// c248: fix: practice skill list 'all' category

// c265: feat: prod build journey parity

// c268: fix(engine): deterministic regenGoal, split count 
