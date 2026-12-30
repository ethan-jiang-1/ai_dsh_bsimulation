# src/client — cockpit

`../../lib/client.js` is the pack's generated browser bundle compiled from the 3-layer TSX / TypeScript / CSS module graph in this directory (`pnpm build:pack` / `pnpm build:client`). The bundle registers one unified right-sidebar tab (`bizsim-cockpit` / **Decision Brief**) with native `SegmentedTabs` switching primary **Brief** and **Process** views (plus **Run settings** as an explicit secondary view), one left-sidebar `sidebar.panellist` (`dsh-bizsim-cases`) + full-width `main` **Cases** Master-Detail hub, and one conversation view, **Decision Desk**. The one entry is a new session plus a pasted BP.

## 3-Layer Topology (`contract/` ← `<domain>/` ← Assembly)

Imports follow a strict downward DAG enforced by `verify-client-domain-graph` with zero cross-domain edges and zero cycles:

| Layer | Path | Role |
|---|---|---|
| **Layer 0 (Contract & Shared Runtime)** | `contract/` | Zero-domain shared client contracts (`types.ts`, `wire.ts`, `constants.ts`, `diagnostics.ts`, `dictionaries-zh.ts`, `dictionaries-en.ts`, `dictionaries-zh-intake.ts`, `dictionaries-en-intake.ts`, `dictionaries-zh-methods.ts`, `dictionaries-en-methods.ts`, `style.ts`, `async-guard.ts`, `viewer-tabs.ts`, `what-if-calc.ts`, `trust-proof.ts`, `clean-export.ts`, `settings-labels.ts`, `process-labels.ts`, `dsh-primitives.tsx`, `shell.tsx` + `surface.css` + `studio.css`, `store.ts`, `studio-store.ts`, `specimen-store.ts`, `situation.ts`, `cases.ts`, `settings-sync.ts`, `format.ts`, `settings.ts`, `brand.tsx`, `primitives.tsx`, `view-model.ts`, `stage-spine.ts`, `viewer-lock.ts`, `intake-actions.tsx`, `helpers.tsx`, `actions.ts`, `enhancements.tsx`, `cockpit-hub.tsx`) |
| **Layer 1 (`decision/`)** | `decision/` | Brief, Decision Studio, shared 6-section dossier, and all 5 interactive labs (`brief.tsx`, `brief-not-ready.tsx`, `dossier-sections.tsx`, `charts.tsx`, `chart-kit.tsx`, `studio-labs.tsx`, `what-if-causal-lab.tsx`, `cashflow-lab.tsx`, `funnel-cohort-lab.tsx`, `inventory-wc-lab.tsx`, `pricing-mix-lab.tsx`, `iteration-diff-card.tsx`, `decision-studio.tsx`, `decision-studio.module.css`) |
| **Layer 1 (`cases/`)** | `cases/` | Workspace & case list Master-Detail page (`cases.tsx`, `case-card.tsx`) |
| **Layer 1 (`process/`)** | `process/` | Process pipeline phases, gates, verdicts, PEV, and subagent inspection (`process.tsx`) |
| **Layer 1 (`settings/`)** | `settings/` | Workspace run settings & composer quick-pace selector (`settings.tsx`) |
| **Layer 1 (`ambient/`)** | `ambient/` | Header status chip, progress dock, session row marks/hover, deliverable turn card (`ambient.tsx`) |
| **Layer 1 (`expert/`)** | `expert/` | Expert tool call cards (`tool-views.tsx`) |
| **Layer 1 (`intake/`)** | `intake/` | Concierge quickstart dock, Hero options, and read-only guide page (`quickstart.tsx`, `guide.tsx`) |
| **Layer 1 (`doc-actions/`)** | `doc-actions/` | Document tab quick actions (`doc-actions.tsx`) |
| **Layer 2 (Assembly)** | `registration.tsx`, `index.ts` | Wires cross-domain render props (`Brief`/`ProcessTab`/`SettingsTab` into `CockpitHub`, Brief preview into `Cases`, `HeroOptionsEntry` into `enhancements`), registers slots/locale, and exports ONLY `{ apply, inject }` from `index.ts` |

## Adding a string

Every user-facing string is a `bizsim` dictionary key. Add it to `contract/dictionaries-zh.ts` (`contract/dictionaries-zh-intake.ts` for intake, `contract/dictionaries-zh-methods.ts` for labs/methods) and `contract/dictionaries-en.ts` (`contract/dictionaries-en-intake.ts` / `contract/dictionaries-en-methods.ts`) in the same change, read it with `tr(t, key)`, and never render a literal label.

## Scroll & Host CSS Contract

Every right-sidebar tab body renders through `CockpitShell` (`contract/shell.tsx`): a flex column at `height:100%` (`min-height:0`) whose 38px header is fixed and whose body is the scroll container (`overflow-y:auto`, `overscroll-behavior:contain`, `scrollbar-gutter:stable`). Token-only host/surface stylesheets (`contract/surface.css`, `contract/studio.css`) and scoped CSS Modules (`decision/decision-studio.module.css`) mount with `data-plugin="dsh-bizsim-pack"` and clean up completely on Cordis dispose (`removeSurfaceStyles`).
