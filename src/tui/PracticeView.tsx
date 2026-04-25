// TUI practice: category / mode / goal filters + skill list + playground.

import { Box, Text, useInput, useApp } from 'ink';
import { useState } from 'react';
import {
  practiceConfigFor,
  PRACTICE_CATEGORIES,
  PRACTICE_GROUPS,
  PRACTICE_SKILLS,
  type PracticeCategory,
} from '../data/practice';
import { commandsUsed, progress, useProgress } from '../store/progress';
import type { GameConfig } from '../engine/types';
import type { CompletedGoalRecord } from '../game/session';
import { Playground } from './Playground';
import { KeyCapRow } from './KeyCap';
import { C } from './theme';

type Mode = 'goals' | 'timed' | 'endless';

const GOAL_COUNTS = [5, 15, 30, 50];
const TIMED_SECONDS = 60;
const OPEN_ENDED_GOALS = 300;
const PAGE = 14;

interface Props {
  onBack: () => void;
}

export function PracticeView({ onBack }: Props): React.JSX.Element {
  const { settings } = useProgress();
  const { exit } = useApp();
  const [category, setCategory] = useState<PracticeCategory | 'all'>('movement');
  const [group, setGroup] = useState<string>('all');
  const [mode, setMode] = useState<Mode>('goals');
  const [goalCount, setGoalCount] = useState(15);
  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState(0);

  const visible = PRACTICE_SKILLS.filter(
    (s) =>
      (category === 'all' || s.category === category) &&
      (group === 'all' || s.group === group),
  );
  const active = visible[cursor] ?? visible[0];

  const cycleCategory = (): void => {
    const ids: (PracticeCategory | 'all')[] = ['all', ...PRACTICE_CATEGORIES.map((c) => c.id)];
    const i = ids.indexOf(category);
    setCategory(ids[(i + 1) % ids.length]);
    setGroup('all');
    setCursor(0);
  };

  const cycleGroup = (): void => {
    // group chips only apply within a single category (like the original)
    if (category === 'all') return;
    const ids: string[] = ['all', ...PRACTICE_GROUPS[category].map((g) => g.id)];
    const i = ids.indexOf(group);
    setGroup(ids[(i + 1) % ids.length]);
    setCursor(0);
  };

  useInput((input, key) => {
    if (playing) return; // playground owns input
    if (key.escape || (key.ctrl && input === 'k')) {
      onBack();
      return;
    }
    if (input === 'q') {
      exit();
      return;
    }
    if (key.upArrow || input === 'k') {
      setCursor((c) => Math.max(0, c - 1));
      return;
    }
    if (key.downArrow || input === 'j') {
      setCursor((c) => Math.min(visible.length - 1, c + 1));
      return;
    }
    if (key.pageUp) {
      setCursor((c) => Math.max(0, c - PAGE));
      return;
    }
    if (key.pageDown) {
      setCursor((c) => Math.min(visible.length - 1, c + PAGE));
      return;
    }
    if (input === 'c') {
      cycleCategory();
      return;
    }
    if (input === 's') {
      cycleGroup();
      return;
    }
    if (input === 'm') {
      setMode((m) => (m === 'goals' ? 'timed' : m === 'timed' ? 'endless' : 'goals'));
      return;
    }
    if (input === 'g') {
      setGoalCount((g) => {
        const i = GOAL_COUNTS.indexOf(g);
        return GOAL_COUNTS[(i + 1) % GOAL_COUNTS.length];
      });
      return;
    }
    if (key.return && active) {
      setPlaying(true);
    }
  });

  if (playing && active) {
    // settings language preference steers which document the challenge uses
    const base = practiceConfigFor(active.id, settings.langs) ?? active.gameConfig;
    const config: GameConfig =
      mode === 'goals'
        ? { ...base, goalsToComplete: goalCount }
        : { ...base, goalsToComplete: OPEN_ENDED_GOALS };    return (
      <Playground
        config={config}
        settings={settings}
        title={active.name}
        durationSeconds={mode === 'timed' ? TIMED_SECONDS : undefined}
        onGoalComplete={(rec: CompletedGoalRecord) => {
          const efficient = rec.score.keystrokes <= rec.score.solutionLength;
          progress.recordPracticeGoal(commandsUsed(rec.goal.solution), efficient);
        }}
        onBack={() => setPlaying(false)}
      />
    );
  }

  const windowStart = Math.max(0, Math.min(cursor - 4, visible.length - PAGE));
  const windowItems = visible.slice(windowStart, windowStart + PAGE);

  // group label for the header (sub-chips apply within a single category)
  const groupLabel =
    category === 'all'
      ? '—'
      : group === 'all'
        ? 'all'
        : (PRACTICE_GROUPS[category].find((g) => g.id === group)?.label ?? group);

  return (
    <Box flexDirection="column">
      <Text color={C.fg} bold>
        Practice
      </Text>
      <Text color={C.mut}>
        {`category: ${category}  ·  group: ${category === 'all' ? '—' : groupLabel}  ·  mode: ${mode}${mode === 'goals' ? `  ·  goals: ${goalCount}` : ''}`}
      </Text>
      <Text color={C.mut}>{`skills: ${visible.length}`}</Text>
      <Box flexDirection="column" marginTop={1}>
        {windowItems.map((s) => {
          const selected = s.id === active?.id;
          return (
            <Box key={s.id}>
              <Text color={selected ? C.ink : C.fg} backgroundColor={selected ? C.acc : undefined} bold={selected}>
                {selected ? '> ' : '  '}
                {s.name.padEnd(28)}
              </Text>
              <KeyCapRow keys={s.commands.split(/\s+/)} />
            </Box>
          );
        })}
      </Box>
      <Box marginTop={1}>
        <Text color={C.iron}>j/k move · enter play · c category · s group · m mode · g goals · q quit · esc back</Text>
      </Box>
    </Box>
  );
}

// commit-135: feat(tui): Editor key handling (normal/insert/visu

// commit-143: feat(tui): PracticeView with skill categories

// commit-144: feat(tui): PracticeView workbench with timer

// commit-154: fix(tui): language selection sync with web

// commit-156: feat(tui): lesson mini-game with bug avoidance

// commit-165: feat(tui): lesson progress sync with web store

// commit-167: refactor(tui): extract shared hooks

// commit-172: fix(tui): heatmap render for leap years

// commit-180: feat(tui): custom theme import/export

// commit-183: feat(tui): practice session summary

// commit-185: refactor(tui): split views into separate files

// commit-133: feat(tui): Editor command-line rendering

// commit-136: feat(tui): Editor win/lose overlay

// commit-140: feat(tui): PracticeView with skill categories

// commit-146: fix(tui): Ink focus management on mount

// commit-148: fix(tui): key event propagation in Editor

// commit-158: perf(tui): reduce re-renders with React.memo

// commit-160: feat(tui): copy/paste via OSC52

// commit-170: feat(tui): export progress as JSON

// commit-175: feat(tui): practice history view

// commit-178: fix(tui): unicode rendering in CodeView

// commit-182: refactor(tui): split views into separate files

// commit-183: feat(tui): session replay from key log

// commit-258: fix: degenerate cursor_position goal rejection

// c139: feat(tui): LessonView mini-game integration

// c140: feat(tui): PracticeView with skill categories

// c150: fix(tui): progress persistence in TUI store

// c159: fix(tui): visual-line mode selection rendering

// c160: feat(tui): copy/paste via OSC52

// c163: fix(tui): streak display off-by-one

// c164: refactor(tui): extract shared hooks

// c166: feat(tui): search in command palette

// c171: fix(tui): settings reset confirmation

// c176: fix(tui): key repeat handling in Editor

// c179: perf(tui): lazy load lesson content

// c182: refactor(tui): split views into separate files

// c258: fix: degenerate cursor_position goal rejection
