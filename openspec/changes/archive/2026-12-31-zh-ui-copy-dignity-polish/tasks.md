# Tasks

## 1. Chinese UI copy purification & guardrails

- [x] 1.1 Add full-`ZH` commercial-taboo & colloquialism ban regression to `tests/contracts/cockpit-intake-concierge.spec.ts` (RED first before dictionary edits)
- [x] 1.2 Purify Chinese UI copy in `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `dictionaries-zh-methods.ts`, `dictionaries-zh.ts`, and `packages/bizsim-pack/specimens/bp-chain-expansion/`
- [x] 1.3 Update `docs/architecture/cockpit-copy.md` Rule 12 and sync existing copy assertions in `tests/contracts/cockpit-client.spec.ts`, `cockpit-client-store.spec.ts`, and `dsh-whole-client-assembly.vitest.ts`

## 2. Sighting

- [x] 2.1 Real entry: rebuild pack, run targeted specs + `pnpm verify:closeout`, restart isolated dev GUI (`bash tools/dev/gui.sh --restart --json --verify`), and verify Gate 3 (`独立反方压力审查`) and Guide/Sandbox Chinese copy on port 3132
- [x] 2.2 Falsifier: verify full-`ZH` banned regex goes RED when a taboo/colloquial word is present and GREEN after purification

## Delivery Record

- 外部行为: 全驾驶舱中文 UI 清除商业忌讳词与江湖/挑衅口语，第 3 关更名为「独立反方压力审查」，全量 `ZH` 词典新增防回流禁词门禁
- 影响面: `_backlog/issues/2026-12-31-zh-ui-copy-dignity-polish.md`, `docs/architecture/cockpit-copy.md`, `packages/bizsim-pack/specimens/bp-chain-expansion/CURRENT.md`, `packages/bizsim-pack/specimens/bp-chain-expansion/deliverables/FINAL.md`, `packages/bizsim-pack/specimens/bp-chain-expansion/panel/brief.md`, `packages/bizsim-pack/specimens/bp-chain-expansion/RUN.md`, `packages/bizsim-pack/specimens/bp-chain-expansion/scenarios/model.json`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-methods.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `tests/contracts/cockpit-client-store.spec.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/cockpit-settings-client.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`
- 验收面: L0
- 证据等级: deterministic test + live local dev GUI verification
- 失败类: 词典语态回流 / `zh`-`en` 键漂移 / 全客户端装配断言失配 / 预置案例门禁退化
- 选层理由: `cockpit-intake-concierge.spec.ts`、`cockpit-client.spec.ts`、`cockpit-client-store.spec.ts`、`dsh-whole-client-assembly.vitest.ts` 与 `specimen.spec.ts` 直接在真实 Cordis/Vitest 运行时校验全量词典与预置案例，比浏览器 E2E 更快且无漏检
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `vitest --project client tests/contracts/{cockpit-intake-concierge,cockpit-client,cockpit-client-store,cockpit-charts-whatif}.spec.ts` (106/106), `pnpm test:client:whole` (59/59), `vitest --project node tests/lib/cockpit/specimen.spec.ts` (4/4), `pnpm verify:closeout -- --base HEAD`, `bash tools/dev/gui.sh --restart --json --verify`
- 证据坐标: `tests/contracts/cockpit-intake-concierge.spec.ts#L1658-L1674`, `tests/contracts/dsh-whole-client-assembly.vitest.ts#L473`, `tests/lib/cockpit/specimen.spec.ts`, `runtime/reports/verify/`
- 先红检查: 修改词典前运行 `vitest --project client tests/contracts/cockpit-intake-concierge.spec.ts -t "dignified copy"` 命中 `ZH` 全量禁词正则红灯（1 failed）；净化全部中文词典后转绿（106/106）
- 未执行的检查: none
- 删除项: 替换并移除了 `guide.*`、`studio.causal.*`、`dictionaries-zh.ts` 与 `bp-chain-expansion` 中 50+ 处商业忌讳、江湖口语及旧断言（`事前验尸`、`拆依据`、`贴 BP`）

## Deviation Register

- none: all edits stay within planned client dictionaries, specimen copy, Rule 12 doc, and contract tests
