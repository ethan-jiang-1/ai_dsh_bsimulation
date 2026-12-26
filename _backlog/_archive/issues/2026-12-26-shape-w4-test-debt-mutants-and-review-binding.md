---
status: 已结
opened: 2026-12-26
type: Task
review: skipped
reviewed: 2026-12-26
review_note: 2026-12-27 合并关闭：整张内容进 2026-12-27-shape-evidence-harness，未实施、无独立 change。 AC1: merged — see _backlog/issues/2026-12-27-shape-evidence-harness.md; AC2: merged — see _backlog/issues/2026-12-27-shape-evidence-harness.md; AC3: merged — see _backlog/issues/2026-12-27-shape-evidence-harness.md;
---

# Issue: Wave 4: 客户端测试减债、0-mutant 补盲、吞错棘轮与 closeout 评审哈希绑定
> 2026-12-27 合并进 [`2026-12-27-shape-evidence-harness`](../../issues/2026-12-27-shape-evidence-harness.md)；本卡保留原文，仅作重定向。


## 问题与期望结果

源自已归档调研 [shape-data-and-evals-borrowing.md](../research/2026-12-26-shape-data-and-evals-borrowing/shape-data-and-evals-borrowing.md)（Track D + Track E，Owner Q5/Q6 拍板）：

1. 客户端与提示词测试债务：`dsh-whole-client-cases.vitest.ts` / `dsh-whole-client-decision.vitest.ts` 渗入 `makePluginCtx` 桩；18 套（~19.6k 行）monkey-patch React 19 的假 hook 套件；5 套正则匹配提示词散文的测试。
2. 80 变异体存在 4 个 0-mutant 盲区：`presets/` + `cordis.patch.yml`、`probes/eval/{oracle,stats,fixtures}.ts`、`src/shared/**`，以及 `src/client` 变异体未跑在真 `dsh-whole-client-*.vitest.ts` / `dom-replay.ts` 上；同时 `checks/` 变异体目标缺 baseline 过期提示。
3. `document-only.ts` 静默吞错盲区：存量 62 处空 `catch {}`、6 处 `catch { continue }`、7 处字符串哨兵返值，以及新增 `.catch(() => ...)` / 未收窄 `response.json()`。
4. 研发工作流与评审绑定：`closeout` 归档未将 `codeDigest`/`git patch-id` 绑定为评审有效性校验，`review-packet` 缺少结构化 `Attention`/`Dropped`，`page-evidence.ts` 未绑定 UI 内容哈希，`closeoutLaneEvidenceErrors` 仍匹配 `tasks.md` 散文子串；研究归档仍缺 `pnpm research:archive <slug>` 脚本。

## 当前情况

- Wave 0.2 已修复 `prove-red.ts` 在 `dom-replay` 反向补丁触及 `src/client` 时重建 `lib/client.js`（`BUG-1207`）；`mutants/run.ts` 仍需对称补齐客户端重建能力。
- 尚未进入 `待落地`：需按改动热度排好测试迁移批次与 `document-only.ts` 基线精确盘点脚本。

## 未决问题

- 18 套假 React 套件的分批退役顺序与迁入 `dsh-whole-client` / `dom-replay` 的覆盖率对等基线。
- `closeout` `codeDigest`/`git patch-id` 绑定如何与既有 `review_note` 格式和 `--isolated` 模式兼容。
- 4 个 0-mutant 盲区新增变异体后的 `pnpm test:mutants` 总耗时预算。

## 下一步

1. 先落地低风险高 ROI 切片：`closeout` 内容哈希绑定 + `Attention`/`Dropped` + `document-only.ts` 冻结棘轮 + `research:archive` 脚本。
2. 按模块热度分波推进测试减债与 0-mutant 补盲，禁止一次性大爆炸重构。

## 方案与取舍

- **Owner Q5 决议**：对存量 **62 空 `catch {}` / 6 `catch { continue }` / 7 字符串哨兵**做只降不升冻结基线，对新增 `.catch(() => ...)` 与 `response.json()` 零新增债（扩展既有 `document-only.ts`，不增第 33 道门禁）。
- **Owner Q6 决议**：同意将 `codeDigest` / `git patch-id` 绑定进 `closeout` 归档校验，并在 `review-packet`/`review_note` 增加结构化 `Attention`/`Dropped`；非 guarded seam 保持轻量复核档位以守 [R-061](../../openspec/rejected/repo.md#r-061)。
- 遵循 [R-047](../../openspec/rejected/repo.md#r-047)（不另建 `decisions.tsv`）与 [R-057](../../openspec/rejected/repo.md#r-057)（探索原型复用 `_backlog/research/<thread>/candidates/` 或 `runtime/tmp/`）。

## OpenSpec 落点

- capability: `none: repo-side tests, mutants, gates, and closeout tooling`（待定界）
- 入口: `checks/gates/document-only.ts`, `checks/mutants/run.ts`, `tools/openspec/closeout.ts`, `checks/release/page-evidence.ts`, `pnpm research:archive`
- 看到: 吞错计数只降不升；4 个盲区均有 `KILLED` 变异体；评审后再改代码自动判 `review-packet` 失效并输出 `Attention`/`Dropped`；纯文档提交不击穿页面证据
- 反例: 新增空 `catch {}`/`.catch(() => ...)` 绕过棘轮，或评审后改代码仍可直接通过 `closeout`
- 证据面: `tests/checks/gates/`, `tests/checks/quality/`, `tests/checks/dev/`, `tests/contracts/dsh-whole-client-*.vitest.ts`
- 明确不做: 不一次性大改 19.6k 行测试或清零 62 处存量 `catch {}`，不新增第 33 道门禁

## Change map

- change_count: 0
- changes: none
- why_this_many: direct: 已被 2026-12-27-shape-evidence-harness 整张吸收（合并），不单独落 change
- not_split_because: none: 内容已整张被 2026-12-27-shape-evidence-harness 吸收，本卡只作旧重定向
- landing_order: none: 不单独落地——见 2026-12-27-shape-evidence-harness

## 验收标准

- AC1（草案）: `document-only.ts` 冻结存量 `62/6/7` 计数并拦截新增 `.catch(() => ...)` 与未收窄 `response.json()`。
- AC2（草案）: `closeout` 校验绑定 `codeDigest`/`git patch-id`，`review-packet` 输出结构化 `Attention`/`Dropped`，`pnpm research:archive` 可自动完成 `git mv` 与双索引更新。
- AC3（草案）: 4 个 0-mutant 盲区补齐首批 `KILLED` 变异体，`makePluginCtx` 从 whole-client 套件移除，假 React 套件至少完成首批热点迁移。

## 落地关联

- change: none (direct: 已被 2026-12-27-shape-evidence-harness 整张吸收（合并），不单独落 change)
