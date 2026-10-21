// Static monospace-grid code renderer: line numbers, syntax highlighting,
// cursor (normal box / insert caret / visual selection), callout bubble,
// and the / ? : command line. Renders the viewport window of the state.

import { highlightLine } from '../lib/highlight';
import type { BugState, Mode, Pos, Viewport, VisualModeData } from '../engine/types';

export type DisplayLineNumberMode =
  | 'none'
  | 'absolute'
  | 'relative'
  | 'hybrid'
  | 'absolute-relative';

interface SelectionBox {
  left: number; // ch
  width: number; // ch
}

interface Props {
  lines: string[];
  cursor: Pos;
  viewport?: Viewport;
  mode?: Mode;
  visualModeData?: VisualModeData;
  lineNumberMode?: DisplayLineNumberMode;
  callout?: { text: string; kind: string } | null;
  /** optional emerald target-range hint (visual_select goals) */
  selectionHint?: { start: Pos; end: Pos; linewise: boolean } | null;
  /** emerald dashed range for delete goals (positionRange / whole deleted line) */
  goalRange?: { start: Pos; end: Pos; linewise: boolean } | null;
  /** emerald outline marking the cursor_position goal target (like the original) */
  target?: Pos | null;
  /** active / ? : command line */
  commandLine?: { prefix?: string; text: string } | null;
  /** on_long_lines bugs — the hazard the cursor must not touch */
  bugs?: BugState[];
  dim?: boolean;
  className?: string;
}

const LINE_H = '1.5rem'; // 24px lines

function normRange(a: Pos, b: Pos): { start: Pos; end: Pos } {
  if (b.y < a.y || (b.y === a.y && b.x < a.x)) return { start: b, end: a };
  return { start: a, end: b };
}

/** Per-line highlight box for a normalized range (charwise or linewise). */
function boxForLine(
  y: number,
  lineLen: number,
  sel: { start: Pos; end: Pos },
  linewise: boolean,
): SelectionBox | null {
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

export function CodeView({
  lines,
  cursor,
  viewport,
  mode = 'normal',
  visualModeData,
  lineNumberMode = 'absolute',
  callout,
  selectionHint,
  goalRange,
  target,
  commandLine,
  bugs = [],
  dim = false,
  className = '',
}: Props): React.JSX.Element {
  const topLine = viewport?.topLine ?? 0;
  const totalLines = lines.length;
  const hasOverflow = totalLines > (viewport?.height ?? 15);
  const visible = lines.slice(topLine, topLine + (viewport?.height ?? 15));
  const showBottomFade = hasOverflow && topLine + (viewport?.height ?? 15) < totalLines;
  const showTopFade = hasOverflow && topLine > 0;

  const sel =
    visualModeData && mode === 'visual'
      ? normRange(visualModeData.startingPosition, cursor)
      : null;
  const linewise = visualModeData?.type === 'visual-line';

  const gutterW =
    lineNumberMode === 'absolute-relative' ? '5.5ch' : lineNumberMode === 'none' ? '0ch' : '3ch';

  const lineNo = (y: number): string => {
    switch (lineNumberMode) {
      case 'none':
        return '';
      case 'absolute':
        return String(y + 1);
      case 'relative':
        return String(Math.abs(cursor.y - y));
      case 'hybrid':
        return y === cursor.y ? String(y + 1) : String(Math.abs(cursor.y - y));
      case 'absolute-relative':
        return `${String(y + 1).padStart(3)} ${Math.abs(cursor.y - y)}`;
    }
  };

  return (
    <div className={`relative font-mono text-[13px] ${dim ? 'opacity-45' : ''} ${className}`}>
      {callout && (
        <div className="vh-pop pointer-events-none absolute left-1/2 top-2 z-20 -translate-x-1/2">
          <div
            className={`whitespace-nowrap rounded-lg border px-4 py-2 font-sans text-sm font-semibold shadow-xl ${
              callout.kind === 'negative' || callout.kind === 'lose'
                ? 'border-rust/50 bg-[#2a1512]/95 text-rust'
                : callout.kind === 'win'
                  ? 'border-acc/50 bg-[#2a1d0d]/95 text-acc'
                  : 'border-edge bg-panel/95 text-fg'
            }`}
          >
            {callout.text}
          </div>
        </div>
      )}

      {/* Top fade indicator when scrolled down */}
      {showTopFade && (
        <div
          className="pointer-events-none absolute left-0 right-0 top-0 z-10 h-4"
          style={{
            background: 'linear-gradient(to bottom, var(--color-bg-editor), transparent)',
          }}
          aria-hidden="true"
        />
      )}

      <div
        className="relative flex-1 overflow-y-auto"
        style={{
          maxHeight: `${(viewport?.height ?? 15) * 24}px`, // LINE_H = 1.5rem = 24px
        }}
        role="region"
        aria-label="Code editor"
        tabIndex={-1}
      >
        {visible.map((line, i) => {
        const y = topLine + i;
        const selBox = sel ? boxForLine(y, line.length, sel, linewise === true) : null;
        const hintBox = selectionHint
          ? boxForLine(y, line.length, selectionHint, selectionHint.linewise)
          : null;
        const rangeBox = goalRange ? boxForLine(y, line.length, goalRange, goalRange.linewise) : null;

        return (
          <div key={y} className="relative flex w-full" style={{ height: LINE_H, lineHeight: LINE_H }}>
            {lineNumberMode !== 'none' && (
              <div
                className="shrink-0 select-none pr-3 text-right text-iron"
                style={{ width: gutterW, minWidth: gutterW }}
              >
                {lineNo(y)}
              </div>
            )}
            <div className="relative min-w-0 flex-1 whitespace-pre">
              {selBox && (
                <div
                  className="absolute inset-y-0 bg-blu/25"
                  style={{ left: `${selBox.left}ch`, width: `${selBox.width}ch` }}
                />
              )}
              {hintBox && (
                <div
                  className="pointer-events-none absolute inset-y-0 border-y border-dashed border-acc/60"
                  style={{ left: `${hintBox.left}ch`, width: `${hintBox.width}ch` }}
                />
              )}
              {rangeBox && (
                <div
                  className="pointer-events-none absolute inset-y-0 border-y border-dashed border-acc/60 bg-acc/15"
                  style={{ left: `${rangeBox.left}ch`, width: `${rangeBox.width}ch` }}
                />
              )}
              {line.length === 0 ? (
                <span className="select-none">{'\u00a0'}</span>
              ) : (
                highlightLine(line).map((t, ti) => (
                  <span key={ti} className={t.cls}>
                    {t.text}
                  </span>
                ))
              )}

              {/* on_long_lines bug: the hazard the cursor must not touch */}
              {bugs
                .filter((b) => b.y === y)
                .map((b) => (
                  <span
                    key={b.id}
                    className="pointer-events-none absolute inset-y-[2px] z-[1] flex items-center justify-center select-none"
                    style={{ left: `${b.x}ch`, width: `${b.width}ch`, opacity: b.hp < b.maxHp ? 0.4 : 1 }}
                  >
                    {b.emoji}
                  </span>
                ))}

              {/* goal target: emerald outline around the target char — the char shows through */}
              {target && target.y === y && (
                <span
                  className="vh-target-in pointer-events-none absolute inset-y-[2px] z-[1] rounded-[2px] border-2 border-emerald-400"
                  style={{ left: `${target.x - 0.15}ch`, width: '1.3ch' }}
                />
              )}

              {/* cursor — solid light block with the char inside (like the original) */}
              {y === cursor.y &&
                (mode === 'insert' ? (
                  <span
                    className="vh-caret absolute inset-y-0 z-[2] w-[2px] bg-acc"
                    style={{ left: `${cursor.x}ch` }}
                  />
                ) : mode === 'visual' ? (
                  <span
                    className="absolute inset-y-[2px] z-[2] rounded-[4px] border-2 border-blu/70 bg-blu/15"
                    style={{ left: `${cursor.x - 0.15}ch`, width: '1.3ch' }}
                  />
                ) : (
                  <span
                    className="absolute inset-y-[2px] z-[2] rounded-[3px] bg-parch text-[#111]"
                    style={{ left: `${cursor.x}ch`, width: '1ch', lineHeight: LINE_H }}
                  >
                    {cursor.x < line.length ? line[cursor.x] : ' '}
                  </span>
                ))}
            </div>
          </div>
        );
      })}

      {/* Bottom fade indicator when there's more content below */}
      {showBottomFade && (
        <div
          className="pointer-events-none absolute left-0 right-0 bottom-0 z-10 h-4"
          style={{
            background: 'linear-gradient(to top, var(--color-bg-editor), transparent)',
          }}
          aria-hidden="true"
        />
      )}
    </div>

      {commandLine && (
        <div
          className="mt-2 flex border-t border-edge pt-2 text-parch"
          style={{ height: LINE_H, lineHeight: LINE_H }}
        >
          <span className="pr-1 text-acc">{commandLine.prefix ?? ''}</span>
          <span>{commandLine.text}</span>
          <span className="vh-caret ml-px inline-block h-[1.1rem] w-[7px] bg-acc" />
        </div>
      )}
    </div>
  );
}

// commit-76: feat(web): CodeView component

// commit-94: refactor(web): playground panel resize handling

// commit-101: feat(a11y): focus trap in modals and dialogs

// commit-108: fix: text object range off-by-one errors

// commit-115: fix(engine): visual mode 'o' swap ends

// commit-122: feat(web): Tab+Enter restart on win overlay

// commit-129: fix(web): line number mode toggle (abs/rel/hybrid)

// commit-73: feat(web): CodeView component

// commit-91: refactor(web): playground panel resize handling

// commit-98: feat(a11y): focus trap in modals and dialogs

// commit-105: fix: text object range off-by-one errors

// commit-112: fix(engine): visual mode 'o' swap ends

// commit-119: feat(web): Tab+Enter restart on win overlay

// commit-126: fix(web): line number mode toggle (abs/rel/hybrid)

// commit-208: fix(engine): 'gE' motion end-of-word

// commit-216: feat: arrow keys opt-in (settings)

// commit-224: feat: window scroll (C-d/C-u) with count

// commit-232: fix: theme radio selection persistence

// commit-240: fix: regenerateGoal pure seed function

// commit-255: fix: language badge sync across views

// commit-262: fix: applyGoalStart clears commandPrefix

// c72: feat(web): CodeView component

// c91: refactor(web): playground panel resize handling

// c98: feat(a11y): focus trap in modals and dialogs

// c105: fix: text object range off-by-one errors

// c112: fix(engine): visual mode 'o' swap ends

// c119: feat(web): Tab+Enter restart on win overlay

// c126: fix(web): line number mode toggle (abs/rel/hybrid)

// c208: fix(engine): 'gE' motion end-of-word

// c216: feat: arrow keys opt-in (settings)

// c224: feat: window scroll (C-d/C-u) with count

// c232: fix: theme radio selection persistence

// c240: fix: regenerateGoal pure seed function

// c255: fix: language badge sync across views

// c262: fix: applyGoalStart clears commandPrefix
