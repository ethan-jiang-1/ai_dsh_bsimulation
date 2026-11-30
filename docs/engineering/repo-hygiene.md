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
| Synthetic fixtures | `tests/fixtures/` (including `tests/fixtures/session/lead-l1.v4.jsonl`) | yes — small, redacted, reproducible |
| Research figures | `_backlog/**/*.svg`, `_backlog/**/*.png`, `docs/assets/**`, images under `snapshots/visual/` | yes — a figure is part of the argument |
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

`pnpm verify` runs `checks/gates/hygiene.mjs`, which rejects:

- tracked files under local runtime paths (`runtime/`, `runs/`, `.dsh/`,
  `.agents/`, `.pi/`, `node_modules/`, caches);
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
gate cannot express is a review question, not a rule. `pnpm verify:fast` runs in
the pre-commit hook, and pre-push runs the full `pnpm verify` + `pnpm test` +
`pnpm test:mutants`, so
the feedback arrives before the remote — not in a later cleanup pass.

## Reclaiming local runtime

`runtime/e2e/` holds probe screenshots and logs; `runtime/reports/verify/` keeps
every failed report and the latest ten successful ones (the writer prunes the
rest). Both are local and gitignored: delete e2e output when no note cites it.
The repo's own dev run set is `runtime/default-bsim-workspace/runs/` (gitignored,
not tracked). Never delete a workspace's `runs/` (product data) or tracked
`_backlog` evidence; a run or a session log is not dev residue.

## Recovering a local file

The evidence notes stayed; their run residue moved to
`runtime/evidence-local/` on this machine. A clone will not have it by design —
regenerate with the probe or with a fresh run. Do not restore it with
`git add -f`.

## See also

- [dev-environment](dev-environment.md) — the dev-home isolation contract
- [probes/README.md](../../probes/README.md) — how observations are produced
- [snapshots/README.md](../../snapshots/README.md) — why two small screenshots are tracked
