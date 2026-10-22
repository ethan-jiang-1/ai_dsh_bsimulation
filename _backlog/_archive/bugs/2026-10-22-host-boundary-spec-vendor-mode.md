# BUG-001: host-boundary spec describes the rejected tracked-copy vendor mode

> 严重级别: P0 | 发现: 2026-10-22 | 状态: 已修
> 修复: host-boundary-vendor-mode (archived 2026-10-22)

## 症状

`openspec/specs/host-boundary/spec.md` says the repository SHALL NOT use a git
submodule, while the repository uses one and the L0 vendor gate fails unless
`vendor/MANIFEST.json#mode` is `submodule`. The same rejected design survives in
`openspec/config.yaml`, `package.json`, and `tools/README.md`.

## 根因

The P0 blueprint carried two unresolved vendor strategies (submodule at
`_backlog/research/2026-10-21-dsh-bizsim-plugin-blueprint.md:219`, tracked copy
at `:293`). Commit `2fa800a` implemented the submodule but copied the other
branch's prose into the authority carriers.

## 复现

```sh
node --test tests/contracts/authority.test.mjs   # red: 5 stale claims
openspec validate --specs --strict              # green: well-formed but wrong
```

## 修好判据

- The authority test is green and fails again if a carrier reverts to
  "not a submodule", "regular tracked copy", "copied in-tree", or
  "copy a new DSH tag".
- `openspec/specs/host-boundary/spec.md` states submodule + gitlink + manifest
  pin, and its scenarios match `checkVendor` behavior.
- `pnpm verify`, `pnpm test`, `openspec validate --strict` green.

## 修复关联

- change: host-boundary-vendor-mode
  (archived as `2026-10-22-host-boundary-vendor-mode`)
- evidence: `tests/contracts/authority.test.mjs`; `pnpm verify` 9/9;
  `pnpm test` 28/28; `openspec validate --strict` and `--archived` green
- audit: `_backlog/research/2026-10-22-repo-hygiene-audit.md` finding D1
