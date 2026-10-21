// /lessons/:slug — sidebar + prose blocks + playground + Back/Next cards.
// Ctrl+J / Ctrl+K navigate next / previous.

import { useEffect, useMemo, useState } from 'react';
import { Link, navigate, useCanonicalPath, useRoute } from '../router';
import { resolvedPlayground, nextLesson, prevLesson, lessonBySlug, type Lesson } from '../data/lessons';
import { progress, useProgress } from '../store/progress';
import { BlockRenderer } from '../components/BlockRenderer';
import { PlaygroundPanel } from '../components/PlaygroundPanel';
import { LessonSidebar } from '../components/LessonSidebar';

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
      <div className="font-mono text-[11px] uppercase tracking-widest text-mut">{label}</div>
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
  const [instructionsCollapsed, setInstructionsCollapsed] = useState(false);

  // When collapsed: left panel = 0 (hidden), right = 1fr (full width)
  // When expanded: left = minmax(0, 1fr) with max ~560px, right = 1fr
  const gridCols = instructionsCollapsed ? '0 1fr' : 'minmax(0, 560px) 1fr';

  return (
    <main className="min-w-0 flex-1 px-6 py-10 sm:px-10">
      {interactive ? (
        <div className="relative min-w-0 lg:grid lg:items-start lg:gap-8" style={{ gridTemplateColumns: gridCols }}>
          {/* Split container with vertical divider and toggle on the seam */}
          <div className="relative min-h-0">
            {/* reading pane - left panel */}
            <div
              className={`min-w-0 transition-all duration-300 overflow-hidden ${
                instructionsCollapsed ? 'w-0 opacity-0 pointer-events-none' : 'max-w-[560px]'
              }`}
              aria-hidden={instructionsCollapsed}
            >
              <BlockRenderer blocks={lesson.blocks} />
            </div>

            {/* Vertical divider/separator between panes */}
            <div
              id="lesson-divider"
              className={`absolute top-0 bottom-0 right-[-1px] w-[1px] transition-all duration-300 ${
                instructionsCollapsed ? 'opacity-0' : 'opacity-50'
              } bg-edge`}
              aria-hidden="true"
            />

            {/* Collapse/expand toggle - centered on divider when expanded, moves to editor left edge when collapsed */}
            <button
              type="button"
              id="lesson-toggle"
              onClick={() => setInstructionsCollapsed(!instructionsCollapsed)}
              className="absolute top-1/2 -translate-y-1/2 z-10 w-8 h-8 flex items-center justify-center rounded-full border border-edge bg-card/50 text-mut hover:border-acc/40 hover:text-acc hover:bg-card transition-all duration-300 shadow-lg"
              title={instructionsCollapsed ? 'Expand instructions' : 'Collapse instructions'}
              aria-label={instructionsCollapsed ? 'Expand instructions' : 'Collapse instructions'}
              style={{
                right: instructionsCollapsed ? 'calc(100% - 20px)' : '-20px',
                left: 'auto',
                top: '50%',
                transform: 'translateY(-50%)',
                backgroundColor: instructionsCollapsed ? 'var(--color-acc)' : 'var(--color-card)',
                color: instructionsCollapsed ? 'var(--color-onacc)' : 'var(--color-mut)',
                borderColor: instructionsCollapsed ? 'var(--color-acc)' : 'var(--color-edge)',
                boxShadow: instructionsCollapsed
                  ? '0 0 0 2px var(--color-acc), 0 4px 12px rgba(0,0,0,0.3)'
                  : '0 4px 12px rgba(0,0,0,0.2)',
              }}
            >
              {instructionsCollapsed ? '›' : '‹'}
            </button>
          </div>

          {/* do-pane: challenge + mini-game + lesson nav, pinned beside the prose */}
          <aside className="mt-10 lg:sticky lg:top-14 lg:mt-0 lg:self-start lg:pr-1 min-w-0">
            {/* max-h lives on an inner scroll container — a scroll container
                cannot itself be the sticky element (it would stick to its own
                scrollport and never move) */}
            <div className="flex max-h-[calc(100vh-3.5rem)] flex-col gap-8 overflow-y-auto lg:pr-1 min-w-0">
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
                    Mini-game <span className="font-mono text-sm text-mut">· {lesson.miniGame.goalsToComplete} goals</span>
                  </h2>
                  <PlaygroundPanel config={lesson.miniGame} settings={settings} />
                </section>
              )}

              <div className="flex items-stretch gap-4">
                {prev ? (
                  <NavCard to={`/lessons/${prev.slug}`} label="back · ctrl+k" title={prev.label} direction="back" />
                ) : (
                  <div className="flex-1" />
                )}
                {next ? (
                  <NavCard to={`/lessons/${next.slug}`} label="next · ctrl+j" title={next.label} direction="next" />
                ) : (
                  <div className="flex-1" />
                )}
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <div className="min-w-0">
          <BlockRenderer blocks={lesson.blocks} />
        </div>
      )}

      {!interactive && (
        <div className="mt-14 flex items-stretch gap-4">
          {prev ? (
            <NavCard to={`/lessons/${prev.slug}`} label="back · ctrl+k" title={prev.label} direction="back" />
          ) : (
            <div className="flex-1" />
          )}
          {next ? (
            <NavCard to={`/lessons/${next.slug}`} label="next · ctrl+j" title={next.label} direction="next" />
          ) : (
            <div className="flex-1" />
          )}
        </div>
      )}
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
        <Link to="/lessons/intro-to-modes" className="mt-4 inline-block font-mono text-sm text-acc hover:underline">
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

// commit-89: feat(web): Lesson page

// commit-86: feat(web): Lesson page

// c85: feat(web): Lesson page
