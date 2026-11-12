---
status: 已结
opened: 2026-11-13
type: Task
review: agent
reviewed: 2026-11-12
reviewer: agent
review_note: three changes archived; each fixture proved red with its rule disabled; the real entry mounts in Chrome and the dom-smoke job runs it on PRs
---

# Issue: 波次的"没跑"可以通过归档：把已写的验收规则接到红灯上

> 立卡：2026-11-13 ｜ 类型：Task ｜ 来源：2026-11-13 的 git 复盘，不是新缺陷报告
>
> **结论/去向**：不新增产品规范。`AGENTS.md`、[evaluation](../../docs/evaluation.md)、
> [openspec/AGENTS.md](../../openspec/AGENTS.md) 已经写明"只报告实际跑过的检查"；
> 缺的是**没有任何检测器读这句话**。本卡把三条已写的规则接成机械可判的红灯，
> 拆 3 个 change。
>
> **授权边界**：本卡只定义"什么算可归档"，不改产品行为、不改 vendor、不改
> `docs/evaluation.md` 的五面定义（change 2 只补证据类别的判定方式）。

## 问题与期望结果

**症状。** 2026-11-12 落地的设置/posture/语言波次（`run-settings-surface`、
`run-posture-contract`、`run-start-at-h0`、`bilingual-*`）在落地后 1 天内开出
22 张 bug 卡（含 2 张对旧修复的回归）；该波次归档时，`tasks.md` 自己写着"这条验收没有跑"，验收项仍然
是 `[x]`，`openspec:archive` 通过。

用 git 复算的三行数据（复算命令列在"当前情况"）：

| 观测 | 数值 | 含义 |
|---|---|---|
| 现存 32 张 bug 卡的发现渠道 | 29 张来自 live 模型轮 / 探索脚本 / 读代码，3 张来自门禁变红 | 门禁几乎不在缺陷发现路径上 |
| 159 个归档 change 的"未执行的检查" | 68 个把 live/页面列为未执行，15 个把 coverage 列为未执行 | 已知未证仍归档，且是多数 |
| 同一波次的覆盖率与缺陷 | `97.13%` 行 / `85.63%` 分支，22 个分支/性质类缺陷 | 覆盖率与这类缺陷不相关 |

**期望结果（三条都可证伪）。**

1. 一个 change 的验收项未执行时，`pnpm openspec:check` **红**，错误行点名该验收
   编号（如 `2.4`）；同一份 Delivery Record 改成"已跑"后转绿。
2. `ui` / `skill` / `protocol` 接缝的 change，必须在 CI 里有一条**真入口**断言
   （真 DOM 或真 host 页面）；只有静态/夹具测试时，该 face 不得声称确定性证据。
3. 门禁不得"空输入即 PASS"：`missing` / `empty` / `present` 三态必须可区分，
   且每个门禁有一条负例测试，证明注入空集合会红。

**不追求的。** 不追求"零 bug"，也不把 bug 数量当质量指标——它是发现强度的函数。
本卡只修**发现机制**：让已经知道的、已经写下的事实，在流程上真的挡住下一步。

## 当前情况

### 自证：归档时已知未跑

[run-settings-surface/tasks.md:23-39](../../openspec/changes/archive/2026-11-12-run-settings-surface/tasks.md#L23-L39)：

```yaml
- [x] 2.4 Live page: ... Changing a value and the H0 use were not exercised in this run
外部行为: partial
未执行的检查: the start-flow live run...; the value-persist + H0-use step of 2.4
```

这三条（B3 入口文案、B4 语言跟随、A4 自定义映射）正是后来开出的 3 张 bug 卡。

### 为什么门禁没拦

- [openspec.mjs:363-379](../../checks/gates/openspec.mjs#L363-L379)：归档门只检查
  Delivery Record 六个字段"非空、非占位"；`未执行的检查: 一长串` 与 `none` 等价。
- 没有门禁把"未执行"与"本 change 的验收编号"关联起来，所以 `[x]` 可以自相矛盾。

### 分层门禁把 L0 的测试挤出了本地路径

- [evaluation.md:18](../../docs/evaluation.md#L18) 把 `pnpm test:coverage` 列为 L0
  最小检查。
- [pre-commit:13](../../dev/hooks/pre-commit#L13) 只跑 `verify:fast`（不跑测试，且跳过
  `pack-artifact`/`pack-install`）；[pre-push:8-9](../../dev/hooks/pre-push#L8-L9) 跑
  `verify` + `test`，**没有 coverage**。coverage 只在 CI 执行。
- 这就是 `posture.mjs` 落地时"新文件分支 63.41% < 85%"没人发现的原因
  （[coverage-posture-floor](../_archive/bugs/2026-11-12-coverage-posture-floor.md)），
  也是 15 个 change 记录 coverage 未跑的原因。

### 35% 的产品代码不在证据体系内

- 客户端 6228 行 / 产品 17650 行（约 35%），因以文本 `new Function` 加载而不插桩
  （[tests/README.md:84-86](../../tests/README.md#L84-L86)）。
- 它的契约测试用一个自造 hooks 运行时，注释自陈"not React and proves no rendering
  fidelity"（[client-hooks.mjs:9-12](../../tests/helpers/client-hooks.mjs#L9-L12)）。
- 该波次的客户端缺陷正是这类：入口标签静态化、timer 捕获旧 locale、bind 失败不重试、
  `response.ok` 未检查、effect 依赖写错导致不重试。

### 空转通过（vacuous pass）先例

[doctor-skill-root-missing](../_archive/bugs/2026-11-12-doctor-skill-root-missing.md)：
`if (!existsSync(skills)) continue` + `emptyRoles.length === 0 → PASS`，整个
`presets/` 缺失时 doctor 全绿；而且这张卡本身是[上一张卡](../_archive/bugs/2026-11-03-doctor-skill-root-unchecked.md)修复不完整的回归。
同类写法仍在 [static-shapes.mjs:20](../../checks/gates/static-shapes.mjs#L20)（无文件即 ok）。

### 仓里已有正确方法的先例

[mutation-audit](../_archive/research/2026-11-04-mutation-audit/mutation-audit.md)：
12 个 mutant，第一轮 6/12 存活，精确指出 `state`/`authorize` 的断言缺口。方法成立，
但只是一次研究，没有变成常规动作。

### 已写清楚、本卡不重写的规则

- `AGENTS.md`："Report only checks actually run. Never claim a run or a model behavior
  from a static check."
- [evaluation.md](../../docs/evaluation.md)：五面、四个不等式、evidence classes。
- [_backlog/AGENTS.md:31-38](../AGENTS.md#L31-L38)："Review is a guard"，机械检查从不跳过。
- [issues-to-openspec](../methods/issues-to-openspec.md#L110-L118)："The Delivery Record
  reports only checks actually run; name unrun checks explicitly."

→ 这些话都在。它们全部依赖"人自觉"，没有一条被检测器读取。

### 复算命令

```sh
# 63 张历史上出现过的 bug 卡；现存 30 归档 + 2 未结
git log --all --diff-filter=A --name-only --pretty=format: | grep -E '/bugs/.*\.md$' | sort -u | wc -l
# 归档 change 的"未执行的检查"分布
for f in openspec/changes/archive/*/tasks.md; do grep -l '未执行的检查' "$f"; done | wc -l
```

### 相邻观察（不在本卡范围，记录 owner）

- `pnpm backlog:new` 用 `toISOString()` 取日期（UTC）：本卡在 2026-11-13 04:25
  (+08) 建卡，脚手架给出 `2026-11-12`。owner：`checks/backlog/new.mjs`；
  本卡已手工改为本地日期。是否升 bug 由分诊决定，本卡不处理。

## 未决问题

没有阻塞项。两项实现取舍已在本卡内定，落地时若发现反例再改：

1. **change 2 的 PR 成本**：`dsh-page` 目前是 `workflow_dispatch`。改为 PR 必跑会
   增加一次 npm 安装 + Chrome 启动（CI 里已有 `dom-smoke` job，可复用）。默认选择：
   `dsh-page` 保持 dispatch，新增的**真 DOM 设置页探针**进 PR，因为后者不需要模型和
   签名 home。若 PR 时长超预算，退化为"改到 `src/client/**` 才触发"的路径过滤。
2. **change 3 的落地形式**：用一条 lint（扫描 `checks/gates/*.mjs` 的
   `length === 0 → ok` 写法）还是只加约定 + 负例夹具。默认选择：先做约定 +
   对现存两处的负例测试，**不**做 AST lint——AST 解析成本大于收益，且约定能被
   review 覆盖。

## 下一步

```sh
# 1. 先落地机械门（最便宜、挡住多数）
pnpm openspec:new closeout-evidence-gate --issue 2026-11-13-unrun-proof-closeout
# 2. 再落地门禁空转约定（change 1 的负例夹具可复用）
pnpm openspec:new gate-vacuity --issue 2026-11-13-unrun-proof-closeout
# 3. 最后扩真入口证据与 CI（周期最长）
pnpm openspec:new real-entry-evidence --issue 2026-11-13-unrun-proof-closeout
```

每个 change 的 `## Decomposition` 复述本卡的 Change map（`this_change: n/3`）。

## 方案与取舍

**S1（采用）· 3 个 change，按"谁能 red"拆。**

- `closeout-evidence-gate`：归档准入。改 `checks/gates/openspec.mjs` +
  `checks/openspec/archive-change.mjs` + 模板 + 负例夹具。不碰产品代码。
- `gate-vacuity`：检查器自身的空输入。改 `checks/gates/*.mjs` 的约定 + 两处现存
  空转的负例；`skip_specs`。
- `real-entry-evidence`：接缝证据。扩 `probes/e2e/dom-replay.mjs` 到设置页 +
  `.github/workflows/release-canary.yml` + `docs/evaluation.md` 的证据类别判定。

**S0 · 只补文档、写一条提醒。** 否决：要提醒的那份文档就是被所有人读过、并且写了
"未执行"仍然归档的那份。重复一遍不会有新行为。

**S2 · 合成 1 个"流程大修" change。** 否决：三类 owner 不同（归档门 / 门禁作者约定 /
CI 证据），一个 proposal 无法审，且任一失败会拖住另外两条。撞 D49 的 2 capability 上限。

**S3 · 2 个 change（把空转并入归档门）。** 次选，否决理由：空转是**检查器自己**的
正确性，入库记录是**被检查对象**的诚实性；混在一起会让"门禁绿了"再次变成两件事的
合取，正好复制本卡要修的毛病。

**S4 · 引入全量变异测试框架（Stryker 等）。** 否决：mutation-audit 已给出结论——
全量变异拖慢 pre-commit、引入新依赖；窄审计（改 gate 谓词时挑 3–5 个 mutant）
性价比更高。本卡只把"改谓词必带负例"写成任务要求。

**关键取舍：**

- **不新增规范，只接检测器。** 新增第四条规则等于承认前三条没用；正确做法是让
  前三条有牙齿。
- **宁可 3 个小 change，不要 1 个流程大修。** 小 change 可以分别回滚；大修一旦
  争议就整块停摆。
- **先机械、后人工。** change 1/3 是纯机械判据，不依赖判断力；change 2 需要判断
  "什么算真入口"，所以放最后，且只要求"一条"。

## 验收标准

1. **负例可复现（红→绿）。** 构造一个 Delivery Record 写
   `未执行的检查: 2.4 live page` 的 change fixture，`pnpm openspec:check` 必须
   FAIL 并点名 `2.4`；去掉该行后转绿。修复前该 fixture 必须 PASS（否则负例无效）。
2. **自相矛盾的 `[x]` 被拒。** 任务文本含 `not exercised` / `未跑` 却标 `[x]`，
   归档门必须 FAIL。
3. **空转被拒。** `static-shapes` 在文件集为空时不再返回 ok；`doctor` 的
   missing/empty/present 三态各有断言；两处都有负例测试。
4. **真入口断言的破坏性验证。** 把设置入口标签改回常量函数，PR 上的新探针必须红；
   改回数据流后转绿（change 2）。
5. **三个 change 各自的机械门全绿。** `pnpm verify:fast` + `pnpm test` +
   `pnpm openspec:check`；change 1/3 另外跑 `pnpm test:coverage`。
6. **收口回填。** 本卡关闭时写清"未跑 / 假绿 / 接缝"三类各自的下一个检测器，
   不留悬空；不把"没有 bug 了"写成结论。

## Change map

- change_count: 3
- changes: `closeout-evidence-gate`, `gate-vacuity`, `real-entry-evidence`
- why_this_many: 三条各自独立可 red 的行为——谁能归档、检查器自己能不能空转、
  ui/skill 接缝有没有真入口证据。owner 与失败模式都不同；合并后任一条失败会拖住
  另外两条，且一个 proposal 无法审。
- not_split_because: 不再拆。每条都能在一次审查内读完；change 1 的负例夹具被
  change 3 直接复用，再拆会让夹具二选一；change 2 只要求"一条"真入口断言，再拆
  等于没有要求。
- landing_order: `closeout-evidence-gate` → `gate-vacuity` → `real-entry-evidence`

## 落地关联

- change: `closeout-evidence-gate` (archived 2026-11-13)
- change: `gate-vacuity` (archived 2026-11-13)
- change: `real-entry-evidence` (archived 2026-11-13)
