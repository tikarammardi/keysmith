// TUI stats: counters, 16-week heatmap, command catalog with XP bars.

import { Box, Text, useInput, useBoxMetrics, useWindowSize, useApp } from 'ink';
import { useRef, useState } from 'react';
import { COMMAND_GROUPS, ALL_COMMANDS } from '../data/commands';
import { LESSON_LIST } from '../data/lessons';
import { longestStreak, useProgress } from '../store/progress';
import { C } from './theme';

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

interface DayCell {
  date: string;
  count: number;
}

function buildHeatmap(goalsByDay: Record<string, number>): DayCell[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - (today.getDay() + 15 * 7));
  const days: DayCell[] = [];
  for (let i = 0; i < 16 * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    if (d > today) break;
    const key = isoDate(d);
    days.push({ date: key, count: goalsByDay[key] ?? 0 });
  }
  return days;
}

const HEAT_BG = ['#1e1913', C.ember1, C.ember2, C.ember3, C.acc];

function heatBg(count: number): string {
  if (count <= 0) return HEAT_BG[0];
  if (count === 1) return HEAT_BG[1];
  if (count <= 3) return HEAT_BG[2];
  if (count <= 6) return HEAT_BG[3];
  return HEAT_BG[4];
}

function Bar({ points, max }: { points: number; max: number }): React.JSX.Element {
  const width = 24;
  const filled = max > 0 ? Math.round((points / max) * width) : 0;
  return (
    <Text color={C.iron}>
      <Text color={C.acc}>{'█'.repeat(filled)}</Text>
      {'░'.repeat(Math.max(0, width - filled))}
    </Text>
  );
}

export function StatsView({ onBack }: { onBack: () => void }): React.JSX.Element {
  const { completedLessons, totalPracticeGoals, xp, goalsByDay } = useProgress();
  const { rows } = useWindowSize();
  const { exit } = useApp();
  const [scroll, setScroll] = useState(0);
  const practiced = ALL_COMMANDS.filter((c) => (xp[c] ?? 0) > 0).length;
  const streak = longestStreak(goalsByDay);
  const days = buildHeatmap(goalsByDay);
  const maxXp = Math.max(1, ...ALL_COMMANDS.map((c) => xp[c] ?? 0));

  const contentRef = useRef(null);
  const content = useBoxMetrics(contentRef);
  const viewH = Math.max(6, rows - 6);
  const maxScroll = Math.max(0, (content.hasMeasured ? content.height : 0) - viewH);
  const scrollTop = Math.min(scroll, maxScroll);

  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === 'k')) {
      onBack();
      return;
    }
    if (input === 'q') {
      exit();
      return;
    }
    if (key.downArrow || input === 'j') setScroll((s) => s + 1);
    else if (key.upArrow || input === 'k') setScroll((s) => Math.max(0, s - 1));
    else if (key.pageDown) setScroll((s) => s + 8);
    else if (key.pageUp) setScroll((s) => Math.max(0, s - 8));
  });

  return (
    <Box flexDirection="column">
      <Text color={C.fg} bold>
        Stats
      </Text>

      <Box marginTop={1}>
        <Text color={C.parch}>
          {`lessons ${completedLessons.length}/${LESSON_LIST.length}  ·  practice goals ${totalPracticeGoals}  ·  commands ${practiced}/${ALL_COMMANDS.length}  ·  streak ${streak}d`}
        </Text>
      </Box>

      <Box marginTop={1}>
        <Text color={C.mut}>last 16 weeks</Text>
        <Box flexDirection="column">
          {Array.from({ length: 16 }).map((_, w) => (
            <Box key={w}>
              {days.slice(w * 7, w * 7 + 7).map((d) => (
                <Text key={d.date} backgroundColor={heatBg(d.count)}>
                  {'  '}
                </Text>
              ))}
            </Box>
          ))}
        </Box>
      </Box>

      <Box height={viewH} overflow="hidden" contentOffsetY={scrollTop} marginTop={1}>
        <Box ref={contentRef} flexDirection="column" flexShrink={0}>
          {COMMAND_GROUPS.map((group) => (
            <Box key={group.id} flexDirection="column" marginTop={1}>
              <Text color={C.acc} bold>
                {group.name}
              </Text>
              {group.commands.map((cmd) => {
                const points = xp[cmd] ?? 0;
                return (
                  <Box key={cmd}>
                    <Text color={C.keycapFg}>
                      {` ${cmd.padEnd(8)} `}
                    </Text>
                    <Bar points={points} max={maxXp} />
                    <Text color={C.mut}>{` ${points}`}</Text>
                  </Box>
                );
              })}
            </Box>
          ))}
        </Box>
      </Box>

      <Text color={C.iron}>j/k scroll · q quit · esc back</Text>
    </Box>
  );
}

// commit-139: feat(tui): Editor win/lose overlay

// commit-146: feat(tui): StatsView with streak and heatmap

// commit-148: refactor(tui): shared Editor between Lesson/Practi

// commit-168: feat(tui): practice category filtering

// commit-178: feat(tui): practice history view

// commit-186: feat(tui): session replay from key log

// commit-132: feat(tui): Editor key handling (normal/insert/visu

// commit-143: feat(tui): StatsView with streak and heatmap

// commit-145: refactor(tui): shared Editor between Lesson/Practi

// commit-151: fix(tui): language selection sync with web

// commit-153: feat(tui): lesson mini-game with bug avoidance

// commit-155: feat(tui): stats command mastery breakdown

// commit-159: fix(tui): visual-line mode selection rendering

// commit-169: fix(tui): heatmap render for leap years

// commit-171: fix(tui): settings reset confirmation

// commit-172: refactor(tui): useReducer for complex views

// commit-174: fix(tui): memory leak in long sessions

// commit-179: perf(tui): lazy load lesson content

// commit-260: fix: search adder char-by-char pattern

// c132: feat(tui): Editor key handling (normal/insert/visu

// c135: feat(tui): Editor goal target indicator

// c136: feat(tui): Editor win/lose overlay

// c143: feat(tui): StatsView with streak and heatmap

// c145: refactor(tui): shared Editor between Lesson/Practi

// c153: feat(tui): lesson mini-game with bug avoidance

// c154: feat(tui): practice timer modes (goals vs timed)

// c155: feat(tui): stats command mastery breakdown

// c157: fix(tui): scroll handling in long lessons

// c161: fix(tui): resize handling in Playground

// c170: feat(tui): export progress as JSON

// c173: feat(tui): lesson bookmark support

// c183: feat(tui): session replay from key log

// c260: fix: search adder char-by-char pattern
