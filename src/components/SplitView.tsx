// SplitView — a two-pane layout with a draggable divider.
//
// The primary pane keeps a pixel width you can drag; the secondary pane
// takes whatever is left over. The width is persisted to localStorage, the
// divider is operable from the keyboard, and pointer events give mouse,
// pen and touch a single code path.
//
// The primary width rides on the `--split-primary` custom property so the
// grid template can pick it up (see `.split-view` in index.css) without
// fighting Tailwind's static class names.

import { useCallback, useEffect, useRef, useState } from 'react';

export type SplitDirection = 'horizontal' | 'vertical';

interface SplitViewProps {
  /** Primary pane content (left on desktop, top in vertical mode). */
  children: React.ReactNode;
  /** Secondary pane content (right on desktop, bottom in vertical mode). */
  secondary: React.ReactNode;
  /** Split direction. 'horizontal' puts the panes side by side. */
  direction?: SplitDirection;
  /** Initial width of the primary pane, in pixels. */
  defaultSize?: number;
  /** Smallest the primary pane may get, in pixels. */
  minSize?: number;
  /** Largest the primary pane may get, in pixels. */
  maxSize?: number;
  /** Space the secondary pane must keep, in pixels. */
  minSecondarySize?: number;
  /** localStorage key used to remember the width between visits. */
  storageKey?: string;
  /** Extra classes for the wrapper. */
  className?: string;
  /** Extra classes for the primary pane. */
  primaryClassName?: string;
  /** Extra classes for the secondary pane. */
  secondaryClassName?: string;
  /** Extra classes for the divider column. */
  dividerClassName?: string;
  /** Offer a button that hides the primary pane entirely. */
  collapsible?: boolean;
  /** Start with the primary pane hidden. */
  defaultCollapsed?: boolean;
  /** Called whenever the primary pane width changes. */
  onSizeChange?: (size: number) => void;
  /** Called whenever the primary pane is shown or hidden. */
  onCollapsedChange?: (collapsed: boolean) => void;
}

/** Read a persisted width, falling back to `fallback` when it is missing or junk. */
function readStoredSize(key: string | undefined, fallback: number): number {
  if (!key || typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = parseInt(raw, 10);
    return Number.isNaN(parsed) ? fallback : parsed;
  } catch {
    // Private browsing or a blocked storage partition — fall back silently.
    return fallback;
  }
}

/**
 * SplitView — resizable two-pane layout.
 *
 * @example
 * // Side-by-side, width remembered between visits
 * <SplitView storageKey="lesson-sidebar-width" defaultSize={520}>
 *   <LessonProse />
 *   <Challenge />
 * </SplitView>
 */
export function SplitView({
  children,
  secondary,
  direction = 'horizontal',
  defaultSize = 520,
  minSize = 200,
  maxSize = 720,
  minSecondarySize = 280,
  storageKey,
  className = '',
  primaryClassName = '',
  secondaryClassName = '',
  dividerClassName = '',
  collapsible = false,
  defaultCollapsed = false,
  onSizeChange,
  onCollapsedChange,
}: SplitViewProps) {
  const [size, setSize] = useState<number>(() => readStoredSize(storageKey, defaultSize));
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [dragging, setDragging] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const sizeRef = useRef(size);
  sizeRef.current = size;

  // Callbacks are read through refs so a fresh inline arrow on every parent
  // render never re-fires the effects below.
  const onSizeChangeRef = useRef(onSizeChange);
  const onCollapsedChangeRef = useRef(onCollapsedChange);
  useEffect(() => {
    onSizeChangeRef.current = onSizeChange;
    onCollapsedChangeRef.current = onCollapsedChange;
  });

  const horizontal = direction === 'horizontal';

  /** Keep a candidate width inside the allowed band. */
  const clamp = useCallback(
    (raw: number) => {
      const el = containerRef.current;
      const lo = minSize;
      let hi = maxSize;
      if (el) {
        const extent = horizontal ? el.clientWidth : el.clientHeight;
        if (extent > 0) hi = Math.min(hi, Math.max(lo, extent - minSecondarySize));
      }
      return Math.round(Math.min(hi, Math.max(lo, raw)));
    },
    [horizontal, minSize, maxSize, minSecondarySize],
  );

  // Persist the width and report changes.
  useEffect(() => {
    if (!storageKey) return;
    try {
      window.localStorage.setItem(storageKey, String(size));
    } catch {
      // Storage unavailable — the width just won't survive a reload.
    }
    onSizeChangeRef.current?.(size);
  }, [size, storageKey]);

  useEffect(() => {
    onCollapsedChangeRef.current?.(collapsed);
  }, [collapsed]);

  // ── dragging ────────────────────────────────────────────────────────────
  // Pointer capture keeps the drag alive even when the pointer leaves the
  // handle, and covers mouse, pen and touch with the same handlers.
  const dragOrigin = useRef<{ pointer: number; start: number; origin: number } | null>(null);

  const axisPos = (clientX: number, clientY: number) => (horizontal ? clientX : clientY);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    dragOrigin.current = {
      pointer: e.pointerId,
      start: axisPos(e.clientX, e.clientY),
      origin: sizeRef.current,
    };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const origin = dragOrigin.current;
    if (!origin || origin.pointer !== e.pointerId) return;
    const delta = axisPos(e.clientX, e.clientY) - origin.start;
    setSize(clamp(origin.origin + delta));
  };

  const endDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragOrigin.current || dragOrigin.current.pointer !== e.pointerId) return;
    dragOrigin.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  // ── keyboard ────────────────────────────────────────────────────────────
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 48 : 16;
    const backKey = horizontal ? 'ArrowLeft' : 'ArrowUp';
    const fwdKey = horizontal ? 'ArrowRight' : 'ArrowDown';
    if (e.key === backKey) {
      e.preventDefault();
      setSize((s) => clamp(s - step));
    } else if (e.key === fwdKey) {
      e.preventDefault();
      setSize((s) => clamp(s + step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSize(clamp(minSize));
    } else if (e.key === 'End') {
      e.preventDefault();
      setSize(clamp(maxSize));
    }
  };

  const toggleCollapsed = () => setCollapsed((c) => !c);

  const handleSize = collapsed ? 0 : size;

  return (
    <div
      ref={containerRef}
      data-direction={direction}
      className={'split-view relative min-h-0 ' + className}
      style={{ '--split-primary': `${handleSize}px` } as React.CSSProperties}
    >
      {/* ── primary pane ─────────────────────────────────────────────── */}
      <div
        id="split-primary"
        className={'min-w-0 ' + primaryClassName}
        style={{
          opacity: collapsed ? 0 : 1,
          pointerEvents: collapsed ? 'none' : 'auto',
          // A collapsed pane must not hold any space. Padding is part of the
          // border box, so a 0px track still measures as wide as the gutter.
          paddingRight: collapsed ? 0 : undefined,
          transition: 'opacity 200ms ease',
        }}
        aria-hidden={collapsed}
      >
        {children}
      </div>

      {/* ── divider ──────────────────────────────────────────────────── */}
      <div className={'relative z-10 flex justify-center ' + dividerClassName}>
        <button
          type="button"
          role="separator"
          aria-orientation={horizontal ? 'vertical' : 'horizontal'}
          aria-label={horizontal ? 'Resize panes' : 'Resize panes'}
          aria-valuemin={minSize}
          aria-valuemax={maxSize}
          aria-valuenow={handleSize}
          aria-controls="split-primary"
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={handleKeyDown}
          className={
            'group relative flex touch-none items-center justify-center select-none ' +
            (horizontal ? 'w-2 cursor-col-resize' : 'h-2 cursor-row-resize')
          }
        >
          {/* the seam */}
          <span
            aria-hidden="true"
            className={
              'absolute transition-colors ' +
              (horizontal
                ? 'inset-y-0 w-px ' + (dragging ? 'bg-acc' : 'bg-edge group-hover:bg-acc/60')
                : 'inset-x-0 h-px ' + (dragging ? 'bg-acc' : 'bg-edge group-hover:bg-acc/60'))
            }
          />
          {/* the grip */}
          <span
            aria-hidden="true"
            className={
              'pointer-events-none absolute flex gap-[3px] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 ' +
              (horizontal ? 'flex-col' : 'flex-row')
            }
          >
            <span className="h-1 w-1 rounded-full bg-mut" />
            <span className="h-1 w-1 rounded-full bg-mut" />
            <span className="h-1 w-1 rounded-full bg-mut" />
          </span>

          {/* live width readout, only while dragging */}
          {dragging && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded-md border border-edge bg-panel px-1.5 py-0.5 font-mono text-[10px] text-fg"
            >
              {handleSize}px
            </span>
          )}
        </button>

        {/* collapse / expand toggle. It sits near the top of the seam so it
            never steals a drag that starts in the middle, and it hangs to the
            left of the seam so it can never cover the secondary pane's text.
            Expanded, that is the primary pane's gutter; collapsed, the pane
            is gone and the button lands in the page's outer margin. */}
        {collapsible && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Show instructions' : 'Hide instructions'}
            title={collapsed ? 'Show instructions' : 'Hide instructions'}
            className={
              'absolute top-5 left-0 z-20 flex h-6 w-6 -translate-x-full -translate-y-1/2 items-center justify-center ' +
              'rounded-full border border-edge bg-card text-mut transition-colors hover:border-acc/40 hover:text-acc ' +
              'focus-visible:outline focus-visible:outline-1 focus-visible:outline-acc'
            }
          >
            <span aria-hidden="true">{collapsed ? '›' : '‹'}</span>
          </button>
        )}
      </div>

      {/* ── secondary pane ───────────────────────────────────────────── */}
      <div id="split-secondary" className={'min-w-0 ' + secondaryClassName}>
        {secondary}
      </div>
    </div>
  );
}

export default SplitView;
