// TUI entry point: renders the App into the terminal with Ink.

import { render } from 'ink';
import { App } from './App';

const { waitUntilExit } = render(<App />);

waitUntilExit().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);

// commit-132: feat(tui): Ink app shell with key handling

// commit-129: feat(tui): Ink app shell with key handling

// c129: feat(tui): Ink app shell with key handling
