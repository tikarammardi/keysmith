// Theme registry. Palettes are drawn from MonkeyType's curated theme list
// (github.com/monkeytypegame/monkeytype — frontend/src/ts/constants/themes.ts),
// mapped onto Keysmith's token set. Catppuccin is the default; Forge is
// ours and doubles as the :root baseline in index.css.
//
// A theme sets `--t-*` CSS variables on <html> (see App shell → applyTheme).
// Core identity: ink, panel, mut, fg, acc, onacc. Surfaces (card/edge/editor)
// and the ember heat scale are color-mix() derivations — CSS variables hold
// expressions lazily, so they resolve against the theme's own primitives.
// Light themes additionally retune syntax + parchment for light surfaces.

export interface ThemeDef {
  id: string;
  name: string;
  /** colors for the swatch preview: [bg, panel, text, muted, acc] */
  swatch: [string, string, string, string, string];
  vars: Record<string, string>;
}

/** surfaces derived from each dark palette's own primitives */
const DARK_SURFACES = {
  '--t-card': 'color-mix(in oklab, var(--t-panel) 45%, var(--t-ink))',
  '--t-edge': 'color-mix(in oklab, var(--t-fg) 14%, var(--t-ink))',
  '--t-editor': 'color-mix(in oklab, var(--t-ink) 62%, black)',
  '--t-ember-1': 'color-mix(in oklab, var(--t-acc) 22%, var(--t-ink))',
  '--t-ember-2': 'color-mix(in oklab, var(--t-acc) 42%, var(--t-ink))',
  '--t-ember-3': 'color-mix(in oklab, var(--t-acc) 62%, var(--t-ink))',
};

/** surfaces retuned for light palettes (ember heat washes toward white) */
const LIGHT_SURFACES = {
  '--t-card': 'color-mix(in oklab, var(--t-panel) 55%, white)',
  '--t-edge': 'color-mix(in oklab, var(--t-fg) 18%, white)',
  '--t-ember-1': 'color-mix(in oklab, var(--t-acc) 22%, white)',
  '--t-ember-2': 'color-mix(in oklab, var(--t-acc) 42%, white)',
  '--t-ember-3': 'color-mix(in oklab, var(--t-acc) 62%, white)',
};

export const THEMES: ThemeDef[] = [
  // ── ours ──────────────────────────────────────────────────────────────────
  {
    id: 'forge',
    name: 'Forge',
    swatch: ['#16120d', '#1e1913', '#ede4d3', '#9c8f7b', '#ee8a2d'],
    vars: {
      // exact forge surfaces (the :root baseline already holds these; listing
      // them keeps forge explicit once another theme has run before)
      '--t-card': '#251f17',
      '--t-editor': '#100d0a',
      '--t-edge': '#372e22',
      '--t-ember-1': '#4a3418',
      '--t-ember-2': '#7c4e22',
      '--t-ember-3': '#b3702e',
    },
  },

  // ── monkeytype originals (dark) ───────────────────────────────────────────
  {
    id: 'serika-dark',
    name: 'Serika Dark',
    swatch: ['#323437', '#2c2e31', '#d1d0c5', '#646669', '#e2b714'],
    vars: {
      ...DARK_SURFACES,
      '--t-ink': '#323437',
      '--t-panel': '#2c2e31',
      '--t-mut': '#646669',
      '--t-fg': '#d1d0c5',
      '--t-acc': '#e2b714',
      '--t-onacc': '#1d1e20',
      '--t-blu': '#6c92b8',
      '--t-pnk': '#ca7f9f',
      '--t-amb': '#d1a33a',
    },
  },
  {
    id: 'oblivion',
    name: 'Oblivion',
    swatch: ['#313231', '#3a3b3b', '#f7f5f1', '#5d6263', '#a5a096'],
    vars: {
      ...DARK_SURFACES,
      '--t-ink': '#313231',
      '--t-panel': '#3a3b3b',
      '--t-mut': '#5d6263',
      '--t-fg': '#f7f5f1',
      '--t-acc': '#a5a096',
      '--t-onacc': '#212221',
      '--t-blu': '#8ca1ae',
      '--t-pnk': '#c5919a',
      '--t-amb': '#c2a173',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    swatch: ['#282a36', '#20222c', '#f8f8f2', '#6272a4', '#bd93f9'],
    vars: {
      ...DARK_SURFACES,
      '--t-ink': '#282a36',
      '--t-panel': '#20222c',
      '--t-mut': '#6272a4',
      '--t-fg': '#f8f8f2',
      '--t-acc': '#bd93f9',
      '--t-onacc': '#170f26',
      '--t-blu': '#8be9fd',
      '--t-pnk': '#ff79c6',
      '--t-amb': '#f1fa8c',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    swatch: ['#242933', '#2e3440', '#d8dee9', '#929aaa', '#88c0d0'],
    vars: {
      ...DARK_SURFACES,
      '--t-ink': '#242933',
      '--t-panel': '#2e3440',
      '--t-mut': '#929aaa',
      '--t-fg': '#d8dee9',
      '--t-acc': '#88c0d0',
      '--t-onacc': '#1c212a',
      '--t-blu': '#81a1c1',
      '--t-pnk': '#b48ead',
      '--t-amb': '#ebcb8b',
    },
  },
  {
    id: 'gruvbox-dark',
    name: 'Gruvbox Dark',
    swatch: ['#282828', '#212121', '#ebdbb2', '#665c54', '#d79921'],
    vars: {
      ...DARK_SURFACES,
      '--t-ink': '#282828',
      '--t-panel': '#212121',
      '--t-mut': '#665c54',
      '--t-fg': '#ebdbb2',
      '--t-acc': '#d79921',
      '--t-onacc': '#1d1a12',
      '--t-blu': '#83a598',
      '--t-pnk': '#d3869b',
      '--t-amb': '#fabd2f',
    },
  },
  {
    id: 'catppuccin',
    name: 'Catppuccin',
    swatch: ['#1e1e2e', '#181825', '#cdd6f4', '#7f849c', '#cba6f7'],
    vars: {
      ...DARK_SURFACES,
      '--t-ink': '#1e1e2e',
      '--t-panel': '#181825',
      '--t-mut': '#7f849c',
      '--t-fg': '#cdd6f4',
      '--t-acc': '#cba6f7',
      '--t-onacc': '#1a1324',
      '--t-blu': '#89b4fa',
      '--t-pnk': '#f5c2e7',
      '--t-amb': '#f9e2af',
    },
  },
  {
    id: 'metropolis',
    name: 'Metropolis',
    swatch: ['#0f1f2c', '#0b1822', '#e4edf1', '#326984', '#56c3b7'],
    vars: {
      ...DARK_SURFACES,
      '--t-ink': '#0f1f2c',
      '--t-panel': '#0b1822',
      '--t-mut': '#326984',
      '--t-fg': '#e4edf1',
      '--t-acc': '#56c3b7',
      '--t-onacc': '#0a161b',
      '--t-blu': '#7aaec4',
      '--t-pnk': '#c99ab2',
      '--t-amb': '#c2b06a',
    },
  },
  {
    id: 'matrix',
    name: 'Matrix',
    swatch: ['#000000', '#032000', '#d1ffcd', '#006500', '#15ff00'],
    vars: {
      ...DARK_SURFACES,
      '--t-ink': '#000000',
      '--t-panel': '#032000',
      '--t-mut': '#006500',
      '--t-fg': '#d1ffcd',
      '--t-acc': '#15ff00',
      '--t-onacc': '#002205',
      '--t-blu': '#78c5b5',
      '--t-pnk': '#67c98f',
      '--t-amb': '#9adb3c',
    },
  },

  // ── monkeytype originals (light) — syntax retuned for light surfaces ──────
  {
    id: 'serika-light',
    name: 'Serika Light',
    swatch: ['#e1e1e3', '#d1d3d8', '#323437', '#aaaeb3', '#977900'],
    vars: {
      ...LIGHT_SURFACES,
      '--t-ink': '#e1e1e3',
      '--t-panel': '#d1d3d8',
      '--t-mut': '#5c5e63',
      '--t-fg': '#323437',
      '--t-acc': '#977900',
      '--t-onacc': '#ffffff',
      '--t-blu': '#3d6e94',
      '--t-pnk': '#a05478',
      '--t-amb': '#8a6d1f',
      '--t-copper': '#a15c2f',
      '--t-lav': '#7c4d9b',
      '--t-gold': '#8a6d1f',
      '--t-rust': '#b34a30',
      '--t-smoke': '#6e6355',
      '--t-steel': '#3e6e8c',
      '--t-parch': '#3a3335',
      '--t-iron': '#8a8378',
      '--t-editor': '#e3ded2',
    },
  },
  {
    id: 'rose-pine-dawn',
    name: 'Rosé Pine Dawn',
    swatch: ['#fffaf3', '#f0e9df', '#286983', '#7c6f95', '#c07217'],
    vars: {
      ...LIGHT_SURFACES,
      '--t-ink': '#fffaf3',
      '--t-panel': '#f0e9df',
      '--t-mut': '#7c6f95',
      '--t-fg': '#286983',
      '--t-acc': '#c07217',
      '--t-onacc': '#fffaf3',
      '--t-blu': '#3d5a80',
      '--t-pnk': '#a05478',
      '--t-amb': '#8a6d1f',
      '--t-copper': '#a15c2f',
      '--t-lav': '#7c4d9b',
      '--t-gold': '#8a6d1f',
      '--t-rust': '#b34a30',
      '--t-smoke': '#6e6355',
      '--t-steel': '#3e6e8c',
      '--t-parch': '#3a3335',
      '--t-iron': '#8a8378',
      '--t-editor': '#e8e2d5',
    },
  },
];

// commit-70: feat(theme): 11 built-in themes (Forge, Dracula, N

// commit-71: feat(theme): CSS variable token system

// commit-67: feat(theme): 11 built-in themes (Forge, Dracula, N

// commit-68: feat(theme): CSS variable token system

// commit-269: chore: supplemental lesson data

// c66: feat(theme): 11 built-in themes (Forge, Dracula, N

// c67: feat(theme): CSS variable token system
