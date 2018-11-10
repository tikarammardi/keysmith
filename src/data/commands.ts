/**
 * Stats command catalog — the 76 commands grouped exactly as the original
 * site's /stats page lists them (9 groups).
 */
export interface CommandGroup {
  id: string;
  name: string;
  commands: string[];
}

export const COMMAND_GROUPS: CommandGroup[] = [
  {
    id: 'basic-vim',
    name: 'Basic vim',
    commands: ['h', 'j', 'k', 'l', 'i', 'Esc', 'w', 'e', 'b', 'a'],
  },
  {
    id: 'insert-like-a-pro',
    name: 'Insert like a pro',
    commands: ['I', 'A', 'o', 'O', 'x', 's', 'r'],
  },
  {
    id: 'essential-motions',
    name: 'Essential motions',
    commands: ['W', 'E', 'B', '0', '$', '_', 'f', 'F', ';', 't', 'T'],
  },
  {
    id: 'basic-operators',
    name: 'Basic operators',
    commands: ['d', 'c', 'D', 'y', 'p', 'P', 'Y'],
  },
  {
    id: 'advanced-vertical-movement',
    name: 'Advanced vertical movement',
    commands: ['gg', 'G', '}', '{', 'Ctrl+u', 'Ctrl+d'],
  },
  { id: 'search', name: 'Search', commands: ['/', '?', 'n', 'N', '*', '#'] },
  {
    id: 'text-objects',
    name: 'Text objects',
    commands: [
      'i(',
      'i[',
      'i{',
      'i<',
      'a(',
      'a[',
      'a{',
      'a<',
      'i"',
      "i'",
      'i`',
      'a"',
      "a'",
      'a`',
      'iw',
      'iw (W)',
      'aw',
      'aw (W)',
      'ip',
      'ap',
    ],
  },
  { id: 'visual-mode', name: 'Visual mode', commands: ['v', 'o', 'V'] },
  {
    id: 'not-yet-covered-in-lessons',
    name: 'Not yet covered in lessons',
    commands: ['ge', 'gE', '^', 'S', 'C', 'u'],
  },
];

/** Flat list of every command (76). */
export const ALL_COMMANDS: string[] = COMMAND_GROUPS.flatMap((g) => g.commands);

/**
 * The 20 two-stroke chains (text objects etc.) that cannot sit on one
 * physical key — the stats keyboard renders them as combo chips instead.
 */
export const COMBO_COMMANDS: string[] = [
  'i(',
  'i[',
  'i{',
  'i<',
  'a(',
  'a[',
  'a{',
  'a<',
  'i"',
  "i'",
  'i`',
  'a"',
  "a'",
  'a`',
  'iw',
  'iw (W)',
  'aw',
  'aw (W)',
  'ip',
  'ap',
];

/** single-key id → one stats-board cell (label + the commands that fill it) */
export interface BoardKey {
  label: string;
  ids: string[];
  /** width in units; default 1 — modifiers/combos are wider */
  w?: number;
}

/**
 * The stats keyboard, one cell per tracked control. Letters sit on their
 * QWERTY spots and fill from both the lowercase and shifted commands on
 * that key (a → a/A, g → gg/G/ge/gE); symbols and non-letter controls live
 * on the two lane rows. Every catalog command appears either in a cell of
 * KEYBOARD_ROWS or in COMBO_COMMANDS — pinned by commands-board.test.ts.
 */
export const KEYBOARD_ROWS: BoardKey[][] = [
  // top lane: escape, line-aware motions, search symbols, braces
  [
    { label: 'esc', ids: ['Esc'], w: 1.6 },
    { label: '0', ids: ['0'] },
    { label: '$', ids: ['$'] },
    { label: '_', ids: ['_'] },
    { label: '^', ids: ['^'] },
    { label: '/', ids: ['/'] },
    { label: '?', ids: ['?'] },
    { label: '*', ids: ['*'] },
    { label: '#', ids: ['#'] },
    { label: '{', ids: ['{'] },
    { label: '}', ids: ['}'] },
    { label: ';', ids: [';'] },
  ],
  [
    { label: 'q', ids: [] },
    { label: 'w', ids: ['w', 'W'] },
    { label: 'e', ids: ['e', 'E'] },
    { label: 'r', ids: ['r'] },
    { label: 't', ids: ['t', 'T'] },
    { label: 'y', ids: ['y', 'Y'] },
    { label: 'u', ids: ['u'] },
    { label: 'i', ids: ['i', 'I'] },
    { label: 'o', ids: ['o', 'O'] },
    { label: 'p', ids: ['p', 'P'] },
  ],
  [
    { label: 'a', ids: ['a', 'A'], w: 1.4 },
    { label: 's', ids: ['s', 'S'] },
    { label: 'd', ids: ['d', 'D'] },
    { label: 'f', ids: ['f', 'F'] },
    { label: 'g', ids: ['gg', 'G', 'ge', 'gE'], w: 1.4 },
    { label: 'h', ids: ['h'] },
    { label: 'j', ids: ['j'] },
    { label: 'k', ids: ['k'] },
    { label: 'l', ids: ['l'] },
  ],
  [
    { label: 'z', ids: [] },
    { label: 'x', ids: ['x'] },
    { label: 'c', ids: ['c', 'C'] },
    { label: 'v', ids: ['v', 'V'] },
    { label: 'b', ids: ['b', 'B'] },
    { label: 'n', ids: ['n', 'N'] },
    { label: 'm', ids: [] },
  ],
  // bottom lane: tracked wide controls between inert hardware
  [
    { label: 'Ctrl+u', ids: ['Ctrl+u'], w: 2 },
    { label: 'Ctrl+d', ids: ['Ctrl+d'], w: 2 },
    { label: 'space', ids: [], w: 6 },
    { label: 'shift', ids: [], w: 2.2 },
    { label: 'ctrl', ids: [], w: 2.2 },
  ],
];

// commit-60: feat(data): command reference (76 commands)

// commit-60: feat(data): command reference (76 commands)

// commit-60: feat(data): command reference (76 commands)

// c59: feat(data): command reference (76 commands)
