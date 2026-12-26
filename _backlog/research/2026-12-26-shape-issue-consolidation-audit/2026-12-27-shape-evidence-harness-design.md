---
topic: shape-issue-consolidation-audit
intent: shape-evidence-harness spine 的完整 change 设计：4 个 repo-side change 的边界、决定、验收与顺序
---

# Shape evidence harness — 设计（4 个 change，全部 skip_specs）

> 对应 issue：[2026-12-27-shape-evidence-harness](../../_archive/issues/2026-12-27-shape-evidence-harness.md)。合并旧 `w2` + `w4`。
> **状态：设计完成，未开 change、未写代码。** 无 product contract，无 protected；是 repo-side `skip_specs` 工作。

## Change map

| 顺序 | change | class | 做什么 |
|---|---|---|---|
| 1 | `closeout-review-binding` | contract（skip_specs） | `codeDigest`/`patch-id` 绑定、`Attention`/`Dropped`、page-evidence 内容哈希、`research:archive` |
| 2 | `eval-organic-and-explain` | contract（skip_specs） | organic 自然轨、`explain-the-number`、`--pack-dir`/`--ablate`/`--pilot`、ITT、spread/limiter、live transcript 核真 |
| 3 | `eval-blind-ab-and-e2e` | contract（skip_specs） | 人类成对盲审 A/B 导出、E2E 进程组/端口/Chrome 卫生 |
| 4 | `repo-test-debt-and-mutants` | contract（skip_specs） | 测试减债、0-mutant 补盲、`document-only` 吞错棘轮 |

## 1 · `closeout-review-binding`

**范围**：`closeout` 归档把 `codeDigest` / `git patch-id` 绑成评审有效性；`review-packet` 增结构化 `Attention`/`Dropped`；`page-evidence.ts` 绑 UI 内容哈希；`closeoutLaneEvidenceErrors` 不再匹配 `tasks.md` 散文子串；`pnpm research:archive <slug>` 自动 `git mv` + 双索引。

**决策**：
- 评审时记录 codeDigest；归档时对比当前树，若评审后代码变了 → 判评审过期（重新 review），给出明确的 failure message。**不要**改 `review_note` 的自然语言格式（新增字段/结构只放 review-packet 的 block）。
- `Attention` / `Dropped` 是结构化（不是新文件）：`review-packet` 渲染 + `review_note` 可记（遵循 R-061：不手抄可派生字段）。
- `page-evidence` 的哈希要**只覆盖 UI 产物**，不让纯文档/归档提交击穿（否则又是一次「文档改动导致 page evidence 失效」）。
- `research:archive <slug>` 只做已有 research 归档的机械动作（`git mv` + README banner + 双索引 + relative link 更新）；它需要 `--dry-run` 与幂等；不替代研究判断。
- **兼容**：老 review_note 与 `--isolated` 模式依旧；若旧 change 没有 codeDigest 记录，不追溯要求。

**验收**：哈希绑定有「改代码→过期」故障注入（先红后绿）；`Attention`/`Dropped` 渲染有快照；`research:archive` 有 fixture；`node`/`pnpm` 命令可重复。

**风险**：接受旧 evidence record 无 hash 的情况（grandfather）；不能破坏 `verify:closeout` 的现有 receipt 读取。

## 2 · `eval-organic-and-explain`

**范围**：新建 `organic` 自然提问轨（旧 29 条切片不动，`evalSetSha` 独立）；不剧透负向控制；`--pack-dir`/`--variant`/`--ablate`/`--pilot`；单 trial `try/catch` 隔离（ITT vs per-protocol 双口径）；跨 trial spread 中位数/IQR/稳定性桶/`limiter` 归因；live transcript 技能读取核真。

**决策**：
- **并轨，不重写旧轨**：`--track organic` 新子集；旧 `evalSetSha` 不变。
- organic 的切片格式与 old stack 同形（保持工具链/统计共享）；只换「题面自然度」。
- 无密钥：`self-check` 只能跑确定性子集；live 基线（有密钥）单列，不阻塞。
- 统计口径：`ITT`（所有 trial 进分母）与 `per-protocol` 两个字段都要，不能只报最好看的一个；spread 用 median/IQR；`limiter` 只做归因、不投资格。
- live transcript 的「真读技能」：对 transcript 的 `read` events 做匹配；缺失就是 0（不计分不过）。
- 不改 `--compare` 的 (model/provider/evalSet/cache) 校验（Wave 0 已修）。

**验收**：`--self-check` 通过；organic 与旧轨的报告可分辨；trial 失败不中断其他 trial；二次运行对齐；`pnpm probe:eval -- --self-check` 全绿。

**风险**：有机题面会改变难度，不跟旧数值比较；`evalSetSha` 必须独立；有密钥基线需另行记录（不伪造）。

## 3 · `eval-blind-ab-and-e2e`

**范围**：人类成对盲审 A/B 导出包（隐藏 arm 身份、独立答案键、随机顺序）；E2E `probes/eval/run.ts`+`probes/e2e/` 的进程组清理（detached+组 kill）、watchdog 不再直接 `process.exit(1)`、端口原子分配、跨平台 Chrome 探测、空 `workspaceChip` 漏拦。

**决策**：
- **一期不做 LLM Judge**（R-054）；只做给人类盲审的导出包。
- 随机化用固定种子的可复现 shuffle；包里不带 arm/version 名；答案键单独存（不在候选可读路径）。
- 子进程：`detached:true` + `kill(-pid)`（POSIX）/Windows fallback documented；超时后 await 清理；watchdog 不能直接 `process.exit(1)`（要 clean exit）。
- 端口：socket listen 0 取得空闲端口；不要写死。
- E2E 仍在 `probes/e2e/`（R-046），不并入 `pnpm test`。

**验收**：盲审包的 arm 泄露扫描为 0；一条「真 arm 差异」的盲审能产生 lock 文件；子进程 leak 压力用例（重复 100 次）无孤儿；empty workspaceChip 的拒绝测试。

**风险**：跨平台进程组；避免在 CI 中依赖 Chrome。

## 4 · `repo-test-debt-and-mutants`

**范围**：18 套假 React/prompt 正则测试分批迁移；4 个 0-mutant 盲区（`presets/`+`cordis.patch.yml`、`probes/eval/{oracle,stats,fixtures}.ts`、`src/shared/**`、`src/client` 真测试）补 mutant；`checks/` mutant 过期提示；`document-only.ts` 吞错棘轮（存量 62 空 catch / 6 catch continue / 7 字符串哨兵；新增 `.catch(()=>...)` 与未收窄 `.json()` 零新增）。

**决策**：
- **按改动热度、增量迁移**：第一批只动最热 + 最接近 `dsh-whole-client` 的套件；每迁一个删旧套，不叠两套。
- `document-only` 只改既有 gate 的谓词 + 冻结计数（只降不升），不加第 33 道 gate。
- 新增 mutants 要进 `checks/mutants/baseline.json`；`pnpm test:mutants` 总耗时有预算，一次只加一批。
- 不一次清零 62 处旧 catch。

**验收**：每条新 mutant 有 KILLED；计数新旧一致；至少首批假 React 套件迁移并删除；`document-only.ts` 新违规变红（红绿都有）。
**风险**：迁移时可能失去覆盖；每批保留对等基线；不要一次大爆炸。

---

## 顺序与共同门槛

`closeout-review-binding` → `eval-organic-and-explain` → `eval-blind-ab-and-e2e` → `repo-test-debt-and-mutants`，一次一个 active change。
- 全部 `skip_specs: true`（repo-side，不改 product spec）；涉及 `checks/` 的 change 记 `class: contract`（review: agent|user；guarded path 要 reviewer subagent）。按 change 实际填。
- 先跑 Green baseline（`pnpm probe:eval -- --self-check`, `pnpm test:checks`）。
