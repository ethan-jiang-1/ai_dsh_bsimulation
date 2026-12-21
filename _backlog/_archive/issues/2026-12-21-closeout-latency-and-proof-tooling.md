---
status: 已结
opened: 2026-12-21
type: Task
review: agent
reviewed: 2026-12-22
reviewer: subagent:closeout-proof-reviewer
review_note: review PASS (subagent:closeout-proof-reviewer; 2 blockers fixed); AC1: tests/checks/backlog/prove-red.test.ts + pnpm backlog:prove-red --batch (6 archived cards in 23.4s, one shared worktree and one Vitest instance); AC2: tests/checks/backlog/prove-red.test.ts :: --leading dash title bites (reverting to -t argv reds it); AC3: tests/checks/backlog/prove-red.test.ts :: redGreenEvidence keeps a trailing blank context line (trim mutation reds it); AC4: openspec/methods/bug-fix.md Closeout contract (file-level precedent, reviewer timebox, targeted then one closeout); AC5: pnpm verify:closeout PASS (32 gates; spec 1655; e2e 644; checks 884), no product diff, reviewer PASS
---

# Issue: Closeout 成本与证明工具：批量 prove-red、修 -t/trim 两个坑、把收口契约写进 bug-fix.md

## 问题与期望结果

Round 3 从 46 张卡落地到 3 个 change 归档用了 **5h31m**（7.2 min/bug；Round 2 是 2h22m / 33 bug = 4.3 min/bug，慢 68%）。
时间账与根因见 `_backlog/research/2026-12-21-round3-closeout-speed-retro/round3-closeout-speed-retro.md`：

- **实现/整合 2h16m**：6 个 implementer 各自跑 `test:spec`/`test:e2e`/`verify:fast`/typecheck/build，重复且互相争用。
- **评审 2h12m**：reviewer 无 timebox；「reverse patch 必须逐 hunk 最小」这个口径开工前没定（Round 2 先例是 file-level），
  46 张卡重生成 + 等 3 个 reviewer 复核。
- **元数据/证据返工 ~30m**：cluster 中途合并、影响面/归属文件/数字反复改、46 卡 prove-red 跑了 2–3 轮。

其中**工具本身的成本与缺陷**（本 issue 的对象）：

1. `tools/backlog/prove-red.ts` 逐卡执行：每张卡 `git worktree add` + 2 次 vitest；46 张卡 = 92 次 vitest + 46 次 worktree，
   本轮跑了 2–3 轮；**没有批量入口**（也没有 `--cards-from`）。
2. `prove-red` 的 vitest 参数是 `['-t', pattern, file]`；**永久回归标题以 `--` 开头时** vitest 把它当选项，
   红检查报「the failure does not name the permanent regression」——BUG-924/925 被迫把标题加前缀重命名（`23053e39`）。
3. `tools/backlog/card.ts:631` `redGreenEvidence` 对捕获的 patch 做 `.trim()`：**reverse patch 的最后一行若是
   空白 context 行（unified diff 很常见）会被吃掉**，`git apply` 报 corrupt patch；我们只能用 `git diff -U1` 绕过
   （`1cda8f0b`）。`reverse-patch` 默认 `-U3` 仍会踩。
4. `verify:closeout` 直到 Track 3（`submit-time-verification-hardening`）才包含 `test:checks`；
   本轮 `document-only`（raw fs 读）失败只在 checks lane 可见，closeout 没覆盖到，只能单独重跑。
   （此项已由 Track 3 修，不在本 issue 重复。）
5. 收口契约只散在复盘里：**file-level reverse patch 是否可接受、reviewer 只报 blocker + 抽样、
   中间只跑 targeted 最后跑一次 closeout、timebox**——没有写进 `openspec/methods/bug-fix.md`，下一轮还会重新踩。

期望：
- 一条批量证明入口把 46 卡 prove-red 的成本降下来（不降证据强度，逐卡 RED→GREEN 输出仍在）。
- 修掉 `-t` 标题与 patch trim 两个证明工具缺陷，并有最小回归。
- 把「收口契约」三句话写进 `bug-fix.md`，下轮照着做。

## 当前情况

- Track 3（已归档）已落地：`verify:closeout` 含 `test:checks`、guard contract harness、state-sequence PBT、
  client 服务发现、round3 family 元数据。
- 尚未处理：`prove-red` 批量；`-t` 以 `--` 开头 title；`redGreenEvidence` trim；bug-fix.md 收口契约。
- 本轮证据：`runtime/round3-hunt/narrow-results.json`（46 卡收窄结果）、`23053e39`（测试改名）、
  `1cda8f0b`（-U1 patch 修复）、`runtime/round3-hunt/final-verify-closeout.log`（verify 32 gates / spec 1634 / e2e 643）。

## 未决问题

无。

## 下一步

移至 `待落地`，建一个 `--no-spec` 的 OpenSpec change（工具链 + 文档，不改产品行为）。

## 方案与取舍

- 已查 `openspec/rejected/repo.md` R-030/R-054 与 `openspec/triggers.md`：不新增依赖、不碰 `vendor/dsh`、
  不加常设 ledger/gate；不改产品代码。
- `prove-red` 批量：`--batch <card>...`（或 `--cards-from <file>`）复用 1 个 worktree / 1 个 vitest 进程，
  逐卡输出 RED→GREEN；单卡调用保持兼容。
- `-t`：改用 `--testNamePattern=<title>` 或 `-t=<title>`（避免以 `-` 开头的值被 commander 当选项）。
- `redGreenEvidence`：不要对整个 patch `.trim()`（改为只去掉首尾空行 / 保留 context 行），或让 `reverse-patch`
  默认 `-U1`；补最小回归。
- `bug-fix.md` 写三句收口契约：file-level reverse patch 是合法先例（hunk-level 非默认要求）；reviewer ≤20 分钟、
  只报 blocker、抽样 3–5 张 prove-red、不重跑全量；中间只 targeted，最后跑一次 `verify:closeout`。
- 不做：不把新的 mutation 要求塞进 pre-push（prevention retro 的候选，另行决定）；不重复 Track 3 已落地的内容。

## 验收标准

- AC1: `pnpm backlog:prove-red --batch <card>...`（或等价脚本）对 46 张卡只创建 1 个 worktree / 1 个 vitest 进程，
  逐卡 RED→GREEN 输出不变；单卡调用保持兼容。
- AC2: `prove-red` 能接受以 `--` 开头的永久回归 title（修 `-t` 传参），并以一条负向测试/原标题验证。
- AC3: `redGreenEvidence` 不再因 `.trim()` 截断以空白 context 行结尾的 reverse patch；有最小回归。
- AC4: `openspec/methods/bug-fix.md` 写入收口契约（file-level patch 先例；reviewer timebox/抽样；中间 targeted、最后 closeout）。
- AC5: 不改产品行为；`pnpm verify:closeout` 通过；独立 reviewer 复核。

## Change map

- change_count: 1
- changes: closeout-latency-and-proof-tooling
- why_this_many: 工具成本 + 两个证明工具缺陷 + 收口契约文档，同一「下一轮收口快 3–4 倍」目标，一次 `--no-spec` 落地。
- not_split_because: 三件套共享同一验证入口（prove-red / reverse-patch / bug-fix.md），拆开只多一次 change 成本。
- landing_order: 1/1

## 落地关联

- change: `closeout-latency-and-proof-tooling` (archived 2026-12-22)
