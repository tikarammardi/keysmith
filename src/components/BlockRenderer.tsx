// Renders the typed lesson Block union to JSX. `component` blocks map to the
// three bespoke examples from the original (BasicMovementKeysExample,
// WordVsUpperWordExample, SmallEditsExampleKeys).

import type { Block } from '../data/blocks';
import { highlightLine } from '../lib/highlight';
import { InlineText } from './InlineText';
import { RawBlock } from './RawBlock';
import { KeyExampleCard } from './KeyExampleCard';
import { WordExample } from './WordExample';
import { DemoBlock } from './DemoBlock';
import { KeyCap } from './KeyCap';

/** A code line with an emerald box around the character at column x. */
function CharHighlightLine({ code, x }: { code: string; x: number }): React.JSX.Element {
  const tokens = highlightLine(code);
  let offset = 0;
  return (
    <span className="whitespace-pre">
      {tokens.map((t, i) => {
        const start = offset;
        const end = offset + t.text.length;
        offset = end;
        if (start <= x && x < end) {
          const at = x - start;
          return (
            <span key={i} className={t.cls}>
              {t.text.slice(0, at)}
              <span className="-mx-px -my-px inline-block rounded-sm border-2 border-emerald-400">
                {t.text[at]}
              </span>
              {t.text.slice(at + 1)}
            </span>
          );
        }
        return (
          <span key={i} className={t.cls}>
            {t.text}
          </span>
        );
      })}
    </span>
  );
}

const MOVE_CODE = 'const target = "green";';
// 'g' of "green"
const MOVE_X = 16;

function BasicMovementKeysExample(): React.JSX.Element {
  return (
    <div className="mb-8 rounded-xl border border-edge bg-card/50 p-4 mr-6">
      <div className="mb-3 font-mono text-xs text-mut">
        <span className="font-bold text-emerald-400">green target:</span> use{' '}
        <KeyCap k="h" /> <KeyCap k="j" /> <KeyCap k="k" /> <KeyCap k="l" /> to move the cursor
        onto the highlighted character
      </div>
      <div className="rounded-lg border border-edge bg-editor p-3 font-mono text-[13px] leading-6">
        <CharHighlightLine code={MOVE_CODE} x={MOVE_X} />
      </div>
    </div>
  );
}

function WordVsUpperWordExample(): React.JSX.Element {
  return (
    <div className="mb-8 space-y-5">
      <div>
        <div className="mb-2 flex items-center gap-2 font-mono text-xs text-mut">
          <KeyCap k="w" /> lowercase word — punctuation is its own word
        </div>
        <WordExample code={MOVE_CODE} wordOrWORD="w" />
      </div>
      <div>
        <div className="mb-2 flex items-center gap-2 font-mono text-xs text-mut">
          <KeyCap k="W" /> UPPER WORD — punctuation sticks to the word
        </div>
        <WordExample code={MOVE_CODE} wordOrWORD="W" />
      </div>
    </div>
  );
}

function SmallEditsExampleKeys(): React.JSX.Element {
  const rows = [
    { key: 's', x: 16, label: 'replace the character under the cursor, then insert' },
    { key: 'x', x: 17, label: 'delete the character under the cursor' },
    { key: 'r', x: 18, label: 'replace the character under the cursor, stay in normal' },
  ];
  return (
    <div className="mb-8 space-y-3">
      {rows.map((row) => (
        <div
          key={row.key}
          className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-edge bg-editor p-3"
        >
          <KeyCap k={row.key} big />
          <span className="font-mono text-[13px] leading-6">
            <CharHighlightLine code={MOVE_CODE} x={row.x} />
          </span>
          <span className="w-64 font-mono text-xs leading-5 text-mut">{row.label}</span>
        </div>
      ))}
    </div>
  );
}

function NamedComponent({ name }: { name: string }): React.JSX.Element | null {
  switch (name) {
    case 'BasicMovementKeysExample':
      return <BasicMovementKeysExample />;
    case 'WordVsUpperWordExample':
      return <WordVsUpperWordExample />;
    case 'SmallEditsExampleKeys':
      return <SmallEditsExampleKeys />;
    default:
      return null;
  }
}

function BlockView({
  block,
  components,
}: {
  block: Block;
  components?: Record<string, React.ReactNode>;
}): React.JSX.Element | null {
  switch (block.type) {
    case 'h1':
      return (
        <h1 className="mb-6 font-sans text-3xl font-bold tracking-tight text-fg">
          <InlineText blocks={block.blocks} />
        </h1>
      );
    case 'h2':
      return (
        <h2 className="mb-4 mt-10 font-sans text-xl font-bold text-fg">
          <InlineText blocks={block.blocks} />
        </h2>
      );
    case 'h3':
      return (
        <h3 className="mb-3 mt-6 font-mono text-base font-semibold text-fg">
          <InlineText blocks={block.blocks} />
        </h3>
      );
    case 'p':
      return (
        <p className="mb-5 max-w-[75ch] font-mono text-sm leading-7 text-parch">
          <InlineText blocks={block.blocks} />
        </p>
      );
    case 'ul':
      return (
        <ul className="mb-5 ml-5 list-disc space-y-1.5 font-mono text-sm leading-6 text-parch marker:text-acc">
          {block.items.map((it, i) => (
            <li key={i}>
              <InlineText blocks={it.blocks} />
            </li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol className="mb-5 ml-5 list-decimal space-y-1.5 font-mono text-sm leading-6 text-parch marker:text-acc">
          {block.items.map((it, i) => (
            <li key={i}>
              <InlineText blocks={it.blocks} />
            </li>
          ))}
        </ol>
      );
    case 'keyExample':
      return <KeyExampleCard block={block} />;
    case 'wordExample':
      return (
        <WordExample code={block.code} wordOrWORD={block.wordOrWORD} showIndex={block.showIndex} />
      );
    case 'demo':
      return <DemoBlock block={block} />;
    case 'component':
      return <NamedComponent name={block.name} />;
    case 'raw':
      return <RawBlock node={block.node} components={components} />;
  }
}

export function BlockRenderer({
  blocks,
  components,
}: {
  blocks: Block[];
  components?: Record<string, React.ReactNode>;
}): React.JSX.Element {
  return (
    <div>
      {blocks.map((b, i) => (
        <BlockView key={i} block={b} components={components} />
      ))}
    </div>
  );
}

// commit-82: feat(web): BlockRenderer component

// commit-79: feat(web): BlockRenderer component

// c78: feat(web): BlockRenderer component
