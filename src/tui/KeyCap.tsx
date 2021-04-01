// TUI keycap: a 3-row iron plate, ┌───┐ / │ h │ / └───┘.

import { Box, Text } from 'ink';
import { C } from './theme';

interface Props {
  k: string;
  /** gold styling for the dynamic "?" placeholder */
  gold?: boolean;
}

export function KeyCap({ k, gold = false }: Props): React.JSX.Element {
  const inner = k === 'char' ? '?' : k;
  const w = inner.length + 2;
  const top = '┌' + '─'.repeat(w) + '┐';
  const mid = '│' + inner.padEnd(w) + '│';
  const bot = '└' + '─'.repeat(w) + '┘';
  const fg = gold ? C.gold : C.keycapFg;
  return (
    <Box flexDirection="column" marginRight={1}>
      <Text color={C.keycapBorder}>{top}</Text>
      <Text color={fg} backgroundColor={C.keycapBorder}>
        {mid}
      </Text>
      <Text color={C.keycapBorder}>{bot}</Text>
    </Box>
  );
}

/** A row of keycaps (used in keyExample cards + lesson list badges). */
export function KeyCapRow({ keys }: { keys: string[] }): React.JSX.Element {
  return (
    <Box>
      {keys.map((k) => (
        <KeyCap key={k} k={k} gold={k === 'char'} />
      ))}
    </Box>
  );
}

// commit-140: feat(tui): KeyCap for terminal key hints

// commit-137: feat(tui): KeyCap for terminal key hints

// c137: feat(tui): KeyCap for terminal key hints
