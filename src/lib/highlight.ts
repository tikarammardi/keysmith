// Regex-based JavaScript-ish syntax highlighter (no dependencies).
// Colors are the Keysmith forge palette (warm iron + ember).

export interface Token {
  text: string;
  cls: string;
}

const C = {
  keyword: 'text-copper',
  control: 'text-lav',
  string: 'text-gold',
  number: 'text-rust',
  comment: 'text-smoke',
  fn: 'text-steel',
  ident: 'text-parch',
  punct: 'text-iron',
  bool: 'text-rust',
} as const;

const KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'type',
  'interface',
  'import',
  'from',
  'export',
  'new',
  'await',
  'async',
  'class',
  'extends',
  'implements',
  'enum',
  'void',
]);

const CONTROL = new Set([
  'function',
  'return',
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'break',
  'continue',
  'try',
  'catch',
  'finally',
  'throw',
  'of',
  'in',
  'yield',
  'delete',
  'typeof',
  'instanceof',
]);

const BOOLEANS = new Set(['true', 'false', 'null', 'undefined', 'NaN']);

/** Tokenize one line of JS-ish code. */
export function highlightLine(line: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const n = line.length;
  while (i < n) {
    const rest = line.slice(i);
    let m: RegExpMatchArray | null;

    if ((m = rest.match(/^\/\/.*/))) {
      out.push({ text: m[0], cls: C.comment });
      i += m[0].length;
      continue;
    }
    if ((m = rest.match(/^"(?:[^"\\]|\\.)*"?/))) {
      out.push({ text: m[0], cls: C.string });
      i += m[0].length;
      continue;
    }
    if ((m = rest.match(/^'(?:[^'\\]|\\.)*'?/))) {
      out.push({ text: m[0], cls: C.string });
      i += m[0].length;
      continue;
    }
    if ((m = rest.match(/^`(?:[^`\\]|\\.)*`?/))) {
      out.push({ text: m[0], cls: C.string });
      i += m[0].length;
      continue;
    }
    if ((m = rest.match(/^\d+(?:\.\d+)?/))) {
      out.push({ text: m[0], cls: C.number });
      i += m[0].length;
      continue;
    }
    if ((m = rest.match(/^[A-Za-z_$][A-Za-z0-9_$]*/))) {
      const word = m[0];
      const after = rest.slice(word.length);
      let cls: string;
      if (KEYWORDS.has(word)) cls = C.keyword;
      else if (CONTROL.has(word)) cls = C.control;
      else if (BOOLEANS.has(word)) cls = C.bool;
      else {
        const skip = after.match(/^\s*\(/);
        cls = skip ? C.fn : C.ident;
      }
      out.push({ text: word, cls });
      i += word.length;
      continue;
    }
    // punctuation / operator: one char (keep ->, =>, == etc. readable)
    const ch = line[i];
    const two = line.slice(i, i + 2);
    if (['=>', '==', '!=', '<>', '<<', '>>', '+-', '+=', '-=', '&&', '||'].includes(two)) {
      out.push({ text: two, cls: C.punct });
      i += 2;
    } else {
      out.push({ text: ch, cls: C.punct });
      i += 1;
    }
  }
  return out;
}

// commit-74: feat(web): syntax highlighter for code view

// commit-71: feat(web): syntax highlighter for code view

// c70: feat(web): syntax highlighter for code view
