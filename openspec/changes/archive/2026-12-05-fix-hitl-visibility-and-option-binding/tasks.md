# Tasks

## 1. Align HITL template rules, option binding, and cross-surface cues

- [x] 1.1 Write 6 failing RED regressions (`BUG-590`, `BUG-575`, `BUG-579`, `BUG-587`, `BUG-588`, `BUG-589`) across `executive-language.spec.mjs`, `cockpit-client.spec.mjs`, and `cockpit-documents.spec.mjs` and confirm all 6 fail before implementation
- [x] 1.2 Remove `(Recommended)` from `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md` H2 zh/en templates (`BUG-590`)
- [x] 1.3 Add `allowedHitlOptions`, `nextStepLabel`, unmatched recorded tracking in `helpers.mjs`, unmatched summary & safe `useState` guard in `primitives.mjs`, and bilingual keys in `dictionaries-{zh,en}.mjs` (`BUG-587`, `BUG-588`, `BUG-575`)
- [x] 1.4 Wire pending HITL cue + `AskOptions` + `nextStepLabel` into `briefNotReady` (`surfaces/brief.mjs`, `BUG-579`) and `decisionDocument` (`surfaces/decision-studio.mjs`, `BUG-589`); rebuild `packages/bizsim-pack/client/client.js`

## 2. Sighting

- [x] 2.1 Real entry: `COMMUNICATION.md`, `Brief` (`not_ready` & `ready`), `DecisionView`, and `AskOptions` render valid protocol options, omit H2 recommendations, display recorded dispositions, and keep HITL cues aligned
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` for each of `BUG-587`, `BUG-575`, `BUG-579`, `BUG-588`, `BUG-589`, `BUG-590` goes RED on reverse diff and GREEN at HEAD

## Delivery Record

- 外部行为: H2 模板与渲染均不出现默认推荐、H2/H1 选项与协议枚举对齐、跨分类已记录决策可见、`not_ready` 简报与 DecisionView 完整显示待决 HITL 提示与下一步
- 影响面: `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/executive-language.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: prompt template drift / option taxonomy mismatch / missing UI cue
- 选层理由: `tests/contracts/{executive-language,cockpit-documents,cockpit-client}.spec.mjs` 分别覆盖持久化模板正则契约、`briefNotReady`/`briefDocument`/`decisionDocument` 全树展开及 `AskOptions` 渲染
- 台阶: 3
- 实际跑了什么: `pnpm build:client`, `tests/contracts/{executive-language,cockpit-documents,cockpit-studio,cockpit-client,cockpit-cases-client,cockpit-surface}.spec.mjs` (144/144 pass), `pnpm test:bilingual` (136/136 pass), `pnpm backlog:prove-red` x6
- 证据坐标: `tests/contracts/executive-language.spec.mjs` (`BUG-590`), `tests/contracts/cockpit-client.spec.mjs` (`BUG-575`), `tests/contracts/cockpit-documents.spec.mjs` (`BUG-579`, `BUG-587`, `BUG-588`, `BUG-589`)
- 先红检查: all 6 permanent regressions failed RED before implementation
- 未执行的检查: none

## Deviation Register

- none: contract-conforming HITL UI and reference template alignment within `cockpit/ui` and `R-017`/`R-037`/`R-042`
