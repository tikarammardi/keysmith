import { describe, it, expect } from 'vitest';
import { GameSession, scoreGoal } from '../session';
import { GoalBuilder } from '../../engine/goalBuilder';
import type { GameConfig, Goal } from '../../engine/types';

function configOf(partial: Partial<GameConfig> & { text: string }): GameConfig {
  return {
    id: 'test',
    version: '1',
    goalsToComplete: 10,
    ...partial,
  };
}

/** Replay a goal's recorded solution into a live session, stopping the
 *  moment the goal completes — a real user never keeps typing the leftover
 *  keys into the next goal (goals whose target equals the starting cursor
 *  complete on their first keypress, faithfully). */
function replay(session: GameSession, goal: Goal): void {
  const startDone = session.goalsCompleted;
  if (goal.solution.length === 0) {
    // cursor already on target: any key triggers the status check
    session.keyDown('<Esc>');
    return;
  }
  for (const k of goal.solution) {
    session.keyDown(k);
    if (session.goalsCompleted > startDone) break;
  }
}

describe('GoalBuilder → GameSession round-trip', () => {
  it('cursor_position: recorded motion solution replays to the target', () => {
    const builder = GoalBuilder.fromText('hello world\nfoo bar baz');
    builder.navigateToPosition({ x: 4, y: 1 });
    const goal = builder.toGoal('cursor_position');
    expect(goal.target).toEqual({ x: 4, y: 1 });
    expect(goal.solution.length).toBeGreaterThan(0);

    const session = new GameSession(
      configOf({ text: 'hello world\nfoo bar baz', hardCodedGoals: [goal] }),
      { seed: 42 },
    );
    session.start();
    replay(session, goal);
    expect(session.status).toBe('won');
    expect(session.goalsCompleted).toBe(1);
    expect(session.state.cursor.x).toBe(4);
    expect(session.state.cursor.y).toBe(1);
  });

  it('insert_text: builder insert goal replays to the expected code', () => {
    const builder = GoalBuilder.fromText('hello world');
    builder.applyKeys(['i']);
    builder.insertText('NEW');
    builder.applyKeys(['Escape']);
    const goal = builder.toGoal('insert_text');
    expect(goal.expectedCode).toBe('NEWhello world');
    expect(goal.textToInsert).toBe('NEW');
    // `i` at column 0 puts the cursor at x=-1 (faithful insert model)
    expect(goal.target).toEqual({ x: -1, y: 0 });

    const session = new GameSession(
      configOf({ text: 'hello world', hardCodedGoals: [goal] }),
      { seed: 1 },
    );
    session.start();
    replay(session, goal);
    expect(session.status).toBe('won');
    expect(session.currentText).toBe('NEWhello world');
  });

  it('delete_within_line: dw goal replays and deletes the word', () => {
    const builder = GoalBuilder.fromText('hello world');
    builder.setCode('hello world');
    builder.applyKeys(['d', 'w']);
    const goal = builder.toGoal('delete_within_line');
    // vim `dw` deletes the word PLUS the trailing whitespace
    expect(goal.deletedWord).toBe('hello ');
    expect(goal.expectedCode).toBe('world');

    const session = new GameSession(
      configOf({ text: 'hello world', hardCodedGoals: [goal] }),
      { seed: 1 },
    );
    session.start();
    replay(session, goal);
    expect(session.status).toBe('won');
    expect(session.currentText).toBe('world');
  });

  it('multi-goal hardCoded chain replays in sequence', () => {
    const builder = GoalBuilder.fromText('alpha beta gamma');
    builder.applyKeys(['d', 'w']); // deletes 'alpha '
    const g1 = builder.toGoal('delete_within_line');
    builder.clearSolution();
    builder.applyKeys(['f', 'a']); // jump to 'a' of gamma
    const g2 = builder.toGoal('cursor_position');

    const session = new GameSession(
      configOf({ text: 'alpha beta gamma', hardCodedGoals: [g1, g2] }),
      { seed: 3 },
    );
    session.start();
    replay(session, g1);
    expect(session.goalsCompleted).toBe(1);
    replay(session, g2);
    expect(session.goalsCompleted).toBe(2);
    expect(session.status).toBe('won');
  });

  it('adder-generated chain (InsertGoalAdder) replays to a win', () => {
    const session = new GameSession(
      configOf({
        text: 'const greeting = "hello world";\nconst farewell = "goodbye cruel world";',
        goalAdders: ['InsertGoalAdder'],
        goalsToComplete: 5,
      }),
      { seed: 99 },
    );
    session.start();
    for (let i = 0; i < session.goals.length; i++) {
      replay(session, session.goals[i]);
      expect(session.goalsCompleted).toBe(i + 1);
    }
    expect(session.status).toBe('won');
  });

  it('mixed adder chain (delete + substitute + close) replays to a win', () => {
    const session = new GameSession(
      configOf({
        text: 'function calculateSum(items, offset) {\n  const total = items.reduce((acc, cur) => acc + cur, offset);\n  return total;\n}',
        goalAdders: ['DeleteCharAdder', 'SubstituteGoalAdder', 'CloseStrategyAdder'],
        goalsToComplete: 6,
      }),
      { seed: 7 },
    );
    session.start();
    for (let i = 0; i < session.goals.length; i++) {
      replay(session, session.goals[i]);
      expect(session.goalsCompleted).toBe(i + 1);
    }
    expect(session.status).toBe('won');
  });

  it('text-object adder chain (brackets + quotes + paragraph) replays to a win', () => {
    const session = new GameSession(
      configOf({
        text: [
          'const user = { name: "ada", age: 36 };',
          '',
          'const items = [1, 2, 3];',
          "const tag = 'single quoted';",
          '',
          'First paragraph line.',
          'Second paragraph line.',
          '',
          'const msg = `hello world`;',
          'const other = "second quote";',
          '',
          'const fn = (x) => x + 1;',
        ].join('\n'),
        goalAdders: [
          'DeleteInsideBracketsAdder',
          'ChangeInsideQuotesAdder',
          'DeleteInsideParagraphAdder',
          'DeleteAroundWordAdder',
        ],
        goalsToComplete: 8,
      }),
      { seed: 11 },
    );
    session.start();
    for (let i = 0; i < session.goals.length; i++) {
      replay(session, session.goals[i]);
      expect(session.goalsCompleted).toBe(i + 1);
    }
    expect(session.status).toBe('won');
  });

  it('multi-line delete + visual adders replay to a win', () => {
    const session = new GameSession(
      configOf({
        text: [
          'function greet(name) {',
          '  const msg = "hi " + name;',
          '  console.log(msg);',
          '  return msg;',
          '}',
          '',
          'function farewell(name) {',
          '  const msg = "bye " + name;',
          '  console.log(msg);',
          '  return msg;',
          '}',
          '',
        ].join('\n'),
        goalAdders: ['DeleteMultipleLinesAdder', 'VisualOperatorsAdder'],
        goalsToComplete: 6,
      }),
      { seed: 5 },
    );
    session.start();
    for (let i = 0; i < session.goals.length; i++) {
      replay(session, session.goals[i]);
      expect(session.goalsCompleted).toBe(i + 1);
    }
    expect(session.status).toBe('won');
  });

  it('failed delete regenerates/skips the goal and resets the text', () => {
    const builder = GoalBuilder.fromText('hello world');
    builder.setCode('hello world');
    builder.applyKeys(['d', 'w']);
    const goal = builder.toGoal('delete_within_line');

    const session = new GameSession(
      configOf({ text: 'hello world', hardCodedGoals: [goal], nextGoalStrategy: 'hardCoded' }),
      { seed: 1 },
    );
    session.start();
    // delete the wrong word: dd removes the whole line → off track
    session.keyDown('d');
    session.keyDown('d');
    expect(session.failures).toBe(1);
    expect(session.currentText).toBe('hello world'); // reset to goal start
    expect(session.status).toBe('playing');
    // now replay the correct solution
    replay(session, goal);
    expect(session.status).toBe('won');
  });
});

describe('scoring (exact original formula)', () => {
  const goal = { type: 'delete_within_line', solution: ['d', 'w'] } as Goal;
  const config = configOf({ text: 'x' });

  it('withinKeys && onTime → perfect (100)', () => {
    const s = scoreGoal(goal, config, 100, 2);
    expect(s.grade).toBe('perfect');
    expect(s.points).toBe(100);
  });

  it('withinKeys only → great (70)', () => {
    const s = scoreGoal(goal, config, 5000, 2);
    expect(s.grade).toBe('great');
    expect(s.points).toBe(70);
  });

  it('onTime only → great (70)', () => {
    const s = scoreGoal(goal, config, 100, 9);
    expect(s.grade).toBe('great');
  });

  it('neither → good (40)', () => {
    const s = scoreGoal(goal, config, 5000, 9);
    expect(s.grade).toBe('good');
    expect(s.points).toBe(40);
  });

  it('time threshold is 0.3 * solLen + 0.3 seconds', () => {
    // solLen 2 → threshold 0.9s; 899ms is on time, 901ms is not
    const fast = scoreGoal(goal, config, 899, 9);
    const slow = scoreGoal(goal, config, 901, 9);
    expect(fast.grade).toBe('great'); // onTime only
    expect(slow.grade).toBe('good'); // neither
  });
});

// commit-51: test(game): GameSession unit tests

// commit-51: test(game): GameSession unit tests

// commit-51: test(game): GameSession unit tests

// commit-51: test(game): GameSession unit tests

// c50: test(game): GameSession unit tests
