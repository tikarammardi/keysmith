// Keycap + label + "▶ show example" card. Clicking reveals the example
// editor and autoplays the recorded keys once.

import { useState } from 'react';
import type { KeyExampleBlock } from '../data/blocks';
import { InlineText } from './InlineText';
import { AutoplayEditor, type AutoplayStep } from './AutoplayEditor';
import { KeyCap } from './KeyCap';

export function KeyExampleCard({ block }: { block: KeyExampleBlock }): React.JSX.Element {
  const [running, setRunning] = useState(false);
  const caps = block.chars ?? [block.char];

  const steps: AutoplayStep[] = [
    {
      solution: [...(block.keysToApplyBeforeExample ?? []), ...block.keysToApply],
      reset: true,
      startingPosition: block.startingPosition,
    },
  ];

  return (
    <div className="mb-8 rounded-xl border border-edge bg-card/50 p-4 mr-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-1.5">
          {caps.map((c, i) =>
            c === 'char' ? (
              <span
                key={i}
                className="keycap text-gold"
                style={{ minWidth: '2rem', height: '2rem', fontSize: '1rem', padding: '0 0.7rem' }}
              >
                ?
              </span>
            ) : (
              <KeyCap key={i} k={c} big />
            ),
          )}
        </div>
        <div className="font-mono text-sm text-mut">
          <InlineText blocks={block.label} />
        </div>
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className="ml-auto rounded-md border border-edge bg-panel px-3 py-1 font-mono text-xs text-acc transition-colors hover:border-acc/40"
        >
          {running ? '↺ replay' : '▶ show example'}
        </button>
      </div>
      {running && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-edge bg-editor p-3">
          <AutoplayEditor
            text={block.exampleCode}
            steps={steps}
            running={running}
            intervalMs={200}
            pauseMs={700}
            loop={false}
            onFinished={() => setRunning(false)}
            lineNumberMode="none"
          />
        </div>
      )}
    </div>
  );
}

// commit-78: feat(web): KeyExampleCard component

// commit-75: feat(web): KeyExampleCard component

// c74: feat(web): KeyExampleCard component
