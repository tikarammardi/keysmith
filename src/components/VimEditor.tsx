// The interactive practice editor: captures keystrokes into a GameSession
// and renders the editor, mode badge, callouts, must-undo prompt, and the
// win/lose overlay. Tab + Enter restarts with a fresh seed.

import { useEffect, useReducer, useRef, useState } from 'react';
import {
  GameSession,
  type Callout,
  type CompletedGoalRecord,
  type SessionStatus,
} from '../game/session';
import { parseVimrc } from '../engine/reducer';
import type { GameConfig, Goal, GoalType, Pos } from '../engine/types';
import type { Settings } from '../store/progress';
import { CodeView, type DisplayLineNumberMode } from './CodeView';

interface Props {
  config: GameConfig;
  settings: Settings;
  /** timed practice: run ends when the clock hits zero */
  durationSeconds?: number;
  onGoalComplete?: (rec: CompletedGoalRecord) => void;
  onFinished?: (status: SessionStatus) => void;
  /** fires whenever a fresh session is created (mount or restart) */
  onRunStart?: () => void;
  /** rendered above the editor (goal progress + clock) */
  showHeader?: boolean;
  className?: string;
}

const MODE_BADGE: Record<string, { label: string; cls: string }> = {
  normal: { label: 'NORMAL', cls: 'border-blu/50 bg-blu/10 text-blu' },
  insert: { label: 'INSERT', cls: 'border-acc/50 bg-acc/10 text-acc' },
  visual: { label: 'VISUAL', cls: 'border-pnk/50 bg-pnk/10 text-pnk' },
  command: { label: 'COMMAND', cls: 'border-amb/50 bg-amb/10 text-amb' },
};

/**
 * Plain-language objective per goal type. The editor highlights what each goal
 * anchors on (outline / dashed range), and this strip says what to do about it;
 * payload-bearing types append the exact text the goal expects.
 */
const GOAL_TASKS: Record<GoalType, string> = {
  cursor_position: 'move the cursor onto the outlined spot',
  insert_text: 'enter insert mode and type',
  delete_within_line: 'delete the highlighted text',
  delete_position_range: 'delete the highlighted range',
  delete_line: 'delete the highlighted line',
  open_line: 'open a new line that reads',
  visual_select: 'select exactly the highlighted region',
  copy_paste_line: 'copy the line and paste it at the outlined spot',
  diff_chars: 'edit the line so it reads',
};

/** The one-line task rendered above the editor, with the goal's exact payload. */
function goalTaskOf(goal: Goal): string {
  let obj: string;
  switch (goal.type) {
    case 'insert_text':
      obj = goal.textToInsert ?? '';
      break;
    case 'open_line':
      obj = goal.addedLine ?? '';
      break;
    case 'diff_chars': {
      const before = (goal.textBeforeUpdate ?? '').split('\n');
      const after = (goal.textAfterUpdate ?? '').split('\n');
      const i = before.findIndex((l, j) => l !== after[j]);
      obj = (after[i] ?? '').trim();
      break;
    }
    default:
      return GOAL_TASKS[goal.type];
  }
  obj = obj.replace(/\n/g, '⏎');
  if (!obj) return GOAL_TASKS[goal.type];
  const shown = obj.length > 44 ? `${obj.slice(0, 43)}…` : obj;
  return `${GOAL_TASKS[goal.type]} "${shown}"`;
}

/** Where the goal anchors in the text: dashed range for delete / line goals. */
function goalRangeOf(goal: Goal): { start: Pos; end: Pos; linewise: boolean } | null {
  if (goal.type === 'delete_within_line' || goal.type === 'delete_position_range') {
    const r = goal.positionRange;
    if (r) return { start: r.start, end: r.end, linewise: false };
  }
  if (goal.type === 'delete_line' && goal.lineY !== undefined) {
    return { start: { x: 0, y: goal.lineY }, end: { x: 0, y: goal.lineY }, linewise: true };
  }
  return null;
}

function keyFromEvent(e: React.KeyboardEvent): string | null {
  // Ctrl+letter → the engine's <C-x> keys (e.key alone would read Ctrl+U as
  // plain 'u' = undo, making the Window Scrolls lesson unplayable). Ctrl+J/K
  // are the lesson next/previous shortcuts (owned by the page) and Ctrl+C is
  // browser copy — all three stay out of the engine.
  if (e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
    const ch = e.key.toLowerCase();
    if (ch !== 'j' && ch !== 'k' && ch !== 'c') return `<C-${ch}>`;
    return null;
  }
  switch (e.key) {
    case 'Escape':
      return '<Esc>';
    case 'Enter':
      return '<Enter>';
    case 'Backspace':
      return '<BS>';
    case 'ArrowUp':
    case 'ArrowDown':
    case 'ArrowLeft':
    case 'ArrowRight':
      return e.key;
    default:
      return e.key.length === 1 ? e.key : null;
  }
}

function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function VimEditor({
  config,
  settings,
  durationSeconds,
  onGoalComplete,
  onFinished,
  onRunStart,
  showHeader = true,
  className = '',
}: Props): React.JSX.Element {
  const [seed, setSeed] = useState(1);
  const [version, force] = useReducer((c: number) => c + 1, 0);
  const [tabArmed, setTabArmed] = useState(false);
  const [callout, setCallout] = useState<Callout | null>(null);

  const sessionRef = useRef<GameSession | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastCalloutId = useRef(-1);
  const finishedRef = useRef(false);
  const onGoalCompleteRef = useRef(onGoalComplete);
  const onFinishedRef = useRef(onFinished);
  const onRunStartRef = useRef(onRunStart);
  onGoalCompleteRef.current = onGoalComplete;
  onFinishedRef.current = onFinished;
  onRunStartRef.current = onRunStart;

  const { arrowKeysEnabled, popupsEnabled, keymapText } = settings;

  // (Re)create the session when the config, seed, or engine-relevant
  // settings change.
  useEffect(() => {
    const s = new GameSession(config, {
      seed,
      keymap: parseVimrc(keymapText),
      arrowKeysEnabled,
      disableCallouts: !popupsEnabled,
      viewportHeight: config.viewportHeight,
    });
    s.onGoalComplete = (rec) => onGoalCompleteRef.current?.(rec);
    s.onStateChange = () => force();
    sessionRef.current = s;
    lastCalloutId.current = -1;
    finishedRef.current = false;
    setTabArmed(false);
    setCallout(null);
    onRunStartRef.current?.();
    force();
    return () => {
      s.onGoalComplete = undefined;
      s.onStateChange = undefined;
    };
  }, [config, seed, arrowKeysEnabled, popupsEnabled, keymapText]);

  // Clock tick (elapsed time display + timed-mode expiry).
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = sessionRef.current;
      if (!s) return;
      if (durationSeconds && s.status === 'playing') {
        const elapsed = Date.now() - s.startTime;
        if (elapsed >= durationSeconds * 1000) s.endTimed();
      }
      if (s.status === 'playing') force();
    }, 500);
    return () => window.clearInterval(id);
  }, [durationSeconds]);

  // Detect new callouts + finished transitions (runs after each notify).
  useEffect(() => {
    const s = sessionRef.current;
    if (!s) return;
    const last = s.callouts[s.callouts.length - 1];
    if (last && last.id !== lastCalloutId.current) {
      lastCalloutId.current = last.id;
      if (last.kind !== 'win' && last.kind !== 'lose') {
        setCallout(last);
        window.setTimeout(() => setCallout(null), 1500);
      }
    }
    if ((s.status === 'won' || s.status === 'lost') && !finishedRef.current) {
      finishedRef.current = true;
      onFinishedRef.current?.(s.status);
    }
  }, [version]);

  const restart = (): void => setSeed((v) => v + 1);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const s = sessionRef.current;
    if (!s) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (s.status !== 'playing') setTabArmed(true);
      return;
    }
    if (tabArmed && e.key === 'Enter') {
      e.preventDefault();
      setTabArmed(false);
      restart();
      return;
    }
    setTabArmed(false);
    const key = keyFromEvent(e);
    if (key === null) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    if (s.status === 'idle') s.start();
    s.keyDown(key);
  };

  const s = sessionRef.current;
  if (!s) return <div className={className} />;

  const st = s.state;
  const goal = s.currentGoal;
  const selectionHint =
    goal?.type === 'visual_select' && goal.expectedSelection
      ? goal.expectedSelection
      : null;
  const target =
    goal && (goal.type === 'cursor_position' || goal.type === 'copy_paste_line')
      ? goal.target ?? null
      : null;
  const goalRange = goal ? goalRangeOf(goal) : null;
  const goalTask = goal ? goalTaskOf(goal) : null;
  const commandLine = st.commandPrefix
    ? { prefix: st.commandPrefix, text: st.commandLine }
    : null;
  const elapsed = s.status === 'idle' ? 0 : Date.now() - s.startTime;
  const remaining = durationSeconds ? Math.max(0, durationSeconds - elapsed / 1000) : null;

  const avgPoints =
    s.completed.length > 0
      ? Math.round(
          s.completed.reduce((acc, r) => acc + r.score.points, 0) / s.completed.length,
        )
      : 0;

  return (
    <div className={className}>
      {showHeader && (
        <div className="mb-2 flex items-center justify-between font-mono text-xs text-mut">
          <span>
            goal {s.progress.done} / {s.progress.total}
          </span>
          <span>{remaining !== null ? `⏱ ${Math.ceil(remaining)}s left` : `⏱ ${fmtTime(elapsed)}`}</span>
        </div>
      )}

      {goalTask && (
        <div
          role="status"
          aria-live="polite"
          className="mb-2 flex items-center gap-2 rounded-lg border border-edge bg-panel px-3 py-1.5 font-mono text-xs"
        >
          <span className="text-acc">▸</span>
          <span className="text-parch">{goalTask}</span>
        </div>
      )}

      <div className="relative">
        <div
          ref={containerRef}
          tabIndex={0}
          data-editor=""
          onKeyDown={handleKeyDown}
          onClick={() => containerRef.current?.focus()}
          className="relative cursor-text rounded-xl border border-edge bg-editor p-4 outline-none transition-colors focus:border-acc/40"
        >
          <CodeView
            lines={st.linesOfText}
            cursor={st.cursor}
            viewport={st.viewport}
            mode={st.mode}
            visualModeData={st.visualModeData}
            lineNumberMode={settings.lineNumberMode as DisplayLineNumberMode}
            callout={callout}
            selectionHint={selectionHint}
            goalRange={goalRange}
            target={target}
            commandLine={commandLine}
            bugs={s.bugs}
            className={s.goalStatus === 'must_undo' && s.status === 'playing' ? 'vh-wiggle' : ''}
          />
          <div className="mt-3 flex items-center gap-2">
            <span
              className={`rounded-md border px-2.5 py-1 font-mono text-[10px] font-bold tracking-widest ${
                MODE_BADGE[st.mode]?.cls ?? MODE_BADGE.normal.cls
              }`}
            >
              ▲ {MODE_BADGE[st.mode]?.label ?? st.mode.toUpperCase()}
            </span>
            {tabArmed && (
              <span className="font-mono text-[10px] text-mut">press enter to restart</span>
            )}
          </div>
        </div>

        {s.status === 'idle' && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-ink/70 backdrop-blur-[2px]">
            <span className="font-mono text-sm text-mut">type to begin</span>
          </div>
        )}

        {s.status === 'playing' && s.goalStatus === 'must_undo' && (
          <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2 animate-pulse rounded-md border border-amb/50 bg-amb/10 px-3 py-1 font-mono text-xs text-amb">
            press u to undo
          </div>
        )}

        {(s.status === 'won' || s.status === 'lost') && (
          <div className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-ink/85 backdrop-blur-sm">
            <div className="text-center">
              <div className="mb-3 text-3xl">{s.status === 'won' ? '🎉' : '💥'}</div>
              <div className="font-sans text-xl font-bold text-fg">
                {s.status === 'won'
                  ? durationSeconds
                    ? "Time's up — nice run!"
                    : 'All goals complete!'
                  : 'Game over'}
              </div>
              <div className="mt-2 font-mono text-sm text-mut">
                {s.progress.done}/{s.progress.total} goals · {fmtTime(elapsed)} · avg {avgPoints} pts
              </div>
              <div className="mt-5 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={restart}
                  className="rounded-lg bg-acc px-4 py-2 font-mono text-sm font-semibold text-onacc transition-opacity hover:opacity-90"
                >
                  play again
                </button>
                {tabArmed && (
                  <span className="self-center font-mono text-[10px] text-mut">
                    tab + enter works too
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center justify-center gap-3 font-mono text-xs text-iron">
        <span>tab + enter to restart</span>
        <button
          type="button"
          onClick={restart}
          title="restart"
          className="rounded p-1 text-mut transition-colors hover:bg-card hover:text-fg"
        >
          ↻
        </button>
      </div>
    </div>
  );
}

// commit-75: feat(web): VimEditor component

// commit-93: refactor(web): interactive example components

// commit-100: feat(a11y): keyboard navigation for all interactiv

// commit-107: fix: undo stack corruption on goal boundary

// commit-114: fix(game): goal completion on search-open key

// commit-121: fix(engine): '$' motion end-of-line with count

// commit-128: fix(web): command-line caret blink

// commit-72: feat(web): VimEditor component

// commit-90: refactor(web): interactive example components

// commit-97: feat(a11y): keyboard navigation for all interactiv

// commit-104: fix: undo stack corruption on goal boundary

// commit-111: fix(game): goal completion on search-open key

// commit-118: fix(engine): '$' motion end-of-line with count

// commit-125: fix(web): command-line caret blink

// commit-207: fix(engine): text object 'ip'/'ap' blank line hand

// commit-215: fix: keymap 'jk' escape in insert mode

// commit-223: fix: paragraph jump ({ }) on empty lines

// commit-231: feat: theme 'Rose Pine Dawn' (with accent)

// commit-239: fix: search adder char-by-char pattern

// commit-254: feat: language filter in practice

// commit-261: fix: regenerateGoal pure seed function

// c71: feat(web): VimEditor component

// c90: refactor(web): interactive example components

// c97: feat(a11y): keyboard navigation for all interactiv

// c104: fix: undo stack corruption on goal boundary

// c111: fix(game): goal completion on search-open key

// c118: fix(engine): '$' motion end-of-line with count

// c125: fix(web): command-line caret blink

// c207: fix(engine): text object 'ip'/'ap' blank line hand

// c215: fix: keymap 'jk' escape in insert mode

// c223: fix: paragraph jump ({ }) on empty lines

// c231: feat: theme 'Rose Pine Dawn' (with accent)

// c239: fix: search adder char-by-char pattern

// c254: feat: language filter in practice

// c261: fix: regenerateGoal pure seed function
