// TUI root: the lesson menu + screen switcher (lesson / practice / stats /
// settings). j/k or arrows navigate, enter opens, p/t/g jump to the other
// screens, esc backs out (handled by each screen).

import { Box, Text, useInput, useApp } from 'ink';
import { useMemo, useState } from 'react';
import { LESSON_LIST, SECTIONS, lessonBySlug, type Lesson } from '../data/lessons';
import { useProgress } from '../store/progress';
import { LessonView } from './LessonView';
import { PracticeView } from './PracticeView';
import { StatsView } from './StatsView';
import { SettingsView } from './SettingsView';
import { KeyCapRow } from './KeyCap';
import { C } from './theme';

type Screen = 'menu' | 'lesson' | 'practice' | 'stats' | 'settings';

type MenuItem =
  | { type: 'header'; label: string }
  | { type: 'lesson'; lesson: Lesson };

const PAGE = 16;

function buildItems(): MenuItem[] {
  const items: MenuItem[] = [];
  for (const section of SECTIONS) {
    const lessons = LESSON_LIST.filter((l) => l.section === section.name);
    if (lessons.length === 0) continue;
    items.push({ type: 'header', label: section.name });
    for (const lesson of lessons) items.push({ type: 'lesson', lesson });
  }
  return items;
}

export function App(): React.JSX.Element {
  const { exit } = useApp();
  const [screen, setScreen] = useState<Screen>('menu');
  const [lessonSlug, setLessonSlug] = useState('intro-to-modes');
  const [cursor, setCursor] = useState(0);
  const { completedLessons } = useProgress();

  const items = useMemo(buildItems, []);
  const lesson = lessonBySlug(lessonSlug);

  const openLesson = (slug: string): void => {
    setLessonSlug(slug);
    setScreen('lesson');
  };

  useInput((input, key) => {
    if (screen !== 'menu') return; // screens handle their own keys
    const move = (delta: number): void => {
      let c = cursor;
      for (let n = 0; n < items.length; n++) {
        c = Math.max(0, Math.min(items.length - 1, c + delta));
        if (items[c]?.type === 'lesson') break;
      }
      setCursor(c);
    };
    if (key.upArrow || input === 'k') {
      move(-1);
      return;
    }
    if (key.downArrow || input === 'j') {
      move(1);
      return;
    }
    if (key.pageUp) {
      move(-PAGE);
      return;
    }
    if (key.pageDown) {
      move(PAGE);
      return;
    }
    if (input === 'p') {
      setScreen('practice');
      return;
    }
    if (input === 't') {
      setScreen('stats');
      return;
    }
    if (input === 'g') {
      setScreen('settings');
      return;
    }
    if (input === 'q') {
      exit();
      return;
    }
    if (key.return) {
      const item = items[cursor];
      if (item?.type === 'lesson') openLesson(item.lesson.slug);
    }
  });

  if (screen === 'practice') return <PracticeView onBack={() => setScreen('menu')} />;
  if (screen === 'stats') return <StatsView onBack={() => setScreen('menu')} />;
  if (screen === 'settings') return <SettingsView onBack={() => setScreen('menu')} />;
  if (screen === 'lesson' && lesson) {
    return (
      <LessonView
        lesson={lesson}
        onBack={() => setScreen('menu')}
        onNavigate={openLesson}
      />
    );
  }

  // menu: windowed list of sections + lessons
  const selectable = items.map((item, i) => ({ item, i })).filter(({ item }) => item.type === 'lesson');
  const windowStart = Math.max(0, Math.min(cursor - 5, items.length - PAGE));
  const windowItems = items.slice(windowStart, windowStart + PAGE);

  return (
    <Box flexDirection="column">
      <Text color={C.fg} bold>
        Keysmith
      </Text>
      <Text color={C.mut}>learn Vim through muscle memory</Text>
      <Box flexDirection="column" marginTop={1}>
        {windowItems.map((item, i) => {
          const idx = windowStart + i;
          const selected = idx === cursor;
          if (item.type === 'header') {
            return (
              <Text key={i} color={C.acc} bold>
                {selected ? '> ' : '  '}
                {item.label}
              </Text>
            );
          }
          const done = completedLessons.includes(item.lesson.slug);
          return (
            <Box key={i}>
              <Text color={selected ? C.ink : C.parch} backgroundColor={selected ? C.acc : undefined} bold={selected}>
                {selected ? '> ' : '  '}
                {done ? '✓' : '·'} {item.lesson.label.padEnd(26)}
              </Text>
              <KeyCapRow keys={item.lesson.keys.slice(0, 4)} />
            </Box>
          );
        })}
      </Box>
      <Box marginTop={1}>
        <Text color={C.iron}>
          {`j/k move · enter open · p practice · t stats · g settings · q quit${selectable.length ? ` · ${selectable.length} lessons` : ''}`}
        </Text>
      </Box>
    </Box>
  );
}

// commit-132: feat(tui): Ink app shell with key handling

// commit-129: feat(tui): Ink app shell with key handling

// c129: feat(tui): Ink app shell with key handling
