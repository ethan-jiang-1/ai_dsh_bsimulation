---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: default-home-containment
---

# BUG-078: `bsim init` writes a case under the default global DSH home

## 症状

With `HOME` pointing at a temporary OS home, `~/.dsh` present, and `DSH_HOME` unset:

```sh
bsim init --workspace "$HOME/.dsh" --bp ... --slug global-unset --type quick_review
# exit 0, creates $HOME/.dsh/runs/case-global-unset and .bizsim.json
```

With the same path passed as `DSH_HOME`, the same command exits 2:
`workspace ... is inside the DSH home`. The default home is therefore not protected,
while the explicit one is.

Contract: `openspec/specs/deployment/spec.md` resolves the host home as “explicit home,
`BSIM_HOME`, `DSH_HOME`, then `~/.dsh`”, and “A run bundle SHALL live inside a user-owned
workspace, outside the pack root and outside `$DSH_HOME`.” `bsim setup --workspace
"$HOME/.dsh"` also accepts the global home before the init step.

## 根因

`dshHome()` in `packages/bizsim-pack/src/lib/paths.mjs` returns `null` when neither
`BSIM_HOME` nor `DSH_HOME` is set. `assertCaseRoot` / `protectedCaseRoots` only add the
home roots when `dshHome()` is non-null, so the default `~/.dsh` is never in the
containment set. `setup` passes only its resolved local home to `assertWorkspace`, so it
also accepts the global home as a workspace. The two resolvers disagree: deployment says
the fallback is `~/.dsh`; the case-root guard treats it as absent.

Boundary to keep green: an explicit `DSH_HOME`/`BSIM_HOME` still refuses its own home;
a workspace under the OS home but outside `.dsh` is allowed (the deployment scenario
“A workspace outside the app home”); tests that run with `DSH_HOME` unset and temp
workspaces must keep working.

## 复现

`runtime/tmp/explore/setup-hunt/global-init-probe.mjs` sets `HOME` to a temp dir, creates
`$HOME/.dsh`, and runs the real CLI twice:

```sh
node runtime/tmp/explore/setup-hunt/global-init-probe.mjs
# unset:    status 0, runs=[".bizsim.json",".gitignore","case-global-unset"]
# explicit: status 2, "inside the DSH home"
```

`runtime/tmp/explore/setup-hunt/global-home-probe.mjs` shows setup recording the same
global home as `workspace.path`; init then follows.

## 本该红的检查

`none: P2.` The workspace boundary tests call `init` with an explicit `home` or an
explicit `DSH_HOME`; none exercises the default fallback with an OS-home fake. The
`setup --workspace` tests likewise cover pack/home/profile roots but not `~/.dsh`.

## 修复编组

- 编组: solo
- 不并组: BUG-076/077 are setup write/preflight defects; this is home resolution.

## 修好判据

- 永久回归: `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global DSH home when DSH_HOME is unset`
- With `DSH_HOME`/`BSIM_HOME` unset, `$HOME/.dsh` and its descendants are refused before
  the run set is written; the message names the resolved default home.
- Boundary: explicit home behavior unchanged; a workspace under the OS home but outside
  `.dsh` still succeeds; `portableCaseText`/trace lookups keep their current semantics.

## 红绿证据

未落地：修复后补先红/后绿/变异。

## 修复关联

- `packages/bizsim-pack/src/lib/paths.mjs` (`dshHome`, `assertCaseRoot`, `protectedCaseRoots`)
- `packages/bizsim-pack/src/lib/init.mjs` (case-root call)
- `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` (workspace boundary call)
- `openspec/specs/deployment/spec.md` “Setup resolves the host home and validates data roots”
