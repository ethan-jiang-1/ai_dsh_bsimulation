# BUG-012: doctor false-green on effective workspace, copied home, tampered pack, files, and ports

> 严重级别: P0 | 发现: 2026-10-26 | 状态: 已修 
> 修复: 2026-10-26-install-coexistence-hardening

## 症状

- A profile patch row `- id: workspace-controller` without
  `documentsDirectory` makes setup record `<home>/workspace-documents` and
  doctor PASS, while the effective DSH row has no directory and falls back to
  the OS Documents folder.
- A `disabled: true` row makes setup record its configured path (if it exists)
  and doctor PASS while the row is off.
- A quoted `- id: "workspace-controller"` causes setup to append a second
  same-id row, overriding the user's configuration.
- Copying a setup home to a new path and running doctor PASSes even though
  `setup.json.home` still names the old path and the old cases root.
- Appending a byte to the installed pack's `src/index.js` (same version) changes
  its digest; doctor still `PASS setup-pack`.
- `--port 0` is `PASS port: 0 is free`; `--port 65536`/`abc` throw a raw Node
  RangeError; a file-shaped `casesRoot` or `workspaceDocuments` PASSes; a
  missing setup-owned cases root PASSes because its parent is writable.

## 根因

Setup and doctor inspect patch text with a regex instead of the row they will
actually get; doctor does not compare `setup.home`/`profile`/`pack.digest` to
the live state; the directory check accepts a file; and CLI port overrides skip
the range validation that `setup.json` already has.

## 复现

```sh
bsim setup --home /tmp/h --data /tmp/cases --from-tarball pack.tgz
cp -a /tmp/h /tmp/h-copy
bsim doctor --home /tmp/h-copy --profile bizsim --no-port   # PASS, stale home
printf '\n' >> /tmp/h/profiles/bizsim/node_modules/dsh-bizsim-pack/src/index.js
bsim doctor --home /tmp/h --profile bizsim --no-port        # PASS, digest changed
bsim doctor --home /tmp/h --port 0 --no-port                # PASS port
```

## 修好判据

- A single block-row parser returns `{found, disabled, documentsDirectory}`;
  unsupported shapes fail with an actionable message and never append a
  duplicate.
- Doctor FAILs a copied home, a different profile, a mismatch between setup
  pack digest and the installed identity, a missing/file root, and an invalid
  CLI port; no raw fs/Node exception.
- Clean dedicated setup still PASSes; shared setup with no confinement reports
  `WARN workspace-documents`, not a false PASS.

## 修复关联

- none (0-change direct edit)
