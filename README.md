# Keysmith

A comprehensive Vim learning application with both web (React) and terminal (Ink) interfaces. Learn Vim through interactive lessons, practice drills, and mini-games.

## Features

### Web Application (React + TypeScript + Vite)
- **52 interactive lessons** covering movements, operators, text objects, search, and more
- **43 practice skills** organized by category (movement, insertion, editing, text-objects, visual)
- **Mini-games** with bug-avoidance mechanics for engaging practice
- **11 built-in themes** (Forge, Dracula, Nord, Rosé Pine Dawn, etc.)
- **Language-aware documents** for JavaScript, TypeScript, Go, SQL, Python, YAML
- **Progress tracking** with streaks, heatmaps, and command mastery stats
- **Keyboard shortcuts** (g/p/t/l) for fast navigation
- **Responsive design** down to 320px mobile
- **Accessible** (ARIA labels, focus management, keyboard navigation)

### Terminal UI (Ink)
- Full parity with web: lessons, practice, stats, settings
- Raw mode key handling for authentic Vim experience
- OSC52 clipboard integration
- Theme support with terminal-optimized colors
- Progress sync with web store

### Engine (Core Vim Implementation)
- Deterministic PRNG (xorshift128+) for reproducible runs
- Complete motion system: word, line, paragraph, find-char, search
- Text objects: iw/aw/iW/aW, ip/ap, i"/a", ib/ab, etc.
- Operators: d/c/y/v with motions and text objects
- Visual modes: charwise, linewise, blockwise
- Repeat (.) and macro support
- Undo/redo with branching
- Command-line mode (/, ?, :, !)
- Goal-based learning with adaptive difficulty

## Quick Start

```bash
# Install dependencies
npm install

# Development server (web)
npm run dev

# Terminal UI
npm run tui

# Run tests
npx vitest run

# Type check
npx tsc --noEmit

# Lint
npm run lint

# Build for production
npm run build
npm run preview
```

## Project Structure

```
src/
├── engine/          # Core Vim engine (reducer, motions, adders, goal builder)
├── game/            # GameSession, scoring, bug spawning
├── data/            # Lessons, practice docs, curriculum, commands
├── store/           # Progress persistence, settings, streak math
├── theme/           # 11 themes, CSS variable tokens
├── components/      # Web React components
├── pages/           # Lesson, Practice, Settings, Stats pages
├── tui/             # Terminal UI (Ink components)
└── lib/             # Syntax highlighter
```

## Testing

- **Unit tests**: 66 tests covering engine, session, store
- **Fuzzing**: 92 configs × 3 seeds + 552 lang-resolved × 3 seeds
- **TUI journey**: pty-based headless integration test
- **Web journey**: Playwright 128-step full app verification (dev + prod build)

## Deployment

- Docker multi-arch (amd64/arm64)
- Kubernetes manifests with dev/prod overlays
- GitHub Actions CI/CD pipeline

## License

MIT

<!-- c0: docs: add README -->
