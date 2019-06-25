// Left sidebar — our "keychain": the 12-section / 52-lesson curriculum.
// Each track is a keymark (index + name + live ember heat bar of completion);
// lessons hang on a rail like keys — struck when done, hot when open; a
// lesson's keys collapse into one chord chip.

import { useEffect, useRef } from 'react';
import { Link, useRoute } from '../router';
import { SECTIONS } from '../data/lessons';
import { useProgress } from '../store/progress';

export function LessonSidebar(): React.JSX.Element {
  const route = useRoute();
  const activeSlug = route.parts[0] === 'lessons' ? route.parts[1] : undefined;
  const { completedLessons } = useProgress();
  const activeRef = useRef<HTMLAnchorElement>(null);

  // keep the open lesson visible when navigating long lists (ctrl+j/k)
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeSlug]);

  return (
    <aside className="h-full w-56 shrink-0 border-r border-edge bg-panel/60 px-4 py-6">
      <div className="h-full max-h-full overflow-y-auto pr-1.5">
        {SECTIONS.map((section, si) => {
          const done = section.lessons.filter((l) => completedLessons.includes(l.slug)).length;
          const heat = done / section.lessons.length;
          return (
            <div key={section.name} className="mb-6">
              {/* keymark: track number + name + heat of your completion */}
              <div className="keymark mb-2 pr-0.5">
                <span className="font-mono text-[10px] font-black text-acc">
                  {String(si + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold uppercase tracking-widest text-fg/80">
                  {section.name}
                </span>
                <span
                  className={`shrink-0 font-mono text-[10px] tabular-nums ${
                    heat === 1 ? 'font-bold text-acc' : 'text-mut'
                  }`}
                >
                  {done}/{section.lessons.length}
                </span>
                <span className="keymark__strip" aria-hidden="true">
                  <span className="keymark__heat" style={{ width: `${heat * 100}%` }} />
                </span>
              </div>

              {/* the chain */}
              <div className="keyrail">
                {section.lessons.map((lesson) => {
                  const isActive = lesson.slug === activeSlug;
                  const isDone = completedLessons.includes(lesson.slug);
                  return (
                    <Link
                      key={lesson.slug}
                      ref={isActive ? activeRef : undefined}
                      to={`/lessons/${lesson.slug}`}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex items-center rounded-md py-1 pl-1 pr-1.5 font-mono text-[12.5px] transition-colors ${
                        isActive ? 'bg-card text-fg' : 'text-mut hover:bg-card/60 hover:text-fg'
                      }`}
                    >
                      <span className="grid w-[18px] shrink-0 place-items-center" aria-hidden="true">
                        <span className="keynode" data-done={isDone} data-hot={isActive}>
                          {isDone ? '✓' : ''}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1 truncate">{lesson.label}</span>
                      <span className="keychord hidden shrink-0 xl:inline-flex" aria-hidden="true">
                        {lesson.keys.slice(0, 4).map((k, i) => (
                          <span key={i}>{k}</span>
                        ))}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

// commit-87: feat(web): LessonSidebar component

// commit-84: feat(web): LessonSidebar component

// c83: feat(web): LessonSidebar component
