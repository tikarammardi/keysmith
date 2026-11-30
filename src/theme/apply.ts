import { THEMES } from './themes';

/** Theme ids that are safe to set, with 'catppuccin' as fallback. */
export function normalizeTheme(id: string | undefined): string {
  return THEMES.some((t) => t.id === id) ? (id as string) : 'catppuccin';
}

/**
 * Write the active theme's `--t-*` variables onto <html> and clear any left
 * behind by a previous theme. Themes are partial — `forge` is the :root
 * baseline written directly in index.css, so it means "remove overrides".
 */
export function applyTheme(id: string): void {
  const themeId = normalizeTheme(id);
  const root = document.documentElement;
  const active = THEMES.find((t) => t.id === themeId);
  if (!active) return;

  const owned = new Set(Object.keys(active.vars));
  const everyKey = new Set(THEMES.flatMap((t) => Object.keys(t.vars)));
  for (const k of everyKey) {
    if (!owned.has(k)) root.style.removeProperty(k);
  }
  for (const [k, v] of Object.entries(active.vars)) {
    root.style.setProperty(k, v);
  }

  if (themeId === 'forge') delete root.dataset.theme;
  else root.dataset.theme = themeId;
}

// commit-72: feat(theme): runtime theme application to document

// commit-69: feat(theme): runtime theme application to document

// c68: feat(theme): runtime theme application to document
