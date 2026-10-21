// /settings — theme picker (palette plates), line numbers with a live editor
// preview, arrow keys, popups, vimrc key remaps, and a standalone danger
// zone for progress reset. Everything stays in local storage.

import { useEffect, useState } from 'react';
import { parseVimrc } from '../engine/reducer';
import { progress, useProgress, type Settings } from '../store/progress';
import { CodeView } from '../components/CodeView';
import { THEMES } from '../theme/themes';
import { LANGS, matchLang, PRACTICE_DOCUMENTS } from '../data/documents';
import type { DisplayLineNumberMode } from '../components/CodeView';

const LINE_MODES: { id: DisplayLineNumberMode; label: string }[] = [
  { id: 'none', label: 'off' },
  { id: 'absolute', label: 'absolute' },
  { id: 'relative', label: 'relative' },
  { id: 'hybrid', label: 'hybrid' },
  { id: 'absolute-relative', label: 'absolute + relative' },
];

const PREVIEW_LINES = ['const demo = "preview";', 'function run() {', '  return demo;', '}'];

function Kicker({ children, tone = 'acc' }: { children: React.ReactNode; tone?: 'acc' | 'rust' }): React.JSX.Element {
  return (
    <div
      className={`mb-5 font-mono text-[11px] font-bold uppercase tracking-widest ${
        tone === 'rust' ? 'text-rust' : 'text-acc'
      }`}
    >
      {children}
    </div>
  );
}

function Toggle({
  on,
  onChange,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        on ? 'bg-acc' : 'bg-panel'
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-fg transition-all ${
          on ? 'left-[1.4rem]' : 'left-0.5'
        }`}
      />
    </button>
  );
}

function Row({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 py-5">
      <div className="max-w-md">
        <div className="font-mono text-sm font-semibold text-fg">{title}</div>
        <div className="mt-1 font-mono text-xs leading-5 text-mut">{desc}</div>
      </div>
      <div className="pt-1">{children}</div>
    </div>
  );
}

export function SettingsPage(): React.JSX.Element {
  const { settings } = useProgress();
  const [keymapText, setKeymapText] = useState(settings.keymapText);
  const [resetAsk, setResetAsk] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!resetMsg) return;
    const t = window.setTimeout(() => setResetMsg(null), 4500);
    return () => window.clearTimeout(t);
  }, [resetMsg]);

  useEffect(() => {
    if (!resetAsk) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setResetAsk(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resetAsk]);

  const set = (patch: Partial<Settings>): void => progress.setSettings(patch);
  const keymap = parseVimrc(keymapText);
  const normalEntries = Object.entries(keymap.normal);
  const insertEntries = keymap.insertSequences;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="mb-1 font-sans text-3xl font-bold tracking-tight text-fg">Settings</h1>
      <p className="mb-8 font-mono text-xs text-mut">
        Stored locally in your browser — nothing leaves this page.
      </p>

      {/* appearance */}
      <section className="mb-5 rounded-xl border border-edge bg-card/50 p-5">
        <Kicker>appearance</Kicker>
        <div
          role="radiogroup"
          aria-label="Theme"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
        >
          {THEMES.map((t) => {
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                role="radio"
                aria-checked={active}
                type="button"
                onClick={() => set({ theme: t.id })}
                className={`rounded-lg border p-2 text-left transition-colors ${
                  active ? 'border-acc bg-acc/10' : 'border-edge hover:border-fg/30'
                }`}
              >
                {/* plate strip: bg · panel · fg · muted · accent */}
                <span
                  className={`flex h-9 overflow-hidden rounded-md border ${
                    active ? 'border-acc/60' : 'border-edge'
                  }`}
                >
                  {t.swatch.map((c, i) => (
                    <span key={i} style={{ background: c }} className="flex-1" />
                  ))}
                </span>
                <span className="mt-1.5 flex items-center justify-between gap-1">
                  <span
                    className={`truncate font-mono text-xs ${active ? 'font-bold text-fg' : 'text-mut'}`}
                  >
                    {t.name}
                  </span>
                  {active && (
                    <span aria-hidden="true" className="font-mono text-[10px] text-acc">
                      ●
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* languages */}
      <section className="mb-5 rounded-xl border border-edge bg-card/50 p-5">
        <Kicker>languages</Kicker>
        <div className="font-mono text-xs leading-5 text-mut">
          Pick your stack — practice and lesson challenges will use code from it, falling back to
          the web corpus when a stack cannot serve a skill. None selected means everything. A few
          signature challenges with hand-pinned goal sets keep their own text.
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {LANGS.map((l) => {
            const on = settings.langs.includes(l.id);
            return (
              <button
                key={l.id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const next = on
                    ? settings.langs.filter((x) => x !== l.id)
                    : [...settings.langs, l.id];
                  set({ langs: next });
                }}
                className={`rounded-md px-3 py-1.5 font-mono text-xs transition-colors ${
                  on ? 'bg-acc font-semibold text-onacc' : 'bg-panel text-mut hover:text-fg'
                }`}
              >
                {l.label}
              </button>
            );
          })}
        </div>
        <div className="mt-3 font-mono text-[11px] text-mut">
          {PRACTICE_DOCUMENTS.filter((d) => matchLang(d, settings.langs)).length} of{' '}
          {PRACTICE_DOCUMENTS.length} code documents{' '}
          {settings.langs.length ? 'match your stack' : 'available'}
        </div>
      </section>

      {/* editor */}
      <section className="mb-5 rounded-xl border border-edge bg-card/50 p-5">
        <Kicker>editor</Kicker>
        <div className="divide-y divide-edge/60">
          <div className="pb-1">
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div>
                <div className="font-mono text-sm font-semibold text-fg">Line numbers</div>
                <div className="mt-1 font-mono text-xs leading-5 text-mut">
                  How numbers render in every editor. The preview updates live.
                </div>
                <div className="mt-3 flex flex-col items-start gap-1.5">
                  {LINE_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={settings.lineNumberMode === m.id}
                      onClick={() => set({ lineNumberMode: m.id })}
                      className={`w-44 rounded-md px-3 py-1 text-left font-mono text-xs transition-colors ${
                        settings.lineNumberMode === m.id
                          ? 'bg-acc font-semibold text-onacc'
                          : 'bg-panel text-mut hover:text-fg'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto rounded-lg border border-edge bg-editor p-3 font-mono text-[13px]">
                <CodeView
                  lines={PREVIEW_LINES}
                  cursor={{ x: 9, y: 1 }}
                  mode="normal"
                  lineNumberMode={settings.lineNumberMode as DisplayLineNumberMode}
                  viewport={{ width: 80, height: 15, topLine: 0 }}
                />
              </div>
            </div>
          </div>

          <Row
            title="Arrow keys"
            desc="Allow the arrow keys to move the cursor. Disabled by default — arrows are the enemy of muscle memory."
          >
            <Toggle on={settings.arrowKeysEnabled} onChange={(v) => set({ arrowKeysEnabled: v })} />
          </Row>

          <Row
            title="Popups"
            desc="Show feedback callouts like “Great!” and “Use j instead!” while you practice."
          >
            <Toggle on={settings.popupsEnabled} onChange={(v) => set({ popupsEnabled: v })} />
          </Row>
        </div>
      </section>

      {/* keymaps */}
      <section className="mb-5 rounded-xl border border-edge bg-card/50 p-5">
        <Kicker>keymaps</Kicker>
        <div className="font-mono text-xs leading-5 text-mut">
          Paste vimrc-style mappings. Lines starting with &quot; are ignored. Supported: nnoremap,
          inoremap, noremap.
        </div>
        <textarea
          value={keymapText}
          onChange={(e) => setKeymapText(e.target.value)}
          onBlur={() => set({ keymapText })}
          spellCheck={false}
          rows={5}
          className="mt-3 w-full resize-y rounded-lg border border-edge bg-editor p-3 font-mono text-xs leading-6 text-parch outline-none focus:border-acc/40"
        />
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] tracking-widest text-mut uppercase">parsed:</span>
          {normalEntries.length + insertEntries.length === 0 && (
            <span className="font-mono text-xs text-iron">none</span>
          )}
          {normalEntries.map(([seq, target]) => (
            <span
              key={`n-${seq}`}
              className="rounded border border-edge bg-panel px-2 py-0.5 font-mono text-xs text-parch"
            >
              n: {seq} → {target}
            </span>
          ))}
          {insertEntries.map((e) => (
            <span
              key={`i-${e.seq}`}
              className="rounded border border-edge bg-panel px-2 py-0.5 font-mono text-xs text-parch"
            >
              i: {e.seq} → {e.target}
            </span>
          ))}
        </div>
      </section>

      {/* what's not covered */}
      <section className="mb-5 rounded-xl border border-edge bg-card/50 p-5">
        <Kicker>what's not covered</Kicker>
        <div className="font-mono text-xs leading-6 text-mut">
          Keysmith is a <strong className="text-fg">Vim tutor</strong>, not a full Vim clone. These features are
          intentionally omitted — they aren't needed for learning core editing skills:
        </div>
        <div className="mt-3 text-xs text-mut space-y-1 font-mono">
          <div><strong className="text-fg">Navigation:</strong> Marks (<kbd>m</kbd>/<kbd>`</kbd>), jump list (<kbd>Ctrl+o</kbd>/<kbd>Ctrl+i</kbd>)</div>
          <div><strong className="text-fg">Windows/Tabs:</strong> Splits (<kbd>Ctrl+w</kbd>), tabs (<kbd>gt</kbd>/<kbd>gT</kbd>), window mgmt</div>
          <div><strong className="text-fg">Advanced:</strong> Folds (<kbd>zo</kbd>/<kbd>zc</kbd>), diff mode, <kbd>:</kbd>global, Vimscript</div>
          <div><strong className="text-fg">Registers:</strong> Named registers (<kbd>"a</kbd>-<kbd>z</kbd>), expression <kbd>=</kbd>, black hole <kbd>_</kbd></div>
          <div><strong className="text-fg">Ex commands:</strong> <kbd>:</kbd>terminal, <kbd>:</kbd>make, <kbd>:</kbd>grep, <kbd>:</kbd>vimgrep, quickfix list</div>
          <div><strong className="text-fg">Programming:</strong> <kbd>:</kbd>make, <kbd>:</kbd>grep/<kbd>:</kbd>vimgrep, quickfix, location list</div>
        </div>
        <p className="mt-3 font-mono text-xs text-mut/70">
          Why? Keysmith teaches the <strong className="text-fg">80% of Vim you use 99% of the time</strong>. These features are
          powerful but rarely needed for learning core editing fluency. Full Vim/Neovim covers them when you're ready.
        </p>
      </section>

      {/* danger zone */}
      <section className="rounded-xl border border-rust/40 bg-rust/5 p-5">
        <Kicker tone="rust">danger zone</Kicker>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-md">
            <div className="font-mono text-sm font-semibold text-rust">Reset progress</div>
            <div className="mt-1 font-mono text-xs leading-5 text-mut">
              Clears completed lessons, XP, and the activity heatmap. Settings are kept.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setResetAsk(true)}
            className="rounded-lg border border-rust/40 px-4 py-2 font-mono text-xs font-semibold text-rust transition-colors hover:bg-rust/10"
          >
            reset progress
          </button>
        </div>
        {resetMsg && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-3 font-mono text-xs ${resetMsg.kind === 'ok' ? 'text-acc' : 'text-rust'}`}
          >
            {resetMsg.text}
          </div>
        )}
      </section>

      {resetAsk && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-[2px]"
          onClick={() => setResetAsk(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm reset"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-rust/40 bg-card p-6 shadow-2xl"
          >
            <Kicker tone="rust">danger zone</Kicker>
            <h2 className="mt-1 font-mono text-lg font-bold text-fg">Reset all progress?</h2>
            <p className="mt-2 font-mono text-xs leading-5 text-mut">
              Completed lessons, XP, and the activity heatmap are cleared. Your settings — theme,
              editor, keymaps, languages — are kept.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setResetAsk(false)}
                className="rounded-lg border border-edge px-4 py-2 font-mono text-xs text-mut transition-colors hover:text-fg"
              >
                cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    progress.resetProgress();
                    setResetMsg({ kind: 'ok', text: 'Progress cleared — fresh start. Your settings are kept.' });
                  } catch {
                    setResetMsg({ kind: 'err', text: 'Could not clear progress — try again.' });
                  }
                  setResetAsk(false);
                }}
                className="rounded-lg border border-rust bg-rust/15 px-4 py-2 font-mono text-xs font-semibold text-rust transition-colors hover:bg-rust/25"
              >
                reset everything
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// commit-91: feat(web): Settings page

// commit-96: refactor(web): practice skill list with categories

// commit-103: perf: CodeView viewport virtualization

// commit-110: fix(engine): find-char repeat (; ,) direction

// commit-117: fix(engine): 'gE' motion end-of-word

// commit-124: feat(web): 404 page for unknown routes

// commit-131: feat(web): language badge in practice header

// commit-88: feat(web): Settings page

// commit-93: refactor(web): practice skill list with categories

// commit-100: perf: CodeView viewport virtualization

// commit-107: fix(engine): find-char repeat (; ,) direction

// commit-114: fix(engine): 'gE' motion end-of-word

// commit-121: feat(web): 404 page for unknown routes

// commit-128: feat(web): language badge in practice header

// commit-264: feat: full Playwright journey (128 steps)

// c87: feat(web): Settings page

// c93: refactor(web): practice skill list with categories

// c100: perf: CodeView viewport virtualization

// c107: fix(engine): find-char repeat (; ,) direction

// c114: fix(engine): 'gE' motion end-of-word

// c121: feat(web): 404 page for unknown routes

// c128: feat(web): language badge in practice header

// c264: feat: full Playwright journey (128 steps)
