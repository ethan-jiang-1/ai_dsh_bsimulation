---
status: 调查中
opened: 2026-12-01
severity: P2
fix: none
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

## 修好判据

- 永久回归: `tests/checks/eval/eval-self-check.test.mjs` :: 「a populated ambient
  DSH_HOME does not slow the self-check down」
  （毒药改为合法 zstd 日志；收紧时间界到能区分隔离与非隔离；公告行降为次要断言或删除）
- 必须保持绿色: `self-check reaches a verdict inside its budget`、`--list` 用例，以及
  BUG-335 落地后的会话日志成本测试。

## 红绿证据

<!-- 已落修时补。 -->

## 修复关联

<!-- 已落修时补：至少一个系统路径 + fix change。 -->
