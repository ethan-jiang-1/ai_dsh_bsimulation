---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-session-trace-fidelity
---

# BUG-1031: `readSessionTailText` zstd `lastFrameStart` false-matches `ZSTD_MAGIC` inside frame payload

## 症状

对于完全合法的 `.jsonl.zstd` 日志文件，只要最后一帧载荷 bytes 中恰好出现 `0x28 0xb5 0x2f 0xfd`（`ZSTD_MAGIC` 小端序），`forEachSessionEvent` 可以正常解析完整事件，但 `readSessionTailText` 静默返回空字符串 `""`，导致 `findWorkspaceSessions` 丢失尾部 `workspace-root/change` 绑定信息。

## 根因

`lastFrameStart`（`packages/bizsim-pack/src/lib/session-log.ts`）直接从尾部窗口反向扫描裸字节匹配 `ZSTD_MAGIC`，未验证帧边界与块结构，误将载荷内的魔数序列当作新帧起点，随后 4 次截断解压尝试全部失败并返回 `""`。

边界：真正多帧压缩且最后一帧大于初始窗口的场景（`BUG-932`）必须保持可读；常规截断尾部容错不变。

## 复现

构造一个合法单段 raw zstd 帧（`blockType=0`，`lastBlock=1`），载荷为：
`'{"type":"workspace-root/change","data":{"cwd":"/tmp/ws/runs/case-a"}}\n'` + `[0x28, 0xb5, 0x2f, 0xfd, 0x01, 0x02, 0x03, 0x04]` + `'\n'`。
写入 `magic-collision.v4.jsonl.zstd` 后同时调用 `forEachSessionEvent` 与 `readSessionTailText`：
- Observed: `fullRead events= 1`, `readSessionTailText= ""`
- Expected: `readSessionTailText` 正确识别真实帧头并解压返回尾部文本（含 `workspace-root/change`）。

## 本该红的检查

`BUG-932` 回归测试只构造了普通压缩文本帧，未覆盖载荷内出现 `ZSTD_MAGIC` 字节碰撞的回退继续查找/帧校验路径。

## 修复编组

- 编组: cluster
- 共同契约: 会话日志、trace 与轨迹诊断（`session-log.ts`、`trace.ts`、`trajectory-diagnose.ts`）必须容错解析边界输入、一致统计错误与时间指标，不得静默丢弃子会话故障。
- 同组: BUG-1020, BUG-1030, BUG-1031, BUG-1032, BUG-1033
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-whatif-math-parity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/evidence/session-log.spec.ts :: readSessionTailText skips false ZSTD_MAGIC collisions inside frame payload
- 必须保持：大压缩帧窗口扩容与尾部半帧容错（`BUG-932`）继续通过。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts`（`lastFrameStart`, `readSessionTailText`, `decompressTailFrame`）
- 本轮来源：Round 6 Lane D（zstd fuzzing）。
