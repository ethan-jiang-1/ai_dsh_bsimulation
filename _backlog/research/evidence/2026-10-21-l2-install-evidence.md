# L2 install evidence — tarball into a clean profile

- date: 2026-10-21
- updated: 2026-10-22 (L2c addendum; cited by evaluation)
- kind: **controlled observation**, not a release gate
- artifact: `packages/bizsim-pack/dsh-bizsim-pack-0.1.0.tgz` (59 files)
- profile: `bizsim-l2` (fresh `web` template under `runtime/harness-home`)
- session: `session-<redacted>`

## Commands

```sh
cd packages/bizsim-pack && pnpm pack

DSH_HOME="$PWD/runtime/harness-home" \
  pnpm -s dsh --profile bizsim-l2 --from-default-profile web --dump-config

DSH_HOME="$PWD/runtime/harness-home" \
  pnpm -s dsh plugin --profile bizsim-l2 add "file:$PWD/packages/bizsim-pack/dsh-bizsim-pack-0.1.0.tgz"

DSH_HOME="$PWD/runtime/harness-home" \
  pnpm -s dsh --profile bizsim-l2 --port 3111 --no-open
```

## Observed

- `--dump-config` shows `agent-preset-registry default: lead`, `agent-team`,
  `tool-agent-team`, and all five `preset-*` rows from `dsh-bizsim-pack`.
- Headless `session/follow` probe created a session and sent one prompt.
- Event stream: `turn/start` → `system/message` → `request/header` →
  `assistant/message` → `turn/end`.
- assistant: `BIZSIM-L1-OK`.

## Limits

- The pack is still source-mode: `exports["."]` points at `src/index.js`, not a
  built `lib/`. This proves install/load shape, not npm publishing.
- No client UI is shipped in P1.
- The profile and tarball are local and gitignored; no release artifact is
  committed.


## Current tarball re-check (L2b)

After the manual-copy and basis-digest fixes, the pack was repacked and installed
into a second fresh profile:

- profile: `bizsim-l2b`
- session: `session-<redacted>`
- headless `session/follow`: `turn/start` → `system/message` →
  `request/header` → `assistant/message` → `turn/end`
- assistant: `BIZSIM-L1-OK`


## Current tarball re-check (L2c)

After the PEV gate, Basis digest, and PEV-C template changes, the pack was
repacked and installed into a third fresh profile:

- tarball: 28,167 bytes
- profile: `bizsim-l2c`
- `--dump-config`: `preset-lead`, `agent-team`, `tool-agent-team` present
- headless `session/follow`: `session-<redacted>`
- `turn/start` → `system/message` → `request/header` → `assistant/message` →
  `turn/end`
- assistant: `BIZSIM-L2C-OK`
- model: `openrouter/deepseek/deepseek-v4.1-flash` (dev fallback)
