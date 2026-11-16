# Visual snapshots

Frozen evidence of what the real page rendered, not a regression gate.

Port 3110 is retired; the current dev default is 3132 (`tools/dev/gui.sh`). File names
below are frozen historical labels, not current launch instructions.

## dev-gui-3110.png

- date: 2026-10-22 (Asia/Shanghai)
- profile: `bizsim`, dev home `runtime/harness-home`, port 3110
- capture: `node probes/cdp/page-probe.mjs --expect 'BizSim Lead'`
- observed: title `DSH Local Build`; workspace `sample-5`; preset
  `BizSim Lead`; composer visible; zero console errors
- limits: the vendor Web dist was already built in this dev environment; the
  probe did not rebuild it. A fresh client build is a known blocker
  (`tools/dev/README.md`). This screenshot proves rendering, not a model turn or a
  fresh build.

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
- limits: the vendor Web dist was already built; the turn answers one trivial
  prompt and proves the page path, not that the agent reasons well or that a run
  bundle is valid. A fresh client build is still a known blocker (`tools/dev/README.md`).
