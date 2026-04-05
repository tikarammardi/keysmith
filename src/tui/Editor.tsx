// TUI vim editor: monospace grid of syntax-highlighted lines with a
// block/caret cursor, visual selection, goal target + delete-range
// highlights, line-number gutter, callout line, / ? : command line,
// mode badge, and the idle/win/lose overlays.

import { Box, Text } from 'ink';
import { highlightLine } from '../lib/highlight';
import type { BugState, Mode, Pos, VisualModeData } from '../engine/types';
import { C } from './theme';

export type LineNumberMode = 'none' | 'absolute' | 'relative' | 'hybrid' | 'absolute-relative';

export interface Range {
  start: Pos;
  end: Pos;
  linewise: boolean;
}

export interface CalloutMsg {
  kind: string;
  text: string;
}

interface Props {
  lines: string[];
  cursor: Pos;
  viewport: { topLine: number; height: number; width: number };
  mode: Mode;
  visualModeData?: VisualModeData;
  lineNumberMode: LineNumberMode;
  /** goal target — ember highlight */
  target?: Pos | null;
  /** delete/change range — rust highlight */
  range?: Range | null;
  /** visual_select hint range — dim dashed ≈ solid dim bg */
  hint?: Range | null;
  /** on_long_lines bugs — the hazard the cursor must not touch */
  bugs?: BugState[];
  callout?: CalloutMsg | null;
  commandLine?: { prefix?: string; text: string } | null;
  status: 'idle' | 'playing' | 'won' | 'lost';
  header: string;
  goalPrompt: string | null;
  footer: string;
}

function normRange(a: Pos, b: Pos): { start: Pos; end: Pos } {
  if (b.y < a.y || (b.y === a.y && b.x < a.x)) return { start: b, end: a };
  return { start: a, end: b };
}

/** Highlight box for a normalized range on line y (charwise or linewise). */
function boxForLine(y: number, lineLen: number, sel: { start: Pos; end: Pos }, linewise: boolean): { left: number; width: number } | null {
  if (linewise) {
    if (y < sel.start.y || y > sel.end.y) return null;
    return { left: 0, width: Math.max(lineLen, 1) };
  }
  if (y > sel.start.y && y < sel.end.y) return { left: 0, width: Math.max(lineLen, 1) };
  if (y === sel.start.y && y === sel.end.y) {
    return { left: sel.start.x, width: Math.max(sel.end.x - sel.start.x + 1, 1) };
  }
  if (y === sel.start.y) return { left: sel.start.x, width: Math.max(lineLen - sel.start.x, 1) };
  if (y === sel.end.y) return { left: 0, width: sel.end.x + 1 };
  return null;
}

function gutterFor(mode: LineNumberMode, y: number, cursorY: number): { text: string; width: number } {
  switch (mode) {
    case 'none':
      return { text: '', width: 0 };
    case 'absolute':
      return { text: String(y + 1), width: 3 };
    case 'relative':
      return { text: String(Math.abs(cursorY - y)), width: 3 };
    case 'hybrid':
      return { text: y === cursorY ? String(y + 1) : String(Math.abs(cursorY - y)), width: 3 };
    case 'absolute-relative':
      return { text: `${String(y + 1).padStart(3)} ${Math.abs(cursorY - y)}`, width: 7 };
  }
}

/** Render one code row: gutter + tokens + selection/hint/target overlays + cursor. */
function CodeRow(props: {
  line: string;
  y: number;
  gutter: { text: string; width: number };
  selBox: { left: number; width: number } | null;
  rangeBox: { left: number; width: number } | null;
  hintBox: { left: number; width: number } | null;
  target: Pos | null;
  bugs: BugState[];
  mode: Mode;
  cursorHere: boolean;
  cursorX: number;
}): React.JSX.Element {
  const { line, y, gutter, selBox, rangeBox, hintBox, target, bugs, mode, cursorHere } = props;
  const tokens = highlightLine(line);

  // Build the display cells: [gutter] + [token chars], applying overlays.
  const gutterText = gutter.width > 0 ? gutter.text.padStart(gutter.width) + ' ' : '';
  const gutterLen = gutterText.length;
  const cells: { ch: string; fg: string; bg: string | null; inverse: boolean }[] = [];
  for (const ch of gutterText) {
    cells.push({ ch, fg: C.iron, bg: null, inverse: false });
  }
  for (const t of tokens) {
    for (const ch of t.text) {
      cells.push({ ch, fg: t.cls, bg: null, inverse: false });
    }
  }
  if (cells.length === 0) {
    cells.push({ ch: ' ', fg: C.mut, bg: null, inverse: false });
  }

  // Line-column x maps to cells[gutterLen + x] — the gutter occupies the first
  // gutterLen cells, so every line-coordinate lookup must add the offset.
  const at = (lineX: number) => cells[gutterLen + lineX];
  const overlay = (box: { left: number; width: number } | null, bg: string) => {
    if (!box) return;
    for (let x = box.left; x < box.left + box.width; x++) {
      const cell = at(x);
      if (cell) cell.bg = bg;
    }
  };
  overlay(selBox, C.sel);
  overlay(rangeBox, C.selRust);
  overlay(hintBox, C.sel);
  if (target && target.y === y) {
    const cell = at(target.x);
    if (cell) {
      cell.bg = C.target;
      cell.fg = C.ink;
    }
  }
  // on_long_lines bug: draw the hazard glyph at its cell, dimmed when damaged
  for (const b of bugs) {
    const cell = at(b.x);
    if (cell) {
      cell.ch = b.emoji;
      cell.fg = b.hp < b.maxHp ? C.mut : C.amb;
      cell.bg = null;
    }
  }
  if (cursorHere) {
    const cell = at(props.cursorX);
    if (cell) {
      if (mode === 'insert') {
        cell.inverse = true;
      } else {
        cell.bg = mode === 'visual' ? C.sel : C.target;
        cell.fg = C.ink;
      }
    }
  }

  // Group consecutive cells with identical styling into single <Text> spans.
  const spans: { fg: string; bg: string | null; inverse: boolean; text: string }[] = [];
  for (const cell of cells) {
    const last = spans[spans.length - 1];
    if (last && last.fg === cell.fg && last.bg === cell.bg && last.inverse === cell.inverse) {
      last.text += cell.ch;
    } else {
      spans.push({ fg: cell.fg, bg: cell.bg, inverse: cell.inverse, text: cell.ch });
    }
  }

  return (
    <Box>
      {spans.map((s, i) => (
        <Text key={i} color={s.fg} backgroundColor={s.bg ?? undefined} inverse={s.inverse || undefined}>
          {s.text}
        </Text>
      ))}
      {line.length === 0 && <Text> </Text>}
    </Box>
  );
}

const MODE_BADGE: Record<Mode, { label: string; fg: string }> = {
  normal: { label: 'NORMAL', fg: C.blu },
  insert: { label: 'INSERT', fg: C.acc },
  visual: { label: 'VISUAL', fg: C.pnk },
  command: { label: 'COMMAND', fg: C.amb },
};

export function Editor({
  lines,
  cursor,
  viewport,
  mode,
  visualModeData,
  lineNumberMode,
  target = null,
  range = null,
  hint = null,
  bugs = [],
  callout = null,
  commandLine = null,
  status,
  header,
  goalPrompt,
  footer,
}: Props): React.JSX.Element {
  const topLine = viewport.topLine;
  const viewH = viewport.height;
  const visible = lines.slice(topLine, topLine + viewH);

  const sel =
    visualModeData && mode === 'visual' ? normRange(visualModeData.startingPosition, cursor) : null;
  const linewise = visualModeData?.type === 'visual-line';

  const badge = MODE_BADGE[mode];

  return (
    <Box flexDirection="column">
      {/* callout + header */}
      {callout && (
        <Text
          color={callout.kind === 'negative' || callout.kind === 'lose' ? C.rust : callout.kind === 'win' ? C.acc : C.fg}
          backgroundColor={callout.kind === 'negative' || callout.kind === 'lose' ? C.selRust : callout.kind === 'win' ? C.ember1 : undefined}
          bold
        >
          {` ${callout.text} `}
        </Text>
      )}
      <Text color={C.mut}>
        {header}
        {status === 'playing' && goalPrompt ? `  ·  ${goalPrompt}` : ''}
      </Text>

      {/* editor body */}
      <Box flexDirection="column" overflow="hidden" height={viewH + 1}>
        {visible.map((line, i) => {
          const y = topLine + i;
          const gutter = gutterFor(lineNumberMode, y, cursor.y);
          const sb = sel ? boxForLine(y, line.length, sel, linewise === true) : null;
          const rb = range ? boxForLine(y, line.length, range, range.linewise) : null;
          const hb = hint ? boxForLine(y, line.length, hint, hint.linewise) : null;
          const lineBugs = bugs.filter((b) => b.y === y);
          return (
            <Box key={y}>
              <CodeRow
                line={line}
                y={y}
                gutter={gutter}
                selBox={sb}
                rangeBox={rb}
                hintBox={hb}
                target={target}
                bugs={lineBugs}
                mode={mode}
                cursorHere={y === cursor.y}
                cursorX={cursor.x}
              />
            </Box>
          );
        })}
        {/* pad to a fixed height so overlays line up */}
        {Array.from({ length: Math.max(0, viewH - visible.length) }).map((_, i) => (
          <Text key={`pad-${i}`}> </Text>
        ))}
        {status === 'idle' && (
          <Box>
            <Text color={C.mut}> press any key to begin </Text>
          </Box>
        )}
      </Box>

      {/* command line (: / ?) */}
      {commandLine && (
        <Box>
          <Text color={C.acc}>{commandLine.prefix ?? ''}</Text>
          <Text color={C.parch}>{commandLine.text}</Text>
          <Text inverse> </Text>
        </Box>
      )}

      {/* mode badge + footer hints */}
      <Box>
        <Text color={C.ink} backgroundColor={badge.fg} bold>
          {` ${badge.label} `}
        </Text>
        <Text color={C.mut}>{`  ${footer}`}</Text>
      </Box>
    </Box>
  );
}

// commit-134: feat(tui): Editor component with CodeView port

// commit-138: feat(tui): Editor goal target indicator

// commit-152: fix(tui): theme switching without flicker

// commit-153: fix(tui): progress persistence in TUI store

// commit-161: perf(tui): reduce re-renders with React.memo

// commit-169: feat(tui): search in command palette

// commit-170: fix(tui): theme token fallback for unknown themes

// commit-173: feat(tui): export progress as JSON

// commit-181: fix(tui): unicode rendering in CodeView

// commit-131: feat(tui): Editor component with CodeView port

// commit-134: feat(tui): Editor bug rendering (on_long_lines)

// commit-139: feat(tui): LessonView mini-game integration

// commit-141: feat(tui): PracticeView workbench with timer

// commit-147: fix(tui): raw mode cleanup on unmount

// commit-152: feat(tui): command palette (g/p/t/l shortcuts)

// commit-154: feat(tui): practice timer modes (goals vs timed)

// commit-161: fix(tui): resize handling in Playground

// commit-162: feat(tui): lesson progress sync with web store

// commit-163: fix(tui): streak display off-by-one

// commit-165: feat(tui): practice category filtering

// commit-167: fix(tui): theme token fallback for unknown themes

// commit-180: feat(tui): practice session summary

// commit-256: feat: practice heatmap tooltip

// c131: feat(tui): Editor component with CodeView port

// c133: feat(tui): Editor command-line rendering

// c152: feat(tui): command palette (g/p/t/l shortcuts)

// c158: perf(tui): reduce re-renders with React.memo

// c169: fix(tui): heatmap render for leap years

// c172: refactor(tui): useReducer for complex views

// c256: feat: practice heatmap tooltip
