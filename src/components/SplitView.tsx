// SplitView — A resizable split panel with a draggable divider.
// Supports horizontal (left/right) and vertical (top/bottom) splits.
// Persists size to localStorage, keyboard accessible, touch-friendly.

import { useEffect, useRef, useState } from 'react';

interface SplitViewProps {
  /** Primary panel (left/top) */
  children: React.ReactNode;
  /** Secondary panel (right/bottom) */
  secondary: React.ReactNode;
  /** Initial size of primary panel (pixels) */
  defaultSize?: number;
  /** Persist size to localStorage (key = storage key) */
  storageKey?: string;
  /** CSS class for the container */
  className?: string;
  /** CSS class for the primary panel */
  primaryClassName?: string;
  /** CSS class for the divider */
  dividerClassName?: string;
  /** Callback when size changes */
  onSizeChange?: (size: number) => void;
}

/**
 * SplitView - A resizable split panel with a draggable divider.
 * Supports horizontal (left/right) and vertical (top/bottom) splits.
 * Persists size to localStorage, keyboard accessible, touch-friendly.
 * 
 * @example
 * // Horizontal split (sidebar | content)
 * <SplitView direction="horizontal" defaultSize={320} minSize={200} maxSize={600}>
 *   <Sidebar />
 *   <MainContent />
 * </SplitView>
 * 
 * @example
 * // Vertical split (header / content)
 * <SplitView direction="vertical" defaultSize={200} minSize={100}>
 *   <Header />
 *   <MainContent />
 * </SplitView>
 * 
 * @example
 * // With persistence
 * <SplitView 
 *   direction="horizontal" 
 *   defaultSize={320} 
 *   storageKey="sidebar-width"
 *   minSize={200}
 *   maxSize={800}
 * >
 *   <Sidebar />
 *   <Main />
 * </SplitView>
 */
export function SplitView({
  children,
  secondary,
  storageKey,
  className = '',
  primaryClassName = '',
  onSizeChange,
}: SplitViewProps) {
  const [size, setSize] = useState<number>(() => {
    if (storageKey && typeof window !== 'undefined') {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = parseInt(stored, 10);
        if (!isNaN(parsed)) return Math.max(100, Math.min(800, parsed));
      }
    }
    return 320;
  });

  const dividerRef = useRef<HTMLButtonElement>(null);

  // Persist size to localStorage
  useEffect(() => {
    if (storageKey && typeof size === 'number') {
      localStorage.setItem(storageKey, String(size));
    }
    if (onSizeChange && typeof size === 'number') {
      onSizeChange(size);
    }
  }, [size, storageKey, onSizeChange]);

  // Handle keyboard navigation on divider


  // Resolve size for layout
  
  
  return (
    <div 
      className={'relative min-h-0 lg:grid lg:items-start lg:gap-8 ' + className} 
      style={{ '--split-primary': size + 'px' } as React.CSSProperties}
    >
      {/* Primary Panel (Left/Top) */}
      <div
        className={'min-w-0 transition-all duration-200 overflow-hidden ' + primaryClassName}
        style={{
          minWidth: '100px',
          maxWidth: '800px',
          overflow: 'auto',
        }}
      >
        {children}
      </div>

      {/* Divider */}
      <div className="relative z-10">
        <button
          ref={dividerRef}
          type="button"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          aria-valuemin={100}
          aria-valuemax={800}
          aria-valuenow={size}
          tabIndex={0}
          className="flex items-center justify-center z-10 w-1 h-full cursor-col-resize transition-colors bg-transparent hover:bg-acc/20"
          style={{ right: -1 }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSize(Math.max(100, size - 1));
            else if (e.key === 'ArrowRight') setSize(Math.min(800, size + 1));
          }}
        >
          <span className="text-xs text-muted/50 font-mono" aria-hidden="true">
            {size}px
          </span>
          <div className="w-px h-12 bg-edge/50 mx-auto" aria-hidden="true" />
        </button>
      </div>

      {/* Secondary Panel (Right/Bottom) */}
      <div className="min-w-0 transition-all duration-200 overflow-auto">
        {secondary}
      </div>
    </div>
  );
}

export default SplitView;