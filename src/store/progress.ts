// localStorage-only progress + settings store (no account, no backend).
// Mirrors the original's client-side keys (vim-hero-completed-lessons etc.)
// under the vim-in-web:* namespace.

import { useSyncExternalStore } from 'react';
import { sanitizeLangs } from '../data/documents';

// Node built-ins load lazily via process.getBuiltinModule() — the store is
// imported by web code, and Vite externalizes statically imported 'node:*'
// modules, throwing on property access at module init and blanking the page.
// Lazy lookup keeps the browser path untouched and stays synchronous in Node.
type NodeFs = typeof import('node:fs');
type NodePath = typeof import('node:path');
type NodeOs = typeof import('node:os');

function builtin<T>(id: string): T | null {
  const mod = (
    globalThis as { process?: { getBuiltinModule?: (m: string) => T } }
  )?.process?.getBuiltinModule?.(id);
  return mod ?? null;
}

export interface Settings {
  /** none | absolute | relative | hybrid | absolute-relative */
  lineNumberMode: string;
  arrowKeysEnabled: boolean;
  popupsEnabled: boolean;
  /** 'forge' | 'serika-dark' | … — id from src/theme/themes.ts */
  theme: string;
  /** pasted vimrc (nnoremap/inoremap lines) */
  keymapText: string;
  /** preferred stacks for challenge text; [] = everything (src/data/documents.ts LANGS) */
  langs: string[];
}

export interface ProgressState {
  completedLessons: string[];
  visitedLessons: string[];
  /** command id → xp points */
  xp: Record<string, number>;
  /** 'YYYY-MM-DD' → goals completed that day */
  goalsByDay: Record<string, number>;
  totalPracticeGoals: number;
  totalLessonGoals: number;
  settings: Settings;
}

const DEFAULTS: ProgressState = {
  completedLessons: [],
  visitedLessons: [],
  xp: {},
  goalsByDay: {},
  totalPracticeGoals: 0,
  totalLessonGoals: 0,
  settings: {
    lineNumberMode: 'absolute',
    arrowKeysEnabled: false,
    popupsEnabled: true,
    theme: 'catppuccin',
    keymapText: [
      '" inoremap jk <Esc>"',
      '" inoremap kj <Esc>"',
      '" nnoremap J <C-d>"',
      '" nnoremap K <C-u>"',
    ].join('\n'),
    langs: [],
  },
};

const KEY = 'keysmith-progress';

// ── storage backend ──────────────────────────────────────────────────────────

/** Storage contract used by the store (getItem returns the JSON string). */
export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** localStorage — the default in the browser. */
const localStorageBackend: StorageBackend = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      // storage full/unavailable — keep in-memory state
    }
  },
};

/**
 * JSON file backend at ~/.keysmith/progress.json.
 * Read-through (no caching) so external edits survive.
 * Node built-ins resolve lazily; browser never evaluates this branch.
 */
const fileBackend: StorageBackend = {
  getItem: (k) => {
    const fs = builtin<NodeFs>('fs');
    const path = builtin<NodePath>('path');
    const os = builtin<NodeOs>('os');
    if (!fs || !path || !os) return null;
    try {
      return fs.readFileSync(path.join(os.homedir(), '.keysmith', `${k}.json`), 'utf-8');
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    const fs = builtin<NodeFs>('fs');
    const path = builtin<NodePath>('path');
    const os = builtin<NodeOs>('os');
    if (!fs || !path || !os) return;
    try {
      const dir = path.join(os.homedir(), '.keysmith');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${k}.json`), v, 'utf-8');
    } catch {
      // read-only FS — keep in-memory state
    }
  },
};

function resolveBackend(): StorageBackend {
  // Node 22+ ships an experimental global localStorage (webstorage) —
  // detect a real browser via `window` instead.
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined')
    return localStorageBackend;
  return fileBackend;
}

function load(): ProgressState {
  try {
    const raw = resolveBackend().getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    return {
      ...structuredClone(DEFAULTS),
      ...parsed,
      settings: {
        ...DEFAULTS.settings,
        ...(parsed.settings ?? {}),
        langs: sanitizeLangs(parsed.settings?.langs),
      },
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

type Listener = () => void;

class Store {
  private state: ProgressState = load();
  private listeners = new Set<Listener>();

  get = (): ProgressState => this.state;

  set(mutate: (s: ProgressState) => void): void {
    mutate(this.state);
    try {
      resolveBackend().setItem(KEY, JSON.stringify(this.state));
    } catch {
      // storage full/unavailable — keep in-memory state
    }
    // publish a fresh top-level reference BEFORE notifying: useSyncExternalStore
    // compares snapshots by identity, and an in-place mutation would never
    // re-render subscribers (this is exactly how theme switching looked dead —
    // nothing navigates, so nothing remounted).
    this.state = { ...this.state };
    this.listeners.forEach((l) => l());
  }

  subscribe = (l: Listener): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  // ── progress actions ──────────────────────────────────────────────────────

  markVisited(slug: string): void {
    if (this.state.visitedLessons.includes(slug)) return;
    this.set((s) => {
      s.visitedLessons.push(slug);
    });
  }

  markLessonComplete(slug: string): void {
    this.set((s) => {
      if (!s.completedLessons.includes(slug)) {
        s.completedLessons.push(slug);
        s.totalLessonGoals += 1;
      }
      if (!s.visitedLessons.includes(slug)) s.visitedLessons.push(slug);
    });
  }

  /** Record a completed practice goal. `efficient` = used ≤ ideal keystrokes. */
  recordPracticeGoal(commands: string[], efficient: boolean): void {
    this.set((s) => {
      s.totalPracticeGoals += 1;
      const day = localDateKey(new Date());
      s.goalsByDay[day] = (s.goalsByDay[day] ?? 0) + 1;
      if (efficient) {
        for (const cmd of new Set(commands)) {
          s.xp[cmd] = (s.xp[cmd] ?? 0) + 1;
        }
      }
    });
  }

  setSettings(patch: Partial<Settings>): void {
    this.set((s) => {
      s.settings = { ...s.settings, ...patch };
      // keep the language picker honest even if a caller mints bad values
      s.settings.langs = sanitizeLangs(s.settings.langs);
    });
  }

  resetProgress(): void {
    this.set((s) => {
      s.completedLessons = [];
      s.visitedLessons = [];
      s.xp = {};
      s.goalsByDay = {};
      s.totalPracticeGoals = 0;
      s.totalLessonGoals = 0;
    });
  }
}

export const progress = new Store();

export function useProgress(): ProgressState {
  return useSyncExternalStore(progress.subscribe, progress.get);
}

// ── command extraction from a solution ─────────────────────────────────────

/** Two-char sequences that form one catalog command. */
const PAIRS: [string, string, string][] = [
  ['g', 'g', 'gg'],
  ['i', '(', 'i('],
  ['i', '[', 'i['],
  ['i', '{', 'i{'],
  ['i', '<', 'i<'],
  ['i', '"', 'i"'],
  ['i', "'", "i'"],
  ['i', '`', 'i`'],
  ['i', 'w', 'iw'],
  ['i', 'p', 'ip'],
  ['a', '(', 'a('],
  ['a', '[', 'a['],
  ['a', '{', 'a{'],
  ['a', '<', 'a<'],
  ['a', '"', 'a"'],
  ['a', "'", "a'"],
  ['a', '`', 'a`'],
  ['a', 'w', 'aw'],
  ['a', 'p', 'ap'],
];

/** Map a solution's keystrokes onto the stats catalog command ids. */
export function commandsUsed(solution: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < solution.length) {
    const k = solution[i];
    const next = solution[i + 1];
    if (k === '<Esc>') {
      out.push('Esc');
      i += 1;
      continue;
    }
    if (k === '<C-u>') {
      out.push('Ctrl+u');
      i += 1;
      continue;
    }
    if (k === '<C-d>') {
      out.push('Ctrl+d');
      i += 1;
      continue;
    }
    if (k === '<C-b>') {
      out.push('Ctrl+b');
      i += 1;
      continue;
    }
    if (k === '<C-e>') {
      out.push('Ctrl+e');
      i += 1;
      continue;
    }
    const pair = PAIRS.find(([a, b]) => a === k && b === next);
    if (pair) {
      out.push(pair[2]);
      i += 2;
      continue;
    }
    out.push(k);
    i += 1;
  }
  return out;
}

/** Canonical day key for a Date: the user's LOCAL calendar day (ISO strings of the
 * instant would bucket 1am answers into the previous UTC day — two date bases
 * inside one page made streaks walk from yesterday and never count today). */
export function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Current run of consecutive days with ≥1 goal, walking back from today.
 * A cold today does not break the streak — it survives until bedtime. */
export function currentStreak(goalsByDay: Record<string, number>, now: Date = new Date()): number {
  let streak = 0;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if ((goalsByDay[localDateKey(d)] ?? 0) === 0) d.setDate(d.getDate() - 1);
  while ((goalsByDay[localDateKey(d)] ?? 0) > 0) {
    streak += 1;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

/** Longest streak of consecutive days with ≥1 completed goal. */
export function longestStreak(goalsByDay: Record<string, number>): number {
  const days = Object.keys(goalsByDay)
    .filter((d) => (goalsByDay[d] ?? 0) > 0)
    .sort();
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    const t = Date.parse(d);
    if (prev !== null && t - prev === 86400000) run += 1;
    else run = 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

// commit-65: feat(store): progress persistence with localStorag

// commit-66: feat(store): streak calculation (local date bucket

// commit-67: feat(store): settings (keymap, themes, languages)

// commit-68: feat(store): daily goal heatmap aggregation

// commit-62: feat(store): progress persistence with localStorag

// commit-63: feat(store): streak calculation (local date bucket

// commit-64: feat(store): settings (keymap, themes, languages)

// commit-65: feat(store): daily goal heatmap aggregation

// commit-268: docs: asset captures of original app

// c61: feat(store): progress persistence with localStorag

// c62: feat(store): streak calculation (local date bucket

// c63: feat(store): settings (keymap, themes, languages)

// c64: feat(store): daily goal heatmap aggregation
