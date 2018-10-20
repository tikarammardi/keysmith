import skillsRaw from './practice-skills.json';
import {
  documentById,
  documentPool,
  primaryDocFor,
  shapePredicateFor,
  type PoolKind,
} from './documents';
import type { GameConfig } from '../engine/types';

/**
 * The 43 practice skills, extracted verbatim from the original bundle
 * (module 56179 map `d` in 9124.js). The original gated 34 of them behind a
 * purchase — there is no paywall here, so all 43 are free.
 *
 * Each skill gets a gameConfig built from the extracted practice document
 * corpus (research/rsc/practice-documents.json) and the matching goal adder(s).
 * Like the original, practice rotates to a new document every
 * `maxGoalsPerText` goals (documentPool + maxGoalsPerText on the config).
 */
export type PracticeCategory =
  | 'movement'
  | 'insertion'
  | 'editing'
  | 'text-objects'
  | 'visual';

export const PRACTICE_CATEGORIES: { id: PracticeCategory; label: string }[] = [
  { id: 'movement', label: 'movement' },
  { id: 'insertion', label: 'insertion' },
  { id: 'editing', label: 'editing' },
  { id: 'text-objects', label: 'text objects' },
  { id: 'visual', label: 'visual' },
];

/**
 * Sub-groups per category, with labels and membership extracted verbatim from
 * the original's practice page (REA capture ev of 2026-10-18: the live page
 * renders a second chip row inside each category — e.g. movement →
 * "Basic & word movement" / "Within a line" / "Vertical movement" / "Search").
 * Our earlier build flattened these into one level, which made the list feel
 * mismatched (see LEARNINGS §3.12).
 */
export interface PracticeGroup {
  id: string;
  label: string;
  skills: string[];
}

export const PRACTICE_GROUPS: Record<PracticeCategory, PracticeGroup[]> = {
  movement: [
    { id: 'basic-word-movement', label: 'Basic & word movement', skills: ['basic-movement', 'word-movement', 'upper-word-movement'] },
    { id: 'within-line', label: 'Within a line', skills: ['line-ends', 'find-character', 'till-character'] },
    { id: 'vertical-movement', label: 'Vertical movement', skills: ['relative-line-jumps', 'absolute-line-jumps', 'paragraph-jumps', 'window-scrolls'] },
    { id: 'search', label: 'Search', skills: ['search', 'repeat-search', 'quick-word-search'] },
  ],
  insertion: [
    { id: 'insert-append', label: 'Insert & append', skills: ['insert-mode', 'insert-at-line-ends', 'open-lines'] },
  ],
  editing: [
    { id: 'characters-words', label: 'Characters & words', skills: ['small-edits', 'delete-words', 'change-words'] },
    { id: 'lines', label: 'Lines', skills: ['line-edits', 'delete-multiple-lines', 'copy-paste-lines'] },
  ],
  'text-objects': [
    { id: 'words', label: 'Words', skills: ['delete-inside-word', 'delete-inside-upper-word', 'delete-around-word', 'change-inside-word'] },
    { id: 'quotes', label: 'Quotes', skills: ['delete-inside-quotes', 'delete-around-quotes', 'change-inside-quotes', 'change-around-quotes'] },
    { id: 'brackets', label: 'Brackets', skills: ['delete-inside-brackets', 'delete-around-brackets', 'change-inside-brackets', 'change-around-brackets'] },
    { id: 'paragraphs', label: 'Paragraphs', skills: ['delete-inside-paragraph', 'delete-around-paragraph', 'change-inside-paragraph'] },
  ],
  visual: [
    { id: 'character-selections', label: 'Character selections', skills: ['visual-mode', 'visual-operators', 'visual-switch-end'] },
    { id: 'line-selections', label: 'Line selections', skills: ['visual-line-mode', 'visual-line-operators', 'visual-line-switch-end'] },
  ],
};

/** derived skill → its sub-group (empty string when the skill is not grouped). */
const GROUP_ID_BY_SKILL: Record<string, string> = {};
for (const cat of Object.keys(PRACTICE_GROUPS) as PracticeCategory[]) {
  for (const g of PRACTICE_GROUPS[cat]) {
    for (const id of g.skills) GROUP_ID_BY_SKILL[id] = g.id;
  }
}

/** derived skill → category (from group membership, single source of truth). */
const CATEGORY_ID_BY_SKILL: Record<string, PracticeCategory> = {};
for (const cat of Object.keys(PRACTICE_GROUPS) as PracticeCategory[]) {
  for (const g of PRACTICE_GROUPS[cat]) {
    for (const id of g.skills) CATEGORY_ID_BY_SKILL[id] = cat;
  }
}

export interface PracticeSkill {
  id: string;
  name: string;
  commands: string;
  category: PracticeCategory;
  /** sub-group id within the category, from PRACTICE_GROUPS ('' if ungrouped). */
  group: string;
  gameConfig: GameConfig;
}

interface SkillMeta {
  id: string;
  name: string;
  commands: string;
}

const SKILL_META = skillsRaw as SkillMeta[];

/** skill id → goal adders (engine adder registry names) + document kind + primary doc */
const SKILL_PLANS: Record<string, { adders: string[]; kind: PoolKind; doc: string }> = {
  'basic-movement': { adders: ['CloseStrategyAdder'], kind: 'generic', doc: 'morning-playlist' },
  'word-movement': { adders: ['WordsStrategyAdder'], kind: 'generic', doc: 'shopping-cart' },
  'upper-word-movement': { adders: ['WORDSStrategyAdder'], kind: 'generic', doc: 'weather-report' },
  'line-ends': { adders: ['LineEndsStrategyAdder'], kind: 'generic', doc: 'image-preview' },
  'find-character': { adders: ['FindCharAdder'], kind: 'generic', doc: 'reading-list' },
  'till-character': { adders: ['TillCharAdder'], kind: 'generic', doc: 'train-journey' },
  'insert-mode': { adders: ['InsertGoalAdder'], kind: 'generic', doc: 'request-cache' },
  'insert-at-line-ends': { adders: ['InsertGoalAdder'], kind: 'generic', doc: 'work-queue' },
  'open-lines': { adders: ['OpenLineAdder'], kind: 'generic', doc: 'map-markers' },
  'small-edits': {
    adders: ['DeleteCharAdder', 'ReplaceCharAdder', 'SubstituteGoalAdder'],
    kind: 'generic',
    doc: 'theme-palette',
  },
  'delete-words': { adders: ['DeleteWordAdder'], kind: 'generic', doc: 'scoreboard' },
  'change-words': { adders: ['ChangeWordAdder'], kind: 'generic', doc: 'photo-export' },
  'line-edits': {
    adders: ['DeleteLineAdder', 'ChangeLineAdder', 'DeleteRestOfLineAdder'],
    kind: 'generic',
    doc: 'notification-copy',
  },
  'delete-multiple-lines': { adders: ['DeleteMultipleLinesAdder'], kind: 'generic', doc: 'file-labels' },
  'copy-paste-lines': { adders: ['CopyPasteLineAdder'], kind: 'generic', doc: 'search-labels' },
  'relative-line-jumps': { adders: ['CountJKAdder'], kind: 'generic', doc: 'retry-delays' },
  'absolute-line-jumps': { adders: ['LineJumpsAdder'], kind: 'generic', doc: 'chart-bands' },
  'paragraph-jumps': { adders: ['ParagraphJumpsAdder'], kind: 'paragraph', doc: 'spacing-scale' },
  'window-scrolls': { adders: ['WindowScrollsAdder'], kind: 'scroll', doc: 'scroll-task-list' },
  'search': { adders: ['SearchAdder'], kind: 'generic', doc: 'user-search' },
  'repeat-search': { adders: ['RepeatSearchAdder'], kind: 'generic', doc: 'result-search' },
  'quick-word-search': { adders: ['StarMotionAdder'], kind: 'generic', doc: 'config-search' },
  'delete-inside-word': { adders: ['DeleteInsideWordAdder'], kind: 'generic', doc: 'playlist-search' },
  'delete-inside-upper-word': { adders: ['DeleteInsideUpperWordAdder'], kind: 'generic', doc: 'upload-search' },
  'delete-around-word': { adders: ['DeleteAroundWordAdder'], kind: 'generic', doc: 'order-search' },
  'change-inside-word': { adders: ['ChangeInsideWordAdder'], kind: 'generic', doc: 'canvas-search' },
  'delete-inside-paragraph': { adders: ['DeleteInsideParagraphAdder'], kind: 'paragraph', doc: 'queue-paragraphs' },
  'delete-around-paragraph': { adders: ['DeleteAroundParagraphAdder'], kind: 'paragraph', doc: 'cache-paragraphs' },
  'change-inside-paragraph': { adders: ['ChangeInsideParagraphAdder'], kind: 'paragraph', doc: 'screen-paragraphs' },
  'delete-inside-quotes': { adders: ['DeleteInsideQuotesAdder'], kind: 'quote', doc: 'pet-names' },
  'delete-around-quotes': { adders: ['DeleteAroundQuotesAdder'], kind: 'quote', doc: 'menu-labels' },
  'change-inside-quotes': { adders: ['ChangeInsideQuotesAdder'], kind: 'quote', doc: 'request-methods' },
  'change-around-quotes': { adders: ['ChangeAroundQuotesAdder'], kind: 'quote', doc: 'tiny-labels' },
  'delete-inside-brackets': { adders: ['DeleteInsideBracketsAdder'], kind: 'bracket', doc: 'message-search' },
  'delete-around-brackets': { adders: ['DeleteAroundBracketsAdder'], kind: 'bracket', doc: 'route-search' },
  'change-inside-brackets': { adders: ['ChangeInsideBracketsAdder'], kind: 'bracket', doc: 'sensor-search' },
  'change-around-brackets': { adders: ['ChangeAroundBracketsAdder'], kind: 'bracket', doc: 'cache-entry-search' },
  'visual-mode': { adders: ['VisualSelectAdder'], kind: 'generic', doc: 'task-lifecycle' },
  'visual-operators': { adders: ['VisualOperatorsAdder'], kind: 'generic', doc: 'vector-imports' },
  'visual-switch-end': { adders: ['VisualSwitchEndAdder'], kind: 'generic', doc: 'axis-imports' },
  'visual-line-mode': { adders: ['VisualLineSelectAdder'], kind: 'generic', doc: 'point-fields' },
  'visual-line-operators': { adders: ['VisualLineOperatorsAdder'], kind: 'generic', doc: 'frame-bounds' },
  'visual-line-switch-end': { adders: ['VisualLineSwitchEndAdder'], kind: 'generic', doc: 'bit-pattern' },
};

const GOALS_PER_SESSION = 12;
const MAX_GOALS_PER_TEXT = 4;

function buildPracticeConfig(
  meta: SkillMeta,
  plan: { adders: string[]; kind: PoolKind; doc: string },
  docId: string,
  langs: string[],
): GameConfig {
  const doc = documentById(docId);
  const shape = shapePredicateFor(plan.adders);
  const poolIds = documentPool(plan.kind, docId, 4, langs, shape);
  return {
    id: `practice-${meta.id}`,
    version: '0.0.1',
    text: doc.text,
    goalsToComplete: GOALS_PER_SESSION,
    targetSecondsToComplete: 60,
    goalAdders: plan.adders,
    parTimePerKeystroke: 250,
    documentPoolTexts: poolIds.map((id) => documentById(id).text),
    maxGoalsPerText: MAX_GOALS_PER_TEXT,
  };
}

function configFor(meta: SkillMeta): GameConfig {
  const plan = SKILL_PLANS[meta.id];
  if (!plan) throw new Error(`No practice plan for skill: ${meta.id}`);
  return buildPracticeConfig(meta, plan, plan.doc, []);
}

/**
 * A skill's config rebuilt for a language preference (from settings.langs):
 * the primary doc (and rotation) follow the selected stacks when they can,
 * gracefully falling back to the authored default. undefined = unknown skill.
 */
export function practiceConfigFor(skillId: string, langs: string[]): GameConfig | undefined {
  const plan = SKILL_PLANS[skillId];
  const meta = SKILL_META.find((m) => m.id === skillId);
  if (!plan || !meta) return undefined;
  const docId = primaryDocFor(plan.kind, plan.doc, langs, shapePredicateFor(plan.adders));
  return buildPracticeConfig(meta, plan, docId, langs);
}

export const PRACTICE_SKILLS: PracticeSkill[] = SKILL_META.map((meta) => ({
  ...meta,
  category: CATEGORY_ID_BY_SKILL[meta.id] ?? 'movement',
  group: GROUP_ID_BY_SKILL[meta.id] ?? '',
  gameConfig: configFor(meta),
}));

// commit-57: feat(data): practice config builder with language 

// commit-57: feat(data): practice config builder with language 

// commit-57: feat(data): practice config builder with language 

// c56: feat(data): practice config builder with language 
