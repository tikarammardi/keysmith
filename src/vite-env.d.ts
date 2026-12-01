/// <reference types="vite/client" />

// Build-time constants injected by vite.config.ts (see its `define` block).
declare global {
  /**
   * Version/tag of the running build, baked in at build time: the release
   * tag if one points at this commit, otherwise the short commit SHA (or the
   * package.json version as a last resort). See resolveVersion() in
   * vite.config.ts for the resolution order.
   */
  const __APP_VERSION__: string;
}

export {};
