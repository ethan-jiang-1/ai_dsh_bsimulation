---
topic: gate-network-effectiveness-and-economics
intent: 判断本仓门禁/回归资产相对 DSH《质量门禁限制与绕过》处在哪一档，指出四个可修的绕过缺口与两处该动的成本，并列出不该抄的四样结构
---

# 门禁与回归资产：对标 DSH《质量门禁 / 限制 / 绕过》之后的判断

被对标的一手材料在 DSH 仓 `_faq_on_digested/32_quality-gates-limits-and-bypass/`（answer + 01–04），
本仓的实测基线见 [2026-12-09-gate-asset-baseline.md](2026-12-09-gate-asset-baseline.md)。本文只写判断。

## 一、一句话判断

1. **该抄的不是“更多检查”，是三条纪律**：入口指纹（规则集/基线不许被悄悄放松）、增量账本（债务逐文件记账、
   只减不增）、异源裁判（用变异/独立测试证明断言会红）。这三条我们已经有两条半，缺的那半条不是没写，是**没接线**。
2. **我们已经比 DSH 走得更远的地方**：抑制标记被禁绝到 0（DSH 是 1,732 处、89% 零审计）、变异测试真落地（DSH 至今是提案）、
   需求到证明的一一对应（157 行 spec-trace，DSH 没有）、缺陷逃逸账本（DSH 自认盲区③）。
3. **我们真正的病只有一种，叫“账本可自签”**：豁免已经不是注释而是数据（`checks/quality/*.json`、`suite-census.json`、
   `mutants/baseline.json`），这比 DSH 的 diff 级抑制审计高一个档；但**这些数据文件的放宽检查没人接线**，
   等于裁判把计分板交给被裁判的人。四个缺口全是这一个病的分支，修完合计不到 100 行。
4. **效率：门禁层优秀，证据层失衡**。31 门 29.5s（0.95s/门）是很好的性价比；但 e2e 单趟 745s、变异单趟 396s，
   CI 每个 push 全量重跑，且整条链**没有任何成本账**——`durationMs` 记了没人消费，`startedAt` 记的是报告生成时刻。
   所以“效率对不对”现在只能靠实测回答，不能靠门禁回答。

## 二、FAQ 的五问，我们的答案

| FAQ 的问题 | 我们的答案 | 相对位置 |
|---|---|---|
| 十类判定面各自能证明什么 | 我们有 31 门，覆盖 ①②③④⑦⑧⑨⑩ 八阶；⑤ 数据流与 ⑥ 状态机留白（与 DSH 同策略，交给单写者 + 隔离） | 同级 |
| 为什么 Agent 一来规则就失效 | 我们**没有**行内抑制可贴——`static-shapes` 禁了 `@ts-ignore|@ts-expect-error|@ts-nocheck|eslint-disable`，全仓实测 0 处。逃逸口改成了数据（基线/豁免表），所以失效点从“注释”搬到了“账本文件” | **领先，但把风险搬家了** |
| 门禁网络怎么接线、哪里有盲区 | 三层：pre-commit（`verify:fast` + staged lint）→ pre-push（verify --strict-warnings + coverage + mutants + whole-client）→ CI（同前 + dom-smoke）。盲区是“账本自签”，不是“空跑报绿”（空语料守卫散在 9 个门禁共 11 处，另有 runner 级 `executedTests === 0` 与空车道红） | 同级偏优 |
| 抗绕过的底层设计 | AST 指纹棘轮 ✓（`verify-no-unknown-casts`）、变异基线 ✓、census 用例数棘轮 ✓、spec-trace ✓；缺规则集指纹与基线接线 | 强，缺两块 |
| 落地清单：准入/阻塞/退役 | 准入有 CHARTER §3（每门一条负测试）但**无机械强制**；阻塞权有分层（`verify:fast` 跳 pack 两门、`allowFailure` 无）；退役无机制（规则只加不减） | 弱项 |

## 三、十阶判定面：我们站在哪

| 阶 | QA 类 | 我们的资产 | 强度 |
|---|---|---|---|
| ① 词法/格式 | Oxlint `@stylistic/*` | `lint` 门跑同一个 wrapper，命令与门禁不可能分叉 | 够 |
| ② 语法禁构造 | 禁 `crypto.randomUUID`、`as unknown` 棘轮 | `static-shapes` 禁整族抑制 + `verify-no-unknown-casts`（AST 指纹基线） | **强于 DSH**（他们只禁注释族里的一部分） |
| ③ 类型/契约 | strict + `assertNever` + type-equiv | `static-shapes` 的 `tsc -b`、`node-next-types`（NodeNext 外部消费）、`export-jsdoc`、`spec-trace` 157 行 | 强 |
| ④ 依赖图 | domain graph + product-use | `verify-client-domain-graph`（基线）、`host-boundary`、`dependency-direction` 单测 | 强 |
| ⑤ 数据流/污点 | 留白（沙箱兜底） | 留白（`bsim` 单写者 + `dev-isolation`） | 同 |
| ⑥ 状态机/时序 | DAG 环检测 + 生命周期单测 | 无 DAG——31 门串行跑，天然没有“跳过传染”；有 `suite-census` + “skip 即洞” | 中 |
| ⑦ 资源/预算 | 逐文件 100% + doc 词数 | `coverage-baseline.json` 的**逐文件 `maxUncovered` 债账** + `branchFloor` 82/66 + `complexity-budget.json` | **更实用**（100% 会诱发水测试，逐文件债账不会） |
| ⑧ 自然语言工件 | note 骨架 + 禁用词 | `terms`（退休/新造词双向）、`language-discipline`、`readme-limitations`、`doc-maps` | 中 |
| ⑨ 行为等价 | `workspace.expected/` 只读、快照回放 | **变异基线 61/61 killed**、`snapshots/surface`、`test:page`、recorded-turn replay | **强于 DSH**（他们缺的就是这条） |
| ⑩ 协议一致性 | `failed` 或 `skipped` 都算 1 | `checks/test/run.ts` 的“skipped case 即洞”、`executedTests === 0` 红、`executed-guard` 单测 | 强 |

## 四、四个真缺口（都属“账本可自签”）

严重度按“被 Agent 顺手绕过的概率 × 绕过后损失”排。每条都给了最小修法与验收判据，合计 < 100 行 + 4 个 fixture。

### 缺口 1（高）受保护账本的“放松检查”没有接线

- **症状**：`checks/gates/index.ts` 第 130 行注册的是 `checkBaselineGuard(root)`，不传 `baseRef`；全仓 grep
  `BSIM_BASELINE_BASE` 只有实现处一处，**没有任何 CI、hook、脚本设置它**。于是
  `baselineRelaxationProblems`（能精确指出“`maxUncovered` 4 → 44 是受保护账本放松”）在 `pnpm verify` 与 CI 里**从不执行**，
  只执行了“账本形状是否合法”。
- **实测**：把 `coverage-baseline.json` 里 `args.ts` 的 `maxUncovered` 从 4 改成 44，门禁入口照样 `baseline-guard: PASS`；
  同一个输入喂给 `baselineRelaxationProblems` 会返回 1 条 error。实验记录见
  [基线材料的“可复现的绕过实验 ①”](2026-12-09-gate-asset-baseline.md#可复现的绕过实验)。
- **为什么这是最危险的一条**：七个受保护账本（覆盖率、census、变异、复杂度、mjs 豁免、unknown-casts、domain-graph）
  全部由**被测方自己写**。Agent 修不动代码时，改一个数字比修根因便宜 100 倍——正是 FAQ 的“分母趋零”。
- **最小修法**：gate 入口默认取 `HEAD`（CI 取 `GITHUB_BASE_REF`/主分叉点）；无 git 上下文时降级为 **warning 而不是静默跳过**
  （CI 的 `--strict-warnings` 会把 warning 变红，等于免费补齐）；`BSIM_ALLOW_BASELINE_RELAX` 保留，但理由必须同时写进
  提交信息或卡片，否则理由字段就是下一张免检条。
- **验收**：新增单测 fake 一份被放宽的 baseline，断言 `checkBaselineGuard` 返回 `ok === false` 且错误里带文件名与新值。

### 缺口 2（中）Lint 规则集没有指纹

- **症状**：`.oxlintrc.json` 有 101 条显式规则（92 条 error、9 条 off，6 个 override）。任何一条 `error → off`
  都不会让 `lint` 门变红——它只会让代码“更合规”。DSH 用 SHA-256 把三套 profile 的规则集钉死，正是为这一刻。
- **判据**：一条规则集的约束力，取决于**改它的成本**是否高于修代码的成本。现在是 1 秒 vs 12 轮工具调用。
- **最小修法**：在 `checks/` 的测试面新增一条规则集指纹测试（拟名 `lint-rule-fingerprint`）——把每个 override 的规则按键名排序、等级归一成
  `0/1/2`、过滤 `off` 后序列化算 SHA-256，与常量比对；再加一条断言每个 override 的规则条目数（69/6/6/2/8/10）。
- **验收**：把 `no-unsafe-assignment` 从 `error` 改 `warn`，`pnpm test` 红。

### 缺口 3（中）抑制族只禁了一半

- **症状**：`static-shapes.ts` 的 `FORBIDDEN_SUPPRESSION` 覆盖 `@ts-ignore|@ts-expect-error|@ts-nocheck` 与
  `eslint-disable` 三形态，但**没有覆盖 `oxlint-disable`、`/* v8 ignore */`、`jscpd:ignore-start`**。
  现在全仓实测 0 处是“没人用”，不是“用不了”。
- **为什么 `reportUnusedDisableDirectives: warn` 不够**：它只拦“没用的豁免”。Agent 贴的那条恰好是**用得上**的——
  正是 FAQ 的近道①。全仓 0 处的现状随时可以被一行注释打破，且打破后门禁全绿。
- **最小修法**：正则补三项 + 一个 fixture（每族各写一行，断言 `ok === false`）。5 行代码，1 条测试。
- **验收**：在任一产品文件里加 `// oxlint-disable-next-line sonarjs/no-identical-functions`，`pnpm verify` 红。

### 缺口 4（低，结构性）新门禁没有机械准入

- **症状**：CHARTER §3 要求“每门一条负测试”，但 `GATE_LIST` 增删只受 `doc-maps`（`checks/README.md` 必须点名）约束；
  `suite-census` 只防“删测试”“改用例数”，**不防“加门禁不带红测”**。今天 31 门每条都有负测试，靠的是人守。
- **判据**：FAQ 准入六问里第 1、4、6 问（防什么坏行为 / 裁判是否独立 / Agent 会怎么绕）目前无处落笔。
- **最小修法（降维）**：仿 `spec-trace` 的做法，给 `GATE_LIST` 每个 entry 加第三字段 `redProof`（`path :: title`），
  由一条测试校验标题真实存在。这比写一份准入检查表便宜，也比靠人守可靠。
- **验收**：注册一个没有 `redProof` 的门禁，`pnpm verify` 红。

## 五、效率账：哪里对，哪里不对

实测见基线材料。判断如下。

| 层 | 单趟成本 | 判断 |
|---|---|---|
| pre-commit（`verify:fast` + staged lint） | ≈ 18s（跳过 pack 两门） | **对**。落在“秒级”档，不逼人开 `--no-verify` |
| `pnpm verify`（31 门） | 29.5s；`pack-install` 11.7s + `openspec` 5.7s + `static-shapes` 4.6s 占 74% | **对**。最贵那门是 L2 真安装证据（临时 `DSH_HOME` + 真 tarball），压它等于自毁证据 |
| `pnpm test`（4 车道） | spec 140s / checks 142s / e2e **745s** / entry ~0 | **失衡**。e2e 用 20% 的用例吃掉 72% 的时长 |
| `pnpm test:mutants`（61 变异） | 396s（6.5s/个） | **单点合格，排程浪费** |
| CI（每个 push） | ≈ vendor build（缓存）+ 30s verify + ~15min coverage + 6.6min mutants ≈ 25min，macOS runner | **偏重**，且无 diff 感知 |

一处该补账。原拟的两处"动刀"在落卡时被本仓自己的禁区挡了回去——这正是 `openspec/rejected/` 存在的意义：

1. ~~变异按 digest 短路~~ —— **R-053 已禁**。它拒绝"跨 commit 复用陈旧的本地报告"，Instead 明写
   "`test:mutants` on push/CI"。按 digest 跳过就是同一件事换了名字，**撤回该建议**。
   陈基线只发 warning 的问题不改跑法，改为在报告里显式标"基线陈于 N 个 commit"（呈现，不跳过）。
2. ~~e2e 按 diff 分道~~ —— 同上，R-053 的 Instead 把"push/CI 全量"钉成不变量，**撤回**。
   745s 只能靠测量与呈现来管：先有账，再谈排程。
3. **补一条成本账**（保留）。`verify` 逐门记了 `durationMs`，但没有任何东西消费它；报告里的 `startedAt`
   写的是报告生成时刻，wall-clock 根本测不出来。最低成本版本：报告落真实起止时间 + 一条"门禁层耗时 < 45s"
   的软预算（超了发 warning，CI `--strict-warnings` 自然会管）。没有成本账的门禁体系，最终一定会因为太慢
   被人整体绕过——这是 FAQ 的第四条度量族，也是我们现在唯一完全没有的一族。

> 结论修正：效率的答案不是"改排程"，而是"先记账"。R-053 已经把 tier 顺序（commit 快、push/CI 全量）
> 定成不变量，任何"少跑一点"的优化都在禁区里；唯一还能动的，是让成本**可见**。

## 六、不该抄的四样

| 结构 | 为什么不抄 |
|---|---|
| **DAG 调度器**（`needs` / `after` / 跳过传染 / 防信号假死） | 它存在的理由是“19 个 Mode × 并行 × 失败即中止”。我们 31 门串行 30s，串行天然没有“跳过传染”，也没有 `SIGTERM` 假绿——用三层状态机去防一个我们结构上不会出的 bug，是纯负债 |
| **逐文件 100% 覆盖** | 我们已经有更强的形状：`maxUncovered` **债账**。100% 会稳定诱发 `expect(x).toBeDefined()` 水测试（FAQ 自己承认机械层拦不住）；逐文件债账只要求“不新增不覆盖的行”，没有刷指标的收益 |
| **18 对生成器 + `--check` 孪生** | 那是“手写清单必过期”的解法，前提是有大量人工维护的清单。我们的对应面（`surface:record` → `surface-source` 门）已经是派生+比对，够用；再多会长出第二套真相 |
| **双语配对、多包发布面、`product-use` 类可达性检查** | 大仓包袱。我们是单包 + 单发行物，这类检查没有可检查的对象，只会空跑 |

## 七、与 FAQ 的两处分歧

1. **“完全禁止抑制必定失败”——在我们的规模上不成立，而且禁得对。**
   我们行内抑制 0 处，不是因为纪律好，是因为**把豁免搬进了数据**：`maxUncovered`、`complexity-budget.json`、
   `mjs-legacy-baseline.json`、`suite-census.json`、`baseline.json`。同一件事从“某行注释”变成“某文件某字段”，
   就从“判不了真假”变成了“可机械比较、可棘轮、可进 diff 审阅”。所以 DSH 的 diff 级抑制审计对我们**不是补课**，
   而是他们已经落后一步的补救；我们真正要补的是**给账本装签名**（缺口 1），不是再写一个审计器。
2. **“入口焊死、出口敞开”读起来像失职，其实是同源自证的必然分布。**
   入口（规则集、配置、清单）天生是结构性的，能被机械判死；出口（豁免、断言强度、报错文案是否教坏人）天生是语义性的，
   Rice 定理上就判不了。所以对他们的正确模仿不是“把出口也焊死”，是**换异源裁判**——而这一条我们已经有（变异基线）。
   FAQ 把 DSH 的 1,732 处标记当作耸动数字，但这些标记的真实毒性取决于“加它的成本 vs 修它的成本”；
   DSH 的问题不是数量，是**没有账**。我们反过来：账有了，签名没了。

## 八、落成的卡

四条候选已按 `pnpm backlog:new` 显性化为真实卡，并全部到达 ready 判定：

| # | 卡 | 状态 | 判据 |
|---|---|---|---|
| 1 | [BUG-709](../../bugs/BUG-709-baseline-guard-never-compares-against-base.md) 受保护账本的基线接线 | `修就绪` P1 | 放宽 `maxUncovered` 后 `pnpm verify` 必须红 |
| 2 | [lint-rule-set-fingerprint](../../issues/2026-12-09-lint-rule-set-fingerprint.md) Lint 规则集指纹 | `待落地` | 任一规则 `error→warn` 后 `pnpm test` 必须红 |
| 3 | [suppression-family-floor](../../issues/2026-12-09-suppression-family-floor.md) 抑制族补齐 | `待落地` | 三族各一行探针，`pnpm verify` 必红 |
| 4 | [gate-admission-red-proof](../../issues/2026-12-09-gate-admission-red-proof.md) 门禁准入红证 | `待落地` | 注册无红证的门禁，`pnpm test` 必红 |

四张卡共用 `Why`（一个契约家族：门禁依赖的账本与判据不得由被裁决方单独放宽），因此 `Change map` 统一为
**1 个 change**（`gate-ledger-self-proof`，`skip_specs: true`，seam `gate`）：BUG-709 是 primary，
三张 issue 以 `carried_by` 挂在同一 change 下。BUG-709 排第一，因为它是另外三条的地基——如果账本可以被改，
第 2、3、4 条自己也会变成新的可改账本。

> 第 4 条与 R-018（手写影子门禁允许清单）/ R-057（硬编码门禁数组）擦边，所以它的方案被限死为"只存证明指针 +
> 从 `GATE_LIST` 自动枚举 + 双向校验"，与 `censusErrors` 同构；这一条已写进卡片的 `## 方案与取舍`。
