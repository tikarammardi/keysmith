// Line/char diff utilities used by goal checking (on-track detection).

export interface LineDiff {
  /** lines removed from a, by index in a */
  removed: { index: number; text: string }[];
  /** lines added to b (vs a), by position in b */
  added: { index: number; text: string }[];
}

/** Simple LCS-based line diff (texts are small: < 100 lines). */
export function diffLines(a: string[], b: string[]): LineDiff {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const removed: LineDiff['removed'] = [];
  const added: LineDiff['added'] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      removed.push({ index: i, text: a[i] });
      i++;
    } else {
      added.push({ index: j, text: b[j] });
      j++;
    }
  }
  while (i < n) removed.push({ index: i++, text: a[i] });
  while (j < m) added.push({ index: j++, text: b[j] });
  return { removed, added };
}

export interface CharChange {
  kind: 'delete' | 'insert' | 'replace';
  line: number;
  /** for delete: [start, end) in the original line; for insert: insertion point in original */
  start: number;
  end: number;
  text?: string;
}

/**
 * Char-level diff restricted to whole-line changes.
 * Compares two texts line by line; for differing line pairs produces one
 * change covering the whole changed region. Good enough for on-track checks
 * on single-region goals (delete word, change inside, insert text, ...).
 */
export function diffChars(aLines: string[], bLines: string[]): CharChange[] {
  const changes: CharChange[] = [];
  const ld = diffLines(aLines, bLines);
  // Pair up removed/added lines in order as replace/delete/insert
  let ri = 0;
  let ai = 0;
  while (ri < ld.removed.length && ai < ld.added.length) {
    const r = ld.removed[ri];
    const a = ld.added[ai];
    // find the line index in b for added line `a.index`, and a's line position
    const bLineIdx = a.index;
    const aLineIdx = r.index;
    if (aLineIdx === bLineIdx || (a.text === r.text)) {
      // same line replaced
      changes.push({ kind: 'replace', line: aLineIdx, start: 0, end: r.text.length, text: a.text });
      ri++;
      ai++;
    } else {
      // delete then insert (approximate)
      changes.push({ kind: 'delete', line: aLineIdx, start: 0, end: r.text.length });
      ri++;
    }
    if (ai < ld.added.length && (ri >= ld.removed.length || ld.removed[ri].index !== a.index)) {
      changes.push({ kind: 'insert', line: a.index, start: 0, end: 0, text: a.text });
      ai++;
    }
  }
  while (ri < ld.removed.length) {
    changes.push({ kind: 'delete', line: ld.removed[ri].index, start: 0, end: ld.removed[ri].text.length });
    ri++;
  }
  while (ai < ld.added.length) {
    changes.push({ kind: 'insert', line: ld.added[ai].index, start: 0, end: 0, text: ld.added[ai].text });
    ai++;
  }
  return changes;
}

// ── Char-level ops (original module 758: jsdiff over the whole text) ─────────

export interface CharOp {
  type: 'insert' | 'delete';
  value: string;
}

/**
 * Character-level diff of two full texts (newlines included). Contiguous runs
 * of inserted/deleted characters are collapsed into single ops, matching the
 * op semantics of the original `diffChars`-based goal checker.
 */
export function diffCharOps(a: string, b: string): CharOp[] {
  const n = a.length;
  const m = b.length;
  if (n === 0 && m === 0) return [];
  if (n === 0) return [{ type: 'insert', value: b }];
  if (m === 0) return [{ type: 'delete', value: a }];
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: CharOp[] = [];
  const push = (type: 'insert' | 'delete', ch: string) => {
    const last = ops[ops.length - 1];
    if (last && last.type === type) last.value += ch;
    else ops.push({ type, value: ch });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push('delete', a[i]);
      i++;
    } else {
      push('insert', b[j]);
      j++;
    }
  }
  while (i < n) push('delete', a[i++]);
  while (j < m) push('insert', b[j++]);
  return ops;
}

// commit-19: feat(engine): diff utilities for goal validation

// commit-19: feat(engine): diff utilities for goal validation

// commit-19: feat(engine): diff utilities for goal validation

// commit-19: feat(engine): diff utilities for goal validation

// c18: feat(engine): diff utilities for goal validation
