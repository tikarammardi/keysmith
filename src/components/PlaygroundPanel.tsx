// Lesson playground: Challenge / Stats tabs. The editor stays mounted across
// tab switches so the running session is preserved.

import { useState } from 'react';
import type { GameConfig, GoalType } from '../engine/types';
import type { Settings } from '../store/progress';
import type { CompletedGoalRecord, SessionStatus } from '../game/session';
import { VimEditor } from './VimEditor';

const GOAL_LABELS: Record<GoalType, string> = {
  cursor_position: 'move cursor',
  insert_text: 'insert text',
  delete_within_line: 'delete in line',
  delete_position_range: 'delete range',
  delete_line: 'delete line',
  open_line: 'open line',
  visual_select: 'visual select',
  copy_paste_line: 'copy & paste line',
  diff_chars: 'edit text',
};

const GRADE_CLS: Record<string, string> = {
  perfect: 'text-acc',
  great: 'text-steel',
  good: 'text-gold',
  negative: 'text-rust',
};

interface Props {
  config: GameConfig;
  settings: Settings;
  onWin?: () => void;
}

export function PlaygroundPanel({ config, settings, onWin }: Props): React.JSX.Element {
  const [tab, setTab] = useState<'challenge' | 'stats'>('challenge');
  const [records, setRecords] = useState<CompletedGoalRecord[]>([]);
  const [finished, setFinished] = useState<SessionStatus | null>(null);

  return (
    <div className="mb-10">
      <div className="mb-3 inline-flex rounded-lg border border-edge bg-panel p-1">
        {(['challenge', 'stats'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-md px-4 py-1.5 font-mono text-sm capitalize transition-colors ${
              tab === t ? 'bg-card text-fg' : 'text-mut hover:text-fg'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className={tab === 'challenge' ? '' : 'hidden'}>
        <div className="mb-3 font-mono text-xs leading-5 text-mut">
          The task line above the editor tells you what each goal wants — read it and type the
          keys. Tab + Enter restarts with a fresh seed.
        </div>
        <VimEditor
          config={config}
          settings={settings}
          onRunStart={() => {
            setRecords([]);
            setFinished(null);
          }}
          onGoalComplete={(rec) => setRecords((r) => [...r, rec])}
          onFinished={(status) => {
            setFinished(status);
            if (status === 'won') onWin?.();
          }}
        />
      </div>

      {tab === 'stats' && (
        <div className="rounded-xl border border-edge bg-card/50 p-5">
          {records.length === 0 ? (
            <p className="font-mono text-sm text-mut">
              Complete the challenge to see your stats here.
            </p>
          ) : (
            <>
              <table className="w-full font-mono text-sm">
                <thead>
                  <tr className="border-b border-edge text-left text-xs text-mut">
                    <th className="py-2 pr-4 font-normal">#</th>
                    <th className="py-2 pr-4 font-normal">goal</th>
                    <th className="py-2 pr-4 font-normal">grade</th>
                    <th className="py-2 pr-4 font-normal">points</th>
                    <th className="py-2 pr-4 font-normal">time</th>
                    <th className="py-2 font-normal">keys</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((rec, i) => (
                    <tr key={i} className="border-b border-edge/50">
                      <td className="py-2 pr-4 text-mut">{i + 1}</td>
                      <td className="py-2 pr-4">{GOAL_LABELS[rec.goal.type]}</td>
                      <td className={`py-2 pr-4 font-semibold ${GRADE_CLS[rec.score.grade]}`}>
                        {rec.score.grade}
                      </td>
                      <td className="py-2 pr-4">{rec.score.points}</td>
                      <td className="py-2 pr-4">
                        {(rec.score.timeMs / 1000).toFixed(1)}s
                      </td>
                      <td className="py-2">
                        {rec.score.keystrokes}/{rec.score.solutionLength}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 font-mono text-xs text-mut">
                {finished === 'won'
                  ? 'All goals complete — nice work! Hit "play again" in the Challenge tab to run it back.'
                  : `${records.length} goal${records.length === 1 ? '' : 's'} so far.`}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// commit-88: feat(web): PlaygroundPanel component

// commit-85: feat(web): PlaygroundPanel component

// c84: feat(web): PlaygroundPanel component
