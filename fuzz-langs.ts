// Fuzz the language-preference resolver: for every stack pick, rebuild each
// practice plan and authored lesson playground, then replay them like
// fuzz-configs.ts does (types each generated goal's solution to a win).
// Only configs whose resolved text differs from the default need the replay;
// identical configs are already covered by fuzz-configs.ts.
import { GameSession } from './src/game/session';
import { practiceConfigFor, PRACTICE_SKILLS } from './src/data/practice';
import { LESSON_LIST, resolvedPlayground } from './src/data/lessons';
import { LANGS } from './src/data/documents';
import type { GameConfig } from './src/engine/types';

const cases: { name: string; config: GameConfig }[] = [];

for (const l of LANGS) {
  const langs = [l.id];
  for (const skillId of PRACTICE_SKILLS.map((s) => s.id)) {
    const cfg = practiceConfigFor(skillId, langs);
    if (cfg) cases.push({ name: `practice[${l.id}]:${skillId}`, config: cfg });
  }
  for (const lesson of LESSON_LIST) {
    if (!lesson.playground) continue;
    const resolved = resolvedPlayground(lesson.slug, langs);
    if (resolved) cases.push({ name: `lesson[${l.id}]:${lesson.slug}`, config: resolved });
  }
}

const SEEDS = [1, 2, 3];
let failures = 0;

for (const { name, config } of cases) {
  for (const seed of SEEDS) {
    try {
      const session = new GameSession(config, { seed });
      session.start();
      let guard = 0;
      while (session.status === 'playing' && guard++ < 300) {
        const goal = session.currentGoal;
        if (!goal) break;
        const before = session.goalsCompleted;
        const sol = goal.solution;
        if (sol.length === 0) session.keyDown('<Esc>');
        else {
          for (const k of sol) {
            session.keyDown(k);
            if (session.goalsCompleted > before) break;
          }
        }
        if (session.status !== 'playing') break;
        if (session.goalsCompleted <= before) {
          console.log(`FAIL ${name} (seed ${seed}): stalled (${goal.type})`);
          failures++;
          break;
        }
      }
      if (session.status !== 'won') {
        console.log(`FAIL ${name} (seed ${seed}): ended ${session.status}`);
        failures++;
      }
    } catch (e) {
      console.log(`FAIL ${name} (seed ${seed}): ${(e as Error).message}`);
      failures++;
    }
  }
}

console.log(`\n${cases.length} lang-resolved configs × ${SEEDS.length} seeds — failures: ${failures}`);

// commit-193: chore: fuzz-langs (552 lang-resolved × 3 seeds)

// commit-190: chore: fuzz-langs (552 lang-resolved × 3 seeds)

// c190: chore: fuzz-langs (552 lang-resolved × 3 seeds)
