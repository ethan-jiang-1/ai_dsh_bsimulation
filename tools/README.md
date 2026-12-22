# tools — operate surface

> 面：operate（run + act）。**装**：产物是持久状态的入口——dev 环境（run）、卡片与 change 脚手架、client 生成、surface 录制、release act 半。**不装**：只读裁决（→ `checks/`）、只读报表与截图（→ `probes/`）、oracle 测试（→ `tests/`）。例外：`tools/dev/env.sh` 是 sourced 配置、`tools/release/dirty-guard.ts` 是守卫，都不是面。规则 = [surfaces](../docs/engineering/surfaces.md)。

Operate entries change durable state: an environment, the repo tree, a release
artifact, a generated file. A failure here means the work was not done — it is
re-run or converged, never "waived". That is the whole difference from
[`checks/`](../checks/README.md), where a red run has to be answered.

| Group | Mode | Role |
|---|---|---|
| [dev/](dev/README.md) | run + act | the tracked developer environment: `env.sh` isolation, the dev GUI wrapper, the headless entry, the hooks, the profile overlays, the vendor build |
| [`backlog/`](backlog/) | act | `pnpm backlog:new` scaffold, `pnpm backlog:move` state transitions, `pnpm backlog:gc` (`gc.ts`) bounded cold compaction + `archive-ledger.ts`, the frontmatter/card model, card templates, and `prove-red.ts` (`pnpm backlog:prove-red`) |
| [`openspec/`](openspec/) | act | change scaffolder (`pnpm openspec:new`), unified closeout orchestrator (`pnpm closeout`, `closeout.ts`), archive wrapper (`pnpm openspec:archive`) with its pre-archive doc-map guard, archive index (`pnpm openspec:index`), `pnpm openspec:gc` (`gc.ts`) hot-window compaction + `archive-ledger.ts`, and `delta.ts` |
| [`build/`](build/) | act | `pnpm build:pack` / `pnpm build:client` (`pack.ts` + `client.ts`) compiles bundles and declarations into gitignored `packages/bizsim-pack/lib/`; `pnpm catalog:gen` / `pnpm catalog:check` (`extension-catalog.ts`) renders and verifies `docs/reference/extension-catalog.generated.md` |
| [`evidence/`](evidence/) | act | the assembled model-visible surface model and diff (`surfaceOf`/`surfaceDiff`); records a scratch copy under `runtime/`, while the tracked `snapshots/surface/assembled.json` is written only by `checks/release/profile-smoke.ts --record-surface`. `project-session.ts` projects one recorded session log to DSH's fixture fixed point (`{{system}}`/`{{tools}}`, typed identities) and refuses to touch an `assistant/message` replay script |
| [`lib/`](lib/) | not a surface | shared implementation for the operate scripts, never an entry: `cli-flags.ts` (the `--name value` flag reader every CLI here uses), `errors.ts` (`errorMessageOf`), `json.ts` (`readJson` / `readJsonOrNull`) |
| [`release/`](release/) | act | the operate half of the release machinery: `export-dist.ts`, `dist-refresh.ts`, `dist-cleanup.ts`, `manual-facts.ts`, `market-index.ts`, `handoff.ts` (the read-only handoff printer: tarball four-tuple plus the page-evidence record; it writes nothing), and the `dirty-guard` they share. The verdict half stays in [`checks/release/`](../checks/release/) |

The split of `release/` is by product, not by name: a script that produces a
verdict (a tarball identity, an install, a canary) belongs to `checks/`; a script
that produces or refreshes an artifact belongs here. `export-dist` reads
`checks/release/artifact-manifest.json` and rewrites it — an operate tool writing
the record its judge reads, which the contract's exception table records.
