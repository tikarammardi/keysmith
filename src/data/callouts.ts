// Callout message pools, mirroring the original's feedback strings
// (5518-game.js module 13914: `s` = text, `a` = emoji).

const TEXT: Record<string, string[]> = {
  good: ['Good.', 'Not bad.'],
  great: ['Great!', 'Nice!', 'Sweet!', 'Awesome!', 'You rock!', 'Crushed it!'],
  perfect: [
    'Perfect!',
    'Flawless!',
    'Excellent!',
    'Amazing!',
    'Stellar!',
    'Blazingly fast! ⚡️',
    'Speed demon! 😈',
    'Rock on! 🎸',
    'Gigachad! 🧠',
  ],
  negative: ['Oops!', 'Try again!', 'Not quite!', 'Almost!'],
};

const EMOJI: Record<string, string[]> = {
  good: ['👍'],
  great: ['🥳', '🎉', '🎊', '🤙', '🤘'],
  perfect: ['🤩', '🤯', '📪', '🚀', '🏁', '🔥', '💥'],
  negative: ['🤔', '🤨', '🙬', '🙳', '🙵'],
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Assemble a callout the way the original does:
 *  - perfect → `text emoji emoji` (two random emojis)
 *  - else    → `text emoji` (one random emoji)
 */
export function makeCalloutText(kind: string): string {
  const t = pick(TEXT[kind] ?? TEXT.negative);
  const e = EMOJI[kind] ?? EMOJI.negative;
  if (kind === 'perfect') {
    return `${t} ${pick(e)}${pick(e)}`;
  }
  return `${t} ${pick(e)}`;
}

/** win/lose have no strings in the original bundle — reasonable stand-ins. */
export const EXTRA_CALLOUTS: Record<string, string[]> = {
  win: ['Lesson complete!', 'All goals done!', 'You did it!', 'Brilliant!'],
  lose: ['Game over', 'Out of health!', 'The bug got you!'],
};

export type CalloutKind = 'good' | 'great' | 'perfect' | 'negative' | 'win' | 'lose';

// commit-59: feat(data): callout texts for win/lose/hint

// commit-59: feat(data): callout texts for win/lose/hint

// commit-59: feat(data): callout texts for win/lose/hint

// c58: feat(data): callout texts for win/lose/hint
