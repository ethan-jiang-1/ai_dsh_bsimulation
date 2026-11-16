---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: dsh-home-boundaries
---

# BUG-084: A configured `DSH_HOME` leaves the default `~/.dsh` unprotected

## 症状

With `HOME` pointing at a temporary OS home, `~/.dsh` present, and
`DSH_HOME` set to a different temporary directory:

```sh
bsim init --workspace "$HOME/.dsh" --bp ... --slug configured-global --type quick_review
# exit 0, creates $HOME/.dsh/runs/case-configured-global
```

The explicit custom home is guarded; the default global home is not. The
reverse (no `DSH_HOME`) is refused after BUG-078's fix, and the explicit
`DSH_HOME` case is refused when the workspace names that same home.

Contract: `openspec/specs/deployment/spec.md` resolves the host home as
“explicit home, `BSIM_HOME`, `DSH_HOME`, then `~/.dsh`”; a run bundle lives
outside `$DSH_HOME`. A configured home must not make the default `~/.dsh`
writable by this command.

## 根因

`dshHomeRoots()` in `packages/bizsim-pack/src/lib/paths.mjs` returns
`[configured ?? default]`, i.e. exactly one root. `assertCaseRoot`,
`protectedCaseRoots`, and `workspace.mjs`'s `refuseProtected` consume that list,
so when a custom home is configured the default `~/.dsh` is no longer a
protected root. The function name and its comment say “the homes that can hold
DSH-owned data”, but the implementation is an either/or.

Boundary to keep green: the unset case (BUG-078), the explicit-home refusal,
a workspace under the OS home but outside any `.dsh` root, and `portableCaseText`
(which intentionally rewrites only the configured home).

## 复现

`runtime/tmp/explore/setup-hunt/configured-home-probe.mjs`:

```sh
node runtime/tmp/explore/setup-hunt/configured-home-probe.mjs
# initStatus: 0
# runs: [".bizsim.json",".gitignore","case-configured-global"]
```

Evidence: `runtime/tmp/explore/hunt10/configured-home.log`.

## 本该红的检查

`none: P2.` `tests/cli/init-workspace.e2e.mjs` covers `DSH_HOME` unset and an
explicit home separately; no case configures one home and names `~/.dsh` as the
workspace.

## 修复编组

- 编组: cluster
- 共同契约: the DSH-owned home set is the configured home plus the default `~/.dsh`; a case/workspace must be outside every one, and a path inside `~/.dsh` is global
- 同组: BUG-093-nested-home-inside-global
- 不并组: none: no other open card shares the home-ownership rule
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global home even when another DSH_HOME is configured`
- With any configured home, `$HOME/.dsh` and its descendants are refused before
  the run set is written; the message names the default home.
- Boundary: a custom home remains usable; an OS-home workspace outside `.dsh`
  remains allowed; `setup` follows the same root set.

## 红绿证据

未落地：修复后补先红/后绿/变异。

## 修复关联

- `packages/bizsim-pack/src/lib/paths.mjs` (`dshHomeRoots`, `assertCaseRoot`)
- `packages/bizsim-pack/src/lib/workspace.mjs` (`refuseProtected`)
- `tests/cli/init-workspace.e2e.mjs`
- `openspec/specs/deployment/spec.md` “Setup resolves the host home and validates data roots”
