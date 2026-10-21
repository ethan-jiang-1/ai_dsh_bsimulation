# dev — tracked developer environment

| File | Role |
|---|---|
| `env.sh` | `DSH_HOME` isolation and bare-`dsh` interception (source it) |
| `vendor-build.sh` | full host/client build (needs `pnpm --dir vendor/dsh install`; source CLI does not) |
| `vendor-*.mjs` / `vendor-*.ts` | build helpers for the vendored tree |
| `hooks/pre-commit` | local `pnpm verify` + `pnpm test` gate |
| `overlays/` | one-off profile patches (not persisted) |

Run data lives in `runtime/` (gitignored); product runs live in `runs/`
(gitignored). Never put run output in `dev/`.
