// Renders extracted "raw" HTML nodes (tag + Tailwind className + children).
// classNames are carried verbatim from the original RSC payload. Leaf nodes
// store their text directly in `children` (a plain string). Children may
// also be inline objects ({inline: 'kbd' | 'a' | …}) or component
// placeholders ({rawComponent: 'Playground'}).

import type { InlineObj, RawNode } from '../data/blocks';
import { KeyCap } from './KeyCap';

const VOID = new Set(['br', 'hr', 'img']);

type Child = string | RawNode | InlineObj;

function isInline(c: Child): c is InlineObj {
  return typeof c === 'object' && c !== null && (c as InlineObj).inline !== undefined;
}

function isNode(c: Child): c is RawNode {
  if (typeof c !== 'object' || c === null || isInline(c)) return false;
  const o = c;
  return o.tag !== undefined || o.rawComponent !== undefined;
}

function renderInline(o: InlineObj, key: number): React.ReactNode {
  switch (o.inline) {
    case 'strong':
      return (
        <strong key={key} className="font-semibold text-fg">
          {o.text}
        </strong>
      );
    case 'em':
      return <em key={key}>{o.text}</em>;
    case 'code':
      return (
        <code
          key={key}
          className="rounded border border-edge bg-editor px-1.5 py-0.5 font-mono text-[0.85em] text-copper"
        >
          {o.text}
        </code>
      );
    case 'kbd':
      return (
        <span key={key} className="mx-0.5 inline-flex translate-y-0.5">
          <KeyCap k={o.text ?? ''} />
        </span>
      );
    case 'a':
      if (o.href && /^https?:/.test(o.href)) {
        return (
          <a key={key} href={o.href} target="_blank" rel="noreferrer" className="text-acc underline">
            {o.text}
          </a>
        );
      }
      return (
        <a key={key} href={o.href ?? '#'} className="text-acc underline">
          {o.text}
        </a>
      );
    case 'br':
      return <br key={key} />;
    case 'mark':
      return (
        <mark key={key} className="rounded bg-gold/20 px-1 text-gold">
          {o.text}
        </mark>
      );
    default:
      return (
        <span key={key} className={o.className}>
          {o.text}
        </span>
      );
  }
}

interface NodeViewProps {
  node: RawNode;
  components?: Record<string, React.ReactNode>;
}

function NodeView({ node, components }: NodeViewProps): React.JSX.Element {
  // component placeholder (e.g. the inline Playground in basic-movement)
  if (node.rawComponent) {
    const slot = components?.[node.rawComponent];
    return <>{slot ?? null}</>;
  }

  const Tag = (node.tag ?? 'div') as React.ElementType;
  const kids = node.children;
  const children =
    kids === undefined
      ? null
      : typeof kids === 'string'
        ? kids
        : kids.map((c, i) => {
            if (typeof c === 'string') return c;
            if (isInline(c)) return renderInline(c, i);
            if (isNode(c)) return <NodeView key={i} node={c} components={components} />;
            return null;
          });
  if (VOID.has(node.tag ?? '')) {
    return <Tag className={node.className} />;
  }
  return <Tag className={node.className}>{children}</Tag>;
}

export function RawBlock({
  node,
  components,
}: {
  node: RawNode;
  components?: Record<string, React.ReactNode>;
}): React.JSX.Element {
  return <NodeView node={node} components={components} />;
}

// commit-81: feat(web): RawBlock component

// commit-78: feat(web): RawBlock component

// c77: feat(web): RawBlock component
