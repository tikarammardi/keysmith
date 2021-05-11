// TUI playground: owns a GameSession, captures keystrokes via useInput,
// renders the Editor, and shows the win/lose overlay. Tab+Enter restarts.

import { useEffect, useReducer, useRef, useState } from 'react';
import { Box, Text, useInput, useApp } from 'ink';
import { GameSession, type Callout, type CompletedGoalRecord } from '../game/session';
import { parseVimrc } from '../engine/reducer';
import type { GameConfig, Goal, GoalType } from '../engine/types';
import type { Settings } from '../store/progress';
import { Editor, type Range } from './Editor';
import { C } from './theme';

interface Props {
  config: GameConfig;
  settings: Settings;
  title: string;
  durationSeconds?: number;
  /** when false, the playground ignores input (parent owns the keys) */
  isActive?: boolean;
  onWin?: () => void;
  onGoalComplete?: (rec: CompletedGoalRecord) => void;
  /** ctrl+k — always leaves the lesson */
  onBack?: () => void;
  /** esc — soft back (returns to the caller's previous view) */
  onEscape?: () => void;
  onNext?: () => void;
}

const GOAL_PROMPTS: Record<GoalType, (g: Goal) => string> = {
  cursor_position: () => 'move the cursor to the target',
  insert_text: (g) => `insert "${g.textToInsert ?? ''}"`,
  delete_within_line: () => 'delete the highlighted range',
  delete_position_range: () => 'delete the highlighted range',
  delete_line: () => 'delete the line',
  open_line: () => 'open a new line',
  visual_select: () => 'select the highlighted range',
  copy_paste_line: () => 'copy the line and paste it',
  diff_chars: () => 'edit the code to match the target',
};

function goalPrompt(goal: Goal | undefined): string | null {
  if (!goal) return null;
  return GOAL_PROMPTS[goal.type](goal);
}

function goalRange(goal: Goal | undefined): Range | null {
  const r = goal?.positionRange;
  if (!r) return null;
  return { start: r.start, end: r.end, linewise: false };
}

function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function Playground({
  config,
  settings,
  title,
  durationSeconds,
  isActive = true,
  onWin,
  onGoalComplete,
  onBack,
  onEscape,
  onNext,
}: Props): React.JSX.Element {
  const { exit } = useApp();
  const [seed, setSeed] = useState(1);
  const [version, force] = useReducer((c: number) => c + 1, 0);
  const [tabArmed, setTabArmed] = useState(false);
  const [callout, setCallout] = useState<Callout | null>(null);

  const lastCalloutId = useRef(-1);
  const finishedRef = useRef(false);
  const onGoalCompleteRef = useRef(onGoalComplete);
  const onWinRef = useRef(onWin);
  onGoalCompleteRef.current = onGoalComplete;
  onWinRef.current = onWin;

  // Create the session synchronously (also makes renderToString work).
  // Recreate when config / seed / engine-relevant settings change.
  const createSession = (): GameSession => {
    const s = new GameSession(config, {
      seed,
      keymap: parseVimrc(settings.keymapText),
      arrowKeysEnabled: settings.arrowKeysEnabled,
      disableCallouts: !settings.popupsEnabled,
      viewportHeight: config.viewportHeight,
    });
    s.onGoalComplete = (rec) => onGoalCompleteRef.current?.(rec);
    s.onStateChange = () => force();
    return s;
  };
  const [session, setSession] = useState<GameSession>(createSession);
  const sessionKey = JSON.stringify([
    config,
    seed,
    settings.arrowKeysEnabled,
    settings.popupsEnabled,
    settings.keymapText,
  ]);
  const prevKey = useRef(sessionKey);
  if (prevKey.current !== sessionKey) {
    prevKey.current = sessionKey;
    lastCalloutId.current = -1;
    finishedRef.current = false;
    setTabArmed(false);
    setCallout(null);
    setSession(createSession());
  }
  const sessionRef = useRef(session);
  sessionRef.current = session;

  // Clock tick + timed-mode expiry.
  useEffect(() => {
    const id = setInterval(() => {
      const s = sessionRef.current;
      if (!s) return;
      if (durationSeconds && s.status === 'playing') {
        if (Date.now() - s.startTime >= durationSeconds * 1000) s.endTimed();
      }
      if (s.status === 'playing') force();
    }, 500);
    return () => clearInterval(id);
  }, [durationSeconds]);

  const restart = (): void => setSeed((v) => v + 1);

  useInput((_input, key) => {
    const s = sessionRef.current;
    if (!s) return;
    if (key.ctrl && _input === 'c') {
      exit();
      return;
    }
    if (key.ctrl && _input === 'k') {
      onBack?.();
      return;
    }
    if (key.escape && onEscape) {
      onEscape();
      return;
    }
    if (key.ctrl && _input === 'j') {
      onNext?.();
      return;
    }
    // finished overlay: enter/r retry, esc soft-back, ctrl+k leaves
    if (s.status === 'won' || s.status === 'lost') {
      if (key.return || _input === 'r') restart();
      if (key.escape) (onEscape ?? onBack)?.();
      return;
    }
    if (key.tab) {
      setTabArmed(true);
      return;
    }
    if (tabArmed && key.return) {
      setTabArmed(false);
      restart();
      return;
    }
    setTabArmed(false);
    // Ctrl+letter (beyond the reserved c/k/j above) → the engine's <C-x>
    // keys, matching the web editor. Ink delivers Ctrl+U as 'u' + key.ctrl;
    // without this the Window Scrolls lesson reads Ctrl+U as plain 'u' (undo).
    if (key.ctrl && _input.length === 1) {
      if (s.status === 'idle') s.start();
      s.keyDown(`<C-${_input.toLowerCase()}>`);
      return;
    }
    let k: string;
    if (key.return) k = 'Enter';
    else if (key.backspace) k = 'Backspace';
    else if (key.upArrow) k = 'ArrowUp';
    else if (key.downArrow) k = 'ArrowDown';
    else if (key.leftArrow) k = 'ArrowLeft';
    else if (key.rightArrow) k = 'ArrowRight';
    else if (_input.length === 1) k = _input;
    else return;
    if (s.status === 'idle') s.start();
    s.keyDown(k);
  }, { isActive });

  // Surface finished + fresh callouts (runs after every notify).
  useEffect(() => {
    const s = sessionRef.current;
    if (!s) return;
    const last = s.callouts[s.callouts.length - 1];
    if (last && last.id !== lastCalloutId.current) {
      lastCalloutId.current = last.id;
      if (last.kind !== 'win' && last.kind !== 'lose') {
        setCallout(last);
        const id = setTimeout(() => setCallout(null), 1500);
        return () => clearTimeout(id);
      }
    }
    if ((s.status === 'won' || s.status === 'lost') && !finishedRef.current) {
      finishedRef.current = true;
      if (s.status === 'won') onWinRef.current?.();
    }
  }, [version]);

  const s = sessionRef.current;
  if (!s) return <Box />;

  const st = s.state;
  const goal = s.currentGoal;
  const elapsed = s.status === 'idle' ? 0 : Date.now() - s.startTime;
  const selectionHint =
    goal?.type === 'visual_select' && goal.expectedSelection
      ? { start: goal.expectedSelection.start, end: goal.expectedSelection.end, linewise: goal.expectedSelection.linewise }
      : null;
  const commandLine = st.commandPrefix
    ? { prefix: st.commandPrefix, text: st.commandLine }
    : null;

  const header = `${title} · goal ${s.progress.done}/${s.progress.total} · ${fmtTime(elapsed)}`;
  const finished = s.status === 'won' || s.status === 'lost';
  const avgPoints =
    s.completed.length > 0
      ? Math.round(s.completed.reduce((acc, r) => acc + r.score.points, 0) / s.completed.length)
      : 0;

  if (finished) {
    return (
      <Box flexDirection="column" borderStyle="round" borderColor={s.status === 'won' ? C.acc : C.rust} paddingX={2} paddingY={1}>
        <Text color={s.status === 'won' ? C.acc : C.rust} bold>
          {s.status === 'won'
            ? durationSeconds
              ? "Time's up — nice run!"
              : 'All goals complete!'
            : 'Game over'}
        </Text>
        <Text color={C.mut}>
          {`${s.progress.done}/${s.progress.total} goals · ${fmtTime(elapsed)} · avg ${avgPoints} pts`}
        </Text>
        <Text color={C.iron}>{'enter/r: retry · esc/ctrl+k: back'}</Text>
      </Box>
    );
  }

  return (
    <Editor
      lines={st.linesOfText}
      cursor={st.cursor}
      viewport={st.viewport}
      mode={st.mode}
      visualModeData={st.visualModeData}
      lineNumberMode={settings.lineNumberMode as 'none' | 'absolute' | 'relative' | 'hybrid' | 'absolute-relative'}
      target={goal?.type === 'cursor_position' ? goal.target ?? null : null}
      range={goalRange(goal)}
      hint={selectionHint}
      bugs={s.bugs}
      callout={callout}
      commandLine={commandLine}
      status={s.status}
      header={header}
      goalPrompt={s.goalStatus === 'must_undo' ? 'press u to undo' : goalPrompt(goal)}
      footer={tabArmed ? 'press enter to restart' : s.status === 'idle' ? 'type to begin' : 'tab+enter restart · ctrl+k back'}
    />
  );
}

// commit-147: feat(tui): Playground component for lessons

// commit-144: feat(tui): Playground component for lessons

// c144: feat(tui): Playground component for lessons
