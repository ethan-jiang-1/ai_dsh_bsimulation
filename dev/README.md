# dev — tracked developer environment

| File | Role |
|---|---|
| `env.sh` | `DSH_HOME` isolation and bare-`dsh` interception (source it) |
| `vendor-build.sh` | full host/client build (needs `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`; source CLI does not) |
| `vendor-*.mjs` / `vendor-*.ts` | build helpers for the vendored tree |
| `hooks/pre-commit` | local `pnpm verify` + `pnpm test` gate |
| `overlays/` | one-off profile patches (not persisted) |
| `overlays/dev-fullaccess.yml` | dev-only permission default for this macOS Seatbelt failure; never for a real BP |
| `overlays/dev-openrouter.yml` | dev-only provider fallback; never part of the pack |

Run data lives in `runtime/` (gitignored); product runs live in `runs/`
(gitignored). Never put run output in `dev/`.

## Isolation contract

- `DSH_HOME` is always `<repo>/runtime/harness-home`.
- Global `~/.dsh` is **read-only**: no profile/plugin/credential writes and no
  symlinks into it.
- The global GUI at `3080` is out of bounds: never start, stop, rebind, or
  reconfigure it. Dev servers use a non-3080 port.
- No global `dsh plugin add`, `pnpm add -g`, or edits to the global install.
- A global change requires explicit user authorization.
- Measure it with `pnpm verify` (`dev-isolation` gate). Full guide:
  [docs/guides/63-dev-environment.md](../docs/guides/63-dev-environment.md).

## Vendor full build (Web/preview)

```sh
CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore
bash dev/vendor-build.sh
CI=true pnpm --pm-on-fail=ignore --dir vendor/dsh --filter @deepseek-ai/dsh-web-frontend run build
```

`CI=true` makes the vendored root postinstall skip lefthook; the submodule's
`core.worktree` config is incompatible with worktree-local hooks. The client
bundle step currently fails on `ui-sidebar-documentpreview` and
`ui-sidebar-terminal` in this environment (rolldown "Missing field `code`"). This
is a known blocker for a fresh Web build.

Do **not** copy `lib/client.js` from the global DSH install:
`docs/guides/63-dev-environment.md` lists that as interference. If a Web build is
required, fix the vendored toolchain or get explicit authorization to relax the
isolation contract first. A dev home that already has a built
`vendor/dsh/apps/web/dist` can still run the Web GUI and the CDP page probe.
