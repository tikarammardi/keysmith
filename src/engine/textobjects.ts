import type { Pos } from './types';
import { isBlank, lineLen, runEdge, wordRunEdge } from './motions';

/** Inclusive range in the document. `linewise` ranges cover full lines. */
export interface Range {
  start: Pos;
  end: Pos; // inclusive
  /** when false, end is NOT part of the range (operator motions) */
  inclusive?: boolean;
  linewise?: boolean;
}

const BRACKET_PAIRS: Record<string, [open: string, close: string]> = {
  '(': ['(', ')'],
  ')': ['(', ')'],
  '[': ['[', ']'],
  ']': ['[', ']'],
  '{': ['{', '}'],
  '}': ['{', '}'],
  '<': ['<', '>'],
  '>': ['<', '>'],
};

const QUOTE_CHARS = ['"', "'", '`'];

function posKey(p: Pos): string {
  return `${p.x},${p.y}`;
}

/** Iterate character positions from `from` (inclusive), forward. */
function* iterFrom(lines: string[], from: Pos, dir: 1 | -1): Generator<Pos & { char: string }> {
  if (dir === 1) {
    let { x, y } = from;
    while (y < lines.length) {
      const line = lines[y] ?? '';
      for (; x < line.length; x++) yield { x, y, char: line[x] };
      y++;
      x = 0;
    }
  } else {
    let { x, y } = from;
    while (y >= 0) {
      const line = lines[y] ?? '';
      for (; x >= 0; x--) yield { x, y, char: line[x] };
      y--;
      x = lineLen(lines, y);
    }
  }
}

/** Original 45388.X: step one character in the document. */
function stepPos(lines: string[], p: Pos, dir: 1 | -1): Pos | null {
  for (const q of iterFrom(lines, p, dir)) {
    if (q.x === p.x && q.y === p.y) continue;
    return { x: q.x, y: q.y };
  }
  return null;
}

// ── w / W (original 47449 PH branch) ─────────────────────────────────────────

function wordObjectRange(lines: string[], cursor: Pos, around: boolean, type: 'w' | 'W'): Range | null {
  const line = lines[cursor.y] ?? '';
  const edge = (x: number, d: 1 | -1) => (type === 'w' ? runEdge(line, x, d) : wordRunEdge(line, x, d));
  const runAt = (x: number): Range | null => {
    if (x < 0 || x >= line.length) return null;
    return { start: { x: edge(x, -1), y: cursor.y }, end: { x: edge(x, 1), y: cursor.y } };
  };
  if (!around) {
    // i: null when the line is empty or the cursor sits on a blank
    if (line.length === 0 || isBlank(line[cursor.x] ?? '')) return null;
    return runAt(cursor.x);
  }
  // a: first non-blank at/after the cursor, run + trailing blanks
  let l = cursor.x;
  while (l < line.length && isBlank(line[l])) l++;
  if (l >= line.length) return null;
  const c = runAt(l);
  if (!c) return null;
  let u = c.end.x;
  let d = u + 1;
  while (d < line.length && isBlank(line[d])) {
    u = d;
    d++;
  }
  return { start: c.start, end: { x: u, y: cursor.y } };
}

// ── p (paragraph, original 47449 rB branch) ──────────────────────────────────

const isBlankLine = (lines: string[], y: number) => (lines[y] ?? '').trim() === '';

function paragraphBlock(lines: string[], y: number): Range | null {
  if (isBlankLine(lines, y)) return null;
  const n = lines.length;
  let top = y;
  while (top - 1 >= 0 && !isBlankLine(lines, top - 1)) top--;
  let bot = y;
  while (bot + 1 < n && !isBlankLine(lines, bot + 1)) bot++;
  return {
    start: { x: 0, y: top },
    end: { x: Math.max(lineLen(lines, bot) - 1, 0), y: bot },
    linewise: true,
  };
}

function paragraphObjectRange(lines: string[], cursor: Pos, around: boolean): Range | null {
  const n = lines.length;
  const y = Math.max(0, Math.min(cursor.y, n - 1));
  if (!around) {
    const block = paragraphBlock(lines, y);
    return block; // null when the cursor line is blank
  }
  const block = paragraphBlock(lines, y);
  if (!block) {
    // cursor on a blank line: the blank line itself
    return {
      start: { x: 0, y },
      end: { x: Math.max(lineLen(lines, y) - 1, 0), y },
      linewise: true,
    };
  }
  let endY = block.end.y;
  if (endY + 1 < n && isBlankLine(lines, endY + 1)) endY += 1;
  return {
    start: { x: 0, y: block.start.y },
    end: { x: Math.max(lineLen(lines, endY) - 1, 0), y: endY },
    linewise: true,
  };
}

// ── brackets (original 1518.F) ───────────────────────────────────────────────

function bracketObjectRange(
  lines: string[],
  cursor: Pos,
  around: boolean,
  type: string,
): Range | null {
  const pair = BRACKET_PAIRS[type];
  if (!pair) return null;
  const [left, right] = pair;
  // stack-based match of all pairs
  const openStack: Pos[] = [];
  const pairs: { start: Pos; end: Pos }[] = [];
  for (let y = 0; y < lines.length; y++) {
    const line = lines[y] ?? '';
    for (let x = 0; x < line.length; x++) {
      if (line[x] === left) openStack.push({ x, y });
      else if (line[x] === right) {
        const start = openStack.pop();
        if (start) pairs.push({ start, end: { x, y } });
      }
    }
  }
  const byEnd = new Map<string, { start: Pos; end: Pos }>();
  for (const pr of pairs) byEnd.set(posKey(pr.end), pr);
  const byStart = new Map<string, { start: Pos; end: Pos }>();
  for (const pr of pairs) byStart.set(posKey(pr.start), pr);

  const finish = (pr: { start: Pos; end: Pos }): Range | null => {
    if (around) return { start: pr.start, end: pr.end };
    const s = stepPos(lines, pr.start, 1);
    const e = stepPos(lines, pr.end, -1);
    return s && e ? { start: s, end: e } : null;
  };

  // 1) a closing bracket reached from the cursor (inclusive) whose pair starts at/before it
  for (const p of iterFrom(lines, cursor, 1)) {
    if (p.char === right) {
      const pr = byEnd.get(posKey(p));
      if (pr && (pr.start.y !== cursor.y ? pr.start.y < cursor.y : pr.start.x <= cursor.x)) {
        return finish(pr);
      }
    }
  }
  // 2) an opening bracket reached from the cursor (inclusive)
  for (const p of iterFrom(lines, cursor, 1)) {
    if (p.char === left) {
      const pr = byStart.get(posKey(p));
      if (pr) return finish(pr);
    }
  }
  return null;
}

// ── quotes (original 9179.G) ─────────────────────────────────────────────────

function quoteObjectRange(
  lines: string[],
  cursor: Pos,
  around: boolean,
  type: string,
): Range | null {
  if (!QUOTE_CHARS.includes(type)) return null;
  const find = (dir: 1 | -1): Pos | null => {
    for (const p of iterFrom(lines, cursor, dir)) {
      if (p.char === type) return { x: p.x, y: p.y };
    }
    return null;
  };
  const l = find(-1);
  const c = find(1);
  let start: Pos | null = null;
  let end: Pos | null = null;
  if (l && c && l.x < c.x && l.x < cursor.x && cursor.x < c.x) {
    start = l;
    end = c;
  } else {
    // first quote at/after the cursor, then the next quote after it
    start = find(1);
    if (start) {
      for (const p of iterFrom(lines, start, 1)) {
        if (p.x === start.x && p.y === start.y) continue;
        if (p.char === type) {
          end = { x: p.x, y: p.y };
          break;
        }
      }
    }
  }
  if (!start || !end) return null;
  if (around) return { start, end };
  const s = stepPos(lines, start, 1);
  const e = stepPos(lines, end, -1);
  return s && e ? { start: s, end: e } : null;
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Compute the range for `<operator> <i|a> <type>` (diw, daw, dip, ib, etc.).
 * Returns null when the object does not exist (statement is cleared).
 */
export function textObjectRange(
  lines: string[],
  cursor: Pos,
  around: boolean,
  type: string,
): Range | null {
  if (type === 'w' || type === 'W') return wordObjectRange(lines, cursor, around, type);
  if (type === 'p') return paragraphObjectRange(lines, cursor, around);
  if (BRACKET_PAIRS[type]) return bracketObjectRange(lines, cursor, around, type);
  if (QUOTE_CHARS.includes(type)) return quoteObjectRange(lines, cursor, around, type);
  return null;
}
// commit-39: feat(engine): text object range calculations

// commit-40: feat(engine): quote, bracket, paragraph text objec

// commit-39: feat(engine): text object range calculations

// commit-40: feat(engine): quote, bracket, paragraph text objec

// commit-39: feat(engine): text object range calculations

// commit-40: feat(engine): quote, bracket, paragraph text objec

// commit-39: feat(engine): text object range calculations

// commit-40: feat(engine): quote, bracket, paragraph text objec

// commit-206: fix(engine): visual mode 'o' swap ends

// commit-214: feat: custom keymap parsing (vimrc subset)

// commit-222: feat: adders for new text objects

// commit-230: fix: streak day rollover at midnight

// commit-238: fix: split count tokens in LineJumpsAdder

// commit-246: fix: lint clean (no unsafe member access)

// commit-253: fix: theme radio selection persistence

// c38: feat(engine): text object range calculations

// c39: feat(engine): quote, bracket, paragraph text objec

// c206: fix(engine): visual mode 'o' swap ends

// c214: feat: custom keymap parsing (vimrc subset)

// c222: feat: adders for new text objects

// c230: fix: streak day rollover at midnight

// c238: fix: split count tokens in LineJumpsAdder

// c246: fix: lint clean (no unsafe member access)

// c253: fix: theme radio selection persistence
