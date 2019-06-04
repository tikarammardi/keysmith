// Renders the extracted/inline prose schema (Inline[]) to React nodes.

import { Fragment } from 'react';
import type { Inline } from '../data/blocks';
import { KeyCap } from './KeyCap';
import { Link } from '../router';

export function InlineText({ blocks }: { blocks: Inline[] }): React.JSX.Element {
  return (
    <>
      {blocks.map((b, i) => {
        if (typeof b === 'string') return <Fragment key={i}>{b}</Fragment>;
        switch (b.inline) {
          case 'strong':
            return (
              <strong key={i} className="font-semibold text-fg">
                {b.text}
              </strong>
            );
          case 'em':
            return <em key={i}>{b.text}</em>;
          case 'code':
            return (
              <code
                key={i}
                className="rounded border border-edge bg-editor px-1.5 py-0.5 font-mono text-[0.85em] text-copper"
              >
                {b.text}
              </code>
            );
          case 'kbd':
            return (
              <span key={i} className="mx-0.5 inline-flex translate-y-0.5">
                <KeyCap k={b.text} />
              </span>
            );
          case 'a':
            if (b.href && /^https?:/.test(b.href)) {
              return (
                <a
                  key={i}
                  href={b.href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-acc underline underline-offset-2"
                >
                  {b.text}
                </a>
              );
            }
            return (
              <Link key={i} to={b.href ?? '#'} className="text-acc underline underline-offset-2">
                {b.text}
              </Link>
            );
          case 'span':
            return (
              <span key={i} className={b.className}>
                {b.text}
              </span>
            );
          case 'mark':
            return (
              <mark key={i} className="rounded bg-amb/20 px-1 text-amb">
                {b.text}
              </mark>
            );
          default:
            return (
              <span key={i} className={b.className}>
                {b.text}
              </span>
            );
        }
      })}
    </>
  );
}

// commit-80: feat(web): InlineText component

// commit-77: feat(web): InlineText component

// c76: feat(web): InlineText component
