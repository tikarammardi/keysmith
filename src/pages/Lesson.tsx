// /lessons/:slug — sidebar + prose blocks + playground + Back/Next cards.
// Ctrl+J / Ctrl+K navigate next / previous.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, navigate, useCanonicalPath, useRoute } from '../router';
import {
  resolvedPlayground,
  nextLesson,
  prevLesson,
  lessonBySlug,
  type Lesson,
} from '../data/lessons';
import { progress, useProgress } from '../store/progress';
import { BlockRenderer } from '../components/BlockRenderer';
import { PlaygroundPanel } from '../components/PlaygroundPanel';
import { LessonSidebar } from '../components/LessonSidebar';
import { SplitView } from '../components/SplitView';

function NavCard({
  to,
  label,
  title,
  direction,
}: {
  to: string;
  label: string;
  title: string;
  direction: 'back' | 'next';
}): React.JSX.Element {
  return (
    <Link
      to={to}
      className={`group flex-1 rounded-xl border border-edge bg-card/50 px-5 py-4 transition-colors hover:border-acc/40 ${
        direction === 'next' ? 'text-right' : ''
      }`}
    >
      <div className="font-mono text-[11px] tracking-widest text-mut uppercase">{label}</div>
      <div className="mt-1 font-mono text-sm text-fg group-hover:text-acc">
        {direction === 'back' ? '‹ ' : ''}
        {title}
        {direction === 'next' ? ' ›' : ''}
      </div>
    </Link>
  );
}

function LessonView({ lesson }: { lesson: Lesson }): React.JSX.Element {
  const { settings } = useProgress();
  const next = nextLesson(lesson.slug);
  const prev = prevLesson(lesson.slug);
  // the settings language preference (%langs) steers which code document an
  // authored playground is built on; reading-only/[real] lessons resolve as-is
  const playground = useMemo(
    () => resolvedPlayground(lesson.slug, settings.langs),
    [lesson.slug, settings.langs],
  );
  // Ctrl+J next / Ctrl+K previous (the original's lesson shortcuts)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'j') {
        const n = nextLesson(lesson.slug);
        if (n) {
          e.preventDefault();
          navigate(`/lessons/${n.slug}`);
          window.scrollTo({ top: 0 });
        }
      } else if (k === 'k') {
        const p = prevLesson(lesson.slug);
        if (p) {
          e.preventDefault();
          navigate(`/lessons/${p.slug}`);
          window.scrollTo({ top: 0 });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lesson.slug]);

  useEffect(() => {
    progress.markVisited(lesson.slug);
    // lessons without a playground complete by reading
    if (!playground) progress.markLessonComplete(lesson.slug);
  }, [lesson.slug, playground]);

  // A lesson with anything interactive becomes a two-pane workbench:
  // instructions on the left, everything you *do* challenged into a sticky
  // right pane so the prose stays readable while you type. Reading-only
  // lessons keep the plain single column.
  const interactive = Boolean(playground || lesson.miniGame);

  // The footer is sticky, so the panes have to stop short of it or their
  // last line of content hides underneath. Measure the footer and publish
  // its height as a custom property rather than hard-coding a guess.
  const footerRef = useRef<HTMLElement>(null);
  const [footerH, setFooterH] = useState(0);
  useLayoutEffect(() => {
    const el = footerRef.current;
    if (!el) return;
    const measure = (): void => setFooterH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 3.5rem top nav + 2.5rem page padding + the footer + a 1rem breathing gap
  // is baked into the .lesson-pane rule in index.css.

  return (
    <main
      className="min-w-0 flex-1 px-6 py-10 sm:px-10"
      style={{ '--lesson-footer-h': `${footerH}px` } as React.CSSProperties}
    >
      {interactive ? (
        <SplitView
          storageKey="lesson-sidebar-width"
          defaultSize={520}
          minSize={280}
          maxSize={720}
          minSecondarySize={320}
          collapsible
          primaryClassName="lesson-pane overflow-y-auto pr-6"
          secondaryClassName="lg:sticky lg:top-14 lg:mt-0 lg:self-start lg:pr-1 min-w-0"
          secondary={
            /* Secondary: Challenge + Mini-game (right) */
            <aside className="min-w-0 lg:sticky lg:top-14 lg:mt-0 lg:self-start lg:pr-1">
              {/* max-h lives on an inner scroll container — a scroll container
                  cannot itself be the sticky element (it would stick to its own
                  scrollport and never move) */}
              <div className="lesson-pane flex min-w-0 flex-col gap-8 overflow-y-auto lg:pr-1">
                {playground && (
                  <section aria-label="Challenge">
                    <h2 className="mb-4 font-sans text-xl font-bold text-fg">Challenge</h2>
                    <PlaygroundPanel
                      config={playground}
                      settings={settings}
                      onWin={() => progress.markLessonComplete(lesson.slug)}
                    />
                  </section>
                )}

                {lesson.miniGame && (
                  <section aria-label="Mini-game">
                    <h2 className="mb-4 font-sans text-xl font-bold text-fg">
                      Mini-game{' '}
                      <span className="font-mono text-sm text-mut">
                        · {lesson.miniGame.goalsToComplete} goals
                      </span>
                    </h2>
                    <PlaygroundPanel config={lesson.miniGame} settings={settings} />
                  </section>
                )}
              </div>
            </aside>
          }
        >
          {/* Primary: Instructions pane (left) */}
          <BlockRenderer blocks={lesson.blocks} />
        </SplitView>
      ) : (
        <div className="min-w-0">
          <BlockRenderer blocks={lesson.blocks} />
        </div>
      )}

      {/* Footer navigation — the same place on every lesson, whether it has a
          challenge or not. Sticky to the bottom so it stays reachable while
          you are typing in the editor. */}
      <footer
        ref={footerRef}
        className="sticky bottom-0 z-20 -mx-6 mt-6 border-t border-edge bg-ink/95 px-6 py-4 backdrop-blur-sm sm:-mx-10 sm:px-10"
      >
        <div className="flex items-stretch gap-4">
          {prev ? (
            <NavCard
              to={`/lessons/${prev.slug}`}
              label="back · ctrl+k"
              title={prev.label}
              direction="back"
            />
          ) : (
            <div className="flex-1" />
          )}
          {next ? (
            <NavCard
              to={`/lessons/${next.slug}`}
              label="next · ctrl+j"
              title={next.label}
              direction="next"
            />
          ) : (
            <div className="flex-1" />
          )}
        </div>
      </footer>
    </main>
  );
}

export function LessonPage(): React.JSX.Element {
  const route = useRoute();
  const slug = route.parts[1];
  const lesson = slug ? lessonBySlug(slug) : undefined;
  // landing on `/` shows the first lesson; canonicalize the address bar
  useCanonicalPath(lesson ? `/lessons/${lesson.slug}` : null);

  if (!lesson) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-24 text-center">
        <div className="font-mono text-sm text-mut">lesson not found</div>
        <Link
          to="/lessons/intro-to-modes"
          className="mt-4 inline-block font-mono text-sm text-acc hover:underline"
        >
          ← back to the first lesson
        </Link>
      </main>
    );
  }

  return (
    <div className="mx-auto flex max-w-[100rem]">
      <div className="sticky top-14 hidden h-[calc(100vh-3.5rem)] md:block">
        <LessonSidebar />
      </div>
      <LessonView key={lesson.slug} lesson={lesson} />
    </div>
  );
}
