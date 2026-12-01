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

The web app is a static Vite build served by nginx in a container, deployed
to the homelab k3s cluster. It is publicly reachable at
**https://keysmith.homelab.lan/**.

### Topology (what actually runs)

| item | value |
|---|---|
| public URL | `https://keysmith.homelab.lan` — Technitium DNS CNAME → `ubuntu-box.homelab.lan` (192.168.1.7) |
| reverse proxy | Nginx Proxy Manager on 192.168.1.7 (cert signed by the `Homelab Local CA`), proxy host → `http://192.168.1.160` |
| cluster | k3s — master `192.168.1.13`, agent `192.168.1.14` (x86_64) |
| load balancer | MetalLB `http://192.168.1.160` (pinned via `loadBalancerIP` in the dev overlay) |
| image registry | Gitea's built-in OCI registry at `gitea.homelab.lan` (on the ubuntu-vm, PAT auth) |
| image | `gitea.homelab.lan/tikarammardi/keysmith:dev`, built `linux/amd64` (nodes are x86_64) |
| namespace / overlay | `keysmith-dev` / `k8s/overlays/dev` (1 replica, LoadBalancer service) |
| KUBECONFIG | `~/Desktop/kube/k3s.yaml` (manual deploys) / `KUBECONFIG` repo secret (CI) |
| CI runner | Gitea Actions `gitea/runner:5-dind` container on the ubuntu-vm (192.168.1.7); jobs run in the Gitea `ubuntu-latest` runner image |

Both k3s nodes carry a `/etc/rancher/k3s/registries.yaml` `configs` entry for
`https://gitea.homelab.lan` (PAT auth + CA file at
`/etc/rancher/k3s/homelab-ca.crt`); a new node without it will fail pulls
with TLS/auth errors.

### Manual deploy

```bash
# 1. Log in to the Gitea registry (PAT with package read+write)
echo "$GITEA_PAT" | docker login -u tikarammardi --password-stdin gitea.homelab.lan

# 2. Build for the nodes' architecture, verify, push
docker buildx build --platform linux/amd64 -t gitea.homelab.lan/tikarammardi/keysmith:dev --load .
[ "$(docker image inspect --format '{{.Architecture}}' gitea.homelab.lan/tikarammardi/keysmith:dev)" = "amd64" ]
docker push gitea.homelab.lan/tikarammardi/keysmith:dev

# 3. Deploy and wait for the rollout
KUBECONFIG=~/Desktop/kube/k3s.yaml kubectl apply -k k8s/overlays/dev
KUBECONFIG=~/Desktop/kube/k3s.yaml kubectl rollout status deployment/keysmith -n keysmith-dev

# 4. Verify both layers (flat, explicit probes)
curl -s http://192.168.1.160/healthz            # k8s + MetalLB
curl -sk https://keysmith.homelab.lan/healthz   # full path via NPM
```

### Auto deploy (Gitea Actions)

Pushes to `main` on Gitea (`gitea.homelab.lan`) run
`.gitea/workflows/deploy.yml`. The runner is a `gitea/runner:5-dind`
container on the ubuntu-vm (192.168.1.7); every job runs in the Gitea
`ubuntu-latest` runner image (node 24, npm, git, docker CLI wired to the
runner's dind daemon). The same gate also runs on GitHub
(`.github/workflows/ci.yml`) for pushes/PRs to the primary remote — the
deploy steps live only on the Gitea side because public runners cannot
reach the homelab LAN. Pipeline: typecheck → lint → unit tests → fuzz
(92×3 + 552×3 seeds) → TUI smoke → build → E2E (Playwright, real prod
bundle) → `docker login` to the Gitea registry → Docker build (native
`linux/amd64`) → push to `gitea.homelab.lan/tikarammardi/keysmith:dev`
→ install kubectl → `kubectl apply -k k8s/overlays/dev` →
rollout wait → smoke checks against both `http://192.168.1.160/healthz`
and `https://keysmith.homelab.lan/healthz`.

Two repo secrets: `KUBECONFIG` — the full kubeconfig file contents
for the k3s cluster (`https://192.168.1.13:6443`) — and
`GITEA_REGISTRY_TOKEN` — a Gitea PAT with package read+write, used for
`docker login` in CI and (same token) for the k3s `registries.yaml`
pull auth. The LAN addresses are hardcoded in the workflow on purpose.

Trigger: push to `main`, or **Actions → Run workflow** in the Gitea UI.

### Notes

- `k8s/overlays/prod` is legacy/aspirational: its in-cluster ingress targets
  the placeholder `keysmith.example.com`. With Nginx Proxy Manager in front,
  the dev overlay + LB is the real serving path — do not apply the prod
  overlay unless you are deliberately moving TLS into the cluster.

## License

MIT

<!-- c0: docs: add README -->
