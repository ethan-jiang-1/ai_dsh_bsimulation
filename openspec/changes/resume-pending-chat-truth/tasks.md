# Tasks

## 1. Resume draft reads conversation through ctx.get

- [x] 1.1 Red test landed: `tests/contracts/client-strict-context-matrix.spec.ts` — a strict Cordis proxy throws `cannot get property "conversation" without inject` on `ctx.conversation`
- [x] 1.2 `requestResumeDraft` reads `ctx.get('conversation')` first (`packages/bizsim-pack/src/client/contract/viewer-lock.ts`)
- [x] 1.3 Adjacent client suites stay green (`cockpit-client-interactions`, `cockpit-client-surfaces`, `cockpit-cases-client`)

## 2. Sighting

- [x] 2.1 Real entry: sandbox GUI → 打开 `case-story-draft` → 点「在新建对话中继续回答」；`globalThis.__BIZSIM_CLIENT_WARNINGS__` 出现 `resume pending case failed: cannot get property "conversation" without inject`，新会话 composer 无 draft
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-1200-resume-draft-uninjected-conversation` → RED → GREEN

## Delivery Record

- 外部行为: 在 strict Cordis 客户端 context 上，`resumePendingCaseInChat` 不再因未 inject 的 `ctx.conversation` 读而失败；resume draft 进入 composer。
- 影响面: `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `tests/contracts/client-strict-context-matrix.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client strict-context service access (`without inject`) / resume draft loss
- 选层理由: 失败是纯客户端 context 读取；一个会抛 inject 错误的 strict proxy 在 spec 里就能看见，浏览器探针不增加新的判定面。更低一层的纯函数单测看不到 Cordis proxy 语义。
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/contracts/client-strict-context-matrix.spec.ts`（RED→GREEN）；`tests/contracts/cockpit-client-interactions.spec.ts`、`cockpit-client-surfaces.spec.ts`、`cockpit-cases-client.spec.ts`（62 passed）；`pnpm test:spec`（185 files / 1868 executed；主机 load ~106 时 8 files / 13 tests 60s 超时，降载后 8 files 重跑 7 passed，PBT 以 `--testTimeout 300000` 通过 9 tests）；`pnpm test:e2e`（69 files / 664 executed；4 files / 9 tests 60s 超时，降载后 4 files 重跑 3 passed，余下 lock 用例单跑 passed）；`pnpm test:client:whole`（6 files / 46 passed）；`pnpm test:page`（exit 0）；`pnpm build:client`；`pnpm verify:fast`
- 证据坐标: `tests/contracts/client-strict-context-matrix.spec.ts` :: `resumePendingCaseInChat reads conversation through ctx.get on a strict Cordis context and inserts the draft`
- 先红检查: 新用例在未修复代码上抛 `cannot get property "conversation" without inject`（见 BUG-1200 红绿证据）
- 未执行的检查: `test:checks`, `test:entry`, `test:coverage`, `test:mutants`
- 删除项: 删除 `requestResumeDraft` 里先读未注入 `ctx.conversation` 的读取顺序（与同文件 composer lock 的 `ctx.get` 优先读法合并为一处 owner）。
- 归属文件: `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `tests/contracts/client-strict-context-matrix.spec.ts`

## Deviation Register

- none: the change stays inside the single owner function and its new strict-context regression.
