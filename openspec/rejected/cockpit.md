# Rejected: cockpit

## Scope

Rejected Web UI, client-plugin, host-projection, and browser-bundling designs
for the `cockpit` domain (`cockpit/projection`, `cockpit/workspace-ui`,
`cockpit/live-ui`, `cockpit/decision-ui`). Enforced by
`checks/gates/rejected.ts`.

## Active

### <a id="r-037"></a>R-037 — Writing case files from the cockpit UI or scanning `runs/` from the browser
- **Seam**: `ui | projection`
- **Rejected**: Adding any case-file write path in the cockpit client (or making What-If/Studio mutate case files), letting the browser scan `runs/` directly, or embedding literal `runs/` path logic / raw Markdown artifact parsing in client code.
- **Why**: Violates the read-only cockpit contract and single-writer boundary (`bsim` owns `state.json`), couples client code to filesystem layouts, and creates shadow parsers that drift from host projections.
- **Instead**: Serve all case views from read-only host HTTP projections (`/bizsim/projection`, `detail=process`/`studio`, `/bizsim/final`) through one shared projection store and keep What-If strictly draft-only in memory.
- **Reopen when**: never: read-only cockpit and single-writer invariant (`openspec/specs/cockpit/decision-ui/spec.md`, `openspec/specs/cockpit/workspace-ui/spec.md`, `openspec/specs/cockpit/projection/spec.md`).
- **Origin**: `2026-10-22-client-cockpit`, `2026-10-23-cockpit-decision-surface`, `2026-11-21-cockpit-single-owner`, `2026-11-28-cockpit-decision-studio-and-visuals` (Legacy: D28, D29, D39)

### <a id="r-038"></a>R-038 — Taking over `conversation.composer` overlay or shipping a shadow What-If modal
- **Seam**: `ui`
- **Rejected**: Registering a custom `conversation.composer` (`overlay: true`) replacement for DSH's native `InputBar`, or embedding a static sample What-If modal inside the client bundle.
- **Why**: Duplicates DSH's drag-drop, attachment store, model/permission picker, and accessibility behaviors (breaking on every DSH upgrade), and forks a second copy of Decision Studio / What-If logic.
- **Instead**: Keep DSH's native composer intact, mount lightweight guidance on `conversation.input.dock` and `conversation.input.left`, and route sample exploration to native `Cases` / `DecisionView`.
- **Reopen when**: Upstream DSH deprecates `conversation.input.dock` / `conversation.input.left` without an equivalent additive slot.
- **Origin**: `2026-12-04-concierge-intake-ui-and-lead-triage`

### <a id="r-039"></a>R-039 — Standalone create-case form (`新建推演` / `New simulation`) or parallel create routes
- **Seam**: `ui | projection`
- **Rejected**: Shipping a standalone `新建推演` / `New simulation` create-form screen, adding a parallel case-creation route outside the unified flow, or showing a separate 4-verb first-screen form.
- **Why**: Fragmented entry points caused orphaned empty runs, duplicate session-binding bugs, and stale UI carriers (`retired-entry-carrier.e2e.mjs`).
- **Instead**: Offer one unified entry — a new Lead session plus pasted BP / attachment / folder import — and bind workspace runs through `bsim`.
- **Reopen when**: never: single new-case entry invariant (`openspec/specs/cockpit/workspace-ui/spec.md`).
- **Origin**: `2026-10-29-new-simulation-entry`, `2026-10-30-case-entry-integrity`, `2026-10-31-start-new-first-screen`, `docs/architecture/cockpit.md` (Legacy: D80, D83, D88, D145)

### <a id="r-040"></a>R-040 — `createPortal`, `MutationObserver`, locale private monkey-patching, or owning `document.title` for branding
- **Seam**: `ui | host-boundary`
- **Rejected**: Using `react-dom` `createPortal` into `.headline`, `::after` CSS pseudo-elements for Hero text, monkey-patching `ctx.locale` private dictionaries, running a global `MutationObserver`, or taking over `document.title` for BizSim branding.
- **Why**: `createPortal` forces extra `window.__ModuleLoader__` deps (`react-dom`); `::after` text is unselectable and broken for screen readers; private-field patches and `MutationObserver` flicker and break on DSH upgrades; `document.title` is owned by DSH `AppFrame`.
- **Instead**: Brand via `sidebar.brand.mark`, `sidebar.brand.name`, and `conversation.hero.brand.mark` (`display: contents` + scoped `[data-slot]` CSS hiding host `.titleGroup`) with clean `dispose()` teardown.
- **Reopen when**: Upstream `vendor/dsh` exposes a dedicated `conversation.hero.title` slot (retire the `[data-slot]` sibling CSS rule in favor of that slot).
- **Origin**: `2026-12-03-cockpit-hero-brand-headline`, `2026-10-23-cockpit-brand` (Legacy: D41, D153)

### <a id="r-041"></a>R-041 — Declaring optional DSH client services in top-level `export const inject` or replacing `sidebar.right.tab.guide`
- **Seam**: `ui | host-boundary`
- **Rejected**: Listing optional services (`commandUi`, `shortcuts`, `remote`, `resources`, `uiWorkspace`) in the client plugin's top-level required `export const inject`, or replacing DSH's `sidebar.right.tab.guide` slot wholesale.
- **Why**: Required `inject` prevents BizSim from activating at all on minimal test/profile hosts that omit optional services; replacing `sidebar.right.tab.guide` breaks future DSH Start-page features (`replaceRisk: high`).
- **Instead**: Keep top-level `inject` strictly to mandatory services, resolve optional services defensively via `ctx.get(...)` on strict Cordis proxies, and register additive guide entries.
- **Reopen when**: Upstream DSH guarantees those services are unconditionally required in every client runtime.
- **Origin**: `2026-11-26-cockpit-ambient-and-live-sync`, `2026-11-26-cockpit-native-ia-and-cases-hub`

### <a id="r-042"></a>R-042 — Fake DOM clicks, header shortcuts, or raw hex colors / literal copy in client code
- **Seam**: `ui`
- **Rejected**: Triggering hidden DOM clicks or adding rogue header buttons to simulate opening the Decision view, hardcoding hex colors instead of `--dsw-*` tokens, exposing raw gate/technical checklists in the main executive Process list, or writing literal CJK/English UI strings outside bilingual dictionaries.
- **Why**: Hidden DOM selectors break silently when host markup changes; raw hex colors break dark/light theme parity; literal strings violate bilingual parity (`CHARTER.md` §10); raw gate dumps overwhelm executive readers.
- **Instead**: Route through native `Decision` tab / `sidebarRight.openTab`, use `--dsw-*` tokens and optional `ui-primitives` adapter, keep `CockpitShell` owning tab scroll, and keep every UI string in `dictionaries-{zh,en}*.mjs` with key parity.
- **Reopen when**: never: cockpit UI and bilingual contract (`CHARTER.md` §10, `openspec/specs/cockpit/workspace-ui/spec.md`, `openspec/specs/cockpit/decision-ui/spec.md`).
- **Origin**: `2026-10-23-cockpit-cta-tab-only`, `2026-10-25-cockpit-surface`, `2026-10-28-executive-cockpit` (Legacy: D40, D56, D57)

### <a id="r-043"></a>R-043 — Hand-rolled `ts.transpileModule` client concatenation instead of a real ESM bundler
- **Seam**: `ui | distribution`
- **Rejected**: Building `lib/client.js` by concatenating files with `ts.transpileModule` or shipping extra bundle exports beyond `{ apply, inject }`.
- **Why**: `ts.transpileModule` performs single-file syntax stripping without cross-module scope hoisting, causing silent symbol collisions whenever two client modules define the same local helper name.
- **Instead**: Keep `src/client/` as a clean ES module graph bundled by `rolldown` (`tools/build/client.ts`), exporting strictly `{ apply, inject }` and resetting module state on Cordis fiber `dispose()`.
- **Reopen when**: DSH client loader supports native multi-file ESM plugin graphs without a single bundle.
- **Origin**: `2026-11-13-client-module-graph`, `2026-11-28-client-bundler-lifecycle-and-exports` (Legacy: D128)

### <a id="r-044"></a>R-044 — Restricting read-only projection routes solely to registered DSH workspaces
- **Seam**: `projection`
- **Rejected**: Refusing read-only `/bizsim/projection` and `/bizsim/final` `?run=<abs>` requests whenever the run sits outside DSH's `workspaceRegistry`.
- **Why**: Standalone CLI single-run sessions and local bookmarks outside the registry legitimately inspect valid contained runs (`state.json` + `RUN_RECORD.md`) via `?run=<abs>`.
- **Instead**: Enforce strict run-bundle containment (`isRunDir`, symlink/traversal refusal, zero symlink escape) on read routes while keeping write/create routes strictly scoped and authenticated.
- **Reopen when**: Standalone single-run inspection is retired and every valid run is guaranteed to live in `workspaceRegistry`.
- **Origin**: `2026-12-03-cockpit-read-root-set-contract`, `openspec/specs/cockpit/projection/spec.md`

### <a id="r-045"></a>R-045 — Unbound global Cases home scanning arbitrary disk directories
- **Seam**: `projection | ui`
- **Rejected**: Building an unbound Cases home that scans arbitrary filesystem roots (`~` or legacy global case directories) to discover cases.
- **Why**: Breaks workspace isolation, causes unbounded filesystem I/O, and leaks unrelated directories into the UI.
- **Instead**: Scope `Cases` strictly to DSH-registered project workspaces (and the active configured workspace), listing contained `<workspace>/runs/case-*/` bundles with bounded metadata.
- **Reopen when**: never: workspace-scoped discovery invariant (`openspec/specs/cockpit/workspace-ui/spec.md`, `T-013` resolved).
- **Origin**: `2026-10-23-cockpit-cases-home`, `2026-11-01-workspace-session-identity` (Legacy: D43)

### <a id="r-046"></a>R-046 — Running live Chrome/DSH browser probes inside `pnpm test`
- **Seam**: `ui | testing`
- **Rejected**: Making `pnpm test` launch headless Chrome or full live DSH Web servers as the default unit/contract regression gate.
- **Why**: Browser E2E is slow, flaky across headless environments, and violates the lowest-deterministic-seam principle (`CHARTER.md` §11); real Cordis `SlotRegistry` / `dsh-client-test-runtime` / `dom-replay` catch UI logic and DOM geometry bugs deterministically in milliseconds.
- **Instead**: Keep `pnpm test` strictly browser-free using real in-process DSH client runtimes; keep live Chrome verification in `probes/e2e/` (`dom-replay.ts` in `client-and-mutants` / `dsh-page`) as exploratory and CI-tier verification.
- **Reopen when**: never: lane-grammar and test-cost boundary (`CHARTER.md` §11, `docs/engineering/testing.md`).
- **Origin**: `2026-11-23-reachability-and-dirty-home`, `2026-11-30-dsh-test-doctrine-internalization` (Legacy: D148)

## Superseded

- none
