# Executive UX — live checks

- date: 2026-10-28
- environment: `runtime/harness-home`, `bizsim` profile, port 3133 (dev server),
  headless Chrome 156 via CDP; model `DeepSeek-V4.1-Flash`
- consumer: [issue 2026-10-28-executive-ux](../../../issues/2026-10-28-executive-ux.md)

## 1. One real Lead turn — five-line brief

Probe: `probes/session/lead-turn-probe.mjs` (one turn, no file reads, no tools).
The prompt asked for the phase brief only.

```text
进度：情景推演已完成，正在进入综合阶段。
结论：仅基准情景覆盖现金成本，其余情景均未通过该项检查。
依据：B-04、B-12。
待定：不需要你来决定；验证尚未运行，留待 PEV-A 处理。
可靠性：证据 7/9；验证未运行。
```

The product session reader reported `systemHasBizSim: true`, one turn, one step,
no tool errors. This proves the preset rule reaches the model and the five-line
shape survives a real turn.

**Limit:** this is one turn, not a full H0–H2 run. It does not prove the three
checkpoint cards, a phase transition, or `bsim decide` recording.

## 2. Page load with the new client bundle

Probe: `probes/cdp/page-probe.mjs`, screenshot
[`snapshots/visual/executive-ux.png`](../../../../snapshots/visual/executive-ux.png).

- title `DSH Local Build`, `readyState complete`
- expected text `BizSim` found
- workspace `case-haitai-ai-cost` and preset `BizSim Lead` visible
- zero console errors

**Limit:** this is the Start page, not the Process tab. It proves the bundle
parses, registers, and mounts without an exception; it does not prove the
process narrative or the Brief first screen visually.

## 3. Real case pack render

`bsim pack runs/case-haitai-ai-cost` rendered a one-page decision pack with the
seven first-page blocks, four appendix blocks, and the provenance footer. The
page labels are Chinese; this old case's brief prose is still English, which is
the C1 gap for existing cases.

**Limit:** read on stdout only; no print/PDF pass, no three-person walkthrough.
