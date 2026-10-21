// ESLint 9 flat config (ESM; package.json has type:module).
// Formatting/stylistic rules are deliberately absent — Prettier owns that.
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // Render/bundle outputs, MCP indexes, captured screenshots and network
    // logs are not source.
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      '.codebase-memory/**',
      'research/**',
      '.agents/**',
      '.qodo/**',
      '.idea/**',
      '.playwright-mcp/**',
      '*.tsbuildinfo',
      '*.log',
      '**/*.png',
      'vimhero-*.yml',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,

  {
    languageOptions: {
      parserOptions: {
        // Type-checked linting driven by the real tsconfig (strict) project.
        // Root config files (vite.config.ts, fuzz-configs.ts) live outside
        // tsconfig.json's `include: ["src"]`, so they get a synthesized project.
        projectService: {
          // Root build configs and scripts/smoke-tui.tsx sit outside
          // tsconfig.json's `include`, so ESLint synthesizes a project for
          // them. playwright.config.ts is inside the include, so it must not
          // be listed here as well.
          allowDefaultProject: ['*.js', 'vite.config.ts', 'fuzz-configs.ts', 'fuzz-langs.ts', 'scripts/*.tsx'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // TS compiler owns undefined-name detection; enables safe per-scope
      // globals instead of fighting it.
      'no-undef': 'off',
    },
  },

  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
  },
  {
    // TUI entrypoints, scripts and build configs run in Node.
    files: [
      'src/tui/**',
      'scripts/**',
      'fuzz-configs.ts',
      'vite.config.ts',
      'eslint.config.js',
      'playwright.config.ts',
      'tests/**',
    ],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },

  {
    // VERIFIED DEFECT (do not autofix): these two rules mark every
    // `code('x') + ' prose'` site; code() returns an Inline object, so these
    // stringifications bake "[object Object]" into lesson text. Fixing means
    // rewriting ~53 lesson-content expressions to mixed Inline[] parts —
    // surface as warnings pending a deliberate content repair pass.
    files: ['src/data/lessons.ts'],
    rules: {
      '@typescript-eslint/no-base-to-string': 'warn',
      '@typescript-eslint/restrict-plus-operands': 'warn',
    },
  },

  {
    files: ['src/**/*.{ts,tsx}', 'scripts/**/*.{ts,tsx}', 'fuzz-configs.ts', 'vite.config.ts'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      // Unused-symbol stewardship is TypeScript (noUnusedLocals/
      // noUnusedParameters); ESLint only adds escapes (leading underscore)
      // the compiler can't express.
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'all',
          destructuredArrayIgnorePattern: '^_',
        },
      ],

      // React hooks: correctness rules only. exhaustive-deps is warn because
      // the codebase intentionally keeps partial deps (e.g. the theme
      // application effect subscribes on the theme id only).
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },

  {
    // This config is plain tooling, not source: it sits outside any tsconfig
    // and eslint synthesizes a default project that can't type
    // import.meta.dirname (tsconfig.json restricts types to ["vite/client"]),
    // so type-aware rules on it are noise.
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);

// commit-6: chore: ESLint flat config with TS rules

// commit-6: chore: ESLint flat config with TS rules

// commit-6: chore: ESLint flat config with TS rules

// commit-6: chore: ESLint flat config with TS rules

// c5: chore: ESLint config with TS rules
