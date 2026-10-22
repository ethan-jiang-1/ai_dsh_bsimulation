# BUG-005: the run manual and README teach paths and commands the gates reject

> 严重级别: P1 | 发现: 2026-10-22 | 状态: 已修
> 修复: `2026-10-22-acceptance-satisfiable` + 0-change doc pins

## 症状

Three current-facing docs tell an agent to do something that fails, or worse,
something the isolation contract forbids.

| Doc | Text | Reality |
|---|---|---|
| `workspace/NODES.md:14,30` | PEV-C output is `pev/c/` | the gate scans `candidates/<C>/pev/c/iter-<n>/` (`gates/pev.mjs:7-14`); a run that follows NODES is blocked at `validated` |
| `workspace/NODES.md:26` | `pev/a/` holds PLAN/EXECUTE/VALIDATE/DISPOSITION | the gate requires `pev/a/iter-<n>/…`; the flat `*.template.md` files do not satisfy it |
| `README.md:47-51` | `pnpm dsh --profile bizsim --no-open` | no `--port`, and the vendor default is 3080 (`vendor/dsh/packages/bundle/web-app/cordis.patch.yml:184`) — the next sentence says 3080 is out of bounds |
| `docs/design/30-simulation-method.md:72-74` | FINAL section list | missing "Open gaps", which `checkFinal` requires (`gates/final.mjs:4-17`) |

## 复现

```sh
# NODES teaches a path the PEV gate never reads
grep -n "pev/c/" packages/bizsim-pack/workspace/NODES.md
grep -n "candidates" packages/bizsim-pack/src/lib/gates/pev.mjs

# the documented Web start binds the forbidden default port
grep -n "profile bizsim" README.md AGENTS.md
grep -n "port:.*3080" vendor/dsh/packages/bundle/web-app/cordis.patch.yml
```

## 根因

Each doc is a projection of a contract (the PEV gate, the dev-isolation rule,
`checkFinal`) with no test tying the projection to the implementation. The
manual and the gate evolved separately; the `docs-links` gate only checks that
link targets exist, never that a documented path is a path the code reads.

## 修好判据

- NODES and `workspace/AGENTS.md` name the exact directories the gate reads.
- Every dev-start command in README/guides passes `--port` with a non-3080 value.
- `docs/design/30` FINAL sections equal `FINAL_SECTIONS` in `gates/final.mjs`.
- A contract test compares the documented PEV/FINAL paths with the gate's
  expectations, so the next drift is red.

## 修复关联

- change: none (docs); the test is a 0-change edit.

## 修复关联

- `2026-10-22-acceptance-satisfiable` fixed the PEV paths, the FINAL timing, and
  the design brief list.
- 0-change batch: every documented dev-server command passes `--port`; the doc
  contract test pins the run manual's candidate lane, the FINAL sections, and
  the per-file gate list (`tests/contracts/doc-contract.test.mjs`).
## Progress

- 2026-10-22: all four symptoms fixed; the contract test is the guard.
