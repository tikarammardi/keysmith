import { GoalBuilder, wordSpanAt } from './goalBuilder';
import type { Goal, Pos, Rng } from './types';
import { pick, randInt } from './rng';
import { isBlank, isWordChar, lineLen } from './motions';

// ── RNG helpers bound to a per-game seed ─────────────────────────────────────

export function makePick(rng: Rng) {
  return <U>(arr: readonly U[]): U | undefined =>
    arr.length ? arr[Math.floor(rng.next() * arr.length)] : undefined;
}

// ── Text transformer (string level) ─────────────────────────────────────────

export class TextTransformer {
  private text: string;
  constructor(text: string) {
    this.text = text;
  }
  getText(): string {
    return this.text;
  }
  private lines(): string[] {
    return this.text.split('\n');
  }
  insertAtPosition(pos: Pos, text: string): TextTransformer {
    const ls = this.lines();
    const line = ls[pos.y] ?? '';
    ls[pos.y] = line.slice(0, pos.x) + text + line.slice(pos.x);
    this.text = ls.join('\n');
    return this;
  }
  removePosition(pos: Pos): TextTransformer {
    const ls = this.lines();
    const line = ls[pos.y] ?? '';
    if (pos.x < line.length) ls[pos.y] = line.slice(0, pos.x) + line.slice(pos.x + 1);
    this.text = ls.join('\n');
    return this;
  }
  replacePositionWithChar(pos: Pos, ch: string): TextTransformer {
    const ls = this.lines();
    const line = ls[pos.y] ?? '';
    if (pos.x < line.length) ls[pos.y] = line.slice(0, pos.x) + ch + line.slice(pos.x + 1);
    this.text = ls.join('\n');
    return this;
  }
  charAt(pos: Pos): string {
    const ls = this.lines();
    return (ls[pos.y] ?? '')[pos.x] ?? '';
  }
}

// ── Word target analysis ─────────────────────────────────────────────────────

export interface WordTarget {
  position: Pos;
  charAtPosition: string;
  textObject: { text: string; positionRange: { start: Pos; end: Pos } };
  motionKeysToGetToPosition: string[];
}

/** BFS exploration of word targets reachable by repeating motion keys. */
export function getCloseWordTargets(
  text: string,
  cursor: Pos,
  maxMotions = 4,
  motions: string[] = ['w', 'e', 'b'],
): WordTarget[] {
  const lines = text.split('\n');
  const visited = new Set<string>();
  const results: WordTarget[] = [];

  const explore = (seed: string[], motionsToUse: string[]) => {
    const visitedHere = new Set<string>();
    for (const m of motionsToUse) {
      const path: string[] = [...seed];
      // We simulate by walking from the original cursor applying seed then motions
      let sy = cursor.y;
      const sx = cursor.x;
      for (const s of seed) {
        if (s === 'j') sy = Math.min(sy + 1, lines.length - 1);
        else if (s === 'k') sy = Math.max(sy - 1, 0);
      }
      // apply up to maxMotions of `m`
      let py = sy;
      let px = sx;
      for (let i = 0; i < maxMotions; i++) {
        const np = stepMotion(lines, { x: px, y: py }, m);
        px = np.x;
        py = np.y;
        path.push(m);
        const key = `${py}:${px}`;
        if (visited.has(key) || visitedHere.has(key)) continue;
        const span = wordSpanAt(lines, px, py);
        if (span) {
          visitedHere.add(key);
          results.push({
            position: { x: px, y: py },
            charAtPosition: lines[py][px],
            textObject: {
              text: span.text,
              positionRange: { start: { x: span.start, y: py }, end: { x: span.end, y: py } },
            },
            motionKeysToGetToPosition: path,
          });
        }
      }
    }
  };

  explore([], motions);
  if (cursor.y > 0) explore(['k'], motions);
  if (cursor.y < lines.length - 1) explore(['j'], motions);
  return results;
}

/** Apply a single motion key to a position (pure, no state). */
function stepMotion(lines: string[], from: Pos, key: string): Pos {
  const { x, y } = from;
  const line = lines[y] ?? '';
  switch (key) {
    case 'h':
      return { x: Math.max(0, x - 1), y };
    case 'l':
      return { x: Math.min(line.length, x + 1), y };
    case 'j': {
      const ny = Math.min(y + 1, lines.length - 1);
      return { x: Math.min(x, lineLen(lines, ny)), y: ny };
    }
    case 'k': {
      const ny = Math.max(y - 1, 0);
      return { x: Math.min(x, lineLen(lines, ny)), y: ny };
    }
    case 'w':
    case 'W': {
      const upper = key === 'W';
      let cx = x;
      let cy = y;
      const c = cx < line.length ? line[cx] : '';
      const on = upper ? c !== '' && !isBlank(c) : c !== '' && (isWordChar(c) || !isBlank(c));
      if (on) {
        if (upper) while (cx < line.length && !isBlank(line[cx])) cx++;
        else if (isWordChar(c)) while (cx < line.length && isWordChar(line[cx])) cx++;
        else while (cx < line.length && !isBlank(line[cx]) && !isWordChar(line[cx])) cx++;
      }
      for (let g = 0; g < 100000; g++) {
        const l = lines[cy] ?? '';
        if (cx >= l.length) {
          if (cy + 1 >= lines.length) return { x: cx, y: cy };
          cy++;
          cx = 0;
          continue;
        }
        if (isBlank(l[cx])) cx++;
        else break;
      }
      return { x: cx, y: cy };
    }
    case 'e':
    case 'E': {
      const upper = key === 'E';
      const c = x < line.length ? line[x] : '';
      const on = upper ? c !== '' && !isBlank(c) : c !== '' && (isWordChar(c) || !isBlank(c));
      if (on) {
        let e = x;
        if (upper) while (e + 1 < line.length && !isBlank(line[e + 1])) e++;
        else if (isWordChar(c)) while (e + 1 < line.length && isWordChar(line[e + 1])) e++;
        else while (e + 1 < line.length && !isBlank(line[e + 1]) && !isWordChar(line[e + 1])) e++;
        return { x: e, y };
      }
      let nx = x;
      let ny = y;
      for (let g = 0; g < 100000; g++) {
        const l = lines[ny] ?? '';
        if (nx >= l.length) {
          if (ny + 1 >= lines.length) return from;
          ny++;
          nx = 0;
          continue;
        }
        if (isBlank(l[nx])) nx++;
        else {
          let e = nx;
          if (upper) while (e + 1 < l.length && !isBlank(l[e + 1])) e++;
          else if (isWordChar(l[nx])) while (e + 1 < l.length && isWordChar(l[e + 1])) e++;
          return { x: e, y: ny };
        }
      }
      return from;
    }
    case 'b':
    case 'B': {
      const upper = key === 'B';
      const c = x < line.length ? line[x] : '';
      if (c !== '' && !isBlank(c)) {
        let s = x;
        if (upper) while (s > 0 && !isBlank(line[s - 1])) s--;
        else if (isWordChar(c)) while (s > 0 && isWordChar(line[s - 1])) s--;
        else while (s > 0 && !isBlank(line[s - 1]) && !isWordChar(line[s - 1])) s--;
        return { x: s, y };
      }
      let nx = x - 1;
      let ny = y;
      if (nx < 0) {
        if (ny === 0) return { x: 0, y: 0 };
        ny--;
        nx = lineLen(lines, ny);
      }
      const l = lines[ny] ?? '';
      if (nx > 0) {
        const lc = l[nx - 1];
        if (lc !== '' && !isBlank(lc)) {
          let e = nx - 1;
          if (upper) while (e + 1 < l.length && !isBlank(l[e + 1])) e++;
          else if (isWordChar(lc)) while (e + 1 < l.length && isWordChar(l[e + 1])) e++;
          else while (e + 1 < l.length && !isBlank(l[e + 1]) && !isWordChar(l[e + 1])) e++;
          return { x: e, y: ny };
        }
      }
      return { x: nx, y: ny };
    }
    default:
      return from;
  }
}

// ── Adder base ───────────────────────────────────────────────────────────────

export interface AdderContext {
  builder: GoalBuilder;
  rng: Rng;
  /** the config text (lesson document) */
  baseText: string;
}

export abstract class Adder {
  abstract addGoal(ctx: AdderContext): Goal;
}

// ── Lesson adders ────────────────────────────────────────────────────────────

export class MoveByWordGoalAdder extends Adder {
  private recent: Pos[] = [];
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const targets = getCloseWordTargets(builder.getText(), builder.getCursor()).filter((t) => {
      const dist = Math.abs(t.position.x - builder.state.cursor.x) + Math.abs(t.position.y - builder.state.cursor.y);
      return dist >= 2 && t.motionKeysToGetToPosition.length >= 1 && t.motionKeysToGetToPosition.length <= 4;
    });
    const recent = this.recent.slice(-5);
    const fresh = targets.filter((t) => !recent.some((r) => r.x === t.position.x && r.y === t.position.y));
    const target = p(fresh.length > 0 ? fresh : targets);
    if (!target) throw new Error('No word target found');
    this.recent.push(target.position);
    builder.navigateToPosition(target.position);
    return builder.toGoal('cursor_position');
  }
}

export class MoveByUpperWordGoalAdder extends Adder {
  private recent: Pos[] = [];
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const targets = getCloseWordTargets(builder.getText(), builder.getCursor(), 4, ['W', 'E', 'B']).filter((t) => {
      const dist = Math.abs(t.position.x - builder.state.cursor.x) + Math.abs(t.position.y - builder.state.cursor.y);
      return dist >= 2 && t.motionKeysToGetToPosition.length >= 1 && t.motionKeysToGetToPosition.length <= 4;
    });
    const recent = this.recent.slice(-5);
    const fresh = targets.filter((t) => !recent.some((r) => r.x === t.position.x && r.y === t.position.y));
    const target = p(fresh.length > 0 ? fresh : targets);
    if (!target) throw new Error('No WORD target found');
    this.recent.push(target.position);
    // navigate using W/B motions via navigateToPosition (uses w/e/b heuristics; acceptable)
    builder.navigateToPosition(target.position);
    return builder.toGoal('cursor_position');
  }
}

export class FindCharAdder extends Adder {
  private first = true;
  private static POOL = [
    'const result = calculateSum(10, 20, { round: true });',
    "const email = user?.profile?.contact?.email ?? 'Not Provided';",
    "import { useState, useEffect, useReducer } from 'react';",
    'const activeUsers = users.filter((user) => user.isActive);',
    'const greeting = `Hello, ${user.name}, welcome!`;',
    "fetch('/api/user').then((res) => res.json().toString());",
    'const user = response.data as User;',
    'const { username, userId } = useSelector(selectUser);',
    'const posts: Post[] = useQueryPosts({ createdBy: userId });',
    'const test = response.data.user.metadata.createdAt;',
    'const s: number = getHighScore({ user: userId });',
    "const enabled = flags?.query?.debug ?? params.search.includes('?verbose');",
    'const seed = verbose ? daisy ? 0 : 1 : flat ? 2 : 3;',
  ];
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    let line: string;
    if (this.first) {
      line = FindCharAdder.POOL[0];
    } else {
      line = p(FindCharAdder.POOL.filter((l) => l !== builder.state.linesOfText[builder.state.cursor.y])) ?? FindCharAdder.POOL[0];
    }
    this.first = false;
    const cursorX = builder.state.cursor.x;
    const target = findJumpPoint(line, cursorX, false);
    const other = p(FindCharAdder.POOL.filter((l) => l !== line)) ?? FindCharAdder.POOL[0];
    const code = `// use f to jump to the target\n${line}\n${other}\n`;
    builder.setCode(code);
    builder.navigateToLine(1);
    builder.applyKeys(target.solution);
    return builder.toGoal('cursor_position');
  }
}

export class TillCharAdder extends Adder {
  private first = true;
  private static POOL = [
    'const total = sum(items.filter(x => x.active));',
    'const user = fetchUser({ id: 123 });',
    'const [count, setCount] = useState(0);',
    'const names = users.map(u => u.name);',
    'const msg = `Hello, ${format(name)}!`;',
    "const data = fetch('/api').then(r => r.json());",
    'const { id } = useSelector(s => s.user);',
    'const posts = getPosts({ limit: 10 });',
    'const items = list.reduce((acc, cur) => acc + cur.value, 0);',
    'export default function App() { return <main>{title}</main>; }',
  ];
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    let line: string;
    if (this.first) line = TillCharAdder.POOL[0];
    else line = p(TillCharAdder.POOL.filter((l) => l !== builder.state.linesOfText[builder.state.cursor.y])) ?? TillCharAdder.POOL[0];
    this.first = false;
    const cursorX = builder.state.cursor.x;
    const target = findJumpPoint(line, cursorX, true);
    const other = p(TillCharAdder.POOL.filter((l) => l !== line)) ?? TillCharAdder.POOL[0];
    const code = `// use t to jump till the target\n${line}\n${other}\n`;
    builder.setCode(code);
    builder.navigateToLine(1);
    builder.applyKeys(target.solution);
    return builder.toGoal('cursor_position');
  }
}

/** Find a character jump point on a line: forward (f/t) or backward (F/T). */
function findJumpPoint(line: string, cursorX: number, till: boolean): { char: string; x: number; solution: string[] } {
  const candidates: { char: string; x: number; solution: string[] }[] = [];
  // forward: f/t from cursor
  for (let i = cursorX + 2; i < line.length; i++) {
    const ch = line[i];
    if (/[A-Za-z]/.test(ch) || '.,;?/=()[]{}<>'.includes(ch)) {
      const motion = till ? 't' : 'f';
      const targetX = till ? i - 1 : i;
      candidates.push({ char: ch, x: targetX, solution: [motion, ch] });
    }
  }
  // backward: F/T from cursor
  for (let i = Math.max(2, cursorX - 2); i < line.length; i++) {
    const ch = line[i];
    if (/[A-Z]/.test(ch) || '.,;?/=()[]{}<>'.includes(ch)) {
      const motion = till ? 'T' : 'F';
      const targetX = till ? i + 1 : i;
      candidates.push({ char: ch, x: targetX, solution: [motion, ch] });
    }
  }
  if (candidates.length === 0) return { char: line[0] ?? 'a', x: 0, solution: ['0'] };
  // prefer forward, then a char far from cursor
  const forward = candidates.filter((c) => c.solution[0] === (till ? 't' : 'f'));
  const pool = forward.length > 0 ? forward : candidates;
  pool.sort((a, b) => Math.abs(b.x - cursorX) - Math.abs(a.x - cursorX));
  return pool[0];
}

export class InsertGoalAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder } = ctx;
    const p = makePick(ctx.rng);
    const text = builder.getText();
    const c0 = builder.state.cursor;
    const targets = getCloseWordTargets(text, c0).filter((t) => {
      return (
        t.textObject.text.length > 2 &&
        !(t.position.x === c0.x && t.position.y === c0.y) &&
        !(t.position.y === c0.y && t.position.x < c0.x)
      );
    });
    // fallback: allow same-line-left targets when the cursor is cornered
    const relaxed =
      targets.length > 0
        ? targets
        : getCloseWordTargets(text, c0).filter(
            (t) => t.textObject.text.length > 2 && !(t.position.x === c0.x && t.position.y === c0.y),
          );
    const target = p(relaxed);
    if (!target) throw new Error('No insert target found');
    const isLast = target.position.x === lineLen(text.split('\n'), target.position.y) - 1;
    const removed = new TextTransformer(text).removePosition(target.position).getText();
    const ch = new TextTransformer(text).charAt(target.position);
    const at = isLast ? { x: target.position.x - 1, y: target.position.y } : target.position;
    builder.setCode(removed).navigateToPosition(at).applyKeys([isLast ? 'a' : 'i']).insertText(ch);
    return builder.toGoal('insert_text');
  }
}

export class ReplaceCharAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const text = builder.getText();
    const targets = getCloseWordTargets(text, builder.getCursor(), 6).filter((t) => {
      const c = builder.state.cursor;
      return t.position.x !== c.x || t.position.y !== c.y;
    });
    const left = targets.filter((t) => t.position.x < builder.state.cursor.x);
    const target = p([...targets, ...left]);
    if (!target) throw new Error('No replace target found');
    const orig = target.charAtPosition;
    const replacement = p(['x', 'y', 'z'].filter((c) => c !== orig)) ?? 'x';
    const code = new TextTransformer(text).replacePositionWithChar(target.position, replacement).getText();
    builder.setCode(code).navigateToPosition(target.position).applyKeys(['s']).insertText(orig);
    return builder.toGoal('diff_chars');
  }
}

export class SubstituteGoalAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const text = builder.getText();
    const targets = getCloseWordTargets(text, builder.state.cursor, 6).filter((t) => {
      const c = builder.state.cursor;
      const alpha = /^[a-zA-Z0-9]+$/.test(t.textObject.text);
      return (t.position.x !== c.x || t.position.y !== c.y) && alpha && !(t.position.y === c.y && t.position.x < c.x);
    });
    const target = p(targets);
    if (!target) throw new Error('No substitute target found');
    const pos = target.textObject.positionRange.start;
    const orig = (text.split('\n')[pos.y] ?? '')[pos.x] ?? 'a';
    const replacement = p(['q', 'w', 'e', 'r', 't'].filter((c) => c !== orig)) ?? 'q';
    const code = new TextTransformer(text).replacePositionWithChar(pos, replacement).getText();
    builder.setCode(code).navigateToPosition(pos).applyKeys(['s']).insertText(orig);
    return builder.toGoal('diff_chars');
  }
}

export class DeleteCharAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const text = builder.getText();
    const targets = getCloseWordTargets(text, builder.state.cursor, 4).filter((t) => {
      const c = builder.state.cursor;
      return (
        (t.position.x !== c.x || t.position.y !== c.y) &&
        t.textObject.text.length > 2
      );
    });
    const target = p(targets);
    if (!target) throw new Error('No delete target found');
    const junk = p(['x', 'y', 'z', 'j', 'k', 'l']) ?? 'x';
    const code = new TextTransformer(text).insertAtPosition(target.position, junk).getText();
    builder.setCode(code).navigateToPosition(target.position).markCursorAsPositionRange().applyKeys(['x']);
    return builder.toGoal('delete_position_range');
  }
}

// ── Strategy-based adders (nextGoalStrategy) ────────────────────────────────

export class CloseStrategyAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    const c = builder.state.cursor;
    const y = clamp(c.y + randInt(rng, -3, 3), 0, lines.length - 1);
    const len = Math.max(0, (lines[y] ?? '').length - 1);
    const x = randInt(rng, 0, len);
    builder.navigateToPosition({ x, y });
    return builder.toGoal('cursor_position');
  }
}

export class LineEndsStrategyAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    const c = builder.state.cursor;
    const y = clamp(c.y + randInt(rng, -3, 3), 0, lines.length - 1);
    const kind = p(['0', '^', '$', '_'] as const);
    const line = lines[y] ?? '';
    let x: number;
    let ty = y; // default for '0', '^', '$' cases
    if (kind === '0') x = 0;
    else if (kind === '^') x = firstNonBlank(line);
    else if (kind === '$') x = Math.max(0, line.length - 1);
    else {
      ty = Math.min(y + 1, lines.length - 1);
      const nl = lines[ty] ?? '';
      // '_' moves to first non-blank of next line
      x = firstNonBlank(nl);
    }
    // A target that is already under the cursor yields an empty-solution
    // goal — the outline sits on the cursor and no key the player can type
    // "reaches" it (the session only checks after a keypress). Reject so the
    // generator retries with a fresh target (same pattern as objectGoal's
    // no-op rejection).
    if (x === c.x && ty === c.y) throw new Error('Line-end target is already the cursor');
    builder.navigateToPosition({ x, y: ty });
    return builder.toGoal('cursor_position');
  }
}

export class WordsStrategyAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    return new MoveByWordGoalAdder().addGoal(ctx);
  }
}

export class WORDSStrategyAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    return new MoveByUpperWordGoalAdder().addGoal(ctx);
  }
}

// ── Practice adders ──────────────────────────────────────────────────────────

export class DeleteWordAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const text = builder.getText();
    const targets = getCloseWordTargets(text, builder.state.cursor, 6, ['w', 'b']).filter(
      (t) => t.textObject.text.length >= 2 && /[a-zA-Z0-9]/.test(t.textObject.text),
    );
    const target = p(targets);
    if (!target) throw new Error('No word to delete');
    const at = target.textObject.positionRange.start;
    builder.navigateToPosition(at).applyKeys(['d', 'w']);
    return builder.toGoal('delete_within_line');
  }
}

export class ChangeWordAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const text = builder.getText();
    const targets = getCloseWordTargets(text, builder.state.cursor, 6, ['w', 'b']).filter(
      (t) => t.textObject.text.length >= 2 && /[a-zA-Z0-9]/.test(t.textObject.text),
    );
    const target = p(targets);
    if (!target) throw new Error('No word to change');
    const at = target.textObject.positionRange.start;
    builder.navigateToPosition(at).applyKeys(['c', 'w']);
    return builder.toGoal('diff_chars');
  }
}

export class DeleteInsideWordAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const text = builder.getText();
    const targets = getCloseWordTargets(text, builder.state.cursor, 6, ['w', 'b']).filter(
      (t) => t.textObject.text.length >= 2 && /[a-zA-Z0-9]/.test(t.textObject.text),
    );
    const target = p(targets);
    if (!target) throw new Error('No word to delete');
    builder.navigateToPosition(target.position).applyKeys(['d', 'i', 'w']);
    return builder.toGoal('delete_within_line');
  }
}

export class DeleteInsideUpperWordAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const text = builder.getText();
    // WORD boundaries: need two words separated by non-word chars
    const targets = getCloseWordTargets(text, builder.state.cursor, 6, ['w', 'b']).filter(
      (t) => t.textObject.text.length >= 2 && /[a-zA-Z0-9]/.test(t.textObject.text),
    );
    const target = p(targets);
    if (!target) throw new Error('No word to delete');
    builder.navigateToPosition(target.position).applyKeys(['d', 'i', 'W']);
    return builder.toGoal('delete_within_line');
  }
}

export class ChangeInsideWordAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const text = builder.getText();
    const targets = getCloseWordTargets(text, builder.state.cursor, 6, ['w', 'b']).filter(
      (t) => t.textObject.text.length >= 2 && /[a-zA-Z0-9]/.test(t.textObject.text),
    );
    const target = p(targets);
    if (!target) throw new Error('No word to change');
    builder.navigateToPosition(target.position).applyKeys(['c', 'i', 'w']);
    return builder.toGoal('diff_chars');
  }
}

export class DeleteLineAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    const c = builder.state.cursor;
    const y = clamp(c.y + randInt(rng, -2, 2), 0, lines.length - 1);
    if ((lines[y] ?? '').trim() === '') throw new Error('No non-empty line to delete');
    builder.navigateToLine(y).applyKeys(['d', 'd']);
    return builder.toGoal('delete_line');
  }
}

export class ChangeLineAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    const c = builder.state.cursor;
    const y = clamp(c.y + randInt(rng, -2, 2), 0, lines.length - 1);
    builder.navigateToLine(y).applyKeys(['c', 'c']);
    return builder.toGoal('diff_chars');
  }
}

export class DeleteRestOfLineAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    const c = builder.state.cursor;
    const y = clamp(c.y + randInt(rng, -2, 2), 0, lines.length - 1);
    builder.navigateToLine(y).navigateToColumn({ x: Math.max(0, Math.floor(((lines[y] ?? '').length - 1) / 2)), y });
    builder.applyKeys(['D']);
    return builder.toGoal('delete_within_line');
  }
}

export class VisualSelectAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder } = ctx;
    const text = builder.getText();
    const targets = getCloseWordTargets(text, builder.getCursor(), 4, ['w', 'e', 'b']).filter(
      (t) => t.textObject.text.length >= 2,
    );
    const target = pick(ctx.rng, targets);
    if (!target) throw new Error('No visual target');
    const at = target.textObject.positionRange.start;
    builder.navigateToPosition(at).applyKeys(['v', 'e']);
    return builder.toGoal('visual_select');
  }
}

export class VisualLineSelectAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const c = builder.state.cursor;
    const y = clamp(c.y + (rng.next() > 0.5 ? 1 : -1), 0, builder.state.linesOfText.length - 1);
    builder.navigateToLine(y).applyKeys(['V']);
    return builder.toGoal('visual_select');
  }
}

export class CopyPasteLineAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    if (lines.length < 4) throw new Error('Need at least four lines');
    const c = builder.state.cursor;
    // source: an adjacent line (original: within 3 lines, different from the
    // cursor line, >2 non-space chars)
    const y = clamp(c.y + (rng.next() > 0.5 ? 1 : -1), 0, lines.length - 1);
    if (y === c.y || (lines[y] ?? '').trim().length <= 2) throw new Error('No line to copy');
    builder.navigateToLine(y);
    builder.marks.positionBeforeCopy = { ...builder.state.cursor };
    builder.marks.copiedLine = builder.state.linesOfText[y];
    builder.applyKeys(['y', 'y']);
    // paste destination: at least 2 lines from the source (original:
    // minVerticalDistance 2, maxVerticalDistance 3)
    const dir: 1 | -1 = rng.next() > 0.5 ? 1 : -1;
    const dist = randInt(rng, 2, Math.min(3, lines.length - 1));
    const dest = y + dir * dist;
    if (dest < 0 || dest >= lines.length) throw new Error('No paste destination');
    builder.navigateToLine(dest).applyKeys(['p']);
    builder.marks.positionAfterPaste = { ...builder.state.cursor };
    return builder.toGoal('copy_paste_line');
  }
}

export class OpenLineAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const c = builder.state.cursor;
    const y = clamp(c.y + (rng.next() > 0.5 ? 1 : 0), 0, builder.state.linesOfText.length - 1);
    builder.navigateToLine(y).applyKeys([rng.next() > 0.5 ? 'o' : 'O']);
    return builder.toGoal('open_line');
  }
}

export class CountJKAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    const dir = rng.next() > 0.5 ? 'j' : 'k';
    const n = randInt(rng, 2, Math.min(4, lines.length - 1));
    builder.applyKeys([String(n), dir]);
    return builder.toGoal('cursor_position');
  }
}

export class LineJumpsAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    const useG = rng.next() > 0.5;
    const targetY = useG ? randInt(rng, 0, lines.length - 1) : 0;
    builder.clearSolution();
    // The count must be split into single digits: the reducer only accumulates
    // counts from 1-char keys (reducer normalKey `/^[0-9]$/`), so a whole
    // "15" token is a no-op at generation time but types as count 15 in the
    // UI — the solution and its target would diverge from the replay.
    const countKeys = String(targetY + 1).split('');
    const before = builder.getCursor();
    if (useG) builder.applyKeys([...countKeys, 'G']);
    else builder.applyKeys([...countKeys, 'g', 'g']);
    // Target that clamps back onto the current cursor (e.g. `9G` on line 9 of
    // a 9-line doc) would be satisfied before any key is typed: the goal
    // completes on the first (wrong) keystroke. Reject for a fresh target.
    const after = builder.getCursor();
    if (after.x === before.x && after.y === before.y) {
      throw new Error('Line-jump target is already the cursor');
    }
    return builder.toGoal('cursor_position');
  }
}

export class ParagraphJumpsAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    builder.applyKeys([p(['{', '}']) as string]);
    return builder.toGoal('cursor_position');
  }
}

export class SearchAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    const words = lines.join(' ').split(/\s+/).filter((w) => /^[a-zA-Z]{3,}$/.test(w));
    if (words.length === 0) throw new Error('No searchable word');
    const word = pick(rng, words);
    // The pattern must be typed char-by-char: the command line only accepts
    // single-char keys (reducer.commandKey), so a whole-word token would be
    // dropped and the generated solution would be un-replayable in the UI.
    const before = builder.getCursor();
    builder.applyKeys(['/'].concat(word.split('')).concat(['<Enter>']));
    const after = builder.getCursor();
    // First match at the cursor itself → target == start: the goal would be
    // satisfied before any key is typed and complete on the first (wrong)
    // key. Reject so the generator retries with a fresh target.
    if (after.x === before.x && after.y === before.y) {
      throw new Error('Search target is already the cursor');
    }
    return builder.toGoal('cursor_position');
  }
}

export class WindowScrollsAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    builder.applyKeys([rng.next() > 0.5 ? '<C-d>' : '<C-u>']);
    return builder.toGoal('cursor_position');
  }
}

export class RepeatSearchAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    const words = lines.join(' ').split(/\s+/).filter((w) => /^[a-zA-Z]{3,}$/.test(w));
    if (words.length === 0) throw new Error('No searchable word');
    const word = pick(rng, words);
    // Char-by-char pattern (command line only accepts single-char keys).
    const before = builder.getCursor();
    builder.applyKeys(['/'].concat(word.split('')).concat(['<Enter>', 'n']));
    const after = builder.getCursor();
    // 'n' must land somewhere new. With a single match it wraps to the same
    // spot → target == start, an already-satisfied goal. Reject for a retry.
    if (after.x === before.x && after.y === before.y) {
      throw new Error('Repeat-search target is already the cursor');
    }
    return builder.toGoal('cursor_position');
  }
}

export class StarMotionAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    builder.applyKeys([rng.next() > 0.5 ? '*' : '#']);
    return builder.toGoal('cursor_position');
  }
}

// ── Text-object adders (brackets / quotes / paragraphs / around-word) ────────

/** Positions of `open` whose matching `close` sits later on the same line
 *  (with a non-empty interior). */
function sameLinePairs(lines: string[], open: string, close: string): Pos[] {
  const out: Pos[] = [];
  for (let y = 0; y < lines.length; y++) {
    const line = lines[y] ?? '';
    for (let x = 0; x < line.length; x++) {
      if (line[x] !== open) continue;
      const c = line.indexOf(close, x + 1);
      if (c >= x + 2) out.push({ x, y });
    }
  }
  return out;
}

/** Opening-quote positions with a matching close quote on the same line. */
function sameLineQuotes(lines: string[], q: string): Pos[] {
  return sameLinePairs(lines, q, q);
}

/** Non-blank line indices (for paragraph goals). */
function paragraphLineIndices(lines: string[]): number[] {
  const out: number[] = [];
  for (let y = 0; y < lines.length; y++) {
    if ((lines[y] ?? '').trim() !== '') out.push(y);
  }
  return out;
}

function objectGoal(ctx: AdderContext, pos: Pos, keys: string[]): Goal {
  const { builder } = ctx;
  builder.navigateToPosition(pos);
  const before = builder.getText();
  builder.applyKeys(keys);
  // Text-object edits are silent no-ops when the cursor is not inside the
  // target pair (e.g. a word motion overshot it). A no-op goal already
  // matches its own expected code, so the session would "complete" it on
  // the first keypress while the builder chain had already advanced past
  // the no-op landing spot — diverging the chain. Reject it so the
  // generator retries with a fresh target.
  if (builder.getText() === before) throw new Error('Text object did not apply');
  return builder.toGoal('diff_chars');
}

const BRACKET_SETS: [string, string][] = [
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
];

export class DeleteAroundWordAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const targets = getCloseWordTargets(builder.getText(), builder.state.cursor, 6, ['w', 'b']).filter(
      (t) => t.textObject.text.length >= 2 && /[a-zA-Z0-9]/.test(t.textObject.text),
    );
    const target = p(targets);
    if (!target) throw new Error('No word to delete');
    builder.navigateToPosition(target.position).applyKeys(['d', 'a', 'w']);
    return builder.toGoal('diff_chars');
  }
}

export class ChangeAroundWordAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const targets = getCloseWordTargets(builder.getText(), builder.state.cursor, 6, ['w', 'b']).filter(
      (t) => t.textObject.text.length >= 2 && /[a-zA-Z0-9]/.test(t.textObject.text),
    );
    const target = p(targets);
    if (!target) throw new Error('No word to change');
    builder.navigateToPosition(target.position).applyKeys(['c', 'a', 'w']);
    return builder.toGoal('diff_chars');
  }
}

export class DeleteInsideBracketsAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    for (const [open, close] of BRACKET_SETS) {
      const cand = p(sameLinePairs(lines, open, close));
      if (!cand) continue;
      return objectGoal(ctx, cand, ['d', 'i', open]);
    }
    throw new Error('No bracket pair found');
  }
}

export class DeleteAroundBracketsAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    for (const [open, close] of BRACKET_SETS) {
      const cand = p(sameLinePairs(lines, open, close));
      if (!cand) continue;
      return objectGoal(ctx, cand, ['d', 'a', open]);
    }
    throw new Error('No bracket pair found');
  }
}

export class ChangeInsideBracketsAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    for (const [open, close] of BRACKET_SETS) {
      const cand = p(sameLinePairs(lines, open, close));
      if (!cand) continue;
      return objectGoal(ctx, cand, ['c', 'i', open]);
    }
    throw new Error('No bracket pair found');
  }
}

export class ChangeAroundBracketsAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    for (const [open, close] of BRACKET_SETS) {
      const cand = p(sameLinePairs(lines, open, close));
      if (!cand) continue;
      return objectGoal(ctx, cand, ['c', 'a', open]);
    }
    throw new Error('No bracket pair found');
  }
}

const QUOTE_SETS = ['"', "'", '`'] as const;

export class DeleteInsideQuotesAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    for (const q of QUOTE_SETS) {
      const cand = p(sameLineQuotes(lines, q));
      if (!cand) continue;
      return objectGoal(ctx, cand, ['d', 'i', q]);
    }
    throw new Error('No quoted string found');
  }
}

export class DeleteAroundQuotesAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    for (const q of QUOTE_SETS) {
      const cand = p(sameLineQuotes(lines, q));
      if (!cand) continue;
      return objectGoal(ctx, cand, ['d', 'a', q]);
    }
    throw new Error('No quoted string found');
  }
}

export class ChangeInsideQuotesAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    for (const q of QUOTE_SETS) {
      const cand = p(sameLineQuotes(lines, q));
      if (!cand) continue;
      return objectGoal(ctx, cand, ['c', 'i', q]);
    }
    throw new Error('No quoted string found');
  }
}

export class ChangeAroundQuotesAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    for (const q of QUOTE_SETS) {
      const cand = p(sameLineQuotes(lines, q));
      if (!cand) continue;
      return objectGoal(ctx, cand, ['c', 'a', q]);
    }
    throw new Error('No quoted string found');
  }
}

export class DeleteInsideParagraphAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    const ys = paragraphLineIndices(lines);
    const y = p(ys);
    if (y === undefined) throw new Error('No paragraph found');
    const line = lines[y] ?? '';
    const x = Math.max(0, Math.min(Math.floor(line.length / 2), line.length - 1));
    return objectGoal(ctx, { x, y }, ['d', 'i', 'p']);
  }
}

export class DeleteAroundParagraphAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    const ys = paragraphLineIndices(lines);
    const y = p(ys);
    if (y === undefined) throw new Error('No paragraph found');
    const line = lines[y] ?? '';
    const x = Math.max(0, Math.min(Math.floor(line.length / 2), line.length - 1));
    return objectGoal(ctx, { x, y }, ['d', 'a', 'p']);
  }
}

export class ChangeInsideParagraphAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const lines = builder.state.linesOfText;
    const ys = paragraphLineIndices(lines);
    const y = p(ys);
    if (y === undefined) throw new Error('No paragraph found');
    const line = lines[y] ?? '';
    const x = Math.max(0, Math.min(Math.floor(line.length / 2), line.length - 1));
    return objectGoal(ctx, { x, y }, ['c', 'i', 'p']);
  }
}

// ── Multi-line + visual-mode adders ──────────────────────────────────────────

/** `dj` / `2dj` style multi-line deletes (count is passed to the inner j/k). */
export class DeleteMultipleLinesAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    if (lines.length < 3) throw new Error('Need at least three lines');
    const c = builder.state.cursor;
    const dir = rng.next() > 0.5 ? 'j' : 'k';
    const nLines = randInt(rng, 2, 3); // lines deleted: dj=2, 2dj=3
    const room = dir === 'j' ? lines.length - 1 - c.y : c.y;
    if (room < nLines - 1) throw new Error('Not enough room for multi-line delete');
    const keys = nLines === 2 ? ['d', dir] : ['2', 'd', dir];
    builder.applyKeys(keys);
    return builder.toGoal('delete_line');
  }
}

/** Charwise visual operator (v + motion + d or y). */
export class VisualOperatorsAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const targets = getCloseWordTargets(builder.getText(), builder.state.cursor, 6, ['w', 'b']).filter(
      (t) => t.textObject.text.length >= 2 && /[a-zA-Z0-9]/.test(t.textObject.text),
    );
    const target = p(targets);
    if (!target) throw new Error('No word for visual operator');
    const at = target.textObject.positionRange.start;
    const op = p(['d', 'y'] as const) ?? 'd';
    builder.navigateToPosition(at).applyKeys(['v', 'w', op]);
    return op === 'd' ? builder.toGoal('diff_chars') : builder.toGoal('cursor_position');
  }
}

/** `o` in visual: swap the selection ends (cursor lands on the other end). */
export class VisualSwitchEndAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const p = makePick(rng);
    const targets = getCloseWordTargets(builder.getText(), builder.state.cursor, 6, ['w', 'b']).filter(
      (t) => t.textObject.text.length >= 2,
    );
    const target = p(targets);
    if (!target) throw new Error('No word for visual switch');
    const at = target.textObject.positionRange.start;
    // v w selects the word; o swaps ends (cursor → word start); l moves off it
    builder.navigateToPosition(at).applyKeys(['v', 'w', 'o', 'l']);
    return builder.toGoal('cursor_position');
  }
}

/** `o` in visual-line: swap ends, then step off the anchor. */
export class VisualLineSwitchEndAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const c = builder.state.cursor;
    const n = builder.state.linesOfText.length;
    if (n < 2) throw new Error('Need at least two lines');
    const dir = rng.next() > 0.5 ? ['V', 'j', 'o', 'l'] : ['V', 'k', 'o', 'l'];
    const ok = dir[1] === 'j' ? c.y + 1 < n : c.y - 1 >= 0;
    if (!ok) throw new Error('Not enough lines for visual-line switch');
    builder.applyKeys(dir);
    return builder.toGoal('cursor_position');
  }
}

/** Linewise visual operator: V + (j|k) + d, or V + (j|k) + y + l.
 *  (a bare V…y ends back on the original cursor, which would trivially
 *  complete a cursor_position goal on the first key — hence the trailing l) */
export class VisualLineOperatorsAdder extends Adder {
  addGoal(ctx: AdderContext): Goal {
    const { builder, rng } = ctx;
    const lines = builder.state.linesOfText;
    if (lines.length < 2) throw new Error('Need at least two lines');
    const c = builder.state.cursor;
    const p = makePick(rng);
    const step = p(['j', 'k'] as const) ?? 'j';
    const line = lines[c.y] ?? '';
    const canYank = rng.next() > 0.5 && c.x < line.length - 1;
    if (canYank) {
      builder.applyKeys(['V', step, 'y', 'l']);
      return builder.toGoal('cursor_position');
    }
    builder.applyKeys(['V', step, 'd']);
    return builder.toGoal('delete_line');
  }
}

// ── Registry ─────────────────────────────────────────────────────────────────

const ADDERS: Record<string, () => Adder> = {
  // strategy wrappers (nextGoalStrategy mapping)
  CloseStrategyAdder: () => new CloseStrategyAdder(),
  LineEndsStrategyAdder: () => new LineEndsStrategyAdder(),
  WordsStrategyAdder: () => new WordsStrategyAdder(),
  WORDSStrategyAdder: () => new WORDSStrategyAdder(),
  FindCharAdder: () => new FindCharAdder(),
  TillCharAdder: () => new TillCharAdder(),
  InsertGoalAdder: () => new InsertGoalAdder(),
  MoveByWordGoalAdder: () => new MoveByWordGoalAdder(),
  MoveByUpperWordGoalAdder: () => new MoveByUpperWordGoalAdder(),
  SubstituteGoalAdder: () => new SubstituteGoalAdder(),
  DeleteCharAdder: () => new DeleteCharAdder(),
  ReplaceCharAdder: () => new ReplaceCharAdder(),
  // practice
  DeleteWordAdder: () => new DeleteWordAdder(),
  ChangeWordAdder: () => new ChangeWordAdder(),
  DeleteInsideWordAdder: () => new DeleteInsideWordAdder(),
  DeleteInsideUpperWordAdder: () => new DeleteInsideUpperWordAdder(),
  ChangeInsideWordAdder: () => new ChangeInsideWordAdder(),
  DeleteLineAdder: () => new DeleteLineAdder(),
  ChangeLineAdder: () => new ChangeLineAdder(),
  DeleteRestOfLineAdder: () => new DeleteRestOfLineAdder(),
  VisualSelectAdder: () => new VisualSelectAdder(),
  VisualLineSelectAdder: () => new VisualLineSelectAdder(),
  CopyPasteLineAdder: () => new CopyPasteLineAdder(),
  OpenLineAdder: () => new OpenLineAdder(),
  CountJKAdder: () => new CountJKAdder(),
  LineJumpsAdder: () => new LineJumpsAdder(),
  ParagraphJumpsAdder: () => new ParagraphJumpsAdder(),
  SearchAdder: () => new SearchAdder(),
  RepeatSearchAdder: () => new RepeatSearchAdder(),
  StarMotionAdder: () => new StarMotionAdder(),
  WindowScrollsAdder: () => new WindowScrollsAdder(),
  // text objects
  DeleteAroundWordAdder: () => new DeleteAroundWordAdder(),
  ChangeAroundWordAdder: () => new ChangeAroundWordAdder(),
  DeleteInsideBracketsAdder: () => new DeleteInsideBracketsAdder(),
  DeleteAroundBracketsAdder: () => new DeleteAroundBracketsAdder(),
  ChangeInsideBracketsAdder: () => new ChangeInsideBracketsAdder(),
  ChangeAroundBracketsAdder: () => new ChangeAroundBracketsAdder(),
  DeleteInsideQuotesAdder: () => new DeleteInsideQuotesAdder(),
  DeleteAroundQuotesAdder: () => new DeleteAroundQuotesAdder(),
  ChangeInsideQuotesAdder: () => new ChangeInsideQuotesAdder(),
  ChangeAroundQuotesAdder: () => new ChangeAroundQuotesAdder(),
  DeleteInsideParagraphAdder: () => new DeleteInsideParagraphAdder(),
  DeleteAroundParagraphAdder: () => new DeleteAroundParagraphAdder(),
  ChangeInsideParagraphAdder: () => new ChangeInsideParagraphAdder(),
  DeleteMultipleLinesAdder: () => new DeleteMultipleLinesAdder(),
  // visual mode
  VisualOperatorsAdder: () => new VisualOperatorsAdder(),
  VisualSwitchEndAdder: () => new VisualSwitchEndAdder(),
  VisualLineSwitchEndAdder: () => new VisualLineSwitchEndAdder(),
  VisualLineOperatorsAdder: () => new VisualLineOperatorsAdder(),
};

export function createAdder(name: string): Adder {
  const f = ADDERS[name];
  if (!f) throw new Error(`Unknown adder: ${name}`);
  return f();
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function firstNonBlank(line: string): number {
  for (let i = 0; i < line.length; i++) if (!isBlank(line[i])) return i;
  return 0;
}
// commit-25: feat(engine): Adder base class and registry

// commit-26: feat(engine): CloseStrategyAdder, LineEndsStrategy

// commit-27: feat(engine): WordsStrategyAdder, WORDSStrategyAdd

// commit-28: feat(engine): FindCharAdder, TillCharAdder

// commit-29: feat(engine): InsertGoalAdder, DeleteWordAdder, Ch

// commit-30: feat(engine): DeleteLineAdder, ChangeLineAdder, De

// commit-31: feat(engine): DeleteMultipleLinesAdder, CopyPasteL

// commit-32: feat(engine): OpenLineAdder, SubstituteGoalAdder

// commit-33: feat(engine): CountJKAdder, LineJumpsAdder, Paragr

// commit-34: feat(engine): WindowScrollsAdder, SearchAdder, Rep

// commit-35: feat(engine): StarMotionAdder, VisualOperatorsAdde

// commit-36: feat(engine): VisualSwitchEndAdder, VisualLineOper

// commit-37: feat(engine): VisualLineSwitchEndAdder, VisualSele

// commit-38: feat(engine): VisualLineSelectAdder, text object a

// commit-25: feat(engine): Adder base class and registry

// commit-26: feat(engine): CloseStrategyAdder, LineEndsStrategy

// commit-27: feat(engine): WordsStrategyAdder, WORDSStrategyAdd

// commit-28: feat(engine): FindCharAdder, TillCharAdder

// commit-29: feat(engine): InsertGoalAdder, DeleteWordAdder, Ch

// commit-30: feat(engine): DeleteLineAdder, ChangeLineAdder, De

// commit-31: feat(engine): DeleteMultipleLinesAdder, CopyPasteL

// commit-32: feat(engine): OpenLineAdder, SubstituteGoalAdder

// commit-33: feat(engine): CountJKAdder, LineJumpsAdder, Paragr

// commit-34: feat(engine): WindowScrollsAdder, SearchAdder, Rep

// commit-35: feat(engine): StarMotionAdder, VisualOperatorsAdde

// commit-36: feat(engine): VisualSwitchEndAdder, VisualLineOper

// commit-37: feat(engine): VisualLineSwitchEndAdder, VisualSele

// commit-38: feat(engine): VisualLineSelectAdder, text object a

// commit-25: feat(engine): Adder base class and registry

// commit-26: feat(engine): CloseStrategyAdder, LineEndsStrategy

// commit-27: feat(engine): WordsStrategyAdder, WORDSStrategyAdd

// commit-28: feat(engine): FindCharAdder, TillCharAdder

// commit-29: feat(engine): InsertGoalAdder, DeleteWordAdder, Ch

// commit-30: feat(engine): DeleteLineAdder, ChangeLineAdder, De

// commit-31: feat(engine): DeleteMultipleLinesAdder, CopyPasteL

// commit-32: feat(engine): OpenLineAdder, SubstituteGoalAdder

// commit-33: feat(engine): CountJKAdder, LineJumpsAdder, Paragr

// commit-34: feat(engine): WindowScrollsAdder, SearchAdder, Rep

// commit-35: feat(engine): StarMotionAdder, VisualOperatorsAdde

// commit-36: feat(engine): VisualSwitchEndAdder, VisualLineOper

// commit-37: feat(engine): VisualLineSwitchEndAdder, VisualSele

// commit-38: feat(engine): VisualLineSelectAdder, text object a

// commit-99: feat(a11y): VimEditor ARIA labels and focus manage

// commit-106: fix: visual mode selection edge cases

// commit-113: fix(engine): bug collision detection (on_long_line

// commit-120: fix(engine): '_' motion first non-blank

// commit-127: fix(web): goal task callout positioning

// commit-25: feat(engine): Adder base class and registry

// commit-26: feat(engine): CloseStrategyAdder, LineEndsStrategy

// commit-27: feat(engine): WordsStrategyAdder, WORDSStrategyAdd

// commit-28: feat(engine): FindCharAdder, TillCharAdder

// commit-29: feat(engine): InsertGoalAdder, DeleteWordAdder, Ch

// commit-30: feat(engine): DeleteLineAdder, ChangeLineAdder, De

// commit-31: feat(engine): DeleteMultipleLinesAdder, CopyPasteL

// commit-32: feat(engine): OpenLineAdder, SubstituteGoalAdder

// commit-33: feat(engine): CountJKAdder, LineJumpsAdder, Paragr

// commit-34: feat(engine): WindowScrollsAdder, SearchAdder, Rep

// commit-35: feat(engine): StarMotionAdder, VisualOperatorsAdde

// commit-36: feat(engine): VisualSwitchEndAdder, VisualLineOper

// commit-37: feat(engine): VisualLineSwitchEndAdder, VisualSele

// commit-38: feat(engine): VisualLineSelectAdder, text object a

// commit-96: feat(a11y): VimEditor ARIA labels and focus manage

// commit-103: fix: visual mode selection edge cases

// commit-110: fix(engine): bug collision detection (on_long_line

// commit-117: fix(engine): '_' motion first non-blank

// commit-124: fix(web): goal task callout positioning

// commit-202: fix(engine): search pattern char-by-char accumulat

// commit-210: fix(engine): '0' motion with count

// commit-218: feat: line number display modes

// commit-226: feat: repeat last search (n/N) with count

// commit-234: fix: language badge sync across views

// commit-242: feat: web keyseq 93/93 winnable validation

// commit-249: fix: reading-only lesson auto-complete

// commit-267: fix: lint clean (no unsafe member access)

// commit-270: fix(engine): deterministic regenGoal, split count 

// c24: feat(engine): Adder base class and registry

// c25: feat(engine): CloseStrategyAdder, LineEndsStrategy

// c26: feat(engine): WordsStrategyAdder, WORDSStrategyAdd

// c27: feat(engine): FindCharAdder, TillCharAdder

// c28: feat(engine): InsertGoalAdder, DeleteWordAdder, Ch

// c29: feat(engine): DeleteLineAdder, ChangeLineAdder, De

// c30: feat(engine): DeleteMultipleLinesAdder, CopyPasteL

// c31: feat(engine): OpenLineAdder, SubstituteGoalAdder

// c32: feat(engine): CountJKAdder, LineJumpsAdder, Paragr

// c33: feat(engine): WindowScrollsAdder, SearchAdder, Rep

// c34: feat(engine): StarMotionAdder, VisualOperatorsAdde

// c35: feat(engine): VisualSwitchEndAdder, VisualLineOper

// c36: feat(engine): VisualLineSwitchEndAdder, VisualSele

// c37: feat(engine): VisualLineSelectAdder, text object a

// c96: feat(a11y): VimEditor ARIA labels and focus manage

// c103: fix: visual mode selection edge cases

// c110: fix(engine): bug collision detection (on_long_line

// c117: fix(engine): '_' motion first non-blank

// c124: fix(web): goal task callout positioning

// c202: fix(engine): search pattern char-by-char accumulat

// c210: fix(engine): '0' motion with count

// c218: feat: line number display modes

// c226: feat: repeat last search (n/N) with count

// c234: fix: language badge sync across views

// c242: feat: web keyseq 93/93 winnable validation

// c249: fix: reading-only lesson auto-complete

// c267: fix: lint clean (no unsafe member access)

// c268: fix(engine): deterministic regenGoal, split count 
