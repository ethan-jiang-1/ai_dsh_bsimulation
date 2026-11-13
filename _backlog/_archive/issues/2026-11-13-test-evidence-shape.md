---
status: 已结
opened: 2026-11-13
type: Task
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: Three changes and the naming change archived; recorded turn + keyless replay landed; follow-ups product-file-floor and bug-guard-loop archived.
---

# Issue: 把测试从资产清单改成证据系统：车道、客户端模块图、模型可见面

> 立卡：2026-11-13 ｜ 类型：Task ｜ 来源：research [dsh-test-strategy](../research/2026-11-13-dsh-test-strategy/README.md)
>
> **一句话**：我们一直在优化"测试文件"，要改成优化"证据的形状"——每条证据说清它测的是哪个失败类、从哪个真实入口进、跳过时是否可见。
>
> **授权边界**：只动测试与构建结构，不改产品行为、不改契约、不改 vendor。每一块落地都必须带一条**会红**的反例。

## 问题与期望结果

测试资产在数量上不弱（153 文件 / 1,126 个执行用例 / 41.2s），但它回答不了三个问题：

1. **这次改动该跑哪几条？** 只有一条全量命令；`lib/` 里 24/60 个文件在起子进程，贵的和便宜的同池。
2. **产品那一半被证明了吗？** 客户端 6,240 行（产品的 35%）既不插桩也不过类型门；22 个 `useEffect` 在测试 harness 里是空实现，13 张 bug 卡落在这里。
3. **模型到底看到了什么？** 53 个模型可见文件靠 80 个测试文件的正则钉住，0 个组装产物；改一句 description 就要改测试，且改错了不一定有人看见。

**期望结果**：这三问各有一个结构性答案（车道 / 模块图 / 组装证据），并且每个答案都有一条会在目标回归上变红的检查。不是"补更多测试"，是让已有的绿变得可解释。

## 当前情况

数字与复算命令在 [census](../research/2026-11-13-dsh-test-strategy/2026-11-13-test-census.md)；差距分析在[主分析](../research/2026-11-13-dsh-test-strategy/2026-11-13-dsh-test-strategy.md)。

- **层**：目录分的是关切，不是成本或入口；`lib/gates/did-settlement` 每个用例起 5 次 `bsim`，却是"unit 味道"的目录。
- **下限**：总分支地板 85.5；83 个 known 文件只要"有 lcov 记录"；客户端 35% 不在覆盖与形状门内。
- **入口**：`pack-install`（真 tarball）很强；`dom-smoke` 只在 PR、两个文档；客户端 5 个契约套件 + 1 个自测用 `new Function` + 自造 React 运行时。
- **组装**：0 个模型可见面快照；1 个合成会话夹具只用来测读取器。
- **回路**：26 张 bug 卡中 13 张在客户端；同一检查面复发 3 次（doctor skill-root、init 前校验、覆盖率口径），间隔 8–9 天。

## 未决问题

1. **client loader 的接受面**：DSH 的 client loader 是否只接受现在的 `__ModuleLoader__.load({factory})` wrapper，还是也能吃 ESM entry？若是前者，wrapper 保留、模块只作为构建输入与测试入口——这决定 `build:client` 的形态。
2. **政策页放哪**：独立一页测试政策（路径待定），还是与 `tests/README.md` 拆成"政策/操作"两页？
3. **录制回合的 review 记录放哪**：change 的 `tasks.md`、卡的证据段，还是在 `snapshots/` 下放一份单一评审账本（名字待定）？
4. **客户端模块化的范围**：17 个 parts 全转，还是先转有状态/有副作用的（设置缓存、locale、文档构建），渲染留到最后？
5. **覆盖地板的过渡**：客户端模块进 `productFiles` 后，是先加入 known 列表并逐文件标 `TODO(owner)`，还是要求新模块一次达标？

## 下一步

- 本卡 `待落地` 后，按 `landing_order` 开第一张 change：`openspec:new test-lane-grammar --issue 2026-11-13-test-evidence-shape`。
- 第二张卡（`product-file-floor` + `bug-guard-loop`）等这三块落地后另立：地板依赖客户端可插桩，回路依赖"永久回归资产"成为卡字段。本卡不夹带。

## 方案与取舍

三块，按依赖顺序落：

1. **`test-lane-grammar`**：车道表 + 一个 runner 拥有"发现 → 分道 → 执行 → 计时 → 跳过即红"；后缀文法 `*.spec.mjs`（进程内）/ `*.e2e.mjs`（起产品进程）/ `*.entry.mjs`（真浏览器/真 profile/真 tarball）；`tests/checks` 独立成道、固定 `.test.mjs`。把 [suite-discovery](../../tests/checks/suite-discovery.test.mjs) 升级为"**恰好命中一条车道**"，并让"unit 车道里出现起进程的文件"变红。**政策页**（变更类 → 最低证据 → 组装证据 → 反例）同批落，作为唯一的选择依据。
2. **`client-module-graph`**：把 `parts/*.js` 从"拼接片段"改成真 ES 模块，`build:client` 用打包器产出同一个 loader wrapper 的 `client.js`；测试 **import 模块**，不再 `eval` 文本；覆盖率与 `static-shapes` 覆盖 `src/client/**`；导出形态守卫用真 `Loader.prototype.unwrapExports` 往返（postmortem 0001 的第一类 bug，我们的假 loader 现在复现不了）。
3. **`model-visible-evidence`**：先做 keyless 的**组装快照**（真 profile 导出 preset roster、每个 role 的 tool faces、skill 目录与 description → `snapshots/surface/*.json`，refresh 出 diff 人审）；再做**一次可回放的真回合**（H0 确认一个场景，明文会话日志 + `@deepseek-ai/dsh-llm-replay`，keyless 回放）。顺序不能反：没有评审仪式就先做回放，等于给"刷新即通过"铺路。

**这轮不做**（做了才是短视）：

- 迁移 vitest：1,126 个用例的迁移只换来工具链风险；
- 250 个录制场景 / 浏览器矩阵：那是 343 个包的规模产物，我们先把一个面做完整；
- 一次性全仓 per-file 100%：83 个文件会同时红，门会被关掉；先让客户端可插桩，再按"新增/触碰 100%"收；
- with-key e2e 当必需门：我们没有 key 政策，保持 controlled observation；
- "unit 占比 95%"这类比例目标：比例是规则的结果，照抄比例会得到最坏组合。

**边界**：

- **为什么一个 runner，而不是 8 份配置**：我们只有一个语言、一个 `node --test`；车道表是数据（像 `checks/gates/index.mjs`），runner 是唯一执行点，才能同时给出"选择、计时、跳过可见"。
- **为什么模块图，而不是只抽逻辑半**：成本不是约束时，"抽逻辑"只是把盲区缩小，拼接构建与 `new Function` 的根因还在；模块图把测试入口从"eval 整个文件"换成"import 一个模块"，覆盖与类型才第一次看得见。
- **为什么先快照后回放**：快照 keyless、无凭据、只需 diff 人审；回放要 key、要明文日志、要长期维护"每次改提示词都有人读 diff"的纪律。先证明我们守得住轻的，再上重的。

## 验收标准

每条都要能构造红：

1. **车道**：`pnpm test:spec` 不含任何 `*.e2e.mjs`；把 `did-settlement.e2e.mjs` 改回 `.spec.mjs` → discovery 红；`pnpm test` 的用例数仍为 1,132。
2. **跳过即红**：在 required 车道的一个文件里加 `test.skip` → `pnpm test` 红；删掉恢复绿。
3. **政策页**：存在、被 `AGENTS.md` 链到、含"变更类 → 最低证据 → 组装证据"表；删掉链接或表头 → doc-contract 红。
4. **客户端**：往客户端入口加 `export default` → 导出守卫红，且真 Loader boot 红（`inject` 被丢，条目 pending）；`pnpm test:coverage` 的 lcov 里出现 `src/client/**` 的记录（不要求一次到 90/85，逐条豁免要写理由与移除条件）；`static-shapes` 覆盖这些模块；契约套件不再用 `new Function`（最多留一个"bundle 形状"测试）。
5. **模型可见面**：改一句 `SKILL.md` 的 description → `surface:check` 出 diff；删掉某个 preset 的一行 `inject` → 出 diff；篡改录制夹具里的一个工具结果 → replay 红；refresh 不带人写 review note → 归档门或卡的证据记录拒绝。

## Change map

- change_count: 3
- changes: `test-lane-grammar`, `client-module-graph`, `model-visible-evidence`
- why_this_many: 三个独立落地边界与审阅面：车道是测试入口与政策（scripts/checks/tests + docs），客户端是构建与模块边界（pack client + build + coverage/type + 导出守卫），模型可见面是证据资产（presets/skills + `snapshots/` + replay）。三者共享同一个判断，但风险与 owner 不同，拆开才能各自独立验收。
- not_split_because: 不按文件或目录拆，也不并为一张 change：客户端动的是发布形态，需要独立审阅；录制回放需要 key 与人审仪式，不能和测试入口同批；车道必须先行，因为另外两块的产物都要在车道上跑。
- landing_order: `test-lane-grammar` → `client-module-graph` → `model-visible-evidence`

## 落地关联

- change: `test-lane-grammar` (archived 2026-11-13)
- change: `client-module-graph` (archived 2026-11-13)
- change: `model-visible-evidence` (archived 2026-11-13)

## 剩余

- 三个 change 已归档；`model-visible-evidence` 落的是 keyless 组装面。
- 录制回放半已由 [recorded-turn-baseline](2026-11-13-recorded-turn-baseline.md) 落地：一次真实 Lead 回合（`BIZSIM-LEAD-RECORD-OK`）+ 零 key `llm-replay` 回放 + 夹具契约测试；refresh 仍由人执行，本卡不把未跑标成已跑。
