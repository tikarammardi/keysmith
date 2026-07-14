import type { Pos } from './types';

// ── Character classification ─────────────────────────────────────────────────
// Mirrors the original engine's regexes:
//   /\s/  → isBlank      (space or tab in our line strings)
//   /\S/  → non-blank
//   /\w/  → isWordChar
//   /\s|\W/ → blank or non-word
//   /\s|\w/ → blank or word

export function isWordChar(c: string): boolean {
  return /[a-zA-Z0-9_]/.test(c);
}

export function isBlank(c: string): boolean {
  return c === ' ' || c === '\t';
}

export function lineLen(lines: string[], y: number): number {
  return lines[y]?.length ?? 0;
}

/** First non-blank column of line y (0 if the line is blank/empty). */
export function firstNonBlank(lines: string[], y: number): number {
  const line = lines[y] ?? '';
  for (let i = 0; i < line.length; i++) if (!isBlank(line[i])) return i;
  return 0;
}

/**
 * Original 34709.X: indent width used by Enter / o / O.
 * Max of the indent of the nearest non-empty line above `t` and the nearest
 * non-empty line at/below `t`.
 */
export function contextIndent(lines: string[], t: number): number {
  const above = lines.slice(0, t);
  const below = lines.slice(t);
  const n = [...above].reverse().find((l) => l.trim() !== '') ?? '';
  const r = below.find((l) => l.trim() !== '') ?? '';
  const ind = (s: string) => (s.match(/^\s*/) ?? [''])[0].length;
  return Math.max(ind(n), ind(r));
}

/** Sentinel: preferred column "stuck to end of line" (after a $ motion). */
export const PREFERREDX_EOL = -2;

// ── Original 16255 helpers ───────────────────────────────────────────────────

/** Original `w`: scan one line for the first char matching `isMatch`. */
function scanLine(
  line: string,
  fromX: number,
  isMatch: (c: string) => boolean,
  inclusive: boolean,
  dir: 1 | -1,
): number | null {
  if (line.length === 0) return null;
  if (dir === 1) {
    const start = fromX + (inclusive ? 0 : 1);
    for (let i = start; i < line.length; i++) if (isMatch(line[i])) return i;
    return null;
  }
  const start = fromX - (inclusive ? 0 : 1);
  for (let i = start; i >= 0; i--) if (isMatch(line[i])) return i;
  return null;
}

/** Original `S`: edge of the word/symbol run containing `x`. */
export function runEdge(line: string, x: number, dir: 1 | -1): number {
  const c = line[x];
  const outside = (ch: string) =>
    isWordChar(c) ? isBlank(ch) || !isWordChar(ch) : isBlank(ch) || isWordChar(ch);
  const idx = scanLine(line, x, outside, true, dir);
  if (idx === null) return dir === 1 ? Math.max(line.length - 1, 0) : 0;
  return dir === 1 ? idx - 1 : idx + 1;
}

/** Original `T`: edge of the non-blank (WORD) run containing `x`. */
export function wordRunEdge(line: string, x: number, dir: 1 | -1): number {
  const idx = scanLine(line, x, isBlank, true, dir);
  if (idx === null) return dir === 1 ? Math.max(line.length - 1, 0) : 0;
  return dir === 1 ? idx - 1 : idx + 1;
}

/** Original `C` (pG): classify position within its word run (word chars only). */
export function classifyWord(
  line: string,
  x: number,
): 'beginning' | 'end' | 'middle' | null {
  if (x < 0 || x >= line.length || !isWordChar(line[x])) return null;
  const s = runEdge(line, x, -1);
  const e = runEdge(line, x, 1);
  if (x === s) return 'beginning';
  if (x === e) return 'end';
  return 'middle';
}

/** Original `M` (JY): classify position within its WORD (non-blank) run. */
export function classifyWORD(
  line: string,
  x: number,
): 'beginning' | 'end' | 'middle' | null {
  if (x < 0 || x >= line.length || isBlank(line[x])) return null;
  const s = wordRunEdge(line, x, -1);
  const e = wordRunEdge(line, x, 1);
  if (x === s) return 'beginning';
  if (x === e) return 'end';
  return 'middle';
}

// ── Single-step motions (original 16255 map) ─────────────────────────────────

/** Original `P`: anchor for crossing to the next/previous line. */
function lineAnchor(lines: string[], p: Pos, dir: 1 | -1): Pos | null {
  const y = p.y + dir;
  if (y < 0 || y >= lines.length) return null;
  return dir === 1 ? { x: 0, y } : { x: Math.max(lineLen(lines, y) - 1, 0), y };
}

/** Original `b()`: document boundary (start or last char of last line). */
function docEnd(lines: string[], dir: 1 | -1): Pos {
  return dir === -1
    ? { x: 0, y: 0 }
    : { x: Math.max(lineLen(lines, lines.length - 1) - 1, 0), y: lines.length - 1 };
}

/** Original `x`: one step of WORD (W/B) motion. */
export function stepWORD(lines: string[], p: Pos, dir: 1 | -1): Pos {
  const line = lines[p.y] ?? '';
  const blankIdx = scanLine(line, p.x, isBlank, true, dir);
  if (blankIdx !== null) {
    const nb = scanLine(line, blankIdx, (c) => !isBlank(c), false, dir);
    if (nb !== null) return { x: nb, y: p.y };
  }
  const anchor = lineAnchor(lines, p, dir);
  if (!anchor) return docEnd(lines, dir);
  const nb = scanLine(lines[anchor.y] ?? '', anchor.x, (c) => !isBlank(c), true, dir);
  return nb !== null ? { x: nb, y: anchor.y } : anchor;
}

/** Original `v`: one step of word (w/b) motion. */
export function stepWord(lines: string[], p: Pos, dir: 1 | -1): Pos {
  const line = lines[p.y] ?? '';
  const onWord = p.x < line.length && isWordChar(line[p.x]);
  const outside = onWord
    ? (c: string) => isBlank(c) || !isWordChar(c)
    : (c: string) => isBlank(c) || isWordChar(c);
  const idx = scanLine(line, p.x, outside, false, dir);
  if (idx !== null) {
    if (isBlank(line[idx])) return stepWORD(lines, p, dir);
    return { x: idx, y: p.y };
  }
  const anchor = lineAnchor(lines, p, dir);
  if (!anchor) return docEnd(lines, dir);
  const nb = scanLine(lines[anchor.y] ?? '', anchor.x, (c) => !isBlank(c), true, dir);
  return nb !== null ? { x: nb, y: anchor.y } : anchor;
}

/** Original `e`/`E`: one step. */
function stepE(lines: string[], p: Pos, upper: boolean): Pos {
  const line = lines[p.y] ?? '';
  const onNonBlank = p.x < line.length && !isBlank(line[p.x]);
  const edge = (l: string, x: number, d: 1 | -1) =>
    upper ? wordRunEdge(l, x, d) : runEdge(l, x, d);
  if (onNonBlank) {
    const e = edge(line, p.x, 1);
    if (e !== p.x) return { x: e, y: p.y };
  }
  const n = upper ? stepWORD(lines, p, 1) : stepWord(lines, p, 1);
  const line2 = lines[n.y] ?? '';
  if (n.x >= line2.length) return { x: Math.max(line2.length - 1, 0), y: n.y };
  return { x: edge(line2, n.x, 1), y: n.y };
}

/** Original `b`/`B`: one step (backward). Lands on the LAST char of the previous word. */
function stepB(lines: string[], p: Pos, upper: boolean): Pos {
  const line = lines[p.y] ?? '';
  const onNonBlank = p.x < line.length && !isBlank(line[p.x]);
  const edge = (l: string, x: number, d: 1 | -1) =>
    upper ? wordRunEdge(l, x, d) : runEdge(l, x, d);
  if (onNonBlank) {
    const s = edge(line, p.x, -1);
    if (s !== p.x) return { x: s, y: p.y }; // start of current word
  }
  // stepWord/stepWORD backward already return the last char of the previous word
  const n = upper ? stepWORD(lines, p, -1) : stepWord(lines, p, -1);
  const line2 = lines[n.y] ?? '';
  const x = Math.min(n.x, Math.max(line2.length - 1, 0));
  return { x, y: n.y };
}

function repeatStep(
  lines: string[],
  from: Pos,
  count: number,
  step: (lines: string[], p: Pos, dir: 1 | -1) => Pos,
  dir: 1 | -1,
): Pos {
  let p = from;
  for (let n = 0; n < count; n++) p = step(lines, p, dir);
  return p;
}

// ── Public motion API (used by the reducer and goal builder) ─────────────────

export interface MotionResult {
  pos: Pos;
  /** for operator use: whether the target pos is included in the range */
  inclusive: boolean;
  linewise?: boolean;
  failed?: boolean;
}

/** w / W */
export function motionW(lines: string[], from: Pos, count: number, upper: boolean): MotionResult {
  const pos = repeatStep(
    lines,
    from,
    Math.max(1, count),
    upper ? (l, p, d) => stepWORD(l, p, d) : (l, p, d) => stepWord(l, p, d),
    1,
  );
  return { pos, inclusive: false };
}

/** e / E (always inclusive) */
export function motionE(lines: string[], from: Pos, count: number, upper: boolean): MotionResult {
  let p = from;
  for (let n = 0; n < Math.max(1, count); n++) p = stepE(lines, p, upper);
  return { pos: p, inclusive: true };
}

/** b / B (always inclusive) */
export function motionB(lines: string[], from: Pos, count: number, upper: boolean): MotionResult {
  let p = from;
  for (let n = 0; n < Math.max(1, count); n++) p = stepB(lines, p, upper);
  return { pos: p, inclusive: true };
}

/**
 * f / F / t / T. Line-local, no wrap. `till` stops just before the match.
 * Count repeats the search from the previous landing (superset of the
 * original, which ignores count).
 */
export function findChar(
  lines: string[],
  from: Pos,
  char: string,
  dir: 1 | -1,
  till: boolean,
  count: number,
): MotionResult {
  const { y } = from;
  const line = lines[y] ?? '';
  let p: Pos = from;
  for (let n = 0; n < Math.max(1, count); n++) {
    let found: number | null = null;
    if (dir === 1) {
      for (let i = p.x + 1; i < line.length; i++) {
        if (line[i] === char) {
          found = till ? i - 1 : i;
          break;
        }
      }
    } else {
      for (let i = p.x - 1; i >= 0; i--) {
        if (line[i] === char) {
          found = till ? i + 1 : i;
          break;
        }
      }
    }
    if (found === null) return { pos: p, inclusive: true, failed: true };
    p = { x: found, y };
  }
  return { pos: p, inclusive: true, failed: p.x === from.x && p.y === from.y };
}

/**
 * { / } paragraph jumps (original 16255 map).
 * `}` lands on the last blank line before the next paragraph (or last line).
 * `{` lands on the top blank line of the run above the paragraph (or line 0).
 */
export function paragraphJump(
  lines: string[],
  from: Pos,
  count: number,
  dir: 1 | -1,
): MotionResult {
  let p = from;
  for (let n = 0; n < Math.max(1, count); n++) {
    if (dir === 1) {
      const last = lines.length - 1;
      let r = Math.min(p.y + 1, last);
      while (r <= last && (lines[r] ?? '').trim() !== '') r++;
      let o = r;
      while (r <= last && (lines[r] ?? '').trim() === '') {
        o = r;
        r++;
      }
      const y = o <= last ? o : last;
      if (y === p.y && o > last) break;
      p = { x: 0, y };
      if (o > last) break;
    } else {
      let n2 = Math.max(p.y - 1, 0);
      while (n2 >= 0 && (lines[n2] ?? '').trim() !== '') n2--;
      let r = n2;
      while (n2 >= 0 && (lines[n2] ?? '').trim() === '') {
        r = n2;
        n2--;
      }
      const y = r >= 0 ? r : 0;
      p = { x: 0, y };
      if (r < 0) break;
    }
  }
  return { pos: p, inclusive: false };
}

// ── Word under cursor (* / #) ────────────────────────────────────────────────

export interface WordInfo {
  start: number;
  end: number; // inclusive
  text: string;
}

/** The /\w/ run under the cursor; null when the cursor is not on a word char. */
export function wordUnderCursor(lines: string[], pos: Pos): WordInfo | null {
  const line = lines[pos.y] ?? '';
  if (pos.x >= line.length) return null;
  const c = line[pos.x];
  if (!c || !isWordChar(c)) return null;
  let s = pos.x;
  while (s > 0 && isWordChar(line[s - 1])) s--;
  let e = pos.x;
  while (e + 1 < line.length && isWordChar(line[e + 1])) e++;
  return { start: s, end: e, text: line.slice(s, e + 1) };
}

// ── Search ───────────────────────────────────────────────────────────────────

/**
 * Search for a literal pattern, line by line. No wrap (original V() stops at
 * the document edge). Forward starts after `from`, backward before it.
 */
export function searchPattern(
  lines: string[],
  from: Pos,
  pattern: string,
  dir: 1 | -1,
  caseSensitive: boolean,
): Pos | null {
  if (!pattern) return null;
  const pat = caseSensitive ? pattern : pattern.toLowerCase();
  const norm = (l: string) => (caseSensitive ? l : l.toLowerCase());
  if (dir === 1) {
    for (let y = from.y; y < lines.length; y++) {
      const line = norm(lines[y]);
      const startIdx = y === from.y ? from.x + 1 : 0;
      const i = line.indexOf(pat, startIdx);
      if (i >= 0) return { x: i, y };
    }
    return null;
  }
  for (let y = from.y; y >= 0; y--) {
    const line = norm(lines[y]);
    const i = line.lastIndexOf(pat, y === from.y ? from.x - 1 : line.length - 1);
    if (i >= 0) return { x: i, y };
  }
  return null;
}

// commit-11: feat(engine): motion primitives (word, line, parag

// commit-11: feat(engine): motion primitives (word, line, parag

// commit-11: feat(engine): motion primitives (word, line, parag

// commit-98: refactor(web): stats command mastery table

// commit-105: fix: command-line backspace handling

// commit-112: fix(engine): window scroll (C-d C-u) cursor restor

// commit-119: fix(engine): '0' motion with count

// commit-126: feat(web): editor blocks shortcuts in normal mode

// commit-11: feat(engine): motion primitives (word, line, parag

// commit-95: refactor(web): stats command mastery table

// commit-102: fix: command-line backspace handling

// commit-109: fix(engine): window scroll (C-d C-u) cursor restor

// commit-116: fix(engine): '0' motion with count

// commit-123: feat(web): editor blocks shortcuts in normal mode

// commit-205: fix(engine): command-line state leak on goal bound

// commit-213: fix(engine): preferredX preservation on vertical m

// commit-221: refactor: split reducer into motion/operator modul

// commit-229: feat: stats command mastery percentage

// commit-237: fix: degenerate cursor_position goal rejection

// commit-245: fix: TUI journey exit code handling

// commit-252: feat: theme 'Rose Pine Dawn' (with accent)

// commit-266: fix: TUI journey exit code handling

// c10: feat(engine): motion primitives (word, line, parag

// c95: refactor(web): stats command mastery table

// c102: fix: command-line backspace handling

// c109: fix(engine): window scroll (C-d C-u) cursor restor

// c116: fix(engine): '0' motion with count

// c123: feat(web): editor blocks shortcuts in normal mode

// c205: fix(engine): command-line state leak on goal bound

// c213: fix(engine): preferredX preservation on vertical m

// c221: refactor: split reducer into motion/operator modul

// c229: feat: stats command mastery percentage

// c237: fix: degenerate cursor_position goal rejection

// c245: fix: TUI journey exit code handling

// c252: feat: theme 'Rose Pine Dawn' (with accent)

// c266: fix: TUI journey exit code handling
