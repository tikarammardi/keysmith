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
to the homelab k3s cluster. Two environments, one branch each:

| | production | development |
|---|---|---|
| branch | `main` | `develop` |
| deployed image | `keysmith:<sha>` (rolling alias `:prod`) | `keysmith:<sha>` (rolling alias `:dev`) |
| namespace / overlay | `keysmith` / `k8s/overlays/prod` (3 replicas) | `keysmith-dev` / `k8s/overlays/dev` (1 replica) |
| MetalLB | IP from the pool — `kubectl get svc keysmith -n keysmith` | IP from the pool — `kubectl get svc keysmith -n keysmith-dev` |
| public URL | `https://keysmith.homelab.lan` | `https://keysmith-dev.homelab.lan` |

### Topology (what actually runs)

| item | value |
|---|---|
| reverse proxy | Nginx Proxy Manager on 192.168.1.7 (certs signed by the `Homelab Local CA`): each domain proxies to the LoadBalancer IP its Service holds (`kubectl get svc`) |
| cluster | k3s — master `192.168.1.13`, agent `192.168.1.14` (x86_64) |
| load balancer | MetalLB (pool 192.168.1.100–250); each LoadBalancer Service gets an IP from the pool — nothing is pinned |
| image registry | Gitea's built-in OCI registry at `gitea.homelab.lan` (on the ubuntu-vm, PAT auth) |
| image | `gitea.homelab.lan/tikarammardi/keysmith:<sha>`, built `linux/amd64` (nodes are x86_64) |
| KUBECONFIG | `~/Desktop/kube/k3s.yaml` (manual deploys) / `KUBECONFIG` repo secret (CI) |
| CI runner | Gitea Actions runner pods on k3s (`gitea/runner:5-dind`, 2× capacity 1 — homelab-stacks/gitea-runner/k8s); jobs run in the Gitea `ubuntu-latest` runner image (the deploy job uses `alpine/k8s:1.32.4`) |

**Why k8s is always pointed at the commit SHA, not the `:prod`/`:dev`
alias.** CI overwrites the rolling alias in the registry on every push. If
the deployment tracked that tag, the manifest would never change, k8s would
see "no change", the old pod would keep running — and `rollout status`
would still report success (this is how a 5h-old pod ended up serving
"production"). The `:<sha>` tag guarantees every push rolls, and old tags
stay in the registry, so `kubectl rollout undo` is a real rollback. The UI
footer and `GET /version` render the same build identifier, so the pod's
image and what the browser shows can be cross-checked.

Both k3s nodes carry a `/etc/rancher/k3s/registries.yaml` `configs` entry for
`https://gitea.homelab.lan` (PAT auth + CA file at
`/etc/rancher/k3s/homelab-ca.crt`); a new node without it will fail pulls
with TLS/auth errors.

### Manual deploy

```bash
# 1. Log in to the Gitea registry (PAT with package read+write)
echo "$GITEA_PAT" | docker login -u tikarammardi --password-stdin gitea.homelab.lan

# 2. Build for the nodes' architecture, verify, push (tag = commit SHA)
SHA=$(git rev-parse --short HEAD)
docker buildx build --platform linux/amd64 -t gitea.homelab.lan/tikarammardi/keysmith:$SHA --load .
[ "$(docker image inspect --format '{{.Architecture}}' gitea.homelab.lan/tikarammardi/keysmith:$SHA)" = "amd64" ]
docker push gitea.homelab.lan/tikarammardi/keysmith:$SHA

# 3. Deploy the exact commit image and wait for the rollout.
#    kubectl's kustomize has no --image flag, so render the overlay and
#    rewrite the tag in the rendered manifest (same as CI does):
deploy() { # $1 = overlay dir, $2 = namespace
  kubectl kustomize "k8s/overlays/$1" \
    | sed "s|tikarammardi/keysmith:[A-Za-z0-9._-]*|tikarammardi/keysmith:$SHA|" \
    | KUBECONFIG=~/Desktop/kube/k3s.yaml kubectl apply -f -
  KUBECONFIG=~/Desktop/kube/k3s.yaml kubectl rollout status deployment/keysmith -n "$2"
}
deploy prod keysmith       # production
deploy dev keysmith-dev    # development

# 4. Verify (flat, explicit probes)
KUBECONFIG=~/Desktop/kube/k3s.yaml kubectl get pods -n keysmith
KUBECONFIG=~/Desktop/kube/k3s.yaml kubectl get svc keysmith -n keysmith
KUBECONFIG=~/Desktop/kube/k3s.yaml kubectl get pods -n keysmith-dev
KUBECONFIG=~/Desktop/kube/k3s.yaml kubectl get svc keysmith -n keysmith-dev
curl -sk https://keysmith.homelab.lan/healthz     # prod: full path via NPM
curl -sk https://keysmith-dev.homelab.lan/healthz # dev: full path via NPM
# The svc EXTERNAL-IP is what the NPM host for that domain must proxy to.
```

### Auto deploy (Gitea Actions)

Pushes to `main` (production) and `develop` (development) on Gitea
(`gitea.homelab.lan`) run `.gitea/workflows/deploy.yml`. The runners are
k3s pods (`gitea/runner:5-dind`, 2× capacity 1); every job runs in the
Gitea `ubuntu-latest` runner image (node 24, npm, git, docker CLI wired
to the runner's dind daemon) except the deploy job, which runs in
`alpine/k8s:1.32.4` — kubectl matching the k3s server version, no
download step. The same gate also runs on GitHub
(`.github/workflows/ci.yml`) for pushes/PRs to the primary remote — the
deploy steps live only on the Gitea side because public runners cannot
reach the homelab LAN. Pipeline (both branches): test gate in parallel —
typecheck ∥ lint ∥ unit tests ∥ [develop only: fuzz 92×3 + 552×3 seeds +
TUI smoke] — then, only if the whole gate is green, `docker login` to the
Gitea registry → Docker build (native `linux/amd64`) → push
`keysmith:<sha>` plus the `:prod`/`:dev` alias → render the overlay,
rewrite the image tag to `:<sha>`, apply, rollout wait → verify pods and
svc (image tag + LoadBalancer IP). E2E (Playwright) is not in the
pipeline — run `npm run test:e2e` locally.

Two repo secrets: `KUBECONFIG` — the full kubeconfig file contents
for the k3s cluster (`https://192.168.1.13:6443`) — and
`REGISTRY_TOKEN` — a Gitea PAT with package read+write, used for
`docker login` in CI and (same token) for the k3s `registries.yaml`
pull auth.

Trigger: push to `main` or `develop`, or **Actions → Run workflow** in the
Gitea UI.

### Notes

- No LB IP is pinned anywhere: MetalLB assigns each LoadBalancer Service
  an IP from its pool, and the NPM host for a domain proxies to whatever
  IP that Service currently holds (`kubectl get svc`). If a Service is
  deleted and recreated it may get a different IP — repoint the NPM host.
- The NPM host `keysmith-dev.homelab.lan` must exist (pointed at the dev
  Service's IP) before the first `develop` push.
- Cutover from the old single-environment layout (everything in
  `keysmith-dev`, serving `keysmith.homelab.lan` from `192.168.1.160`):
  push `main` first — the prod namespace takes a fresh LB IP, and
  repointing the `keysmith.homelab.lan` NPM host at it switches prod over
  with no gap (the old dev Service keeps serving until then) — then push
  `develop` and point `keysmith-dev.homelab.lan` at the dev Service's IP.

## License

MIT

<!-- c0: docs: add README -->
