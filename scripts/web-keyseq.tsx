// Compute the exact keystroke sequences that complete every lesson playground,
// every mini-game, and every practice skill — using the SAME engine + session
// options the web app uses (seed 1, default settings). The Playwright journey
// replays these keys into the real UI and asserts the win overlay appears.
//
// Run: npx tsx scripts/web-keyseq.tsx > /tmp/keysmith-keyseq.json
//      (JSON on stdout, human summary on stderr)
//
// A config whose own solutions cannot reach 'won' is an engine-level bug and
// is reported as such (it would be unwinnable in the UI too). For configs that
// spawn on_long_lines bugs, cursor_position goals are solved with a
// bug-avoiding BFS over h/l/j/k (the builder's own solution can cross a bug
// and take damage), mirroring what a human who can SEE the bug would do.

import { LESSON_LIST, resolvedPlayground } from '../src/data/lessons';
import { PRACTICE_SKILLS, practiceConfigFor } from '../src/data/practice';
import { GameSession } from '../src/game/session';
import { parseVimrc } from '../src/engine/reducer';
import type { BugState, GameConfig, Pos } from '../src/engine/types';

// mirror the web defaults (src/store/progress.ts DEFAULTS.settings)
const DEFAULT_KEYMAP = [
  '" inoremap jk <Esc>"',
  '" inoremap kj <Esc>"',
  '" nnoremap J <C-d>"',
  '" nnoremap K <C-u>"',
].join('\n');

interface Target {
  kind: 'lesson' | 'minigame' | 'practice';
  id: string;
  /** web URL fragment for the lesson/playground host page */
  url?: string;
  keys: string[];
  goals: number;
  ok: boolean;
  /** keys the UI must synthesize with modifiers */
  hasCtrl: boolean;
}

/** Is (x, y) inside any bug's collision cells? */
function bugBlocked(bugs: BugState[], x: number, y: number): boolean {
  return bugs.some((b) => b.y === y && x >= b.x && x < b.x + b.width);
}

/**
 * Shortest h/l/j/k path from `from` to `to` that never lands on a bug cell.
 *
 * Models the engine's motion semantics EXACTLY, including the preferredX
 * column memory that j/k re-extend (real vim behavior, see reducer.bareMotion):
 *  - h/l  → move ±1, preferredX resets to the new column
 *  - j/k  → row ±1, x = min(max(x, preferredX), lastCol) [or lastCol when
 *           preferredX is the EOL sentinel -2]; preferredX is preserved
 *  - a no-op motion (h at col 0, l at last col, j at bottom, k at top)
 *    leaves (x, y) unchanged and sets preferredX = x
 *
 * Because the model is exact, replaying the returned keys through the real
 * engine lands the cursor on `to`. Returns null if no safe path exists.
 */
const EOL = -2; // PREFERREDX_EOL

function safeMotionPath(
  lines: string[],
  from: { x: number; y: number; pref: number },
  to: Pos,
  bugs: BugState[],
): string[] | null {
  const rows = lines.length;
  const last = rows - 1;
  const lastCol = (y: number): number => Math.max(lines[y]?.length - 1, 0);

  // one engine step → the resulting (x, y, pref), or null if the key is a
  // pure no-op that leaves (x, y) and pref unchanged (skip to bound the search)
  const step = (
    key: 'h' | 'l' | 'j' | 'k',
    x: number,
    y: number,
    pref: number,
  ): [number, number, number] | null => {
    let nx = x;
    let ny = y;
    let npref = pref;
    if (key === 'h') {
      nx = Math.max(x - 1, 0);
      if (nx === x) return null; // stuck at col 0
      npref = nx; // movedX
    } else if (key === 'l') {
      nx = Math.min(lastCol(y), x + 1);
      if (nx === x) return null; // stuck at last col
      npref = nx; // movedX
    } else {
      ny = key === 'j' ? Math.min(y + 1, last) : Math.max(y - 1, 0);
      if (ny === y) return null; // stuck at top/bottom
      const n = lastCol(ny);
      nx = x;
      if (nx > n) nx = n;
      if (pref === EOL) nx = n;
      else if (pref > nx) nx = Math.min(pref, n);
      npref = pref; // preserved across vertical moves
    }
    return [nx, ny, npref];
  };

  const skey = (x: number, y: number, pref: number): string => `${x},${y},${pref}`;
  const startKey = skey(from.x, from.y, from.pref);
  const prev = new Map<string, [string, string]>(); // stateKey → [parentKey, move]
  const seen = new Set<string>([startKey]);
  const queue: [number, number, number][] = [[from.x, from.y, from.pref]];
  let qi = 0;
  let found: string | null = null;
  while (qi < queue.length) {
    const [x, y, pref] = queue[qi++];
    if (x === to.x && y === to.y) {
      found = skey(x, y, pref);
      break;
    }
    for (const mv of ['h', 'l', 'j', 'k'] as const) {
      const r = step(mv, x, y, pref);
      if (!r) continue;
      const [nx, ny, npref] = r;
      if (nx < 0 || ny < 0 || ny >= rows) continue;
      if (bugBlocked(bugs, nx, ny)) continue;
      const k = skey(nx, ny, npref);
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, [skey(x, y, pref), mv]);
      queue.push([nx, ny, npref]);
    }
  }
  if (!found) return null;
  const path: string[] = [];
  let cur: string | undefined = found;
  while (cur && cur !== startKey) {
    const p = prev.get(cur);
    if (!p) break;
    path.unshift(p[1]);
    cur = p[0];
  }
  return path;
}

function replay(config: GameConfig, kind: Target['kind'], id: string, url?: string): Target {
  const s = new GameSession(config, {
    seed: 1,
    keymap: parseVimrc(DEFAULT_KEYMAP),
    arrowKeysEnabled: false,
    disableCallouts: false,
    viewportHeight: config.viewportHeight,
  });
  s.start();
  const keys: string[] = [];
  let guard = 0;
  while (s.status === 'playing' && guard++ < 200000) {
    const goal = s.currentGoal;
    if (!goal) break;
    let stepKeys: string[];
    // cursor_position goal in a bugged config: route around the bugs. Start
    // from the LIVE cursor (after applyGoalStart it equals startCursor) with
    // its preferredX, so the exact-motion model matches the real engine.
    if (s.bugs.length > 0 && goal.type === 'cursor_position' && goal.target) {
      const path = safeMotionPath(
        s.state.linesOfText,
        { x: s.state.cursor.x, y: s.state.cursor.y, pref: s.state.cursor.preferredX },
        goal.target,
        s.bugs,
      );
      stepKeys = path ?? goal.solution;
    } else {
      stepKeys = goal.solution;
    }
    for (const k of stepKeys) {
      keys.push(k);
      s.keyDown(k);
      if (s.status !== 'playing') break;
    }
  }
  return {
    kind,
    id,
    url,
    keys,
    goals: s.goals.length,
    ok: s.status === 'won',
    hasCtrl: keys.some((k) => k.startsWith('<C-')),
  };
}

const out: { lessons: Target[]; minigames: Target[]; practice: Target[] } = {
  lessons: [],
  minigames: [],
  practice: [],
};

for (const lesson of LESSON_LIST) {
  const slug = lesson.slug;
  const pg = resolvedPlayground(slug, []);
  if (pg) out.lessons.push(replay(pg, 'lesson', slug, `/lessons/${slug}`));
  if (lesson.miniGame) out.minigames.push(replay(lesson.miniGame, 'minigame', `${slug}#minigame`));
}
for (const skill of PRACTICE_SKILLS) {
  // Mirror Practice.tsx default mode EXACTLY: goals mode with goalCount 15,
  // timed off — the browser replays whatever the default workbench shows.
  const base = practiceConfigFor(skill.id, []) ?? skill.gameConfig;
  const cfg: GameConfig = { ...base, goalsToComplete: 15, targetSecondsToComplete: undefined };
  out.practice.push(replay(cfg, 'practice', skill.id, '/practice'));
}

const bad = [...out.lessons, ...out.minigames, ...out.practice].filter((t) => !t.ok);
// Multi-char plain tokens (e.g. a whole "15" count) are not replayable in the
// UI: the reducer only accepts single-char keys, so the token is a no-op at
// generation time but types as separate chars in the browser. Flag any target
// whose solution contains one (same bug class as the search-word token).
const badTokens = [...out.lessons, ...out.minigames, ...out.practice].filter((t) =>
  t.keys.some((k) => k.length > 1 && !k.startsWith('<')),
);
const total = out.lessons.length + out.minigames.length + out.practice.length;

// Summary → stderr, JSON → stdout (redirect with `> out.json`).
console.error(`targets: ${total} (${out.lessons.length} lessons, ${out.minigames.length} minigames, ${out.practice.length} practice)`);
console.error(`winnable: ${total - bad.length} / ${total}`);
console.error(`using ctrl keys: ${[...out.lessons, ...out.practice].filter((t) => t.hasCtrl).map((t) => t.id).join(', ') || 'none'}`);
if (bad.length) {
  console.error('FAILURES:');
  for (const b of bad) console.error(`  ${b.kind} ${b.id}: stuck (status after replay)`);
}
if (badTokens.length) {
  console.error('UNREPLAYABLE TOKENS (multi-char plain keys):');
  for (const t of badTokens) console.error(`  ${t.kind} ${t.id}: ${JSON.stringify(t.keys.filter((k) => k.length > 1 && !k.startsWith('<')))} `);
}
console.log(JSON.stringify(out));
if (bad.length > 0 || badTokens.length > 0) {
  throw new Error(`${bad.length} unwinnable target(s), ${badTokens.length} with un-replayable tokens`);
}

// commit-189: chore: web keyseq generator for journey replay

// commit-190: feat(scripts): keyseq multi-char token validation

// commit-191: feat(scripts): per-goal replay tracing

// commit-194: feat(fuzz): document pool shape predicates

// commit-195: fix(fuzz): seed collision in parallel runs

// commit-196: feat(fuzz): goal regeneration stress test

// commit-197: feat(fuzz): bug spawning validation

// commit-198: refactor(scripts): shared session options

// commit-199: fix(scripts): tsx shebang for direct execution

// commit-186: chore: web keyseq generator for journey replay

// commit-187: feat(scripts): keyseq multi-char token validation

// commit-188: feat(scripts): per-goal replay tracing

// commit-191: feat(fuzz): document pool shape predicates

// commit-192: fix(fuzz): seed collision in parallel runs

// commit-193: feat(fuzz): goal regeneration stress test

// commit-194: feat(fuzz): bug spawning validation

// commit-195: refactor(scripts): shared session options

// commit-196: fix(scripts): tsx shebang for direct execution

// commit-270: fix(engine): deterministic regenGoal, split count 

// c186: chore: web keyseq generator for journey replay

// c187: feat(scripts): keyseq multi-char token validation

// c188: feat(scripts): per-goal replay tracing

// c191: feat(fuzz): document pool shape predicates

// c192: fix(fuzz): seed collision in parallel runs

// c193: feat(fuzz): goal regeneration stress test

// c194: feat(fuzz): bug spawning validation

// c195: refactor(scripts): shared session options

// c196: fix(scripts): tsx shebang for direct execution

// c268: fix(engine): deterministic regenGoal, split count 
