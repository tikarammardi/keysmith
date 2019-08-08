// /stats — where muscle memory becomes visible. Streak hero, activity
// heatmap, the mastery keyboard (XP heat on the keys you actually press),
// and the full 76-command catalog with per-command levels.

import { COMMAND_GROUPS, ALL_COMMANDS, KEYBOARD_ROWS, COMBO_COMMANDS } from '../data/commands';
import type { BoardKey } from '../data/commands';
import { LESSON_LIST } from '../data/lessons';
import { longestStreak, currentStreak, localDateKey, useProgress } from '../store/progress';
import { KeyCap } from '../components/KeyCap';

function buildHeatmap(goalsByDay: Record<string, number>): { date: string; count: number }[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - (today.getDay() + 15 * 7)); // 16 weeks back to Sunday
  const days: { date: string; count: number }[] = [];
  for (let i = 0; i < 16 * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    if (d > today) break;
    const key = localDateKey(d);
    days.push({ date: key, count: goalsByDay[key] ?? 0 });
  }
  return days;
}

const HEAT_CLS = ['bg-card', 'bg-ember-1', 'bg-ember-2', 'bg-ember-3', 'bg-ember'];

function heatCls(count: number): string {
  if (count <= 0) return HEAT_CLS[0];
  if (count === 1) return HEAT_CLS[1];
  if (count <= 3) return HEAT_CLS[2];
  if (count <= 6) return HEAT_CLS[3];
  return HEAT_CLS[4];
}

/** heat steps for a physical key: share of XP across everything the key triggers */
const BOARD_CLS = [
  'border-edge/60 bg-panel/40 text-mut',
  'border-ember-1 bg-ember-1 text-fg',
  'border-ember-1 bg-ember-2 text-fg',
  'border-ember-2 bg-ember-3 text-fg',
  'border-acc bg-acc text-onacc',
];

function boardCls(points: number): string {
  if (points <= 0) return BOARD_CLS[0];
  if (points <= 2) return BOARD_CLS[1];
  if (points <= 7) return BOARD_CLS[2];
  if (points <= 19) return BOARD_CLS[3];
  return BOARD_CLS[4];
}

function Counter({ label, value, sub }: { label: string; value: string; sub?: string }): React.JSX.Element {
  return (
    <div className="rounded-xl border border-edge bg-card/50 p-5">
      <div className="font-mono text-[11px] uppercase tracking-widest text-mut">{label}</div>
      <div className="mt-2 font-sans text-2xl font-bold text-fg">
        {value}
        {sub && <span className="ml-1 font-mono text-sm font-normal text-mut">{sub}</span>}
      </div>
    </div>
  );
}

function BoardTitle({ title }: { title: string }): React.JSX.Element {
  return <div className="mb-4 font-mono text-[11px] font-bold uppercase tracking-widest text-acc">{title}</div>;
}

/** a physical key: proportional flex width from `w`, fill = heat across its ids */
function BoardKeycap({ k, points, ids }: { k: BoardKey; points: number; ids: string[] }): React.JSX.Element {
  const label = k.label;
  const w = k.w ?? 1;
  return (
    <div
      title={ids.length > 0 ? `${ids.join(' · ')}${points > 0 ? ` — ${points} answers` : ''}` : undefined}
      style={{ flexGrow: w }}
      className={`flex h-9 min-w-8 items-center justify-center rounded-md border font-mono text-[11px] uppercase transition-colors ${boardCls(points)}`}
    >
      <span className="truncate">{label}</span>
    </div>
  );
}

export function StatsPage(): React.JSX.Element {
  const { completedLessons, totalPracticeGoals, totalLessonGoals, xp, goalsByDay } = useProgress();

  const todayKey = localDateKey(new Date());
  const todayCount = goalsByDay[todayKey] ?? 0;
  const streak = longestStreak(goalsByDay);
  const now = currentStreak(goalsByDay);
  const practiced = ALL_COMMANDS.filter((c) => (xp[c] ?? 0) > 0).length;
  const days = buildHeatmap(goalsByDay);
  // pad to full weeks for the grid
  const padded = [...days];
  while (padded.length % 7 !== 0) padded.push({ date: '', count: 0 });
  const weeks: { date: string; count: number }[][] = [];
  for (let i = 0; i < padded.length; i += 7) weeks.push(padded.slice(i, i + 7));
  const pointsOf = (ids: string[]): number => ids.reduce((n, id) => n + (xp[id] ?? 0), 0);

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="mb-1 font-sans text-3xl font-bold tracking-tight text-fg">Stats</h1>
      <p className="mb-6 font-mono text-xs text-mut">
        No account, no server — this is your browser's own log of what your hands learned.
      </p>

      {/* streak hero + counters */}
      <div className="mb-3 flex items-center gap-4 rounded-xl border border-ember-1 bg-card/70 p-5">
          <span aria-hidden className="text-4xl">
            🔥
          </span>
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-mut">current streak</div>
            <div className="mt-1 font-sans text-2xl font-bold text-fg">
              {now}
              <span className="ml-1 font-mono text-sm font-normal text-mut">{now === 1 ? 'day' : 'days'}</span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-mut">
              best so far {streak} · {todayCount > 0 ? `${todayCount} logged today` : 'nothing yet today'}
            </div>
          </div>
        </div>
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Counter label="practice goals" value={String(totalPracticeGoals)} />
        <Counter label="lesson goals" value={String(totalLessonGoals)} />
        <Counter label="lessons done" value={String(completedLessons.length)} sub={`of ${LESSON_LIST.length}`} />
        <Counter label="commands reached" value={String(practiced)} sub={`of ${ALL_COMMANDS.length}`} />
      </div>

      {/* heatmap */}
      <div className="mb-10 rounded-xl border border-edge bg-card/50 p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <BoardTitle title="last 16 weeks · goals per day" />
          <div className="flex items-center gap-1.5 font-mono text-[10px] text-mut">
            less
            {HEAT_CLS.map((cls, i) => (
              <span key={i} className={`h-3 w-3 rounded-[3px] ${cls}`} title={String(i)} />
            ))}
            more
          </div>
        </div>
        <div className="flex gap-[3px] overflow-x-auto pb-1">
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-[3px]">
              {week.map((d, di) => (
                <div
                  key={di}
                  title={d.date ? `${d.date}: ${d.count} goal${d.count === 1 ? '' : 's'}` : undefined}
                  className={`h-3 w-3 shrink-0 rounded-[3px] ${d.date && d.date === todayKey ? 'ring-1 ring-acc' : ''} ${d.date ? heatCls(d.count) : 'bg-transparent'}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* mastery keyboard */}
      <div className="mb-10 overflow-hidden rounded-xl border border-edge bg-card/50 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <BoardTitle title="mastery keyboard · heat = answers per key" />
          <div className="font-mono text-[10px] text-mut">{practiced}/{ALL_COMMANDS.length} commands touched</div>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="flex min-w-[560px] flex-col gap-1.5">
            {KEYBOARD_ROWS.map((row, ri) => (
              <div key={ri} className="flex gap-1.5">
                {row.map((k, ki) => (
                  <BoardKeycap key={ki} k={k} points={pointsOf(k.ids)} ids={k.ids} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-edge/50 pt-4">
          <span className="mr-1 font-mono text-[10px] uppercase tracking-widest text-mut">combos</span>
          {COMBO_COMMANDS.map((c) => {
            const p = pointsOf([c]);
            return (
              <span
                key={c}
                title={p > 0 ? `${c} — ${p} answers` : undefined}
                className={`keychord ${p > 0 ? 'text-fg' : 'text-mut opacity-60'}`}
              >
                {c}
              </span>
            );
          })}
        </div>
        <div className="mt-3 flex items-center gap-2 font-mono text-[10px] text-mut">
          <span aria-hidden className="h-2.5 w-2.5 rounded border border-edge/60 bg-panel/40" /> untouched
          <span aria-hidden className="h-2.5 w-2.5 rounded bg-ember-1" /> warmed
          <span aria-hidden className="h-2.5 w-2.5 rounded bg-ember-2" /> practiced
          <span aria-hidden className="h-2.5 w-2.5 rounded bg-ember-3" /> drilled
          <span aria-hidden className="h-2.5 w-2.5 rounded bg-acc" /> mastered
        </div>
      </div>

      {/* full catalog */}
      <div className="space-y-6">
        {COMMAND_GROUPS.map((group) => {
          const touched = group.commands.filter((c) => (xp[c] ?? 0) > 0).length;
          return (
            <div key={group.id} className="rounded-xl border border-edge bg-card/50 p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <BoardTitle title={group.name} />
                <div className="font-mono text-[10px] text-mut">
                  {touched}/{group.commands.length} touched
                </div>
              </div>
              <div className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                {group.commands.map((cmd) => {
                  const points = xp[cmd] ?? 0;
                  const level = Math.min(10, 1 + Math.floor(points / 10));
                  return (
                    <div key={cmd} className="flex items-center gap-3">
                      <KeyCap k={cmd} />
                      <div className="min-w-0 flex-1">
                        <div className="h-1.5 overflow-hidden rounded-full bg-panel">
                          <div
                            className={`h-full rounded-full ${points > 0 ? 'bg-acc' : 'bg-transparent'}`}
                            style={{ width: `${points > 0 ? Math.min(100, (points / 50) * 100) : 0}%` }}
                          />
                        </div>
                      </div>
                      <div className="w-14 text-right font-mono text-[11px] text-mut">
                        {points > 0 ? `lvl ${level}` : '—'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}

// commit-92: feat(web): Stats page

// commit-89: feat(web): Stats page

// c88: feat(web): Stats page
