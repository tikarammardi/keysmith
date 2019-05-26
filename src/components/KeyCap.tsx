// <kbd>-style keycap. Small for inline use, large for key-example cards.

export function KeyCap({
  k,
  big = false,
  className = '',
}: {
  k: string;
  big?: boolean;
  className?: string;
}): React.JSX.Element {
  const label =
    k === '<Esc>' ? 'esc' : k === '<Enter>' ? '↵' : k === '<Tab>' ? 'tab' : k;
  if (big) {
    return (
      <span
        className={`keycap ${className}`}
        style={{
          minWidth: '2.6rem',
          height: '2.6rem',
          fontSize: '1.15rem',
          padding: '0 0.8rem',
        }}
      >
        {label}
      </span>
    );
  }
  return (
    <span className={`keycap ${className}`} style={{ minWidth: '1.6rem', fontSize: '0.72rem' }}>
      {label}
    </span>
  );
}

// commit-77: feat(web): KeyCap component

// commit-74: feat(web): KeyCap component

// c73: feat(web): KeyCap component
