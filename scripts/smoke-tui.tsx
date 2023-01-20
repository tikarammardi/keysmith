// Headless smoke test: render every TUI screen once to a string (no tty).
// Run: npx tsx scripts/smoke-tui.tsx

import React from 'react';
import { renderToString } from 'ink';
import { App } from '../src/tui/App';
import { LessonView } from '../src/tui/LessonView';
import { PracticeView } from '../src/tui/PracticeView';
import { StatsView } from '../src/tui/StatsView';
import { SettingsView } from '../src/tui/SettingsView';
import { lessonBySlug } from '../src/data/lessons';
import { progress } from '../src/store/progress';

function show(name: string, el: React.ReactElement): void {
  const frame = renderToString(el);
  console.log(`\n${'='.repeat(72)}\n${name}\n${'='.repeat(72)}`);
  console.log(frame);
}

// simulate a completed lesson + practice XP for a populated stats screen
progress.markLessonComplete('intro-to-modes');
progress.recordPracticeGoal(['h', 'j', 'k', 'l'], true);
progress.recordPracticeGoal(['w', 'e', 'b'], true);
progress.recordPracticeGoal(['i', 'Esc'], true);

const intro = lessonBySlug('intro-to-modes');
const basic = lessonBySlug('basic-movement');
const noop = (): void => undefined;

if (intro) show('LESSON (intro-to-modes)', <LessonView lesson={intro} onBack={noop} onNavigate={noop} />);
if (basic) show('LESSON (basic-movement, w/ playground)', <LessonView lesson={basic} onBack={noop} onNavigate={noop} />);
show('PRACTICE', <PracticeView onBack={noop} />);
show('STATS', <StatsView />);
show('SETTINGS', <SettingsView onBack={noop} />);
show('MENU (App)', <App />);

console.log(`\n--- all screens rendered ---`);

// commit-188: chore: TUI smoke test (headless render all screens

// commit-185: chore: TUI smoke test (headless render all screens

// c185: chore: TUI smoke test (headless render all screens
