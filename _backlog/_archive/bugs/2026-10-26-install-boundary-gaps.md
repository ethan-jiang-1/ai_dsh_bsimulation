# BUG-011: install/home/data boundaries still allow writes into the cwd, profile, and pack

> 严重级别: P0 | 发现: 2026-10-26 | 状态: 已修 
> 修复: 2026-10-26-install-coexistence-hardening

## 症状

Second-layer probes of the same input classes as BUG-002/006/009/010:

- `DSH_HOME=''` resolves to the current directory; `bsim setup` writes
  `profiles/`, `bizsim/`, `cases/`, and `workspace-documents/` into it and exits
  0. `DSH_HOME='   '` uses a directory literally named spaces, and
  `DSH_HOME='~/x'` uses `<cwd>/~/x`; DSH resolves both differently.
- `bsim setup --data <home>/profiles/<p>/node_modules/cases` is accepted; the
  install prunes the empty directory, setup records a root that does not exist,
  and doctor still PASSes `cases-root`.
- `bsim init <pack>/.probe-case` and `bsim init <pack>/src/.probe-case` exit 0
  and write a full case into the pack; the `src` variant changes
  `packIdentity()` immediately.
- Two case `bin` directories on `PATH` cause `bin/bsim` to exec A -> B -> A
  until killed (BUG-010 fixed only self-recursion).
- A hand-edited `state.json` session id of `../../../outside` makes
  `describeSessionLookup()` read a log outside `$DSH_HOME/sessions`.

## 根因

`resolveHome` uses `path.resolve` without DSH's blank/tilde semantics;
`setup`/`init`/`index` only guard some pack paths and do not canonicalize the
package/profile/data relationship; the shell and Node resolvers skip only
`self`, not other case wrappers; `validateState` accepts any string session id.

## 复现

```sh
env DSH_HOME='' bsim setup --home '' 2>/dev/null   # observed cwd-rooted home
bsim setup --home /tmp/h --data /tmp/h/profiles/bizsim/node_modules/cases
bsim init packages/bizsim-pack/src/.probe-case --bp sample.md --type quick_review
PATH="$PWD/runs/a/bin:$PWD/runs/b/bin:$PATH" runs/b/bin/bsim status runs/b
```

## 修好判据

- Resolver tests compare bsim against DSH's resolver for unset, empty,
  whitespace, tilde, relative, symlink, and global inputs.
- Setup refuses data roots inside pack, profile, sessions, workspace-documents,
  and bizsim; `init`/`index` refuse the pack (canonical paths).
- Two case bins on PATH terminate within 2s and execute an external `bsim`.
- `session_id` is format-checked and session lookup is contained under
  `$DSH_HOME/sessions` after realpath.

## 修复关联

- none (0-change direct edit)
