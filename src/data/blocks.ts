import type { GameConfig } from '../engine/types';
import type { Pos } from '../engine/types';

/**
 * Block/inline types mirror the RSC payload schema extracted in
 * research/rsc/lesson-content.json (the original site serializes lesson
 * prose as a list of typed blocks).
 */
export type Inline =
  | string
  | {
      inline: string; // 'strong' | 'em' | 'code' | 'kbd' | 'a' | 'span' | 'mark' …
      text: string;
      href?: string;
      className?: string;
    };

/** Inline object found inside raw trees (kbd caps, anchors, emphasis…). */
export interface InlineObj {
  inline: string; // 'kbd' | 'a' | 'strong' | 'em' | 'code' | 'br' | 'span' | …
  text?: string;
  href?: string;
  className?: string;
}

export interface RawNode {
  tag?: string;
  className?: string;
  /** original component placeholder (e.g. "Playground") */
  rawComponent?: string;
  /** string leaves carry their text directly in `children` */
  children?: string | (string | RawNode | InlineObj)[];
}

export interface KeyExampleBlock {
  type: 'keyExample';
  char: string;
  label: Inline[];
  exampleCode: string;
  keysToApply: string[];
  /** extra keycaps rendered alongside the primary one (or a "char" placeholder) */
  chars?: string[];
  /** keys applied before the example keys (positioning) */
  keysToApplyBeforeExample?: string[];
  goalType?: string;
  codeAreaClassName?: string;
  startingPosition?: Pos;
}

export type Block =
  | { type: 'h1' | 'h2' | 'h3'; blocks: Inline[] }
  | { type: 'p'; blocks: Inline[] }
  | { type: 'ul' | 'ol'; items: { blocks: Inline[] }[] }
  | KeyExampleBlock
  | { type: 'wordExample'; code: string; wordOrWORD?: 'w' | 'W'; showIndex?: boolean }
  | { type: 'demo'; gameConfig: GameConfig; timeBetweenKeystrokes?: number }
  | { type: 'component'; name: string }
  | { type: 'raw'; node: RawNode };

// ── Authored-block helpers (used by the 39 non-extracted lessons) ──────────

const text = (t: string): Inline => t;
const strong = (t: string): Inline => ({ inline: 'strong', text: t });
const code = (t: string): Inline => ({ inline: 'code', text: t });

export const P = (...blocks: Inline[]): Block => ({ type: 'p', blocks });
export const H1 = (t: string): Block => ({ type: 'h1', blocks: [text(t)] });
export const UL = (...items: Inline[][]): Block => ({
  type: 'ul',
  items: items.map((blocks) => ({ blocks })),
});

export interface KeyExampleSpec {
  char: string;
  label: Inline[];
  exampleCode: string;
  keysToApply: string[];
  chars?: string[];
  keysToApplyBeforeExample?: string[];
}

export const KE = (spec: KeyExampleSpec): Block => ({ type: 'keyExample', ...spec });

export { text, strong, code };

// commit-58: feat(data): lesson content blocks (text, code, cha

// commit-58: feat(data): lesson content blocks (text, code, cha

// commit-58: feat(data): lesson content blocks (text, code, cha

// c57: feat(data): lesson content blocks (text, code, cha
