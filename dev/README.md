# dev — tracked developer environment

| File | Role |
|---|---|
| `env.sh` | `DSH_HOME` isolation and bare-`dsh` interception (source it) |
| `vendor-build.sh` | full host/client build (needs `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`; source CLI does not) |
| `vendor-*.mjs` / `vendor-*.ts` | build helpers for the vendored tree |
| `hooks/pre-commit` | local `pnpm verify` + `pnpm test` gate |
| `overlays/` | one-off profile patches (not persisted) |
| `overlays/dev-fullaccess.yml` | dev-only permission default for this macOS Seatbelt failure; never for a real BP |

Run data lives in `runtime/` (gitignored); product runs live in `runs/`
(gitignored). Never put run output in `dev/`.

## Vendor full build (Web/preview)

```sh
CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore
bash dev/vendor-build.sh
CI=true pnpm --pm-on-fail=ignore --dir vendor/dsh --filter @deepseek-ai/dsh-web-frontend run build
```

`CI=true` makes the vendored root postinstall skip lefthook; the submodule's
`core.worktree` config is incompatible with worktree-local hooks. The client
bundle step currently fails on `ui-sidebar-documentpreview` and
`ui-sidebar-terminal` in this environment (rolldown "Missing field `code`"); for
a local Web smoke, copy the same-version `lib/client.js` from the global DSH
install for those two packages. This is a local workaround, not a release path.
