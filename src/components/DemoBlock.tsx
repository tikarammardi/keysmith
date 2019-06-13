// "show example" demo card: a dimmed editor that autoplays a recorded key
// sequence when the user clicks the divider button (loops while running).

import { useState } from 'react';
import type { Block } from '../data/blocks';
import { AutoplayEditor, type AutoplayStep } from './AutoplayEditor';

type DemoBlockData = Extract<Block, { type: 'demo' }>;

/** Build autoplay steps from a demo gameConfig (hardCodedGoals). */
export function demoSteps(gc: DemoBlockData['gameConfig']): AutoplayStep[] {
  return (gc.hardCodedGoals ?? []).map((g, i) => ({
    solution: g.solution,
    reset: g.initialCode !== undefined || i === 0,
    text: g.initialCode,
    startingPosition: i === 0 ? gc.startingPosition : undefined,
    startingMode: i === 0 ? gc.startingMode : undefined,
  }));
}

function titleFromId(id: string): string {
  const base = id.replace(/-example$/, '').replace(/-demo$/, '');
  return base
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function DemoBlock({ block }: { block: DemoBlockData }): React.JSX.Element {
  const gc = block.gameConfig;
  const [running, setRunning] = useState(false);

  const steps = demoSteps(gc);

  return (
    <div className="mb-10 rounded-xl border border-edge bg-card/50 p-5">
      <div className="font-mono text-sm font-semibold tracking-wide text-fg">
        {titleFromId(gc.id)}
      </div>
      <div className="my-4 flex items-center gap-3">
        <div className="h-px flex-1 bg-edge" />
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className="rounded-md border border-edge bg-panel px-3 py-1 font-mono text-xs text-acc transition-colors hover:border-acc/40"
        >
          {running ? '❚❚ pause example' : '▶ show example'}
        </button>
        <div className="h-px flex-1 bg-edge" />
      </div>
      <div className="overflow-x-auto rounded-lg border border-edge bg-editor p-3">
        <AutoplayEditor
          text={gc.text}
          steps={steps}
          running={running}
          loop
          intervalMs={gc.timeBetweenKeystrokes ?? block.timeBetweenKeystrokes ?? 220}
          pauseMs={1100}
          lineNumberMode={gc.lineNumberMode ?? 'none'}
          dim={!running}
        />
      </div>
    </div>
  );
}

// commit-83: feat(web): DemoBlock component

// commit-80: feat(web): DemoBlock component

// c79: feat(web): DemoBlock component
