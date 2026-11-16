# tools — operate surface

> 面：operate（run + act）。与目录名冲突时，以合同例外表为准 = [surface-contract](../docs/surface-contract.md)。

Operate entries change durable state: an environment, the repo tree, a release
artifact, a generated file. A failure here means the work was not done — it is
re-run or converged, never "waived". That is the whole difference from
[`checks/`](../checks/README.md), where a red run has to be answered.

| Group | Mode | Role |
|---|---|---|
| [dev/](dev/README.md) | run + act | the tracked developer environment: `env.sh` isolation, the dev GUI wrapper, the headless entry, the hooks, the profile overlays, the vendor build |
| [`backlog/`](backlog/) | act | `pnpm backlog:new` scaffold, `pnpm backlog:move` state transitions, the frontmatter/card model, the card templates, and `prove-red.mjs` (`pnpm backlog:prove-red`) |
| [`openspec/`](openspec/) | act | change scaffolder (`pnpm openspec:new`), archive wrapper (`pnpm openspec:archive`), archive index (`pnpm openspec:index`), `status-audit.mjs` (`pnpm openspec:audit`), and `delta.mjs` |
| [`build/`](build/) | act | `pnpm build:client` — writes the generated `src/client/client.js` bundle |
| [`evidence/`](evidence/) | act | the assembled model-visible surface recorder (`surfaceOf`/`surfaceDiff`, CLI `--record`/`--check`) |
| [`release/`](release/) | act | the operate half of the release machinery: `export-dist.mjs`, `dist-refresh.mjs`, `dist-cleanup.mjs`, `manual-facts.mjs`, `market-index.mjs`, `tag-archive.mjs`, and the `dirty-guard` they share. The verdict half stays in [`checks/release/`](../checks/release/) |

The split of `release/` is by product, not by name: a script that produces a
verdict (a tarball identity, an install, a canary) belongs to `checks/`; a script
that produces or refreshes an artifact belongs here. `export-dist` reads
`checks/release/artifact-manifest.json` and rewrites it — an operate tool writing
the record its judge reads, which the contract's exception table records.
