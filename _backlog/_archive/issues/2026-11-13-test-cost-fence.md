---
status: 已结
opened: 2026-11-13
type: Task
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: agent review: shared client harness used by five suites; static fence red on a local copy; 1,126 pass/29.7s; coverage gate PASS; no assertion or product change; timer conversion deferred by design
---

# Issue: 测试资产成本围栏：合并 client harness、标注假 mount、写下一句 e2e 政策

> 来源：[2026-11-13-test-asset-fence](../research/2026-11-13-test-asset-fence/README.md)
> 的 F2 / F3 / F6。测试套件读真实 home 的缺陷是另一张 bug 卡（test-hermetic-home），
> 本卡不包含它；产品侧的关账扫描另卡，见研究 §7 C。

## 问题与期望结果

**问题。** 围栏的数量和覆盖都够，缺的是"每一层只证明它证得了的事"的成本纪律：

- 4 个 client 契约文件各抄了一份 `loadBundle`（加上 helper 共 5 份），4 份 `textOf`；
- `tests/helpers/client-hooks.mjs` 自陈 "not React and proves no rendering
  fidelity"，却仍容易被读成 `ui` 接缝的渲染证据；
- 5 处真实 `setTimeout` 等待（320–650ms，约 2.9s），测试靠墙钟；
- 没有成文的端到端规则，下一个人可能为一条逻辑断言再加一个浏览器套件。

**期望结果（可核对）。**

1. 一个共享的 client harness，承载加载器与文本提取器；4 个契约文件的**行为断言
   不变**。
2. `tests/README.md` 有一张成本分级表（U/I/C/D/E）和一句 D 类政策：端到端只证明
   真入口存在，一个接缝最多一个。
3. `client-hooks` 的用例在文档与注释里标注为 `accepted-contract consistency`，
   不再被当作 `ui` 的 deterministic 证明。
4. 不引入 jsdom / Playwright / 浏览器测试跑器。

## 当前情况

- `loadBundle` 定义：`tests/contracts/cockpit-{documents,shell,surface,client}.test.mjs`
  + `tests/helpers/client-hooks.mjs`；`textOf`：前四个文件各一份。
- `client-hooks` 只被 `tests/contracts/cockpit-settings-client.test.mjs` 使用；
  它的 5 处真实等待是这卡里唯一"可做可不做"的部分。
- `docs/evaluation.md` 已有证据类别规则（`ui`/`skill`/`protocol` 要真入口断言），
  缺的是测试资产层的对应一句。
- 当前基线：1,122 个用例；行 97.17% / 分支 85.97%；`pnpm test` 在空 home 下
  32.4–39.3s（真实 home 的 3–5× 慢由 bug 卡处理）。
- 研究里的两个候选（CLI 下沉、低分支单元）**不在本卡**：没有足够收益/缺陷证据，
  留作观察项。

## 未决问题

- 2–3 条真实计时器用例是否现在改 `mock.timers`：收益约 2s，且有 promise/timer
  交互风险。默认**做代表用例**，其余保留；若改造让断言变弱，就只记偏差、不硬改。
- 共享 helper 的接口形状：`loadBundle({react})` + `textOf(node)` + `bootClient()`；
  四个文件的 stub 差异用参数保留，不做"大一统"。

## 下一步

```sh
pnpm openspec:new test-cost-fence --issue 2026-11-13-test-cost-fence --no-spec
```

## 方案与取舍

**S1（采用）· 共享 helper + 文档 + 分类。**

- 新增一个共享的 client harness（拟建在 `tests/helpers/` 下，名字待定）：
  一份 bundle 加载器、一份 `textOf`；
- 四个契约文件改为调用它，断言不动；
- `tests/README.md` 增"测试成本与层级"一段（U/I/C/D/E + D 类一句话）；
- `client-hooks` 的注释与 README 标注 `accepted-contract consistency`；
- 2–3 条 timer 用例试改 `mock.timers`，失败就回退到"记录偏差"。

**S0 · 只写文档，不合并 helper。** 否决：漂移正是当前的问题；文档不能替代一份实现。

**S2 · 引入 jsdom / Playwright 统一客户端测试。** 否决：`dom-replay` 已经用真
Chrome 解决入口问题；再加一套是第二个 e2e 维护面，违背"最少慢资产"。

**S3 · 同时拆 `pnpm test:fast`。** 不在本卡：需要先有稳定基线；如果 32–39s 仍
不适合每提交跑，另卡决定。

**关键取舍：** 只合并**加载器与文本提取器**，不合并行为断言；只给 D 类写一句政策，
不新建文档章节；timer 改造以"断言不变弱"为门槛。

## 验收标准

1. 四个 client 契约文件使用同一个 helper；删除重复的 `loadBundle` / `textOf`；
   行为断言逐条保留。
2. `tests/README.md` 有 U/I/C/D/E 成本表与 D 类一句话；与
   `docs/evaluation.md` 的 `ui` 规则不冲突、互相引用。
3. `client-hooks` 的用例标注为 `accepted-contract consistency`；不再出现"渲染证据"
   的暗示。
4. `pnpm test` 1,126 pass；`pnpm test:coverage` 的 coverage gate PASS（没有产品文件
   跌破 per-file floor；总行/分支维持改动前基线，运行间有约 0.2pp 波动，不按单点
   数字验收）；`pnpm openspec:check` / `pnpm verify:fast` PASS。
5. `tests/contracts/client-harness.test.mjs` 能红：任一契约文件重新定义本地
   `loadBundle` / `textOf`，它就点名该文件失败。
5. 没有新增 e2e 资产；没有引入浏览器测试依赖。

## Change map

- change_count: 1
- changes: `test-cost-fence`
- why_this_many: 一个测试资产面（helper + 文档 + 分类），一次 review 能读完；
  没有行为契约变更，`skip_specs`。
- not_split_because: helper 与四个文件的调用必须同批；文档里的分类要引用 helper
  的实际名字，拆开会出现"文档指向不存在的实现"。
- landing_order: `test-cost-fence`

## 落地关联

- change: `test-cost-fence` (archived 2026-11-13)
