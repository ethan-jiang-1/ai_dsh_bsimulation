---
status: 已修
opened: 2026-12-01
severity: P2
fix: eval-isolation-observes-store
review: agent
reviewed: 2026-12-01
reviewer: subagent:10519a80-b1e6-4f8f-afde-7336cda8af3f
review_note: backlog:prove-red BUG-336-eval-isolation-regression-observes-announcement RED then GREEN. Review by subagent:10519a80 (APPROVE): the RED is causal (removing the isolation line throws EACCES in findSessionDir during the slice loop, so the child exits nonzero with no PASS); chmod 000 is sound on both CI images as non-root and restored before cleanup; dropping the announcement assertion loses no consumer; skip_specs is right for a test-only fix; no parallel-home sharing.
---

# BUG-336: BUG-334 的具名回归观察的是公告行，不是成本契约

## 症状

`tests/checks/eval/eval-self-check.test.mjs` 的「a populated ambient DSH_HOME does not
slow the self-check down」写了两类断言：

1. `assert.match(output, /\[self-check\] isolated DSH_HOME /)` —— 观察实现输出的一句公告；
2. `assert.ok(elapsed < 120000)` —— 观察成本，但阈值过松。

独立复核实测：把 `DSH_HOME` 指向该用例造的"毒药" home 跑 `--self-check` 只需 **6.9s**，
而界是 **120s**（约 17× 余量）。原因：毒药是 `Buffer.alloc(8*1024*1024, 0x28)`，而 zstd
magic 为 `28 B5 2F FD`，全 `0x28` 的首四字节是 `28 28 28 28`，`scanFrames` 立刻返回
null——**代价根本没有发生**。

因此该用例唯一能变红的断言是那条公告行，即 BUG-334 的修复（隔离）没有被"成本"观察到，
而被"实现措辞"观察到。这违反 `openspec/methods/bug-fix.md` 反模式
"the test asserts the implementation"。

## 根因

毒药不是合法 zstd 日志：`forEachSessionHeadEvent`/`forEachSessionEvent` 在
`scanFrames` 返回 null 时抛 `bad zstd framing`，`readSubagentMeta` 捕获并跳过该候选，
于是每个候选的读取成本接近零；120s 的界再宽 17 倍，时间断言在任何实现下都能过。

证伪观察：把毒药换成 **N 份合法 zstd 日志**（每份含可解压的帧），并让无隔离路径的
总解压量足够大（例如 200 × 1MB）；此时旧实现的耗时必须显著超过收紧后的界，而带隔离
的实现必须稳定在上界内。

## 复现

```sh
# 1) 造一个合法 zstd 毒药 home（帧可解压，不是全 0x28）
# 2) 无隔离地跑自检：临时移除 runSelfCheck 的 DSH_HOME 隔离
node probes/eval/run.mjs --self-check --self-check-timeout 600000
# -> 耗时随毒药体量增长；而现有回归的 120s 界仍然放过它
```

## 本该红的检查

缺的是**断言强度**（type 面）：用例的具名断言观察不到它声称的成本契约，只有一条
实现措辞能红。不是缺空间或执行面。

## 修复编组

- 编组: solo
- 不并组: BUG-334（已归档的实现修复；本条只修测试观察面）

## 进展（2026-12-01）

原判据"毒药换成 N 份合法 zstd 日志 + 收紧时间界"**实测不成立**：BUG-335 的头部读取
落地后，一次 `listChildSubagents` 在 300 份 × 1 MB 合法 zstd 日志上只花 **163 ms**
（`describeSessionLookup` 0.9 ms），任何实际时间界都分不出隔离与非隔离。

改用**行为判别**：把环境 home 的 `sessions` 根 chmod 000（任何读取都 EACCES）。

- 有隔离：`--self-check` PASS，19 slices，8.3 s（实测）
- 去掉隔离（临时把 `process.env.DSH_HOME = isolatedHome` 注释掉）：2.0 s 内抛
  `EACCES … at describeSessionLookup (session-log.mjs:78) ← publishRun ← applyGoldSimulation`
  —— 没有裁决，直接失败

即"毒药"不再靠体积，而靠**可读性**；代价与历史规模无关，测试因此是确定的。

## 修好判据

- 永久回归: `tests/checks/eval/eval-self-check.test.mjs` :: `an unreadable ambient DSH_HOME does not change the verdict`
  （毒药改为"sealed store"——`sessions` 根 000 + 一份合法 zstd 头；公告行断言删除；
  时间界只留预算上限，不再当作判别器）
- 必须保持绿色: `self-check reaches a verdict inside its budget`、`--list` 用例，以及
  BUG-335 落地后的会话日志成本测试。

## 红绿证据

- 先红: 把 `probes/eval/run.mjs` 的 `process.env.DSH_HOME = isolatedHome` 注释掉后，
  `node --import ./checks/test/preload.mjs --test tests/checks/eval/eval-self-check.test.mjs`
  -> `not ok 3 - an unreadable ambient DSH_HOME does not change the verdict`（2 pass / 1 fail）；
  直接跑 `DSH_HOME=<sealed> node probes/eval/run.mjs --self-check` 在 2.0 s 抛
  `EACCES … describeSessionLookup ← publishRun ← applyGoldSimulation`，没有裁决
- 后绿: 恢复隔离后同一命令 -> 3/3；`DSH_HOME=<sealed>` 的 `--self-check` -> PASS
  （19 slices，8.3 s）
- 变异: `pnpm backlog:prove-red BUG-336-eval-isolation-regression-observes-announcement`
  —— 反向补丁**只回退隔离那一行、保留新测试**（本条的修复是让测试看见那段代码，
  所以能变红的补丁必然作用在被观察的代码上，而不是测试上）；应用后该用例 RED，干净树 GREEN

```diff
diff --git a/probes/eval/run.mjs b/probes/eval/run.mjs
index 9417f88a..ff576b05 100644
--- a/probes/eval/run.mjs
+++ b/probes/eval/run.mjs
@@ -325,7 +325,7 @@ export async function runSelfCheck() {
   // Point the home at the slice's own temp directory for the duration of the loop.
   const isolatedHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-eval-home-'));
   const ambientHome = process.env.DSH_HOME;
-  process.env.DSH_HOME = isolatedHome;
+  // BUG-336: isolation removed on purpose; the sealed-store regression must go red
   step(`isolated DSH_HOME ${isolatedHome}`);
 
   const sliceChecks = [];
```

## 修复关联

- `tests/checks/eval/eval-self-check.test.mjs`：sealed-store 毒药 + 删掉公告断言
- `openspec/changes/archive/2026-12-01-eval-isolation-observes-store/`：fix change（`skip_specs`，test-only）
- 被观察的实现：`probes/eval/run.mjs` 的 `process.env.DSH_HOME = isolatedHome`
  （BUG-334 已落地，本条不改它）
- 扫过未改：`self-check reaches a verdict inside its budget`、`--list` 用例保持绿色；
  BUG-335 的头部读取是"时间界不能当判别器"的原因，已在本卡进展里记录
