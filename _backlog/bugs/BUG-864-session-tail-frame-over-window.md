---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-864: readSessionTailText returns empty for a valid frame larger than the 128 KiB window

## 症状

会话日志最后一个 zstd frame 解压后约 200 KiB（压缩后 180 B）时，`readSessionTailText` 返回 `''`；同日志 50 KiB 帧返回 51,313 字符。`tailWorkingDirectory()` 变 null，`findWorkspaceSessions` 回退到 head 的 cwd，丢掉「head 指向别的 run、tail 才指向本 run」的会话，`bsim trace --orphans` 漏报。把窗口放大到 1 MiB 后恢复正确。

## 根因

BUG-823 把 `windowBytes`（128 KiB）直接作为 `zstdDecompressSync` 的 `maxOutputLength`。DSH 一个 frame 是一次 durable event batch，单个大 tool result 可超过窗口；该帧解压抛错后重试循环把压缩字节裁掉 4×，最后返回空串。契约要求「the last committed lines … the last whole zstd frame」——超窗口的合法帧必须仍可得到其最后提交行（或至少正确的 cwd 判定），而不是当作无尾部。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-05-session-tail-frame-window.ts`

```text
last frame ~50KiB:  tail len 51313  hasMove true
last frame ~200KiB: tail len 0      hasMove false   (1MiB window -> true)
```

## 本该红的检查

Round 1 回归用 4 MiB 单帧断言 `tail.length <= 128*1024`，把 `''` 固化成了预期；没有「合法帧大于窗口仍返回最后提交行」的用例。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: `a valid zstd frame larger than the tail window still yields its last committed lines`
- 必须保持：单帧炸弹仍被拒绝；尾部窗口内存有界。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts`（`readSessionTailText` / `forEachSessionEvent`）
- `packages/bizsim-pack/src/lib/trace.ts`（`tailWorkingDirectory` / `findWorkspaceSessions`）
- 契约：`openspec/specs/run/evidence/spec.md` · `trace.ts`「The last committed working directory decides」
