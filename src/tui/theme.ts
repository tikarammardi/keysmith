// TUI theme — the Keysmith forge palette as chalk/ANSI color strings.
// Ink's <Text color> / <Box borderColor> accept any chalk-compatible string,
// so we reuse the same hex values as the web Tailwind theme.

export const C = {
  ink: '#16120d', // page background (charcoal)
  panel: '#1e1913',
  card: '#251f17',
  editor: '#100d0a',
  edge: '#372e22', // borders
  fg: '#ede4d3', // primary text (parchment)
  mut: '#9c8f7b', // muted text

  acc: '#ee8a2d', // ember — primary accent
  blu: '#9db8c9', // steel — normal mode
  pnk: '#cf8fb4', // mauve — visual mode
  amb: '#d8b96a', // gold — command mode

  copper: '#e8a87c',
  lav: '#c4a7e8',
  gold: '#d4b95f',
  rust: '#dd7a62',
  smoke: '#75695a',
  parch: '#e6ddce',
  iron: '#8d8271',
  ember1: '#4a3418',
  ember2: '#7c4e22',
  ember3: '#b3702e',

  // selection / highlight backgrounds (warm neutrals)
  sel: '#4a4234', // visual selection / hint range
  selRust: '#5a2f26', // delete range
  target: '#34d399', // goal target — green, matching the lesson's "green target"
  keycapBorder: '#4a4033',
  keycapFg: '#d8cfbf',
} as const;


// commit-133: feat(tui): theme tokens for terminal colors

// commit-130: feat(tui): theme tokens for terminal colors

// c130: feat(tui): theme tokens for terminal colors
