// A code line with vim word boundaries underlined (and optionally indexed) —
// used to illustrate w/W, b/B, e/E motion landing spots.

interface WordSpan {
  text: string;
  start: number;
  end: number; // exclusive
}

/** Vim word split: runs of [A-Za-z0-9_] or single non-word, non-space chars. */
export function vimWords(line: string): WordSpan[] {
  const out: WordSpan[] = [];
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[A-Za-z0-9_]/.test(ch)) {
      let j = i;
      while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) j += 1;
      out.push({ text: line.slice(i, j), start: i, end: j });
      i = j;
    } else {
      out.push({ text: ch, start: i, end: i + 1 });
      i += 1;
    }
  }
  return out;
}

interface Props {
  code: string;
  wordOrWORD?: 'w' | 'W';
  showIndex?: boolean;
}

export function WordExample({ code, wordOrWORD, showIndex = true }: Props): React.JSX.Element {
  const words = vimWords(code);
  // UPPER motions treat punctuation as part of the word — merge single-char
  // punctuation spans into their neighbours for W/B display.
  let spans = words;
  if (wordOrWORD === 'W') {
    const merged: WordSpan[] = [];
    for (const w of words) {
      const last = merged[merged.length - 1];
      if (last && w.text.length === 1 && !/[A-Za-z0-9_]/.test(w.text) && !/\s/.test(w.text)) {
        if (w.start === last.end) {
          last.text += w.text;
          last.end = w.end;
          continue;
        }
      }
      merged.push({ ...w });
    }
    spans = merged;
  }

  return (
    <div className="mb-8 overflow-x-auto rounded-xl border border-edge bg-editor p-4">
      <div className="flex font-mono text-[13px] leading-6">
        {spans.map((w, i) => (
          <span key={i}>
            <span className="inline-block border-b-2 border-acc/50 px-0.5">{w.text}</span>
            {showIndex && (
              <span className="block text-center font-mono text-[9px] leading-3 text-iron">
                {i}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

// commit-79: feat(web): WordExample component

// commit-76: feat(web): WordExample component

// c75: feat(web): WordExample component
