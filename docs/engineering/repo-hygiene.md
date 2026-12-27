# Repo hygiene: what is tracked and what stays local

> Read when: adding a file, writing evidence, or preparing a public release.

This repository is a **development kit**, not a record of one machine. The test
for any file is:

> Would a fresh clone need it to build, test, review, or continue the work?

If not, it stays local. This matters more than usual because the repo is meant
to be open-sourced: everything tracked — including history — is published.

## Four classes

| Class | Examples | Tracked? |
|---|---|---|
| Source and contract | `packages/`, `openspec/`, `docs/`, `checks/`, `tests/`, `probes/`, `tools/dev/`, `_backlog/` prose | yes |
| Synthetic fixtures | `tests/fixtures/` (including `tests/fixtures/session/lead-l1.v4.jsonl` and compact `<= 150 KiB` total `tests/fixtures/ingest/*.{pdf,docx,pptx}`) | yes — small, redacted, reproducible |
| Research figures | `_backlog/**/*.{svg,png}`, `docs/assets/**`, images under `snapshots/visual/` | yes — a figure is part of the argument |
| Local runtime | `runtime/`, a workspace's `runs/`, `.dsh/`, `.agents/`, `.pi/`, `node_modules/`, build output, logs, tarballs | never |
| Run residue | `_backlog/**/evidence/**` logs, `state.json`, session ids, `*.snapshot.md` | never — keep the Markdown measurements |

The dividing line is **reproducibility**, not importance. A measurement table
plus the probe command is durable; a raw run snapshot that proved it on one
machine is not, and it can carry a case name, a customer question, a workspace
list, or a session id.

A **figure is the opposite**: a hand-drawn SVG or a screenshot that a tracked
note cites is the argument, not the evidence trail. It renders the same on every
clone and carries only what its author drew. So `_backlog/` may track its own
figures, while run residue (`evidence/` logs, `state.json`, session ids) stays
local. Figures elsewhere in the tree still stay local — the allowlist is
`snapshots/visual/`, `docs/assets/`, `_backlog/`, and the pack icon.

When a figure *is* run residue — a live GUI capture carrying a case name or a
workspace list — keep it next to the run under `runtime/` and record the
measurement in Markdown instead.

## Rules

1. **Never `git add -f` a path the ignore rules exclude.** If a force-add feels
   necessary, the rule or the file is wrong; fix that instead.
2. **Fixtures are synthetic.** A fixture may look like a run, but it carries no
   real case name, BP text, figure, digest, session id, or workspace id.
3. **Run residue is local.** A research note keeps the table, the command, and
   the conclusion. Logs, `state.json`, and session ids live under `runtime/`
   (this repo keeps the moved originals in `runtime/evidence-local/`). Figures a
   tracked note cites may be tracked alongside it, subject to the 1 MiB budget.
4. **No machine coordinates in tracked text.** Write `<repo>`, `<case>`,
   `<session>`, `<global home>` instead of an absolute home path, a private
   sibling checkout, or a session UUID.
5. **Do not track generated output.** Anything `pnpm install`, a build, or a
   run produces is local by default. The generated handoff facts
   (`_dist/安装手册.md`, `checks/release/artifact-manifest.json`) are the named
   exception: `pnpm verify` checks them, and a clone needs them to verify the
   release without the tarball.
6. **Do not assume one environment.** Open source means macOS, Linux, Windows,
   different shells, and no `~/.dsh` credentials. Branch on `process.platform`
   when a default differs; prefer an env var or an explicit flag over a host
   path; never make one machine's layout the only option.
7. **Check history, not only the working tree, before a public release.**
   Personal author metadata and deleted-but-committed data remain public:

   ```sh
   git log --all --format='%an <%ae>' | sort -u
   git log --all --oneline -- <path>
   git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectsize) %(rest)' \
     | awk '$1=="blob" && $2>1048576'
   ```

## Environments are not identical

A clone is not this machine. These are the assumptions that break first, and
where the repo handles them:

| Assumption | Rule in this repo |
|---|---|
| Home directory | never in tracked text; use `os.homedir()`, `<repo>`, env vars |
| Line endings | `.gitattributes`: `* text=auto eol=lf`, `*.sh text eol=lf`; no CRLF in tracked scripts |
| Shell | `tools/dev/env.sh` is the POSIX entry; on another shell set `DSH_HOME=<repo>/runtime/harness-home` explicitly. Tracked scripts are portable `bash` |
| Chrome | `--chrome`, then `CHROME_PATH`/`CHROME_BIN`, then the platform default (see `probes/e2e/README.md`) |
| DSH home / port | `runtime/harness-home` and a non-3080 port; the dev-isolation gate enforces it |
| Credentials | environment variables only; `.env*` and `*.credentials.yaml` are ignored |
| Overlays | `tools/dev/overlays/*.yml` are opt-in dev patches (this host's Seatbelt workaround); never assume they apply elsewhere. **A run with an overlay is not a product result**: re-collect the conclusion without it (parity table P6 in [tools/dev/README](../../tools/dev/README.md)) |
| Toolchain | `package.json` pins `engines.node` and `packageManager`; `pnpm-lock.yaml` is tracked |
| Native addons | optional; the build step is documented, the binary is never committed |

If a probe or script needs a host fact, expose it as a flag or env var and keep
the platform default as one branch among several.

## Enforcement

`pnpm verify` runs `checks/gates/hygiene.ts`, which rejects:

- tracked files under local runtime paths (`runtime/`, `runs/`, `.dsh/`,
  `.agents/`, `.pi/`, `node_modules/`, caches);
- unregistered top-level `runtime/<slot>` targets in `tools/`, `probes/`, `checks/`,
  or `package.json` (must be listed in `## Runtime slot registry` below), and
  Chrome profiles defaulting under `runtime/e2e/` instead of `runtime/cache/`;
- logs, tarballs, `*.tsbuildinfo`, archives (`*.zip`, `*.sqlite`, `*.pdf`, …),
  env files, and credentials;
- images outside `snapshots/visual/`, `docs/assets/`, `_backlog/`, and the pack
  icon;
- tracked run residue under `_backlog/**/evidence/` (logs, JSON, `*.snapshot.md`);
- absolute home paths in tracked text, including Windows `…:\Users\…`;
- Markdown links into the gitignored `runs/` or `runtime/` trees (use code text);
- CRLF in tracked `*.sh`, and a missing/unpinned `.gitattributes`;
- a missing `engines.node` or `packageManager` in `package.json`;
- tracked files over 1 MiB (the lockfile is exempt).

It warns on a full session id in tracked text.

## The gate is the rule, not memory

When a new local artifact type appears, change its `.gitignore` entry **and** its
`hygiene` check in the same commit, with a negative test. A rule that lives only
in a document regresses the next time someone runs `git add -A`; a rule the
gate cannot express is a review question, not a rule. `lint:staged` +
`pnpm verify:commit` run in `pre-commit`; `tools/dev/pre-push.ts` selects fast
path-scoped local proof on push (opt in to the full matrix locally via
`pnpm verify:ci`, while CI owns `test:mutants`; `test:coverage` is opt-in manual and default in `release:preflight`, disabled in CI per R-053), so feedback
arrives before the remote — not in a later cleanup pass.

## Root layout registry

The tracked root is a **closed set**. `pnpm verify` runs the `root` gate
(`checks/gates/root.ts`), which parses the table below as the single source of
truth: a tracked top-level entry without a row is red, a row git no longer
tracks is red, an untracked entry at the root that is neither registered nor
ignored is red, and every row must carry `human:<YYYY-MM-DD>` as its decision.

A new top-level entry is a **human decision**, not a file placement. The root is
every reader's first screen and every agent's working map, and a directory added
for one task becomes permanent furniture; a "temporary" root entry is not
temporary. If a task seems to need one, stop and ask the user. Only after a
human agrees, add the row with the date of that decision — an agent must never
write that date on its own. Local-only material stays local and ignored; it
never earns a row.

| Entry | Role | Decision |
|---|---|---|
| `.editorconfig` | editor defaults | `human:2026-12-09` |
| `.gitattributes` | line endings and binary rules | `human:2026-12-09` |
| `.github/` | CI workflows | `human:2026-12-09` |
| `.gitignore` | tracked / local boundary | `human:2026-12-09` |
| `.gitmodules` | vendor submodule pin | `human:2026-12-09` |
| `.jscpd.json` | clone detection config | `human:2026-12-09` |
| `.mailmap` | commit author map | `human:2026-12-09` |
| `.npmrc` | package manager settings | `human:2026-12-09` |
| `.nvmrc` | pinned Node version (`24.23.0`) | `human:2026-12-13` |
| `.oxlintrc.json` | lint config | `human:2026-12-09` |
| `.oxlintrc.staged.json` | staged-lint config | `human:2026-12-09` |
| `.rgignore` | archive search exclusions | `human:2026-12-09` |
| `AGENTS.md` | agent entry chain | `human:2026-12-09` |
| `CHARTER.md` | invariant index | `human:2026-12-09` |
| `CONTEXT-MAP.md` | fact-location map | `human:2026-12-09` |
| `LICENSE` | MIT license (mirrors pack license) | `human:2026-12-28` |
| `README.en.md` | English product front page | `human:2026-12-28` |
| `README.md` | product front page (Chinese primary) | `human:2026-12-09` |
| `_backlog/` | intent ledger | `human:2026-12-09` |
| `_dist/` | tracked handoff (install manual) | `human:2026-12-09` |
| `checks/` | judge surface (gates) | `human:2026-12-09` |
| `docs/` | derived guides | `human:2026-12-09` |
| `openspec/` | contract authority | `human:2026-12-09` |
| `package.json` | root scripts and dependencies | `human:2026-12-09` |
| `packages/` | pack source, the only publish unit | `human:2026-12-09` |
| `pnpm-lock.yaml` | dependency lock | `human:2026-12-09` |
| `pnpm-workspace.yaml` | workspace graph | `human:2026-12-09` |
| `probes/` | show surface (observations) | `human:2026-12-09` |
| `snapshots/` | frozen observations | `human:2026-12-09` |
| `tests/` | oracle suites | `human:2026-12-09` |
| `tools/` | operate surface | `human:2026-12-09` |
| `tsconfig.json` | root TypeScript config | `human:2026-12-09` |
| `tsconfig.scripts.json` | scripts TypeScript config | `human:2026-12-09` |
| `vendor/` | pinned host submodule | `human:2026-12-09` |
| `vitest.config.ts` | test runner config | `human:2026-12-09` |

## Local-only material

Some local material is excluded from Git but is still part of a working tree, so a
fresh clone sees a directory that no tracked file introduced. Register it here in
the same change that adds it: `.git/info/exclude` is per-clone and invisible to a
newcomer, so it can never be the only record.

| Path | What it is | Why a clone does not need it |
|---|---|---|
| `biz_examples/` | Synthetic BP library (10 plans, 6 postures, deliberately defective variants) used as manual E2E input | Every gate, test, and release path generates or ships its own fixtures; ignored in `.gitignore` |
| `.agents/` | Agent-workflow scratch a tool recreates on demand | `hygiene` blocks it from Git; developer procedure lives in `docs/engineering/` and `openspec/methods/` |
| `.pi/` | Agent task scratch (empty task dirs after a session) | Recreated on demand; `hygiene` blocks it from Git |
| `pi-lens-seed-*/` | Temporary seed dirs the local agent tooling writes next to `.pi/` | Recreated on demand; ignored in `.gitignore` |

A clone without any of these builds, verifies, and releases exactly the same.
Deleting `biz_examples/` loses only convenience, never a tracked fact.

## Runtime slot registry

`runtime/` is 100% gitignored (no tracked placeholders or rules live inside it).
The `hygiene` gate parses the table below as the single source of truth for
allowed `runtime/<slot>` targets in `tools/`, `probes/`, `checks/`, and
`package.json`. Never create a new top-level slot or drop ad-hoc scripts directly
under `runtime/`: route one-off scripts and scratch dirs to `runtime/tmp/<topic>/`,
browser profiles and caches to `runtime/cache/`, non-default workspaces to
`runtime/workspaces/<name>/`, and exploration bundles to
`runtime/explore/<topic>-<YYYY-MM-DD>/`.

| Slot | Class | Owner | Retention |
|---|---|---|---|
| `harness-home/` | `persistent` | `tools/dev/env.sh`, `tools/dev/headless.sh` | Never auto-delete (`DSH_HOME`, profiles, sessions, credentials) |
| `default-bsim-workspace/` | `workspace` | `tools/dev/gui.sh`, `probes/e2e/consistency.ts` | Never auto-delete (default dev run set) |
| `smoke-workspace/` | `workspace` | `tools/dev/headless.sh` / smoke runs | Local smoke workspace; never auto-delete if holding cases |
| `dev-permission-mode` | `persistent` | `tools/dev/env.sh`, `tools/dev/gui.sh`, `tools/dev/headless.sh` | Local host file-policy override; never auto-delete |
| `gui.state` | `session` | `tools/dev/gui.sh`, `probes/e2e/journey.ts` | Recorded dev GUI PID/URL; never auto-delete while GUI runs |
| `gui.log` | `rolling` | `tools/dev/gui.sh` | Dev GUI stdout/stderr log; protected while GUI PID is live |
| `mutants.lock` | `disposable` | `checks/mutants/run.ts` | Removed at run end; a lock whose pid is dead is cleared by the next caller |
| `workspaces/` | `workspace` | `tools/dev/acceptance-setup.ts`, `probes/e2e/*` | Non-default workspaces and local fixtures (`acceptance/`, `examples/`, legacy probe workspaces); manual delete only, except the marked `e2e-sandbox/` (disposable via `runtime-clean -- --e2e-sandbox`) |
| `reports/` | `rolling` | `checks/verify/verify.ts`, `checks/test/run.ts`, `checks/mutants/run.ts`, `checks/release/profile-smoke.ts` (boot log on failure), `tools/evidence/surface.ts` | Keep failed verify reports + latest 10 successful ones (`pruneReports`) |
| `logs/` | `rolling` | `tools/dev/run-silent.sh` | Keep recent 7 days (up to 40 newest logs); older logs are safe to prune |
| `e2e/` | `evidence` | `probes/e2e/*` | Screenshots and JSON reports only (never Chrome profiles); prune uncited runs manually |
| `evals/` | `evidence` | `probes/eval/run.ts` | Local L3.5 eval reports; prune older unreferenced runs |
| `explore/` | `task` | bug-hunt / exploration charters (`<topic>-<YYYY-MM-DD>/`) | Keep `SESSION.md`, `repro/`, `evidence/` while live; `--strip-explore-homes` drops heavy simulated `home/` trees |
| `cache/` | `disposable` | `probes/e2e/*` (`chrome/*`), local caches | **100% disposable**; safe to wipe whenever no probe is running |
| `tmp/` | `disposable` | `tools/backlog/prove-red.ts`, `probes/e2e/dsh-page.ts`, `probes/e2e/journey.ts` | Short-lived worktrees, patches, scratch dirs (`<topic>/`); TTL 7 days |
| `archive/` | `archive` | manual operator moves | Retired local data moved out of tracked paths; never auto-delete |

## Reclaiming local runtime & archive search hygiene

Tracked historical records live in the OpenSpec change archive and the backlog archive (keeping `openspec:audit` and historical links intact). Root `.rgignore` excludes both archive directories from default `rg` scans so daily code and spec searches stay fast and low-noise (`rg --no-ignore` searches them explicitly).

Chrome profiles belong in `runtime/cache/chrome/`, never inside `runtime/e2e/`.
`runtime/reports/verify/` keeps every failed report and the latest ten
successful ones (the writer prunes the rest).

Inspect and reclaim local residue with the repo routine rather than ad-hoc
`rm -rf`:

```sh
pnpm runtime:status
pnpm runtime:clean              # dry-run preview
pnpm runtime:clean -- --apply   # wipe cache/, stale tmp/ (>7d), and old logs/
pnpm runtime:clean -- --e2e-sandbox          # preview the E2E sandbox only
pnpm runtime:clean -- --e2e-sandbox --apply  # remove the marker-owned E2E sandbox
```

The repo's own dev run set is `runtime/default-bsim-workspace/runs/` (gitignored,
not tracked). Never delete a workspace's `runs/` (product data), `harness-home/`,
or tracked `_backlog` evidence; a run or a session log is not dev residue. The
sole exception is the marker-guarded `runtime/workspaces/e2e-sandbox/`: manual
E2E and probes own it, and its explicit removal is the `--e2e-sandbox` command
above.

## Recovering a local file

Run residue referenced by older notes stays local under `runtime/` and is not
tracked. A clone will not have it by design — regenerate with the probe or with
a fresh run. Do not restore it with `git add -f`.

## See also

- [dev-environment](dev-environment.md) — the dev-home isolation contract
- [probes/README.md](../../probes/README.md) — how observations are produced
- [snapshots/README.md](../../snapshots/README.md) — why two small screenshots are tracked
