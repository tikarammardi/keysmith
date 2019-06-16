// Drives a non-interactive VimState through recorded key sequences at a
// steady interval — used for lesson demos and key-example "show example".

import { useEffect, useReducer, useRef } from 'react';
import { applyKey, stateFromConfig } from '../engine/reducer';
import type { Mode, Pos, VimState } from '../engine/types';
import { CodeView, type DisplayLineNumberMode } from './CodeView';

export interface AutoplayStep {
  solution: string[];
  /** applied when the step resets the editor */
  startingMode?: Mode;
  startingPosition?: Pos;
  /** override the document text for this step (hardCoded initialCode) */
  text?: string;
  /** rebuild the state from text/position/mode before applying keys */
  reset?: boolean;
}

interface Props {
  text: string;
  steps: AutoplayStep[];
  running: boolean;
  intervalMs?: number;
  pauseMs?: number;
  loop?: boolean;
  onFinished?: () => void;
  lineNumberMode?: DisplayLineNumberMode;
  dim?: boolean;
  className?: string;
}

interface Playhead {
  step: number;
  key: number;
  pause: number;
  done: boolean;
}

export function AutoplayEditor({
  text,
  steps,
  running,
  intervalMs = 170,
  pauseMs = 900,
  loop = false,
  onFinished,
  lineNumberMode = 'none',
  dim = false,
  className = '',
}: Props): React.JSX.Element | null {
  const stateRef = useRef<VimState | null>(null);
  const headRef = useRef<Playhead>({ step: 0, key: 0, pause: 0, done: false });
  const [, force] = useReducer((c: number) => c + 1, 0);

  const build = (stepIdx: number): VimState => {
    const s = steps[stepIdx];
    return stateFromConfig({
      text: s?.text ?? text,
      startingPosition: s?.startingPosition,
      startingMode: s?.startingMode,
      viewportHeight: 15,
    });
  };

  useEffect(() => {
    if (!running) return;
    if (stateRef.current === null) {
      const s = steps[0];
      if (!s || s.solution.length === 0) return;
      stateRef.current = build(0);
      headRef.current = { step: 0, key: 0, pause: 0, done: false };
      force();
    }
    const id = window.setInterval(() => {
      const head = headRef.current;
      if (head.done) return;
      const st = stateRef.current;
      if (!st) return;
      const step = steps[head.step];
      if (!step) return;

      if (head.pause > 0) {
        head.pause -= 1;
        if (head.pause === 0) {
          head.step += 1;
          head.key = 0;
          if (head.step >= steps.length) {
            if (loop) {
              head.step = 0;
            } else {
              head.done = true;
              force();
              onFinished?.();
              return;
            }
          }
          const next = steps[head.step];
          if (next?.reset) stateRef.current = build(head.step);
          force();
          return;
        }
        force();
        return;
      }

      if (head.key < step.solution.length) {
        stateRef.current = applyKey(st, step.solution[head.key]);
        head.key += 1;
        force();
      } else {
        head.pause = Math.max(1, Math.round(pauseMs / intervalMs));
      }
    }, intervalMs);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // pause → resume keeps the same playhead; a new "run" after finishing must
  // rebuild from step 0
  useEffect(() => {
    if (running && headRef.current.done) {
      headRef.current = { step: 0, key: 0, pause: 0, done: false };
      stateRef.current = build(0);
      force();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const st = stateRef.current;
  if (!st) {
    // not started yet: show the pristine document
    const preview = steps[0]
      ? stateFromConfig({
          text: steps[0].text ?? text,
          startingPosition: steps[0].startingPosition,
          startingMode: steps[0].startingMode,
          viewportHeight: 15,
        })
      : null;
    if (!preview) return null;
    return (
      <CodeView
        lines={preview.linesOfText}
        cursor={preview.cursor}
        viewport={preview.viewport}
        mode={preview.mode}
        lineNumberMode={lineNumberMode}
        dim={dim}
        className={className}
      />
    );
  }

  return (
    <CodeView
      lines={st.linesOfText}
      cursor={st.cursor}
      viewport={st.viewport}
      mode={st.mode}
      visualModeData={st.visualModeData}
      lineNumberMode={lineNumberMode}
      dim={dim}
      className={className}
    />
  );
}

// commit-84: feat(web): AutoplayEditor component

// commit-81: feat(web): AutoplayEditor component

// c80: feat(web): AutoplayEditor component
