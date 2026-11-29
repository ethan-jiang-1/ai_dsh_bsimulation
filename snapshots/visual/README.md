# Visual snapshots

Frozen evidence of what the real page rendered, not a regression gate.

Port 3110 is retired; the current dev default is 3132 (`tools/dev/gui.sh`). File names
below are frozen historical labels, not current launch instructions.

## dev-gui-3110.png

- date: 2026-10-22 (Asia/Shanghai)
- profile: `bizsim`, dev home `runtime/harness-home`, port 3110
- capture: retired CDP page probe (see [surface-redirects](../../docs/reference/surface-redirects.md); current page probes: `probes/e2e/dsh-page.mjs` and `probes/e2e/dom-replay.mjs`)
- observed: title `DSH Local Build`; workspace `sample-5`; preset
  `BizSim Lead`; composer visible; zero console errors
- limits: historical snapshot recorded before `tools/dev/vendor-build.sh` existed; proves rendering on that date, not a model turn.

Refresh a visual snapshot only when the page contract changes, not to make a
test pass.

For a screenshot of a **completed turn**, use `probes/e2e/session.mjs`; it writes
`runtime/e2e/turn.png` plus a JSON report and does not touch this directory. Copy
a result here only when freezing new page evidence.

## e2e-turn.png

- date: 2026-10-22 (Asia/Shanghai)
- profile: `bizsim`, dev home `runtime/harness-home`, model DeepSeek V4.1 Flash
  (OpenRouter), dev overlays `dev-fullaccess.yml` + `dev-openrouter.yml`
- capture: `node probes/e2e/session.mjs --out runtime/e2e/turn.png` (then copied)
- observed: prompt bubble, `Completed in 1s`, answer `BIZSIM-E2E-OK`, a usage
  line, zero page exceptions
- limits: historical snapshot recorded before `tools/dev/vendor-build.sh` existed; the turn answers one trivial
  prompt and proves the page path, not that the agent reasons well or that a run
  bundle is valid.
