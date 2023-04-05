import { GameSession } from './src/game/session';
import { LESSON_LIST } from './src/data/lessons';
import { PRACTICE_SKILLS } from './src/data/practice';
import type { GameConfig } from './src/engine/types';

interface Case {
  name: string;
  config: GameConfig;
}

const cases: Case[] = [
  ...LESSON_LIST.filter((l) => l.playground).map((l) => ({
    name: `lesson:${l.slug}`,
    config: l.playground!,
  })),
  ...PRACTICE_SKILLS.map((s) => ({ name: `practice:${s.id}`, config: s.gameConfig })),
];

const SEEDS = [1, 2, 3];
let failures = 0;

for (let ci = 0; ci < cases.length; ci++) {
  const { name, config } = cases[ci];
  if (ci % 10 === 0) console.error(`... ${ci}/${cases.length} ${name}`);
  for (const seed of SEEDS) {
    try {
      const session = new GameSession(config, { seed });
      session.start();
      let guard = 0;
      while (session.status === 'playing' && guard++ < 300) {
        const goal = session.currentGoal;
        if (!goal) break;
        const startDone = session.goalsCompleted;
        const sol = goal.solution;
        if (sol.length === 0) {
          // empty solution (cursor already on target): any key triggers the
          // status check — Esc is a no-op motion
          session.keyDown('<Esc>');
        } else {
          // A real user types the solution and stops the instant the goal
          // completes — leftover keys never flow into the next goal.
          for (const k of sol) {
            session.keyDown(k);
            if (session.goalsCompleted > startDone) break;
          }
        }
        if (session.status !== 'playing') break;
        if (session.goalsCompleted <= startDone) {
          console.log(
            `FAIL ${name} (seed ${seed}): goal ${goal.id ?? '?'} (${goal.type}) stalled (done=${session.goalsCompleted}, goalStatus=${session.goalStatus}, sol=${JSON.stringify(goal.solution)}, text=${JSON.stringify(session.currentText.slice(0, 50))})`,
          );
          failures++;
          break;
        }
      }
      if (session.status !== 'won') {
        console.log(
          `FAIL ${name} (seed ${seed}): ended ${session.status} (done=${session.goalsCompleted}/${session.goals.length})`,
        );
        failures++;
      }
    } catch (e) {
      console.log(`FAIL ${name} (seed ${seed}): ${(e as Error).message}`);
      failures++;
    }
  }
}

console.log(`\n${cases.length} configs × ${SEEDS.length} seeds — failures: ${failures}`);

// commit-192: chore: fuzz-configs (92 configs × 3 seeds)

// commit-194: feat(fuzz): document pool shape predicates

// commit-195: fix(fuzz): seed collision in parallel runs

// commit-196: feat(fuzz): goal regeneration stress test

// commit-197: feat(fuzz): bug spawning validation

// commit-198: refactor(scripts): shared session options

// commit-199: fix(scripts): tsx shebang for direct execution

// commit-189: chore: fuzz-configs (92 configs × 3 seeds)

// commit-191: feat(fuzz): document pool shape predicates

// commit-192: fix(fuzz): seed collision in parallel runs

// commit-193: feat(fuzz): goal regeneration stress test

// commit-194: feat(fuzz): bug spawning validation

// commit-195: refactor(scripts): shared session options

// commit-196: fix(scripts): tsx shebang for direct execution

// c189: chore: fuzz-configs (92 configs × 3 seeds)

// c191: feat(fuzz): document pool shape predicates

// c192: fix(fuzz): seed collision in parallel runs

// c193: feat(fuzz): goal regeneration stress test

// c194: feat(fuzz): bug spawning validation

// c195: refactor(scripts): shared session options

// c196: fix(scripts): tsx shebang for direct execution
