# 64 — Repo hygiene: what is tracked and what stays local

> Read when: adding a file, writing evidence, or preparing a public release.

This repository is a **development kit**, not a record of one machine. The test
for any file is:

> Would a fresh clone need it to build, test, review, or continue the work?

If not, it stays local. This matters more than usual because the repo is meant
to be open-sourced: everything tracked — including history — is published.

## Four classes

| Class | Examples | Tracked? |
|---|---|---|
| Source and contract | `packages/`, `openspec/`, `docs/`, `checks/`, `tests/`, `probes/`, `dev/`, `_backlog/` prose | yes |
| Synthetic fixtures | `snapshots/session/lead-l1.v1.jsonl`, `snapshots/visual/*.png`, `tests/fixtures/` | yes — small, redacted, reproducible |
| Local runtime | `runtime/`, `runs/`, `.dsh/`, `.agents/`, `.pi/`, `node_modules/`, build output, logs, tarballs | never |
| Observation evidence | live screenshots, published `FINAL`/`DECISIONS` snapshots, run `state.json`, session ids | never — keep the Markdown measurements |

The dividing line is **reproducibility**, not importance. A measurement table
plus the probe command is durable; the screenshot that proved it on one machine
is not, and it can carry a case name, a customer question, a workspace list, or
a session id.

## Rules

1. **Never `git add -f` a path the ignore rules exclude.** If a force-add feels
   necessary, the rule or the file is wrong; fix that instead.
2. **Fixtures are synthetic.** A fixture may look like a run, but it carries no
   real case name, BP text, figure, digest, session id, or workspace id.
3. **Evidence is local.** A research note keeps the table, the command, and the
   conclusion. Screenshots and run snapshots live under `runtime/` (this repo
   keeps the moved originals in `runtime/evidence-local/`).
4. **No machine coordinates in tracked text.** Write `<repo>`, `<case>`,
   `<session>`, `<global home>` instead of an absolute home path, a private
   sibling checkout, or a session UUID.
5. **Do not track generated output.** Anything `pnpm install`, a build, or a
   run produces is local by default.
6. **Check history, not only the working tree, before a public release.**
   Personal author metadata and deleted-but-committed data remain public:

   ```sh
   git log --all --format='%an <%ae>' | sort -u
   git log --all --oneline -- <path>
   git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectsize) %(rest)' \
     | awk '$1=="blob" && $2>1048576'
   ```

## Enforcement

`pnpm verify` runs `checks/gates/hygiene.mjs`, which rejects:

- tracked files under local runtime paths (`runtime/`, `runs/`, `.dsh/`,
  `.agents/`, `.pi/`, `node_modules/`, caches);
- logs, tarballs, `*.tsbuildinfo`, env files, and credentials;
- images outside `snapshots/visual/` and `docs/assets/`;
- tracked evidence binaries and `*.snapshot.md` under `_backlog/`;
- absolute home paths in tracked text;
- tracked files over 1 MiB (the lockfile is exempt).

It warns on a full session id in tracked text.

## Recovering a local file

The evidence notes stayed; their binaries were moved to
`runtime/evidence-local/` on this machine. A clone will not have them by
design — regenerate with the probe or with a fresh run. Do not restore them
with `git add -f`.

## See also

- [63-dev-environment.md](63-dev-environment.md) — the dev-home isolation contract
- [probes/README.md](../../probes/README.md) — how observations are produced
- [snapshots/README.md](../../snapshots/README.md) — why two small screenshots are tracked
