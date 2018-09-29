import practiceDocumentsRaw from './practice-documents.json';
import scrollDocumentsRaw from './scroll-documents.json';

export interface PracticeDocument {
  id: string;
  brackets: boolean;
  /** stack the snippet belongs to: 'js' | 'ts' | 'go' | 'sql' | 'python' | 'yaml' */
  lang: string;
  text: string;
}

/** Selectable languages for the settings card (id order = preference order). */
export const LANGS: { id: string; label: string }[] = [
  { id: 'js', label: 'JavaScript' },
  { id: 'ts', label: 'TypeScript' },
  { id: 'go', label: 'Go' },
  { id: 'sql', label: 'SQL' },
  { id: 'python', label: 'Python' },
  { id: 'yaml', label: 'YAML / infra' },
];

const LANG_IDS = new Set(LANGS.map((l) => l.id));

/** A doc matches the preference when no languages are selected (= everything). */
export function matchLang(d: PracticeDocument, langs: string[]): boolean {
  return langs.length === 0 || langs.includes(d.lang);
}

/**
 * Text-shape constraints that the bracket/quote/paragraph pool kinds cannot
 * express: UpperWord adders anchor goals on uppercase words, so a document
 * must carry several (one is not enough — maxGoalsPerText goals mutate the
 * text as they complete and sparse targets make the plan drift unsolvable).
 */
export function shapePredicateFor(adders: string[]): (d: PracticeDocument) => boolean {
  if (!adders.some((a) => a.includes('UpperWord'))) return () => true;
  return (d) => (d.text.match(/\b[A-Z]{2,}\b/g) ?? []).length >= 3;
}

/** Drop unknown language ids so saved settings can never poison the picker. */
export function sanitizeLangs(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && LANG_IDS.has(x)))];
}

const practiceDocuments = practiceDocumentsRaw as PracticeDocument[];
const scrollDocuments = scrollDocumentsRaw as PracticeDocument[];

/** The 42 code documents used across practice skills and lesson playgrounds. */
export const PRACTICE_DOCUMENTS: PracticeDocument[] = practiceDocuments;

/** Long documents used by the window-scrolls skill (Ctrl+u / Ctrl+d). */
export const SCROLL_DOCUMENTS: PracticeDocument[] = scrollDocuments;

export function documentById(id: string): PracticeDocument {
  const doc =
    PRACTICE_DOCUMENTS.find((d) => d.id === id) ?? SCROLL_DOCUMENTS.find((d) => d.id === id);
  if (!doc) throw new Error(`Unknown practice document: ${id}`);
  return doc;
}

// ── Document pools (practice rotation) ──────────────────────────────────────

export type PoolKind = 'quote' | 'bracket' | 'paragraph' | 'generic' | 'scroll';

const QUOTE_RE = /["'`]/g;
const BRACKET_RE = /[()[\]{}<>]/g;

function compatible(kind: PoolKind, d: PracticeDocument): boolean {
  if (kind === 'quote') return (d.text.match(QUOTE_RE) || []).length >= 6;
  if (kind === 'bracket') return (d.text.match(BRACKET_RE) || []).length >= 10;
  if (kind === 'paragraph')
    return d.text.split('\n').filter((l) => l.trim() === '').length >= 2;
  return true;
}

/**
 * Build a rotation pool: the primary document first, then more documents in
 * corpus order, keeping the language preference when documents of that stack
 * exist (falling back to the general corpus so pools never starve). Mirrors
 * the original practice's rotation (maxGoalsPerText goals per document).
 */
export function documentPool(
  kind: PoolKind,
  primary: string,
  size = 4,
  langs: string[] = [],
  extra: (d: PracticeDocument) => boolean = () => true,
): string[] {
  const source = kind === 'scroll' ? SCROLL_DOCUMENTS : PRACTICE_DOCUMENTS;
  const pool = [primary];
  const push = (d: PracticeDocument): void => {
    if (pool.length >= size) return;
    if (d.id !== primary && !pool.includes(d.id) && compatible(kind, d) && extra(d)) pool.push(d.id);
  };
  if (langs.length > 0) for (const d of source) if (matchLang(d, langs)) push(d);
  for (const d of source) push(d);
  return pool;
}

/**
 * Primary document for a preferred language: keep the default when nothing is
 * selected or it already matches, else the first compatible doc of a selected
 * stack, else the default (graceful — the lesson keeps working).
 */
export function primaryDocFor(
  kind: PoolKind,
  preferredId: string,
  langs: string[],
  extra: (d: PracticeDocument) => boolean = () => true,
): string {
  if (langs.length === 0) return preferredId;
  const preferred = documentById(preferredId);
  if (langs.includes(preferred.lang) && extra(preferred)) return preferredId;
  const source = kind === 'scroll' ? SCROLL_DOCUMENTS : PRACTICE_DOCUMENTS;
  return source.find((d) => compatible(kind, d) && langs.includes(d.lang) && extra(d))?.id ?? preferredId;
}

/**
 * First compatible document of a selected stack, or undefined when no selected
 * stack can serve the kind. Unlike primaryDocFor this has no fallback document,
 * so real-lesson configs (whose original text is their fallback) can detect the
 * "stack cannot serve this" case and keep their authored text.
 */
export function langDocFor(
  kind: PoolKind,
  langs: string[],
  extra: (d: PracticeDocument) => boolean = () => true,
): PracticeDocument | undefined {
  if (langs.length === 0) return undefined;
  const source = kind === 'scroll' ? SCROLL_DOCUMENTS : PRACTICE_DOCUMENTS;
  return source.find((d) => compatible(kind, d) && langs.includes(d.lang) && extra(d));
}

// commit-54: feat(data): document corpus with language pools

// commit-54: feat(data): document corpus with language pools

// commit-54: feat(data): document corpus with language pools

// c53: feat(data): document corpus with language pools
