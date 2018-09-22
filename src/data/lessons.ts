import realLessonsRaw from './real-lessons.json';
import curriculumRaw from './curriculum.json';
import {
  documentPool,
  documentById,
  primaryDocFor,
  langDocFor,
  shapePredicateFor,
  type PoolKind,
} from './documents';
import type { GameConfig } from '../engine/types';
import { H1, P, UL, KE, strong, code, type Block } from './blocks';

/**
 * Lesson content for all 52 lessons (12 sections).
 *
 * - The 13 public lessons are extracted verbatim from the original site's
 *   RSC payloads (src/data/real-lessons.json). Their adder-generated
 *   playgrounds follow the settings language preference like the authored
 *   ones; configs whose goals are pinned to their exact text keep it.
 * - The remaining 39 lessons were authored for this project: real prose plus
 *   a playground built on the extracted practice document corpus and the
 *   engine's goal adders.
 *
 * There is no paywall: every lesson is available to everyone.
 */

// ── Types ────────────────────────────────────────────────────────────────────

export interface Lesson {
  slug: string;
  /** sidebar label */
  label: string;
  /** page title */
  title: string;
  /** sidebar kbd badges */
  keys: string[];
  section: string;
  blocks: Block[];
  playground?: GameConfig;
  miniGame?: GameConfig;
}

export interface CurriculumSection {
  name: string;
  lessons: { slug: string; keys: string[]; label: string }[];
}

interface RealLesson {
  title: string;
  blocks: Block[];
  playground?: { challenge: GameConfig; miniGame?: GameConfig };
}

interface AuthoredSpec {
  blocks: Block[];
  adders: string[];
  doc: string;
  goals?: number;
}

/**
 * Rotation pool for an authored lesson's playground. Single documents exhaust
 * (e.g. every quote pair consumed), so — like practice — rotate the document
 * every `maxGoalsPerText` goals, biasing the rotation toward the selected
 * languages when documents of that stack exist (general-corpus fallback keeps
 * the pool full).
 * The pool kind is inferred from the adders: quote/bracket/paragraph adders
 * need documents with enough of that syntax.
 */
function specKind(adders: string[]): PoolKind {
  return adders.some((a) => a.includes('WindowScrolls'))
    ? 'scroll'
    : adders.some((a) => a.includes('Quotes'))
      ? 'quote'
      : adders.some((a) => a.includes('Brackets'))
        ? 'bracket'
        : adders.some((a) => a.includes('Paragraph'))
          ? 'paragraph'
          : 'generic';
}

function playgroundDocs(
  spec: AuthoredSpec,
  langs: string[],
): Pick<GameConfig, 'text' | 'documentPoolTexts' | 'maxGoalsPerText'> {
  const kind = specKind(spec.adders);
  const pred = shapePredicateFor(spec.adders);
  const primary = primaryDocFor(kind, spec.doc, langs, pred);
  return {
    text: documentById(primary).text,
    documentPoolTexts: documentPool(kind, primary, 4, langs, pred).map((id) =>
      documentById(id).text,
    ),
    maxGoalsPerText: 4,
  };
}

// ── Extracted lessons ────────────────────────────────────────────────────────

const REAL_LESSONS = realLessonsRaw as unknown as Record<string, RealLesson>;

// ── Authored lessons (39) ────────────────────────────────────────────────────

const AUTHORED_LESSONS: Record<string, AuthoredSpec> = {
  // ── Basic Operators ────────────────────────────────────────────────────────
  'delete-words': {
    blocks: [
      H1('Delete Words'),
      P(
        'The ',
        code('d'),
        ' operator deletes whatever motion follows it. Pair it with the word motions to delete whole words in one go.',
      ),
      KE({
        char: 'd',
        chars: ['d', 'w'],
        label: ['delete the word under the cursor — the trailing space goes too'],
        exampleCode: 'const total = price * quantity;',
        keysToApply: ['d', 'w'],
      }),
      KE({
        char: 'd',
        chars: ['d', 'e'],
        label: ['delete up to the end of the current word'],
        exampleCode: 'const total = price * quantity;',
        keysToApply: ['d', 'w', 'd', 'e'],
        keysToApplyBeforeExample: ['$'],
      }),
      UL(
        [
          'If the cursor sits on a space, ',
          code('dw'),
          ' deletes just that space.',
        ],
        [
          'Counts work too: ',
          code('2dw'),
          ' deletes two words.',
        ],
      ),
      P('In the playground, delete words until the code matches the target.'),
    ],
    adders: ['DeleteWordAdder'],
    doc: 'scoreboard',
  },
  'change-word': {
    blocks: [
      H1('Change Word'),
      P(
        code('c'),
        ' means change: delete the text and drop you straight into insert mode. ',
        code('cw'),
        ' deletes the word under the cursor so you can retype it immediately.',
      ),
      KE({
        char: 'c',
        chars: ['c', 'w'],
        label: [
          'delete the word and enter insert mode — type the replacement, then press ',
          { inline: 'kbd', text: 'Esc' },
        ],
        exampleCode: 'const greeting = "goodbye";',
        keysToApply: ['c', 'w'],
      }),
      KE({
        char: 'c',
        chars: ['c', 'e'],
        label: ['change up to the end of the current word'],
        exampleCode: 'const greeting = "goodbye";',
        keysToApply: ['c', 'w', 'c', 'e'],
        keysToApplyBeforeExample: ['$'],
      }),
      UL(
        [
          code('cw'),
          ' includes the trailing space, just like ',
          code('dw'),
          '.',
        ],
        ['You never need to reach for the mouse — select, type, done.'],
      ),
    ],
    adders: ['ChangeWordAdder'],
    doc: 'photo-export',
  },
  'delete-lines': {
    blocks: [
      H1('Delete Lines'),
      P(
        code('dd'),
        ' deletes the entire line under the cursor. It is the fastest way to remove whole lines of code.',
      ),
      KE({
        char: 'd',
        chars: ['d', 'd'],
        label: ['delete the whole line under the cursor'],
        exampleCode: 'const user = loadUser();\nshowName(user.name);\nsaveUser(user);',
        keysToApply: ['j', 'd', 'd'],
      }),
      UL(
        [
          'A deleted line is yanked into the default register — paste it back later with ',
          code('p'),
          '.',
        ],
        [
          'Add a count to delete several lines at once, e.g. ',
          code('3dd'),
          '.',
        ],
      ),
      P('Clear out the lines the target asks you to remove.'),
    ],
    adders: ['DeleteLineAdder'],
    doc: 'notification-copy',
  },
  'delete-multiple-lines': {
    blocks: [
      H1('Delete Multiple Lines'),
      P(
        code('d'),
        ' works with any motion, including ',
        code('j'),
        ' and ',
        code('k'),
        '. So ',
        code('dj'),
        ' deletes the current line and the one below it.',
      ),
      KE({
        char: 'd',
        chars: ['d', 'j'],
        label: ['delete this line and the line below it'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;',
        keysToApply: ['d', 'j'],
      }),
      KE({
        char: 'd',
        chars: ['d', 'k'],
        label: ['delete this line and the line above it'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;',
        keysToApply: ['j', 'd', 'k'],
      }),
      UL(
        [
          'The count applies to the inner motion: ',
          code('2dj'),
          ' deletes three lines (the current one plus two below).',
        ],
      ),
    ],
    adders: ['DeleteMultipleLinesAdder'],
    doc: 'file-labels',
  },
  'copy-paste-lines': {
    blocks: [
      H1('Copy/Paste Lines'),
      P(
        code('yy'),
        ' yanks (copies) the current line into the default register. ',
        code('p'),
        ' pastes it after the cursor line, and ',
        code('P'),
        ' pastes before it.',
      ),
      KE({
        char: 'y',
        chars: ['y', 'y'],
        label: ['copy the current line'],
        exampleCode: 'const user = loadUser();\nshowName(user.name);\ncheckAccess(user);',
        keysToApply: ['y', 'y'],
      }),
      KE({
        char: 'p',
        label: ['paste the copied line below the cursor'],
        exampleCode: 'const user = loadUser();\nshowName(user.name);\ncheckAccess(user);',
        keysToApply: ['y', 'y', 'j', 'p'],
      }),
      UL(
        [
          'A new yank overwrites the previous one — the default register holds one value at a time.',
        ],
        [
          code('P'),
          ' (shift+p) pastes above instead of below.',
        ],
      ),
    ],
    adders: ['CopyPasteLineAdder'],
    doc: 'search-labels',
  },

  // ── Advanced Vertical Movement ────────────────────────────────────────────
  'relative-line-jumps': {
    blocks: [
      H1('Relative Line Jumps'),
      P(
        'A number in front of ',
        code('j'),
        ' or ',
        code('k'),
        ' moves that many lines at once. ',
        code('3j'),
        ' jumps three lines down.',
      ),
      KE({
        char: 'j',
        chars: ['3', 'j'],
        label: ['jump three lines down'],
        exampleCode: 'line one\nline two\nline three\nline four\nline five\nline six',
        keysToApply: ['3', 'j'],
      }),
      KE({
        char: 'k',
        chars: ['2', 'k'],
        label: ['jump two lines up'],
        exampleCode: 'line one\nline two\nline three\nline four\nline five\nline six',
        keysToApply: ['3', 'j', '2', 'k'],
      }),
      UL(
        [
          'Counts work with most motions: ',
          code('5w'),
          ' for five words, ',
          code('2$'),
          ' is the same as ',
          code('$'),
          '.',
        ],
      ),
    ],
    adders: ['CountJKAdder'],
    doc: 'retry-delays',
  },
  'absolute-line-jumps': {
    blocks: [
      H1('Absolute Line Jumps'),
      P(
        code('gg'),
        ' jumps to the very top of the file and ',
        code('G'),
        ' to the very bottom. A number in front of ',
        code('G'),
        ' jumps to that line number: ',
        code('12G'),
        ' goes to line 12.',
      ),
      KE({
        char: 'g',
        chars: ['g', 'g'],
        label: ['go to the first line of the file'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\nconst e = 5;',
        keysToApply: ['3', 'j', 'g', 'g'],
      }),
      KE({
        char: 'G',
        label: ['go to the last line of the file'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\nconst e = 5;',
        keysToApply: ['g', 'g', 'G'],
      }),
      KE({
        char: 'G',
        chars: ['2', 'G'],
        label: ['jump to line 2 (lines are 1-indexed)'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\nconst e = 5;',
        keysToApply: ['g', 'g', '2', 'G'],
      }),
      UL(
        [code('1G'), ' is the same as ', code('gg'), '.'],
        ['Great for hopping between top and bottom of a long file.'],
      ),
    ],
    adders: ['LineJumpsAdder'],
    doc: 'chart-bands',
  },
  'paragraph-jumps': {
    blocks: [
      H1('Paragraph Jumps'),
      P(
        'A paragraph is a block of non-blank lines separated by empty lines. ',
        code('}'),
        ' jumps to the start of the next paragraph and ',
        code('{'),
        ' to the start of the previous one.',
      ),
      KE({
        char: '}',
        label: ['jump to the start of the next paragraph'],
        exampleCode: 'const a = 1;\nconst b = 2;\n\nconst c = 3;\nconst d = 4;\n\nconst e = 5;',
        keysToApply: ['}'],
      }),
      KE({
        char: '{',
        label: ['jump to the start of the previous paragraph'],
        exampleCode: 'const a = 1;\nconst b = 2;\n\nconst c = 3;\nconst d = 4;\n\nconst e = 5;',
        keysToApply: ['}', '{'],
      }),
      UL(
        [
          'The cursor lands on the first non-blank character of the paragraph, not column 0.',
        ],
      ),
    ],
    adders: ['ParagraphJumpsAdder'],
    doc: 'spacing-scale',
  },
  'window-scrolls': {
    blocks: [
      H1('Window Scrolls'),
      P(
        'When you are reading code, you often want to scroll without losing your place. ',
        code('Ctrl+d'),
        ' scrolls half a page down',
        ' and ',
        code('Ctrl+u'),
        ' scrolls half a page up',
        ' — the cursor follows the text.',
      ),
      KE({
        char: 'Ctrl+d',
        label: ['scroll half a page down'],
        exampleCode: 'function a() { return 1; }\nfunction b() { return 2; }\nfunction c() { return 3; }\nfunction d() { return 4; }\nfunction e() { return 5; }\nfunction f() { return 6; }\nfunction g() { return 7; }\nfunction h() { return 8; }',
        keysToApply: ['<C-d>'],
      }),
      KE({
        char: 'Ctrl+u',
        label: ['scroll half a page up'],
        exampleCode: 'function a() { return 1; }\nfunction b() { return 2; }\nfunction c() { return 3; }\nfunction d() { return 4; }\nfunction e() { return 5; }\nfunction f() { return 6; }\nfunction g() { return 7; }\nfunction h() { return 8; }',
        keysToApply: ['<C-d>', '<C-u>'],
      }),
      UL(
        [
          'The exact landing line depends on your window height — use it to scan, then use ',
          code('j'),
          '/',
          code('k'),
          ' to settle in.',
        ],
      ),
    ],
    adders: ['WindowScrollsAdder'],
    doc: 'scroll-task-list',
  },

  // ── Search ─────────────────────────────────────────────────────────────────
  'search': {
    blocks: [
      H1('Search'),
      P(
        code('/'),
        ' opens a search prompt at the bottom of the screen. Type a pattern and press ',
        { inline: 'kbd', text: 'Enter' },
        ' to jump to the next match. ',
        code('?'),
        ' searches backward instead.',
      ),
      KE({
        char: '/',
        label: ['search forward for the next occurrence of a pattern'],
        exampleCode: 'const user = loadUser();\nconst name = user.name;\nshowName(name);',
        keysToApply: ['/', 'user', '<Enter>'],
      }),
      KE({
        char: '?',
        label: ['search backward for the previous occurrence of a pattern'],
        exampleCode: 'const user = loadUser();\nconst name = user.name;\nshowName(name);',
        keysToApply: ['2', 'j', '?', 'user', '<Enter>'],
      }),
      UL(
        ['Search is case-sensitive and wraps around the end of the file.', 'The current match is highlighted while you keep searching.'],
      ),
    ],
    adders: ['SearchAdder'],
    doc: 'user-search',
  },
  'repeat-search': {
    blocks: [
      H1('Repeat Search'),
      P(
        'After a search, ',
        code('n'),
        ' jumps to the next match and ',
        code('N'),
        ' jumps to the previous one. You can chain them forever without retyping the pattern.',
      ),
      KE({
        char: 'n',
        label: ['jump to the next match of the last search'],
        exampleCode: 'const user = loadUser();\nconst name = user.name;\nshowName(name);\nlogUser(user);',
        keysToApply: ['/', 'user', '<Enter>', 'n'],
      }),
      KE({
        char: 'N',
        label: ['jump to the previous match of the last search'],
        exampleCode: 'const user = loadUser();\nconst name = user.name;\nshowName(name);\nlogUser(user);',
        keysToApply: ['/', 'user', '<Enter>', 'n', 'n', 'N'],
      }),
      UL(
        [
          code('n'),
          '/',
          code('N'),
          ' only repeat the most recent search — run a new ',
          code('/'),
          ' to switch patterns.',
        ],
      ),
    ],
    adders: ['RepeatSearchAdder'],
    doc: 'result-search',
  },
  'quick-word-search': {
    blocks: [
      H1('Quick Word Search'),
      P(
        code('*'),
        ' searches forward for the word under the cursor and ',
        code('#'),
        ' searches backward. No typing required — it is the fastest way to hop between uses of a variable.',
      ),
      KE({
        char: '*',
        label: ['search forward for the word under the cursor'],
        exampleCode: 'const user = loadUser();\nconst name = user.name;\nshowName(name);',
        keysToApply: ['*', '*'],
      }),
      KE({
        char: '#',
        label: ['search backward for the word under the cursor'],
        exampleCode: 'const user = loadUser();\nconst name = user.name;\nshowName(name);',
        keysToApply: ['2', 'j', 'l', 'l', '#'],
      }),
      UL(
        ['The match includes the whole word, so partial names are not matched.'],
      ),
    ],
    adders: ['StarMotionAdder'],
    doc: 'config-search',
  },
  'search-review': {
    blocks: [
      H1('Search Review'),
      P(
        'A quick run-through of everything you learned in the search section. The targets below mix all of these motions:',
      ),
      UL(
        [code('/'), ' and ', code('?'), ' to start a search'],
        [code('n'), ' for the next match, ', code('N'), ' for the previous one'],
        [code('*'), ' / ', code('#'), ' for the word under the cursor'],
      ),
      P('Hit every target in as few keys as you can.'),
    ],
    adders: ['SearchAdder', 'RepeatSearchAdder', 'StarMotionAdder'],
    doc: 'playlist-search',
  },

  // ── Text Objects: intro + brackets ────────────────────────────────────────
  'intro-to-text-objects': {
    blocks: [
      H1('Intro to Text Objects'),
      P(
        'Text objects are named chunks of code: a word, the inside of brackets, the inside of a quoted string. The pattern is always the same — an operator, then ',
        strong('i'),
        ' (inside) or ',
        strong('a'),
        ' (around), then a letter naming the object.',
      ),
      KE({
        char: 'i',
        chars: ['d', 'i', 'w'],
        label: [
          'delete inside the word — the letters go, the surrounding spaces stay',
        ],
        exampleCode: 'const greeting = "hello";',
        keysToApply: ['d', 'i', 'w'],
      }),
      P(
        code('i'),
        ' keeps the delimiters. ',
        code('a'),
        ' eats them too — so ',
        code('di('),
        ' deletes what is between the parentheses while ',
        code('da('),
        ' deletes the parentheses as well.',
      ),
      P('The sections that follow drill each object type: brackets, quotes, words, and paragraphs.'),
    ],
    adders: ['DeleteInsideWordAdder'],
    doc: 'request-cache',
  },
  'delete-inside-brackets': {
    blocks: [
      H1('Delete Inside Brackets'),
      P(
        code('di('),
        ' deletes everything between the parentheses, keeping the parentheses themselves. The same works for ',
        code('di['),
        code('di{'),
        ' and ',
        code('di<'),
        ' — put the cursor anywhere on the matching pair.',
      ),
      KE({
        char: 'i',
        chars: ['d', 'i', '('],
        label: ['delete the contents of the parentheses'],
        exampleCode: 'const user = loadUser("admin", 30);',
        keysToApply: ['f', '(', 'd', 'i', '('],
      }),
      KE({
        char: 'i',
        chars: ['d', 'i', '['],
        label: ['delete the contents of the square brackets'],
        exampleCode: 'const items = [first, second, third];',
        keysToApply: ['f', '[', 'd', 'i', '['],
      }),
      UL(
        [
          'The cursor can sit on either the opening or the closing bracket — vim finds the pair automatically.',
        ],
      ),
    ],
    adders: ['DeleteInsideBracketsAdder'],
    doc: 'message-search',
  },
  'delete-around-brackets': {
    blocks: [
      H1('Delete Around Brackets'),
      P(
        code('da('),
        ' deletes the parentheses and everything inside them. Use ',
        code('da['),
        code('da{'),
        ' and ',
        code('da<'),
        ' for the other bracket pairs.',
      ),
      KE({
        char: 'i',
        chars: ['d', 'a', '('],
        label: ['delete the parentheses and their contents'],
        exampleCode: 'const user = loadUser("admin", 30);',
        keysToApply: ['f', '(', 'd', 'a', '('],
      }),
      KE({
        char: 'i',
        chars: ['d', 'a', '{'],
        label: ['delete the braces and their contents'],
        exampleCode: 'const options = { limit: 10, sort: "recent" };',
        keysToApply: ['f', '{', 'd', 'a', '{'],
      }),
      UL(
        [
          'Remember: ',
          code('i'),
          ' keeps the delimiters, ',
          code('a'),
          ' removes them.',
        ],
      ),
    ],
    adders: ['DeleteAroundBracketsAdder'],
    doc: 'route-search',
  },
  'change-inside-brackets': {
    blocks: [
      H1('Change Inside Brackets'),
      P(
        code('ci('),
        ' deletes the contents of the parentheses and drops you into insert mode, ready to type the new contents.',
      ),
      KE({
        char: 'i',
        chars: ['c', 'i', '('],
        label: [
          'clear the parentheses contents and enter insert mode — type the new value, then ',
          { inline: 'kbd', text: 'Esc' },
        ],
        exampleCode: 'const user = loadUser("admin", 30);',
        keysToApply: ['f', '(', 'c', 'i', '('],
      }),
      KE({
        char: 'i',
        chars: ['c', 'i', '{'],
        label: ['clear the braces contents and enter insert mode'],
        exampleCode: 'const options = { limit: 10, sort: "recent" };',
        keysToApply: ['f', '{', 'c', 'i', '{'],
      }),
      UL(
        ['The delimiters stay in place — only the inside is replaced.'],
      ),
    ],
    adders: ['ChangeInsideBracketsAdder'],
    doc: 'sensor-search',
  },
  'change-around-brackets': {
    blocks: [
      H1('Change Around Brackets'),
      P(
        code('ca('),
        ' deletes the parentheses and their contents, then enters insert mode. Type the entire replacement, brackets included if you want them.',
      ),
      KE({
        char: 'i',
        chars: ['c', 'a', '('],
        label: ['delete brackets and contents, then enter insert mode'],
        exampleCode: 'const user = loadUser("admin", 30);',
        keysToApply: ['f', '(', 'c', 'a', '('],
      }),
      UL(
        [
          'Useful when you need to retype an argument list from scratch.',
        ],
      ),
    ],
    adders: ['ChangeAroundBracketsAdder'],
    doc: 'cache-entry-search',
  },
  'brackets-review': {
    blocks: [
      H1('Brackets Review'),
      P('Everything from the bracket sections, mixed together:'),
      UL(
        [code('di('), ' / ', code('di['), ' / ', code('di{'), ' — delete inside'],
        [code('da('), ' / ', code('da['), ' / ', code('da{'), ' — delete around'],
        [code('ci('), ' / ', code('ci['), ' / ', code('ci{'), ' — change inside'],
        [code('ca('), ' / ', code('ca['), ' / ', code('ca{'), ' — change around'],
      ),
      P('Each target is a random bracket edit — read the target and apply it.'),
    ],
    adders: [
      'DeleteInsideBracketsAdder',
      'DeleteAroundBracketsAdder',
      'ChangeInsideBracketsAdder',
      'ChangeAroundBracketsAdder',
    ],
    doc: 'upload-search',
  },

  // ── Text Objects: quotes ──────────────────────────────────────────────────
  'delete-inside-quotes': {
    blocks: [
      H1('Delete Inside Quotes'),
      P(
        code('di"'),
        ' deletes the text between double quotes, keeping the quotes. ',
        code("di'"),
        ' and ',
        code('di`'),
        ' work for single and backtick quotes.',
      ),
      KE({
        char: 'i',
        chars: ['d', 'i', '"'],
        label: ['delete the contents of the double quotes'],
        exampleCode: 'const title = "Morning mix";',
        keysToApply: ['f', '"', 'd', 'i', '"'],
      }),
      KE({
        char: 'i',
        chars: ['d', 'i', "'"],
        label: ['delete the contents of the single quotes'],
        exampleCode: "const name = 'Layout spacing';",
        keysToApply: ["f", "'", "d", "i", "'"],
      }),
      UL(
        ['The quotes stay — only the string contents are removed.'],
      ),
    ],
    adders: ['DeleteInsideQuotesAdder'],
    doc: 'pet-names',
  },
  'delete-around-quotes': {
    blocks: [
      H1('Delete Around Quotes'),
      P(
        code('da"'),
        ' deletes the quotes and their contents. Use ',
        code("da'"),
        ' and ',
        code('da`'),
        ' for the other quote styles.',
      ),
      KE({
        char: 'i',
        chars: ['d', 'a', '"'],
        label: ['delete the double quotes and their contents'],
        exampleCode: 'const title = "Morning mix";',
        keysToApply: ['f', '"', 'd', 'a', '"'],
      }),
      UL(
        [
          'If the line becomes ',
          code('const title = ;'),
          ' you probably want to type a replacement string right away.',
        ],
      ),
    ],
    adders: ['DeleteAroundQuotesAdder'],
    doc: 'menu-labels',
  },
  'change-inside-quotes': {
    blocks: [
      H1('Change Inside Quotes'),
      P(
        code('ci"'),
        ' deletes the string contents and enters insert mode, so you can retype the value without touching the quotes.',
      ),
      KE({
        char: 'i',
        chars: ['c', 'i', '"'],
        label: [
          'clear the string and enter insert mode — type the new value, then ',
          { inline: 'kbd', text: 'Esc' },
        ],
        exampleCode: 'const title = "Morning mix";',
        keysToApply: ['f', '"', 'c', 'i', '"'],
      }),
      UL(
        ['The quotes stay in place; you only retype the value between them.'],
      ),
    ],
    adders: ['ChangeInsideQuotesAdder'],
    doc: 'request-methods',
  },
  'change-around-quotes': {
    blocks: [
      H1('Change Around Quotes'),
      P(
        code('ca"'),
        ' deletes the quotes and the string, then enters insert mode. Type the whole new expression, quotes included.',
      ),
      KE({
        char: 'i',
        chars: ['c', 'a', '"'],
        label: ['delete quotes and contents, then enter insert mode'],
        exampleCode: 'const title = "Morning mix";',
        keysToApply: ['f', '"', 'c', 'a', '"'],
      }),
      UL(
        ['Convenient when the quote style itself needs to change.'],
      ),
    ],
    adders: ['ChangeAroundQuotesAdder'],
    doc: 'tiny-labels',
  },
  'quotes-review': {
    blocks: [
      H1('Quotes Review'),
      P('All four quote operations, mixed together:'),
      UL(
        [code('di"'), ' / ', code("di'"), ' — delete inside'],
        [code('da"'), ' / ', code("da'"), ' — delete around'],
        [code('ci"'), ' / ', code("ci'"), ' — change inside'],
        [code('ca"'), ' / ', code("ca'"), ' — change around'],
      ),
      P('Backtick strings count too — watch the quote style on each target.'),
    ],
    adders: [
      'DeleteInsideQuotesAdder',
      'DeleteAroundQuotesAdder',
      'ChangeInsideQuotesAdder',
      'ChangeAroundQuotesAdder',
    ],
    doc: 'bit-pattern',
  },

  // ── Text Objects: words ───────────────────────────────────────────────────
  'delete-inside-word': {
    blocks: [
      H1('Delete Inside Word'),
      P(
        code('diw'),
        ' deletes the word under the cursor but keeps the surrounding whitespace. Compare it with ',
        code('dw'),
        ', which also eats the trailing space.',
      ),
      KE({
        char: 'i',
        chars: ['d', 'i', 'w'],
        label: ['delete the word, keep the spaces around it'],
        exampleCode: 'const greeting = "hello world";',
        keysToApply: ['d', 'i', 'w'],
      }),
      UL(
        [
          'On a space, ',
          code('diw'),
          ' selects the word to the right — handy for trimming.',
        ],
      ),
    ],
    adders: ['DeleteInsideWordAdder'],
    doc: 'order-search',
  },
  'delete-around-word': {
    blocks: [
      H1('Delete Around Word'),
      P(
        code('daw'),
        ' deletes the word plus the whitespace around it — the same span ',
        code('dw'),
        ' covers.',
      ),
      KE({
        char: 'i',
        chars: ['d', 'a', 'w'],
        label: ['delete the word and its surrounding whitespace'],
        exampleCode: 'const greeting = "hello world";',
        keysToApply: ['d', 'a', 'w'],
      }),
      UL(
        [
          code('daw'),
          ' is the word-object twin of ',
          code('dw'),
          '.',
        ],
      ),
    ],
    adders: ['DeleteAroundWordAdder'],
    doc: 'canvas-search',
  },
  'change-inside-word': {
    blocks: [
      H1('Change Inside Word'),
      P(
        code('ciw'),
        ' deletes the word under the cursor and enters insert mode — the surrounding spaces stay, so you can retype just the word.',
      ),
      KE({
        char: 'i',
        chars: ['c', 'i', 'w'],
        label: [
          'delete the word and enter insert mode — type the replacement, then ',
          { inline: 'kbd', text: 'Esc' },
        ],
        exampleCode: 'const greeting = "hello world";',
        keysToApply: ['c', 'i', 'w'],
      }),
      UL(
        [
          'The cursor lands on the first letter of the (now empty) word — perfect for retyping it.',
        ],
      ),
    ],
    adders: ['ChangeInsideWordAdder'],
    doc: 'work-queue',
  },
  'words-review': {
    blocks: [
      H1('Words Review'),
      P('All four word-object operations, mixed together:'),
      UL(
        [code('diw'), ' — delete inside'],
        [code('daw'), ' — delete around'],
        [code('ciw'), ' — change inside'],
        [code('caw'), ' — change around'],
      ),
      P('Read each target carefully — inside and around are not the same.'),
    ],
    adders: [
      'DeleteInsideWordAdder',
      'DeleteAroundWordAdder',
      'ChangeInsideWordAdder',
      'ChangeAroundWordAdder',
    ],
    doc: 'map-markers',
  },

  // ── Text Objects: paragraphs ──────────────────────────────────────────────
  'delete-inside-paragraph': {
    blocks: [
      H1('Delete Inside Paragraph'),
      P(
        code('dip'),
        ' deletes the paragraph under the cursor — the block of non-blank lines — while keeping the blank lines around it.',
      ),
      KE({
        char: 'i',
        chars: ['d', 'i', 'p'],
        label: ['delete the paragraph under the cursor, keep the blank lines'],
        exampleCode: 'const a = 1;\nconst b = 2;\n\nconst c = 3;\nconst d = 4;\n\nconst e = 5;',
        keysToApply: ['d', 'i', 'p'],
      }),
      UL(
        [
          'A paragraph is any run of non-blank lines separated by empty lines.',
        ],
      ),
    ],
    adders: ['DeleteInsideParagraphAdder'],
    doc: 'queue-paragraphs',
  },
  'delete-around-paragraph': {
    blocks: [
      H1('Delete Around Paragraph'),
      P(
        code('dap'),
        ' deletes the paragraph and the blank lines around it — a bigger bite than ',
        code('dip'),
        '.',
      ),
      KE({
        char: 'i',
        chars: ['d', 'a', 'p'],
        label: ['delete the paragraph plus its surrounding blank lines'],
        exampleCode: 'const a = 1;\nconst b = 2;\n\nconst c = 3;\nconst d = 4;\n\nconst e = 5;',
        keysToApply: ['j', 'd', 'a', 'p'],
      }),
      UL(
        [
          'Useful for removing a whole block of code and its spacing in one keystroke sequence.',
        ],
      ),
    ],
    adders: ['DeleteAroundParagraphAdder'],
    doc: 'cache-paragraphs',
  },
  'change-inside-paragraph': {
    blocks: [
      H1('Change Inside Paragraph'),
      P(
        code('cip'),
        ' deletes the paragraph under the cursor and enters insert mode. Type the replacement block — the surrounding blank lines stay.',
      ),
      KE({
        char: 'i',
        chars: ['c', 'i', 'p'],
        label: [
          'clear the paragraph and enter insert mode — type the new block, then ',
          { inline: 'kbd', text: 'Esc' },
        ],
        exampleCode: 'const a = 1;\nconst b = 2;\n\nconst c = 3;\nconst d = 4;\n\nconst e = 5;',
        keysToApply: ['c', 'i', 'p'],
      }),
      UL(
        [
          'Press ',
          { inline: 'kbd', text: 'Enter' },
          ' inside insert mode to split the block into multiple lines.',
        ],
      ),
    ],
    adders: ['ChangeInsideParagraphAdder'],
    doc: 'screen-paragraphs',
  },
  'paragraphs-review': {
    blocks: [
      H1('Paragraphs Review'),
      P('All three paragraph-object operations, mixed together:'),
      UL(
        [code('dip'), ' — delete inside'],
        [code('dap'), ' — delete around'],
        [code('cip'), ' — change inside'],
      ),
      P('Blank lines are what make paragraphs — keep an eye out for them.'),
    ],
    adders: [
      'DeleteInsideParagraphAdder',
      'DeleteAroundParagraphAdder',
      'ChangeInsideParagraphAdder',
    ],
    doc: 'theme-palette',
  },

  // ── Text Objects: mega review ─────────────────────────────────────────────
  'text-objects-mega-review': {
    blocks: [
      H1('Text Objects Mega Review'),
      P(
        'The final boss of the text-objects track. Every target is a random edit using one of the object families you have practiced:',
      ),
      UL(
        [code('di'), '/', code('da'), ' with ', code('('), ' ', code('['), ' ', code('{'), ' — brackets'],
        [code('di'), '/', code('da'), ' with ', code('"'), ' ', code("'"), ' — quotes'],
        [code('diw'), '/', code('daw'), ' — words'],
        [code('dip'), ' — paragraphs'],
      ),
      P('Identify the object, pick inside or around, and execute.'),
    ],
    adders: [
      'DeleteInsideBracketsAdder',
      'DeleteInsideQuotesAdder',
      'DeleteInsideWordAdder',
      'DeleteInsideParagraphAdder',
    ],
    doc: 'task-lifecycle',
  },

  // ── Visual Mode ───────────────────────────────────────────────────────────
  'intro-to-visual-mode': {
    blocks: [
      H1('Intro to Visual Mode'),
      P(
        code('v'),
        ' enters visual mode. Move the cursor with any motion to extend the selection; the highlighted text is what operators will act on.',
      ),
      KE({
        char: 'v',
        label: ['start a characterwise selection'],
        exampleCode: 'const greeting = "hello world";',
        keysToApply: ['v', 'w'],
      }),
      KE({
        char: 'v',
        chars: ['v', 'w', 'e'],
        label: ['extend the selection word by word'],
        exampleCode: 'const greeting = "hello world";',
        keysToApply: ['v', 'w', 'e'],
      }),
      UL(
        [
          'Press ',
          { inline: 'kbd', text: 'Esc' },
          ' to leave visual mode and cancel the selection.',
        ],
      ),
    ],
    adders: ['VisualSelectAdder'],
    doc: 'vector-imports',
  },
  'visual-mode-operators': {
    blocks: [
      H1('Visual Mode Operators'),
      P(
        'While a selection is active, operators act on the selected range: ',
        code('d'),
        ' deletes it, ',
        code('y'),
        ' yanks it, and ',
        code('c'),
        ' deletes it and enters insert mode.',
      ),
      KE({
        char: 'v',
        chars: ['v', 'w', 'd'],
        label: ['select a word and delete it'],
        exampleCode: 'const greeting = "hello world";',
        keysToApply: ['v', 'w', 'd'],
      }),
      KE({
        char: 'v',
        chars: ['v', 'w', 'y'],
        label: ['select a word and yank it (paste it later with p)'],
        exampleCode: 'const greeting = "hello world";',
        keysToApply: ['v', 'w', 'y'],
      }),
      UL(
        [
          'After a visual operator you are back in normal mode.',
        ],
      ),
    ],
    adders: ['VisualOperatorsAdder'],
    doc: 'frame-bounds',
  },
  'visual-mode-switch-end': {
    blocks: [
      H1('Switch Selection Ends'),
      P(
        'In visual mode, ',
        code('o'),
        ' (for "other") swaps which end of the selection is active. The cursor jumps to the other end so you can extend the selection in the opposite direction.',
      ),
      KE({
        char: 'o',
        label: ['move the cursor to the other end of the selection'],
        exampleCode: 'const greeting = "hello world";',
        keysToApply: ['v', 'w', 'o'],
      }),
      UL(
        [
          'Typical flow: ',
          code('v w o b'),
          ' — select forward, swap, then extend backward.',
        ],
      ),
    ],
    adders: ['VisualSwitchEndAdder'],
    doc: 'axis-imports',
  },
  'visual-line-mode': {
    blocks: [
      H1('Visual Line Mode'),
      P(
        code('V'),
        ' enters visual-line mode: whole lines are selected at once. The cursor stays on the anchor line while the entire line highlights.',
      ),
      KE({
        char: 'V',
        label: ['select the current line'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;',
        keysToApply: ['V'],
      }),
      KE({
        char: 'V',
        chars: ['V', 'j'],
        label: ['extend the selection to the next line'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;',
        keysToApply: ['V', 'j'],
      }),
      UL(
        [
          'In visual-line mode the selection always covers full lines, no matter where the cursor started.',
        ],
      ),
    ],
    adders: ['VisualLineSelectAdder'],
    doc: 'point-fields',
  },
  'visual-line-switch-end': {
    blocks: [
      H1('Switch Visual Line Ends'),
      P(
        code('o'),
        ' works in visual-line mode too: it swaps the active end of the selection so you can extend in the other direction.',
      ),
      KE({
        char: 'o',
        label: ['swap the ends of a linewise selection'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;',
        keysToApply: ['V', 'j', 'o'],
      }),
      UL(
        [
          'Flow: ',
          code('V j o k'),
          ' — extend down, swap, then extend up from the new anchor.',
        ],
      ),
    ],
    adders: ['VisualLineSwitchEndAdder'],
    doc: 'weather-report',
  },
  'visual-line-operators': {
    blocks: [
      H1('Visual Line Operators'),
      P(
        'Linewise selections pair perfectly with operators: ',
        code('V d'),
        ' deletes whole lines, and ',
        code('V y'),
        ' yanks them for pasting elsewhere.',
      ),
      KE({
        char: 'V',
        chars: ['V', 'd'],
        label: ['delete the selected lines'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;',
        keysToApply: ['V', 'd'],
      }),
      KE({
        char: 'V',
        chars: ['V', 'y'],
        label: ['yank the selected lines (paste with p)'],
        exampleCode: 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;',
        keysToApply: ['V', 'y'],
      }),
      UL(
        [
          'This is the workhorse for reordering blocks of code.',
        ],
      ),
    ],
    adders: ['VisualLineOperatorsAdder'],
    doc: 'image-preview',
  },
};

// ── Curriculum + merge ───────────────────────────────────────────────────────

const CURRICULUM = curriculumRaw as CurriculumSection[];

export const SECTIONS: CurriculumSection[] = CURRICULUM;

/** Slugs in curriculum order (52 lessons). */
export const LESSON_ORDER: string[] = CURRICULUM.flatMap((s) =>
  s.lessons.map((l) => l.slug),
);

/** Assemble an authored lesson's playground for a language preference. */
function authoredPlayground(slug: string, spec: AuthoredSpec, langs: string[]): GameConfig {
  return {
    id: `lesson-${slug}`,
    version: '0.0.1',
    goalsToComplete: spec.goals ?? 10,
    goalAdders: spec.adders,
    parTimePerKeystroke: 250,
    ...playgroundDocs(spec, langs),
  };
}

/**
 * Language-preference rebuild for an EXTRACTED lesson's playground. These
 * configs came verbatim from the original site and fall into three groups:
 * - Adder-generated challenges that build on the document (word motions) —
 *   swap the document to the selected stack and rotate the pool so targets
 *   never exhaust.
 * - Self-coded template challenges (Find/Till/Insert/substitute/x) — their
 *   adders setCode their own snippet text every goal, so the document text is
 *   irrelevant and their original config is kept exactly.
 * - Adder-less configs pin their goals to their exact text (hardCodedGoals,
 *   line_ends) and keep it too.
 */
function realPlaygroundFor(lesson: Lesson, langs: string[]): GameConfig | undefined {
  const base = lesson.playground;
  if (!base || langs.length === 0) return base;
  const adders = base.goalAdders;
  if (!adders?.length) return base;
  // Template adders render their own text (setCode every goal) — a swapped or
  // pooled document is invisible to them and a pool actively breaks Find/Till.
  const SELF_CODED = ['FindChar', 'TillChar', 'InsertGoal', 'ReplaceChar', 'Substitute', 'DeleteChar'];
  if (adders.some((a) => SELF_CODED.some((t) => a.includes(t)))) return base;
  const kind = specKind(adders);
  const pred = shapePredicateFor(adders);
  const doc = langDocFor(kind, langs, pred);
  if (!doc) return base;
  return {
    ...base,
    text: doc.text,
    documentPoolTexts: documentPool(kind, doc.id, 4, langs, pred).map((id) =>
      documentById(id).text,
    ),
  };
}

/**
 * Playground resolution for the settings language preference: authored
 * playgrounds rebuild for the selected stacks; extracted adder-based
 * playgrounds swap their document the same way; the four extracted configs
 * with hand-pinned goal sets, and small-scroll minigames, keep their original
 * text. No preference resolves to the lesson's own config.
 */
export function resolvedPlayground(slug: string, langs: string[]): GameConfig | undefined {
  const lesson = LESSONS[slug];
  if (!lesson) return undefined;
  if (langs.length === 0) return lesson.playground;
  const authored = AUTHORED_LESSONS[slug];
  if (authored) return authoredPlayground(slug, authored, langs);
  return realPlaygroundFor(lesson, langs);
}

const LESSONS: Record<string, Lesson> = {};

for (const section of CURRICULUM) {
  for (const meta of section.lessons) {
    const real = REAL_LESSONS[meta.slug];
    const authored = AUTHORED_LESSONS[meta.slug];
    if (real) {
      LESSONS[meta.slug] = {
        slug: meta.slug,
        label: meta.label,
        title: real.title,
        keys: meta.keys,
        section: section.name,
        blocks: real.blocks,
        playground: real.playground?.challenge,
        miniGame: real.playground?.miniGame,
      };
    } else if (authored) {
      LESSONS[meta.slug] = {
        slug: meta.slug,
        label: meta.label,
        title: meta.label,
        keys: meta.keys,
        section: section.name,
        blocks: authored.blocks,
        playground: authoredPlayground(meta.slug, authored, []),
      };
    } else {
      throw new Error(`Missing content for lesson: ${meta.slug}`);
    }
  }
}

export const LESSON_LIST: Lesson[] = LESSON_ORDER.map((slug) => LESSONS[slug]);

export function lessonBySlug(slug: string): Lesson | undefined {
  return LESSONS[slug];
}

/** 0-based position of a lesson in the curriculum. */
export function lessonIndex(slug: string): number {
  return LESSON_ORDER.indexOf(slug);
}

export function nextLesson(slug: string): Lesson | undefined {
  const i = lessonIndex(slug);
  return i >= 0 && i + 1 < LESSON_ORDER.length ? LESSONS[LESSON_ORDER[i + 1]] : undefined;
}

export function prevLesson(slug: string): Lesson | undefined {
  const i = lessonIndex(slug);
  return i > 0 ? LESSONS[LESSON_ORDER[i - 1]] : undefined;
}

// commit-53: feat(data): lesson resolvers and mini-game configs

// commit-53: feat(data): lesson resolvers and mini-game configs

// commit-53: feat(data): lesson resolvers and mini-game configs

// c52: feat(data): lesson resolvers and mini-game configs
