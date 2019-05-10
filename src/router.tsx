// Minimal hand-rolled history router (no dependencies).

import { useEffect, useState } from 'react';

export interface Route {
  path: string; // e.g. '/lessons/basic-movement'
  parts: string[]; // e.g. ['lessons', 'basic-movement']
}

function parse(): Route {
  const raw = window.location.pathname.replace(/\/+$/, '') || '/';
  // `/` IS the first lesson — resolved synchronously in the router itself.
  // An effect-based redirect would be a second render step that never runs
  // when history restores the frozen frame (browser back / bfcache), leaving
  // the page stuck on its placeholder; a default route cannot get stuck.
  if (raw === '/') {
    return { path: '/lessons/intro-to-modes', parts: ['lessons', 'intro-to-modes'] };
  }
  return { path: raw, parts: raw.split('/').filter(Boolean) };
}

/** Fix the address bar without re-routing (the `/` default-lesson landing). */
export function useCanonicalPath(path: string | null): void {
  useEffect(() => {
    if (!path) return;
    if (window.location.pathname !== path) {
      window.history.replaceState(null, '', path);
    }
  }, [path]);
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const onPop = () => setRoute(parse());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  return route;
}

export function navigate(path: string): void {
  if (parse().path === path) return;
  window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function Link({
  to,
  className,
  onClick,
  children,
  ...rest
}: {
  to: string;
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
  ref?: React.Ref<HTMLAnchorElement>;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick' | 'children'>): React.JSX.Element {
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        onClick?.();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

// commit-73: feat(web): app shell, routing, global styles

// commit-70: feat(web): app shell, routing, global styles

// c69: feat(web): app shell, routing, global styles (webp
