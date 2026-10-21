// ResponsiveWrapper — gates the app behind a viewport width check.
// Laptop (>= 1024px) gets the full experience.
// Tablet/Mobile (< 1024px) gets a friendly "not supported" message.

import { useEffect, useState } from 'react';

const LAPTOP_BREAKPOINT = 1024;

export function ResponsiveWrapper({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [isSupported, setIsSupported] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const checkWidth = () => setIsSupported(window.innerWidth >= LAPTOP_BREAKPOINT);
    checkWidth();
    window.addEventListener('resize', checkWidth);
    return () => window.removeEventListener('resize', checkWidth);
  }, []);

  // During SSR or before mount, don't render anything yet
  if (!mounted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink">
        <div className="px-6 text-center">
          <div className="flex animate-pulse items-center justify-center gap-2">
            <div className="h-6 w-6 rounded-full bg-acc/20" />
            <div className="h-6 w-6 rounded-full bg-acc/20" style={{ animationDelay: '0.15s' }} />
            <div className="h-6 w-6 rounded-full bg-acc/20" style={{ animationDelay: '0.3s' }} />
          </div>
        </div>
      </div>
    );
  }

  if (!isSupported) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-ink px-6 text-center">
        <div className="max-w-xs">
          <div className="mb-6 flex items-center justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-acc/10">
              <svg
                className="h-8 w-8 text-acc"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 18h.01M7 21h10a2 2 0 0 0 2-2V6.382a2 2 0 0 0-.586-1.414L12 2.828 6.586 8.414A2 2 0 0 1 5.172 6.828V21" />
                <path d="M16 13.5V16.5M8 14h8" />
              </svg>
            </div>
          </div>
          <h1 className="mb-2 font-sans text-2xl font-bold tracking-tight text-fg">
            Tablet & Mobile Not Supported
          </h1>
          <p className="mb-6 text-sm leading-relaxed text-mut">
            Keysmith is designed for laptop and desktop keyboards. Vim is a modal editor built
            around physical keys — touch screens and on-screen keyboards don't map well to modal
            editing.
          </p>
          <div className="rounded-xl border border-edge bg-card/50 p-4 text-left text-sm text-mut">
            <p className="mb-2 font-mono text-xs font-semibold text-mut">Recommended setup:</p>
            <ul className="list-disc space-y-1 pl-4">
              <li>Laptop or desktop (≥ 1024px width)</li>
              <li>Physical keyboard</li>
              <li>Chrome, Firefox, Safari, or Edge (latest)</li>
            </ul>
          </div>
          <p className="mt-6 text-xs text-mut/70">
            You can still read lessons on any device — just switch to a laptop to practice.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

// Hook for components that need to know viewport size
export function useViewportWidth(): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    setWidth(window.innerWidth);
    const handler = () => setWidth(window.innerWidth);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);
  return width;
}
