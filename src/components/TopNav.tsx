// Keyrow navigation — Keysmith's own chrome, not a generic top bar.
// The brand is typed from a keycap, items hammer down like keys (active =
// struck-hot), and the hint keys (l/p/t/g) mirror the TUI's keymap so the app
// itself trains the same muscle memory it teaches.

import { useEffect, useRef, useState } from 'react';
import { Link, navigate, useRoute } from '../router';
import { longestStreak, useProgress } from '../store/progress';

const NAV = [
  { to: '/lessons/intro-to-modes', label: 'Lessons', hint: 'l', match: 'lessons' },
  { to: '/practice', label: 'Practice', hint: 'p', match: 'practice' },
  { to: '/stats', label: 'Stats', hint: 't', match: 'stats' },
  { to: '/settings', label: 'Settings', hint: 'g', match: 'settings' },
] as const;

/** last-pressed keycap flash, in ms */
const FLASH_MS = 420;

export function TopNav(): React.JSX.Element {
  const route = useRoute();
  const state = useProgress();
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef<number>(0);

  const active = (m: string): boolean => route.parts[0] === m;

  // Muscle-memory jumps: the same keys the TUI footer teaches (p/t/g), plus l
  // for lessons. Only when the user isn't typing or in the editor
  // (marked [data-editor]); the editor owns those keys, always.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && el !== document.body) {
        if (
          el.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) ||
          el.closest('[data-editor]')
        ) {
          return;
        }
      }
      const lowerKey = e.key.toLowerCase();
      const hit = NAV.find((n) => n.hint === e.key || n.hint === lowerKey);
      if (!hit) return;
      e.preventDefault();
      navigate(hit.to);
      window.clearTimeout(flashTimer.current);
      setFlash(hit.match);
      flashTimer.current = window.setTimeout(() => setFlash(null), FLASH_MS);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const streak = longestStreak(state.goalsByDay);

  return (
    <header className="sticky top-0 z-40 border-b border-edge bg-panel/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:gap-4 sm:px-4">
        {/* brand: the word Keysmith, typed from a keycap */}
        <Link to="/" aria-label="Keysmith — home" className="flex shrink-0 items-center pl-1 pr-1">
          <span className="keynav-brand" aria-hidden="true">
            K
          </span>
          <span className="ml-1.5 hidden font-sans text-base font-bold tracking-tight text-fg sm:inline">
            ey<span className="text-acc">smith</span>
          </span>
        </Link>

        {/* the keyrow */}
        <nav aria-label="Primary" className="flex min-w-0 flex-1 items-center justify-center gap-1.5 sm:gap-2">
          {NAV.map((n) => (
            <Link
              key={n.match}
              to={n.to}
              aria-label={n.label}
              aria-current={active(n.match) ? 'page' : undefined}
              data-active={active(n.match)}
              data-flash={flash === n.match}
              className={`keynav-key ${n.match === 'settings' ? 'px-2.5' : 'px-2.5 sm:px-3'}`}
            >
              {n.match === 'settings' ? <GearIcon /> : null}
              <span className="hidden sm:inline">{n.label}</span>
              <span className="keynav-hint" aria-hidden="true">
                {n.hint.toUpperCase()}
              </span>
            </Link>
          ))}
        </nav>

        {/* today's iron: streak as glanceable data (links to /stats) */}
        <Link
          to="/stats"
          aria-label={`Streak ${streak} day${streak === 1 ? '' : 's'} — open Stats`}
          title={`Streak ${streak} day${streak === 1 ? '' : 's'} · ${state.totalPracticeGoals} goals practiced`}
          className="keynav-streak shrink-0"
        >
          <FlameIcon filled={streak > 0} />
          {streak}
        </Link>
      </div>
    </header>
  );
}

function GearIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none">
      <circle cx="8" cy="8" r="2.1" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M8 1.4v2M8 12.6v2M1.4 8h2M12.6 8h2M3.5 3.5l1.4 1.4M11.1 11.1l1.4 1.4M12.5 3.5l-1.4 1.4M4.9 11.1l-1.4 1.4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FlameIcon({ filled }: { filled: boolean }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      width="13"
      height="15"
      aria-hidden="true"
      fill={filled ? 'var(--color-acc)' : 'currentColor'}
      className={filled ? 'opacity-90' : 'opacity-60'}
    >
      <path d="M8 .8c.3 2.5 2 3.7 3.1 5.5.8 1.3 1.2 2.4 1.2 3.5A4.3 4.3 0 0 1 8 14.2a4.3 4.3 0 0 1-4.3-4.4c0-1.8.8-3.1 1.8-4.2.4 1 1 1.6 1.7 1.9C7.4 5.5 8 2.9 8 .8z" />
    </svg>
  );
}

// commit-86: feat(web): TopNav component

// commit-83: feat(web): TopNav component

// c82: feat(web): TopNav component
