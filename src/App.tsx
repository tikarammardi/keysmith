import { Link, useRoute } from './router';
import { useProgress } from './store/progress';
import { applyTheme, normalizeTheme } from './theme/apply';
import { useLayoutEffect } from 'react';
import { TopNav } from './components/TopNav';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ResponsiveWrapper } from './components/ResponsiveWrapper';
import { LessonPage } from './pages/Lesson';
import { PracticePage } from './pages/Practice';
import { StatsPage } from './pages/Stats';
import { SettingsPage } from './pages/Settings';

function NotFound(): React.JSX.Element {
  return (
    <main className="mx-auto max-w-3xl px-6 py-24 text-center">
      <div className="font-mono text-4xl font-black text-acc">404</div>
      <div className="mt-3 font-mono text-sm text-mut">that page does not exist</div>
      <Link
        to="/lessons/intro-to-modes"
        className="mt-4 inline-block font-mono text-sm text-acc hover:underline"
      >
        ← start from the first lesson
      </Link>
    </main>
  );
}

export function App(): React.JSX.Element {
  const route = useRoute();
  const seg = route.parts[0];
  const {
    settings: { theme },
  } = useProgress();

  // first paint + every theme change, before the browser paints
  useLayoutEffect(() => {
    applyTheme(normalizeTheme(theme));
  }, [theme]);

  // `/` resolves to the first lesson inside the router itself (see parse()),
  // so the root renders the lesson synchronously — no redirect frame.
  let page: React.JSX.Element;
  if (seg === 'lessons') page = <LessonPage />;
  else if (seg === 'practice') page = <PracticePage />;
  else if (seg === 'stats') page = <StatsPage />;
  else if (seg === 'settings') page = <SettingsPage />;
  else page = <NotFound />;

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <div className="flex-1">
        <ErrorBoundary>
          <ResponsiveWrapper>{page}</ResponsiveWrapper>
        </ErrorBoundary>
      </div>
      <footer className="border-t border-edge py-8 text-center font-mono text-xs text-iron">
        <div>© 2026 Keysmith — learn Vim through muscle memory. Free forever, no account required.</div>
        {/* which build is running — baked in at build time (see vite.config.ts) */}
        <div className="mt-1.5">
          build <span data-testid="app-version" className="text-mut">{__APP_VERSION__}</span>
        </div>
      </footer>
    </div>
  );
}

// commit-73: feat(web): app shell, routing, global styles

// commit-70: feat(web): app shell, routing, global styles

// c69: feat(web): app shell, routing, global styles (webp
