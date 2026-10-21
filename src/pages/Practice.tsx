// /practice — the practice workbench: a keylist of skills on the left,
// the editor pinned beside it on the right (like the lesson splits).
// All 43 skills are free (the original gated 34 behind a purchase).

import { useMemo, useState } from 'react';
import {
  practiceConfigFor,
  PRACTICE_CATEGORIES,
  PRACTICE_GROUPS,
  PRACTICE_SKILLS,
  type PracticeCategory,
} from '../data/practice';
import { commandsUsed, progress, useProgress } from '../store/progress';
import { VimEditor } from '../components/VimEditor';
import type { GameConfig } from '../engine/types';
import type { CompletedGoalRecord } from '../game/session';

type Mode = 'goals' | 'timed' | 'endless';

const GOAL_COUNTS = [5, 15, 30, 50];
const TIMED_SECONDS = 60;
const OPEN_ENDED_GOALS = 300;

/** display labels mirror the original's chips: goals / time / endless */
const MODE_LABELS: Record<Mode, string> = { goals: 'goals', timed: 'time', endless: 'endless' };

function Pill({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md px-3 py-1 font-mono text-xs transition-colors ${
        active ? 'bg-acc font-semibold text-onacc' : 'bg-card text-mut hover:text-fg'
      }`}
    >
      {label}
    </button>
  );
}

/** a labelled cluster of pills in the left deck */
function Deck({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="mb-4">
      <div className="mb-1.5 font-mono text-[11px] uppercase tracking-widest text-mut">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

export function PracticePage(): React.JSX.Element {
  const { settings } = useProgress();
  const [category, setCategory] = useState<PracticeCategory | 'all'>('movement');
  const [group, setGroup] = useState<string>('all');
  const [mode, setMode] = useState<Mode>('goals');
  const [goalCount, setGoalCount] = useState(15);
  const [skillsCollapsed, setSkillsCollapsed] = useState(false);

  const groups = category === 'all' ? [] : PRACTICE_GROUPS[category];
  const visible = PRACTICE_SKILLS.filter(
    (s) =>
      (category === 'all' || s.category === category) &&
      (group === 'all' || s.group === group),
  );
  const [activeId, setActiveId] = useState(visible[0]?.id ?? PRACTICE_SKILLS[0].id);
  const active = visible.find((s) => s.id === activeId) ?? visible[0] ?? PRACTICE_SKILLS[0];

  const pickCategory = (c: PracticeCategory | 'all'): void => {
    setCategory(c);
    setGroup('all');
    const first = PRACTICE_SKILLS.find((s) => c === 'all' || s.category === c);
    if (first && !PRACTICE_SKILLS.find((s) => s.id === activeId && (c === 'all' || s.category === c))) {
      setActiveId(first.id);
    }
  };

  const pickGroup = (g: string): void => {
    setGroup(g);
    const first = visible.find((s) => g === 'all' || s.group === g);
    const stillVisible = visible.find((s) => s.id === activeId && (g === 'all' || s.group === g));
    if (!stillVisible && first) setActiveId(first.id);
  };

  const config: GameConfig = useMemo(() => {
    const base = practiceConfigFor(active.id, settings.langs) ?? active.gameConfig;
    if (mode === 'goals') {
      return { ...base, goalsToComplete: goalCount, targetSecondsToComplete: undefined };
    }
    return { ...base, goalsToComplete: OPEN_ENDED_GOALS, targetSecondsToComplete: undefined };
  }, [active, mode, goalCount, settings.langs]);

  const onGoalComplete = (rec: CompletedGoalRecord): void => {
    const efficient = rec.score.keystrokes <= rec.score.solutionLength;
    progress.recordPracticeGoal(commandsUsed(rec.goal.solution), efficient);
  };

  // When collapsed: left panel = 0 (hidden), right = 1fr (full width)
  // When expanded: left = minmax(0, 380px), right = 1fr
  const gridCols = skillsCollapsed ? '0 1fr' : 'minmax(0, 380px) 1fr';

  return (
    <main className="mx-auto max-w-[86rem] px-6 py-10 sm:px-10">
      <h1 className="mb-6 font-sans text-3xl font-bold tracking-tight text-fg">Practice</h1>

      <div className="relative min-h-0 lg:grid lg:items-start lg:gap-8" style={{ gridTemplateColumns: gridCols }}>
        {/* Split container with absolute-positioned toggle on the seam */}
        <div className="relative min-h-0">
          {/* pick-pane: filters + the keylist of skills */}
          <div
            className={`min-w-0 transition-all duration-300 overflow-hidden ${
              skillsCollapsed ? 'w-0 opacity-0 pointer-events-none' : 'max-w-[380px]'
            }`}
            aria-hidden={skillsCollapsed}
          >
            <Deck label="category">
              <Pill active={category === 'all'} label="all" onClick={() => pickCategory('all')} />
              {PRACTICE_CATEGORIES.map((c) => (
                <Pill key={c.id} active={category === c.id} label={c.label} onClick={() => pickCategory(c.id)} />
              ))}
            </Deck>

            {category !== 'all' && groups.length > 0 && (
              <Deck label="group">
                <Pill active={group === 'all'} label="all" onClick={() => pickGroup('all')} />
                {groups.map((g) => (
                  <Pill key={g.id} active={group === g.id} label={g.label} onClick={() => pickGroup(g.id)} />
                ))}
              </Deck>
            )}

            <Deck label="mode · goals">
              {(['goals', 'timed', 'endless'] as const).map((m) => (
                <Pill key={m} active={mode === m} label={MODE_LABELS[m]} onClick={() => setMode(m)} />
              ))}
              {mode === 'goals' &&
                GOAL_COUNTS.map((n) => (
                  <Pill key={n} active={goalCount === n} label={String(n)} onClick={() => setGoalCount(n)} />
                ))}
            </Deck>

            {/* the keylist — same chain language as the lesson sidebar */}
            <div
              className="mt-6 max-h-[calc(100vh-14rem)] overflow-y-auto pr-1"
              role="listbox"
              aria-label="Skills"
            >
              <div className="keyrail">
                {visible.map((s) => {
                  const isActive = s.id === active.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      aria-current={isActive ? 'true' : undefined}
                      onClick={() => setActiveId(s.id)}
                      className={`flex w-full items-center rounded-md py-1 pl-1 pr-1.5 font-mono text-[12.5px] transition-colors ${
                        isActive ? 'bg-card text-fg' : 'text-mut hover:bg-card/60 hover:text-fg'
                      }`}
                    >
                      <span className="grid w-[18px] shrink-0 place-items-center" aria-hidden="true">
                        <span className="keynode" data-hot={isActive} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-left">{s.name}</span>
                      <span className="keychord shrink-0" aria-hidden="true">
                        {s.commands.split(/\s+/).map((k, i) => (
                          <span key={i}>{k}</span>
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Vertical divider/separator between panes */}
          <div
            className={`absolute top-0 bottom-0 right-[-2px] w-[2px] transition-opacity duration-300 ${
              skillsCollapsed ? 'opacity-0' : 'opacity-30'
            } bg-edge`}
            aria-hidden="true"
          />

          {/* Collapse/expand toggle - positioned absolutely on the seam */}
          <button
            type="button"
            onClick={() => setSkillsCollapsed(!skillsCollapsed)}
            className="absolute top-1/2 -translate-y-1/2 right-[-20px] z-10 w-8 h-8 flex items-center justify-center rounded-full border border-edge bg-card/50 text-mut hover:border-acc/40 hover:text-acc hover:bg-card transition-colors shadow-lg"
            title={skillsCollapsed ? 'Expand skills' : 'Collapse skills'}
            aria-label={skillsCollapsed ? 'Expand skills' : 'Collapse skills'}
            style={{ right: '-20px', left: 'auto', top: '50%', transform: 'translateY(-50%)' }}
          >
            {skillsCollapsed ? '›' : '‹'}
          </button>
        </div>

        {/* do-pane: the editor pinned beside the picker */}
        <aside className="mt-8 lg:sticky lg:top-14 lg:mt-0 lg:self-start lg:pr-1 min-w-0" aria-label="Editor">
          <div className="mb-3 flex items-center justify-between">
            <div className="min-w-0 truncate font-mono text-sm text-mut">
              <span className="font-semibold text-fg">{active.name}</span> —{' '}
              {mode === 'goals'
                ? `${goalCount} goals`
                : mode === 'timed'
                  ? `${TIMED_SECONDS}s on the clock`
                  : 'endless — as long as you can keep going'}
            </div>
          </div>

          <VimEditor
            key={active.id}
            config={config}
            settings={settings}
            durationSeconds={mode === 'timed' ? TIMED_SECONDS : undefined}
            onGoalComplete={onGoalComplete}
          />
        </aside>
      </div>
    </main>
  );
}

// commit-90: feat(web): Practice page

// commit-95: refactor(web): lesson sidebar collapse/expand

// commit-102: style: theme color contrast improvements

// commit-109: fix(engine): count accumulation for multi-digit

// commit-116: fix(engine): text object 'ip'/'ap' blank line hand

// commit-123: feat(web): mobile 320px responsive layout

// commit-130: feat(web): settings theme preview on hover

// commit-87: feat(web): Practice page

// commit-92: refactor(web): lesson sidebar collapse/expand

// commit-99: style: theme color contrast improvements

// commit-106: fix(engine): count accumulation for multi-digit

// commit-113: fix(engine): text object 'ip'/'ap' blank line hand

// commit-120: feat(web): mobile 320px responsive layout

// commit-127: feat(web): settings theme preview on hover

// commit-263: feat: web keyseq 93/93 winnable validation

// c86: feat(web): Practice page

// c92: refactor(web): lesson sidebar collapse/expand

// c99: style: theme color contrast improvements

// c106: fix(engine): count accumulation for multi-digit

// c113: fix(engine): text object 'ip'/'ap' blank line hand

// c120: feat(web): mobile 320px responsive layout

// c127: feat(web): settings theme preview on hover

// c263: feat: web keyseq 93/93 winnable validation
