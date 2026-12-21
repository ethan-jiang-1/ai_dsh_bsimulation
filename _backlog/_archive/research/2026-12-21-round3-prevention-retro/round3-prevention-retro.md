---
topic: round3-prevention-retro
intent: Round 3 收口后，基于三轮 126 个 bug 与仓库真实结构数据，定性「第一下子就防住 bug」的 4 层架构预防方案，并记录被降级/否决的事后测试加码路线。
---

# Round 3 复盘：从「事后测试加码」前移到「架构级预防」

> 依据：Round 1 47 张（BUG-810..856）、Round 2 33 张（BUG-859..891）、Round 3 46 张（BUG-892..937）
> 的归档卡、各轮 retro、`docs/engineering/testing.md`、仓库真实代码规模与门禁实现。

## 一、硬事实与病因重分类

- **规模比例**：产品代码 `packages/bizsim-pack/{src,scripts}` 54,672 行；防御/验证基础设施 `tests/`（112,222）+ `checks/`（18,646）+ `probes/`（15,285）+ `tools/`（11,878）= **158,031 行**（产品代码的近 3 倍）。
- **核心反证**：Round 1 复盘的绝大多数事后测试建议已经落地，但 Round 3 依然扫出 **46 张卡（11 P0 / 22 P1 / 13 P2）**。问题不在「测试不够多」，而在把投入压在了**写完代码后的枚举测试层**，没有前移到**架构边界与构造原语层**。
- **按真实根因拆解 Round 3 的 46 张卡**：
  1. **无限 P0 的架构黑洞（17 张，占 11 个 P0 中的 10 个）**：
     - 静态猜任意 Bash 写目标（`BUG-910..916`，7 P0）：`shell.ts`（1,834 行）+ `egress.ts`（1,698 行）+ `role-guard.ts`（618 行）= **4,150 行**，属不可判定问题（莱斯定理），补一个特例就开新绕过面。
     - 零依赖手写解析器缺少统一预算原语（`BUG-928..937`，3 P0 + 7 P1/P2）：`session-log.ts` 多处各自写 zstd 循环（`BUG-931` 漏调），`ingest-pdf.ts` 循环缺少统一步数/输出预算。
  2. **构造期允许「写错」（~18 张）**：
     - 手抄第二份事实或清单：`BUG-894`（手列 `projectionFingerprint` 字段）、`BUG-897/898`（三处重复 stale-owner 判定）、`BUG-899`（`retry-breaker` 自建只读清单；核查源码后确认 observer 与 guard 两侧均已豁免只读调用，Track 2 将其单主人穷尽收口至 `BIZSIM_HOST_TOOL_READONLY`）、`BUG-903`（`doctor`/`list` 校验分叉）、`BUG-922`（`renderDecisionPack` 没复用权威 `checkBrief`）。
     - 调用方手工记住的义务：`BUG-902`（各子命令各写 `BSIM_CASES` 检查）、`BUG-905`/`907`/`890`（调用方漏调锁或 `assertAgentPack`）。
     - Fail-open 哨兵值与非穷尽分支：`BUG-908`（`max_seq: null` 同时表示无水位和日志不可读，fail-open）、`BUG-895`（`superseded` 掉进兜底分支成 `running`）。
  3. **假 Mock、工具链盲区与流程内耗（~11 张）**：
     - `BUG-893`：whole-client 测试向假 `ctx` 注入了真实 DSH 不存在的 `inputActions` 服务，而 `dsh-client-contracts.spec.ts` 只检参数个数、不检 `ctx.get('<svc>')` 服务是否存在。
     - `BUG-923..927`：`verify:closeout` 未包含 `test:checks`，导致工具链盲区直接逃逸。

## 二、Owner 拍板的 4 层预防架构（落地路线）

### 第 1 层：封死两个无限 P0 黑洞（Track 1：`shell-fence-fail-closed-and-parser-budget`）
1. **动态 Bash 元语法 fail-closed 边界 + `R-060`**：在 `shell.ts` 增加 `hasOpaqueShellMetasyntax(command)`（仅扫 `shellCodeOnly`），在受管 case 内对 `<(`/`>(`、`${!`、`exec` FD 重定向、`declare -n`/`typeset -n`/`local -n`/`alias`/`shopt`/`enable`/函数定义及动态命令头直接 fail-closed 拒绝，停止无限模拟任意 Bash 语法。
2. **统一 `ParseBudget` 原语 + 单一有界 zstd 帧迭代器**：新建 `packages/bizsim-pack/src/lib/parse-budget.ts`，把 `session-log.ts` 的 4 条 zstd 循环收口到 `forEachBoundedZstdFrame`，在 `ingest-pdf.ts` 用统一步数/输出预算替换分散计数器。

### 第 2 层：删除第二实现、调用方义务与 fail-open 哨兵（Track 2：`single-owner-structural-prevention`）
1. `cli-main.ts` 唯一分发入口拦截 `BSIM_CASES`（仅豁免结构化诊断命令 `doctor`）。
2. `trace.ts` 导出唯一 `canRelinkStaleOwner`，供 `attachSession`、`validateEnterTarget`、`ownerAllowsLink` 复用。
3. `projectionFingerprint` 改为全量规范化 `canonicalJson(data)` 哈希/序列化，杜绝漏字段。
4. `typed-tools.ts` 导出穷尽类型 `BIZSIM_HOST_TOOL_READONLY` 与 `isReadOnlyBizSimHostTool`，`retry-breaker.ts` 通过单一 `isBreakerExemptToolCall` 在 observer 与 guard 两侧共用（核查现状两者已均豁免只读调用，本项为单主人穷尽收口）。
5. `mutateState` / `mutateStateWithAudit` 默认在锁内强制 `assertAgentPack`（仅 `allowPackMismatch: true` 显式放行），并提供 `withGuardedCaseLock`。
6. `PresentWatermark` 改判别联合类型 `{ kind: 'seq'; maxSeq: number } | { kind: 'since_rerun' }`，消除 `maxSeq: null` fail-open 哨兵。
7. `situation.ts` / `stage-spine.ts` 用穷尽 `switch` + `assertNever` 分类 `RUN_STATUSES`。

### 第 3 层：升级 3 个真有牙齿的验证底座（Track 3：`submit-time-verification-hardening`）
1. `dsh-client-contracts.spec.ts` 从真实 `vendor/dsh` 源码 AST 发现所有客户端服务，校验 `ctx.get('<service>')` 与 whole-client 测试中的 fake `.provide(...)`，根治 `BUG-893`。
2. `state-sequence-invariants.spec.ts` 引入 `fast-check`（复用 `vendor/dsh`，零新依赖）+ **故障动作**（不可读 `DSH_HOME`、坏失效标记、pack mismatch、拒绝命令）做确定性状态序列 PBT。
3. 把 Guard 6 格决策表做成可执行代码夹具 `tests/helpers/guard-contract.ts` 与 `tests/hitl/guard-contract.spec.ts`，而非 Markdown 正则检表。

### 第 4 层：低摩擦收口与治理卫生（并入 Track 3）
- `verify:closeout` 补入 `test:checks`（+ 同步 `docs/engineering/testing.md`、`dev-loop.md`、`tasks.md` 模板、`verify-entry.test.ts`）。
- `openspec/methods/bug-fix.md` 在 Step 5 固化 3 个构造期必答题（删副本 / 上收唯一入口 / 消 fail-open 哨兵），在 Step 6 明确耦合 cluster 允许共享 minimal-scope reverse patch（每卡仍各自独立打红 symptom case）。
- `probes/analyze/defect-families.json` 补齐 3 个 `round3-*` 家族元数据；清理 `_backlog/_archive` 容量 warning（`pnpm backlog:gc --pool all --apply`）。

## 三、明确降级或否决的原候选建议

| 原建议 | 裁决 | 原因 |
|---|---|---|
| `test:mutants --changed-since` 放 pre-push + 新 guard 必带手工 mutant | **降级/否决** | Mutation 只能反转已写出的 `if`，抓不住**漏写的分支**（如 `superseded`、brace、漏锁、漏字段）；`checks/mutants/run.ts` 已达 1,283 行手工字符串替换且全量耗时 312s，要求作者给自己的 `if` 顺手配 `if (!x)` 既同源盲区又脆。仅保留少量架构接线型 mutant，全量继续由 CI 跑。 |
| 把 Owner-pair 登记表做成新 gate（固化 5 对双实现） | **否决** | 违背 `docs/engineering/testing.md`「删掉了哪份事实副本」和 `simple-reliable-control.md`。4/5 的问题本该**合并删除第二实现**，而非给两份实现发合法牌照。 |
| 用 `openspec:check` 正则检 Guard Decision Table 六格文本 | **否决** | 易沦为 Markdown 填表合规（且与 `R-050` 反对 prose-regex 一致）；改用代码级 guard contract helper 直接对守卫跑对抗矩阵。 |
| 在 `pre-push.ts` 堆砌手工「文件 → 单测」窄跑映射 | **不采纳** | `test:spec` 全量仅 ~15s，手工路由表易腐化漏选；保留现有按层路由即可。 |

## 四、边界

- 本研究结论已由 repo owner 拍板，通过 Track 1–3（各 1 张 issue + 1 个 OpenSpec change）依次落地并独立审查归档。
- 严格遵循 `vendor/dsh` 只读铁律，不新增仓库顶层目录，不静默放宽任何受保护基线。
