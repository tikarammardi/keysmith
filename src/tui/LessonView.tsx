// TUI lesson view: prose blocks (wrapped text, keycap cards, static
// examples) + the Challenge playground + optional mini-game.

import { Box, Text, useInput, useBoxMetrics, useWindowSize, useApp } from 'ink';
import { useEffect, useMemo, useRef, useState } from 'react';
import { resolvedPlayground, nextLesson, type Lesson } from '../data/lessons';
import type { Block, InlineObj, RawNode } from '../data/blocks';
import { progress, useProgress } from '../store/progress';
import { Playground } from './Playground';
import { KeyCap, KeyCapRow } from './KeyCap';
import { C } from './theme';

// ── inline prose ───────────────────────────────────────────────────────────

function InlineText({ blocks }: { blocks: (string | InlineObj)[] }): React.JSX.Element {
  return (
    <Text color={C.parch} wrap="wrap">
      {blocks.map((b, i) => {
        if (typeof b === 'string') return <Text key={i}>{b}</Text>;
        switch (b.inline) {
          case 'strong':
            return (
              <Text key={i} color={C.fg} bold>
                {b.text}
              </Text>
            );
          case 'em':
            return (
              <Text key={i} italic>
                {b.text}
              </Text>
            );
          case 'code':
            return (
              <Text key={i} color={C.copper}>
                {b.text}
              </Text>
            );
          case 'kbd':
            return (
              <Text key={i} color={C.gold} bold>
                {b.text}
              </Text>
            );
          case 'a':
            return (
              <Text key={i} color={C.acc} underline>
                {b.text}
              </Text>
            );
          case 'mark':
            return (
              <Text key={i} color={C.ink} backgroundColor={C.gold}>
                {b.text}
              </Text>
            );
          default:
            return (
              <Text key={i}>
                {b.text}
              </Text>
            );
        }
      })}
    </Text>
  );
}

// ── raw HTML → plain text lines ────────────────────────────────────────────

function rawLines(node: RawNode, lines: string[] = [], bullet = false): string[] {
  const push = (text: string) => {
    const last = lines[lines.length - 1];
    if (bullet && last === undefined) lines.push('');
    if (last === undefined || bullet) lines[lines.length - 1] = (last ?? '') + text;
    else lines[lines.length - 1] += text;
  };
  const walk = (n: RawNode | string | InlineObj, isBullet: boolean) => {
    if (typeof n === 'string') {
      push(n);
      return;
    }
    if ('inline' in n) {
      push(n.text ?? '');
      return;
    }
    const tag = n.tag ?? 'span';
    const kids = n.children;
    const isBlock = ['p', 'div', 'h1', 'h2', 'h3', 'li', 'ul', 'ol', 'blockquote'].includes(tag);
    if (isBlock && tag === 'li') lines.push('');
    if (isBlock && tag !== 'li') lines.push('');
    if (tag === 'br') lines.push('');
    if (Array.isArray(kids)) {
      for (const c of kids) {
        if (typeof c === 'object' && c !== null && !('inline' in c) && (c).tag === 'li') walk(c, true);
        else walk(c, isBullet && tag === 'ul');
      }
    }
    if (isBlock) lines.push('');
  };
  walk(node, bullet);
  return lines.map((l) => l.trim()).filter((l) => l.length > 0);
}

// ── raw HTML → React (recursive; handles the inline Playground placeholder) ─

function RawView({ node, playground }: { node: RawNode; playground?: React.JSX.Element | null }): React.JSX.Element {
  // component placeholder (basic-movement embeds its challenge mid-prose)
  if (node.rawComponent === 'Playground') {
    return <>{playground ?? null}</>;
  }
  const kids = node.children;
  const tag = node.tag ?? 'div';

  let content: React.ReactNode = null;
  if (kids !== undefined && typeof kids !== 'string') {
    content = kids.map((c, i) => {
      if (typeof c === 'string') return <Text key={i} color={C.parch}>{c}</Text>;
      if ('inline' in c) {
        return (
          <Text key={i}>
            <InlineText blocks={[c]} />
          </Text>
        );
      }
      const child = c;
      return (
        <RawView
          key={i}
          node={child}
          playground={child.rawComponent === 'Playground' ? playground : undefined}
        />
      );
    });
  } else if (typeof kids === 'string') {
    content = <Text color={C.parch}>{kids}</Text>;
  }

  switch (tag) {
    case 'br':
      return <Text>{'\n'}</Text>;
    case 'li':
      return (
        <Text color={C.parch}>
          • {content}
        </Text>
      );
    case 'span':
      return <>{content}</>;
    case 'strong':
      return (
        <Text color={C.fg} bold>
          {content}
        </Text>
      );
    default:
      return (
        <Box flexDirection="column">
          {content}
        </Box>
      );
  }
}

// ── static example frames ─────────────────────────────────────────────────

function CodeFrame({ code, cursor }: { code: string; cursor?: { x: number; y: number } }): React.JSX.Element {
  const lines = code.split('\n');
  return (
    <Box flexDirection="column" backgroundColor={C.editor} paddingX={1}>
      {lines.map((line, y) => {
        const isCursorLine = cursor && cursor.y === y;
        return (
          <Text key={y} color={C.parch}>
            {line.split('').map((ch, x) =>
              isCursorLine && x === cursor.x ? (
                <Text key={x} color={C.ink} backgroundColor={C.acc} bold>
                  {ch}
                </Text>
              ) : (
                <Text key={x}>{ch}</Text>
              ),
            )}
            {line.length === 0 ? ' ' : ''}
          </Text>
        );
      })}
    </Box>
  );
}

const MOVE_CODE = 'const target = "green";';
const MOVE_X = 16;

function BasicMovementKeysExample(): React.JSX.Element {
  return (
    <Box flexDirection="column" marginY={1}>
      <Text color={C.fg} bold>
        <Text color={C.acc}>green target:</Text> use h j k l to move onto the highlighted character
      </Text>
      <CodeFrame code={MOVE_CODE} cursor={{ x: MOVE_X, y: 0 }} />
    </Box>
  );
}

function WordVsUpperWordExample(): React.JSX.Element {
  return (
    <Box flexDirection="column" marginY={1}>
      <Box marginBottom={1}>
        <KeyCap k="w" />
        <Text color={C.mut}> lowercase word — punctuation is its own word</Text>
      </Box>
      <CodeFrame code={MOVE_CODE} />
      <Box marginTop={1} marginBottom={1}>
        <KeyCap k="W" />
        <Text color={C.mut}> UPPER WORD — punctuation sticks to the word</Text>
      </Box>
      <CodeFrame code={MOVE_CODE} />
    </Box>
  );
}

function SmallEditsExampleKeys(): React.JSX.Element {
  const rows = [
    { key: 's', x: 16 },
    { key: 'x', x: 17 },
    { key: 'r', x: 18 },
  ];
  return (
    <Box flexDirection="column" marginY={1}>
      {rows.map((row) => (
        <Box key={row.key} marginBottom={1}>
          <KeyCap k={row.key} />
          <Text color={C.mut}>
            {' '}
            {row.key === 's' ? 'replace the character under the cursor, then insert' : row.key === 'x' ? 'delete the character under the cursor' : 'replace the character, stay in normal mode'}
          </Text>
          <CodeFrame code={MOVE_CODE} cursor={{ x: row.x, y: 0 }} />
        </Box>
      ))}
    </Box>
  );
}

function ComponentBlock({ name }: { name: string }): React.JSX.Element | null {
  if (name === 'BasicMovementKeysExample') return <BasicMovementKeysExample />;
  if (name === 'WordVsUpperWordExample') return <WordVsUpperWordExample />;
  if (name === 'SmallEditsExampleKeys') return <SmallEditsExampleKeys />;
  return null;
}

// ── block renderer ────────────────────────────────────────────────────────

function BlockView({ block }: { block: Block }): React.JSX.Element | null {
  switch (block.type) {
    case 'h1':
      return (
        <Text color={C.fg} bold>
          <InlineText blocks={block.blocks} />
        </Text>
      );
    case 'h2':
      return (
        <Box marginTop={1}>
          <Text color={C.fg} bold>
            <InlineText blocks={block.blocks} />
          </Text>
        </Box>
      );
    case 'h3':
      return (
        <Text color={C.fg} bold>
          <InlineText blocks={block.blocks} />
        </Text>
      );
    case 'p':
      return (
        <Box marginY={1}>
          <InlineText blocks={block.blocks} />
        </Box>
      );
    case 'ul':
      return (
        <Box flexDirection="column" marginY={1} marginX={2}>
          {block.items.map((it, i) => (
            <Text key={i} color={C.parch}>
              • <InlineText blocks={it.blocks} />
            </Text>
          ))}
        </Box>
      );
    case 'ol':
      return (
        <Box flexDirection="column" marginY={1} marginX={2}>
          {block.items.map((it, i) => (
            <Text key={i} color={C.parch}>
              {i + 1}. <InlineText blocks={it.blocks} />
            </Text>
          ))}
        </Box>
      );
    case 'keyExample': {
      const caps = block.chars ?? [block.char];
      return (
        <Box flexDirection="column" marginY={1} borderStyle="round" borderColor={C.edge} paddingX={1}>
          <Box marginY={1}>
            <KeyCapRow keys={caps} />
            <Text color={C.mut}>
              {'  '}
              <InlineText blocks={block.label} />
            </Text>
          </Box>
          <CodeFrame code={block.exampleCode} cursor={block.startingPosition} />
        </Box>
      );
    }
    case 'demo': {
      const gc = block.gameConfig;
      const first = gc.hardCodedGoals?.[0];
      return (
        <Box flexDirection="column" marginY={1}>
          <Text color={C.fg} bold>
            {gc.id.replace(/-example$/, '').split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')}
          </Text>
          {first && <CodeFrame code={first.initialCode ?? gc.text} cursor={gc.startingPosition} />}
          <Text color={C.smoke}> static preview — interactive in the challenge</Text>
        </Box>
      );
    }
    case 'component':
      return <ComponentBlock name={block.name} />;
    case 'raw': {
      // skip the inline Playground placeholder (challenge renders below)
      if (block.node.rawComponent === 'Playground') return null;
      if (JSON.stringify(block.node).includes('"Playground"')) {
        return (
          <Box flexDirection="column" marginY={1}>
            <RawView node={block.node} />
          </Box>
        );
      }
      const lines = rawLines(block.node);
      return (
        <Box flexDirection="column" marginY={1}>
          {lines.map((l, i) => (
            <Text key={i} color={C.parch}>
              {l}
            </Text>
          ))}
        </Box>
      );
    }
    default:
      return null;
  }
}

// ── lesson view ───────────────────────────────────────────────────────────

interface LessonViewProps {
  lesson: Lesson;
  onBack: () => void;
  onNavigate: (slug: string) => void;
}

type Mode = 'read' | 'challenge' | 'minigame';

export function LessonView({ lesson, onBack, onNavigate }: LessonViewProps): React.JSX.Element {
  const { settings } = useProgress();
  const { exit } = useApp();
  const { rows } = useWindowSize();
  const [mode, setMode] = useState<Mode>('read');
  const [scroll, setScroll] = useState(0);
  const next = nextLesson(lesson.slug);

  // scrollable prose window (Ink ScrollView recipe)
  const contentRef = useRef(null);
  const content = useBoxMetrics(contentRef);
  const proseHeight = Math.max(6, rows - 8);
  const maxScroll = Math.max(0, (content.hasMeasured ? content.height : 0) - proseHeight);
  const scrollTop = Math.min(scroll, maxScroll); // clamp on every render

  // the settings language preference steers which code document an authored
  // playground is built on; extracted lessons resolve to their own config
  const playground = useMemo(
    () => resolvedPlayground(lesson.slug, settings.langs),
    [lesson.slug, settings.langs],
  );

  useEffect(() => {
    progress.markVisited(lesson.slug);
    if (!playground) progress.markLessonComplete(lesson.slug);
  }, [lesson.slug, playground]);

  // read mode: scroll the prose, enter → challenge, m → mini-game
  useInput(
    (input, key) => {
      if (key.escape || (key.ctrl && input === 'k')) {
        onBack();
        return;
      }
      if (input === 'q') {
        exit();
        return;
      }
      if (key.downArrow || input === 'j') {
        setScroll((s) => s + 1);
        return;
      }
      if (key.upArrow || input === 'k') {
        setScroll((s) => Math.max(0, s - 1));
        return;
      }
      if (key.pageDown) {
        setScroll((s) => s + 8);
        return;
      }
      if (key.pageUp) {
        setScroll((s) => Math.max(0, s - 8));
        return;
      }
      if (key.return && playground) {
        setMode('challenge');
        return;
      }
      if ((input === 'm' || input === 'M') && lesson.miniGame) {
        setMode('minigame');
      }
    },
    { isActive: mode === 'read' },
  );

  const challenge = playground ? (
    <Playground
      config={playground}
      settings={settings}
      title="challenge"
      isActive={mode === 'challenge'}
      onWin={() => progress.markLessonComplete(lesson.slug)}
      onBack={onBack}
      onEscape={() => setMode('read')}
      onNext={next ? () => onNavigate(next.slug) : undefined}
    />
  ) : null;

  const miniGame = lesson.miniGame ? (
    <Playground
      config={lesson.miniGame}
      settings={settings}
      title="mini-game"
      isActive={mode === 'minigame'}
      onBack={onBack}
      onEscape={() => setMode('read')}
    />
  ) : null;

  if (mode === 'challenge' && challenge) {
    return (
      <Box flexDirection="column">
        <Text color={C.acc} bold>
          {lesson.title} — Challenge
        </Text>
        {challenge}
      </Box>
    );
  }
  if (mode === 'minigame' && miniGame) {
    return (
      <Box flexDirection="column">
        <Text color={C.acc} bold>
          {lesson.title} — Mini-game
        </Text>
        {miniGame}
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Text color={C.fg} bold>
        {lesson.title}
      </Text>
      <Text color={C.smoke}>{lesson.section}</Text>

      <Box height={proseHeight} overflow="hidden" contentOffsetY={scrollTop}>
        <Box ref={contentRef} flexDirection="column" flexShrink={0}>
          {lesson.blocks.map((b, i) => (
            <BlockView key={i} block={b} />
          ))}
          {playground && (
            <Text color={C.acc} bold>
              Challenge — press enter
            </Text>
          )}
          {lesson.miniGame && (
            <Text color={C.acc} bold>
              {`Mini-game (${lesson.miniGame.goalsToComplete} goals) — press m`}
            </Text>
          )}
        </Box>
      </Box>

      <Text color={C.iron}>
        {`j/k scroll · enter challenge${lesson.miniGame ? ' · m mini-game' : ''} · q quit · ctrl+k menu`}
        {next ? `  ·  ctrl+j: ${next.label}` : ''}
      </Text>
    </Box>
  );
}

// commit-137: feat(tui): Editor bug rendering (on_long_lines)

// commit-141: feat(tui): LessonView with sidebar and playground

// commit-142: feat(tui): LessonView mini-game integration

// commit-149: fix(tui): Ink focus management on mount

// commit-150: fix(tui): raw mode cleanup on unmount

// commit-151: fix(tui): key event propagation in Editor

// commit-155: feat(tui): command palette (g/p/t/l shortcuts)

// commit-157: feat(tui): practice timer modes (goals vs timed)

// commit-158: feat(tui): stats command mastery breakdown

// commit-159: feat(tui): settings keymap editor

// commit-160: fix(tui): scroll handling in long lessons

// commit-174: fix(tui): settings reset confirmation

// commit-175: refactor(tui): useReducer for complex views

// commit-177: fix(tui): memory leak in long sessions

// commit-182: perf(tui): lazy load lesson content

// commit-138: feat(tui): LessonView with sidebar and playground

// commit-150: fix(tui): progress persistence in TUI store

// commit-157: fix(tui): scroll handling in long lessons

// commit-164: refactor(tui): extract shared hooks

// commit-173: feat(tui): lesson bookmark support

// commit-176: fix(tui): key repeat handling in Editor

// commit-177: feat(tui): custom theme import/export

// commit-257: refactor: goal adder retry with snapshot restore

// c138: feat(tui): LessonView with sidebar and playground

// c141: feat(tui): PracticeView workbench with timer

// c146: fix(tui): Ink focus management on mount

// c147: fix(tui): raw mode cleanup on unmount

// c148: fix(tui): key event propagation in Editor

// c149: fix(tui): theme switching without flicker

// c156: feat(tui): settings keymap editor

// c165: feat(tui): practice category filtering

// c167: fix(tui): theme token fallback for unknown themes

// c174: fix(tui): memory leak in long sessions

// c178: fix(tui): unicode rendering in CodeView

// c181: fix(tui): settings migration on version change

// c257: refactor: goal adder retry with snapshot restore
