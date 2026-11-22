---
status: 修就绪
opened: 2026-11-22
severity: P2
fix: read-failure-attribution
---

# BUG-194: A corrupt settings file is silently replaced by defaults on page load

## 症状

`<workspace>/runs/_run-settings.json` 是一份被截断的 JSON（模拟并发写/磁盘中断）：

```text
before:
{"v":1,"pace":"slow",
```

刷新页面后，文件被**自动改写成默认值**，原 `pace: slow` 丢失：

```text
after:
{
  "v": 1,
  "pace": "auto",
  "pace_text": "",
  "evidence": "auto",
  "evidence_text": "",
  "output": "auto",
  "output_text": "",
  "locale": "zh",
  "updatedAt": "2026-11-22T00:52:18.528Z"
}
```

页面没有任何“设置文件读不了/被重置”的提示；composer 入口显示 `设置 · 自动`，像是在
声称一个成功的读取。`openspec/specs/cockpit/spec.md` 的
“The composer settings entry names the current pace” 明确要求：
“While loading, **after a read failure**, after a save failure, or with no workspace, the
entry SHALL NOT claim a pace; it SHALL render a deterministic fallback.” 这里的读失败
被伪装成“文件不存在 → 默认 auto”，于是入口声称了 `auto`。

## 根因

触发：settings 文件存在但无法解析（或不可读），且页面挂载时执行 locale handoff。
机制：`packages/bizsim-pack/src/lib/run-settings.mjs` 的 `readRunSettings` 用
`try { JSON.parse(...) } catch { return defaultRunSettings(); }` 把**所有**读取/解析错误
折成默认值；客户端 `settings.mjs` 的 locale handoff 随后把 `{...defaults, locale}` 写回，
`writeRunSettings` 的原子 rename 覆盖了原文件。结果：

- 客户端永远看不到 read failure，`settings.entryUnread` 对损坏文件不可达；
- 一次页面挂载就把用户设置重置为 auto/zh，且没有确认；
- 下游 `resolveDeliveryLanguage` 也会把损坏文件当“无记录”，回退 zh。

owner：`packages/bizsim-pack/src/lib/run-settings.mjs`（`readRunSettings` 的 catch-all）。
boundary：真正不存在的文件仍返回默认值且 entry 显示 `设置 · 自动`；合法的部分字段仍
normalize；损坏文件应返回一个可区分的 read error，客户端不应自动写回，entry 显示 fallback；
`writeRunSettings` 的原子写/失败清理不变。
证伪：若损坏文件在页面挂载后字节不变，或 entry 显示“设置 · 未读取”，本判断不成立。

## 复现

```sh
SET=runtime/e2e-operator/project/runs/_run-settings.json
printf '{"v":1,"pace":"slow",' > "$SET"
# 在 dev GUI 打开该 workspace 的会话并刷新页面
cat "$SET"     # -> 默认对象，pace auto, locale zh
```

页面入口：打开任意使用该 workspace 的会话，读 composer 的推演设置按钮文本；Observed
`设置 · 自动`，Expected `设置 · 未读取`（或明确提示文件损坏且不写回）。

## 本该红的检查

`tests/lib/run/run-settings.spec.mjs` 测了合法/缺失/corrupt 的写入校验，但没有一条
“corrupt 文件读取必须可区分且不得被自动覆盖”；`tests/contracts/cockpit-settings-client.spec.mjs`
测了入口在 read failure 时的 fallback，但宿主 `readRunSettings` 把 read failure 变成了
default，客户端 fixture 里的 read failure 永远不会在真实宿主发生。检查面停在
“corrupt 不 500”，没覆盖“corrupt 不被静默重写”。

## 修复编组

- 编组: cluster
- 共同契约: a present file that cannot be used is a read failure, not an absence or a default; no automatic write may replace it.
- 同组: BUG-195-null-brief-reported-missing
- 不并组: BUG-197 (the host row already carries the error; the client drops it — a different rule instance); BUG-192/198 (path containment, not attribution); BUG-186 (archived brief-domain predecessor of the same principle)
- 落地顺序: 1/1（一个 change：`read-failure-attribution`）

## 修好判据

- 永久回归: `tests/lib/run/run-settings.spec.mjs` :: `an unreadable settings file is not replaced by defaults`
- 附加判据: `tests/contracts/cockpit-settings-client.spec.mjs` :: `the entry falls back after a corrupt read`
- 必须覆盖：损坏 JSON / 目录 / 不可读文件读取返回可区分错误；页面挂载后文件字节不变；
  entry 显示 fallback；合法缺失文件仍 `设置 · 自动`；合法写入仍成功。
- boundary: 不存在文件、合法文件、字段级 normalize、locale handoff 成功路径、失败写清理均不变。

## 红绿证据

（待修；本卡只登记，不修。）

## 修复关联

- 读 owner: `packages/bizsim-pack/src/lib/run-settings.mjs`（`readRunSettings`）
- 客户端: `packages/bizsim-pack/src/client/settings.mjs`（locale handoff / read failure）、
  `packages/bizsim-pack/src/client/surfaces/settings.mjs`（entry fallback）
- 下游: `resolveDeliveryLanguage`（`packages/bizsim-pack/src/lib/run-settings.mjs`）
- 关联 spec: `openspec/specs/cockpit/spec.md` “The composer settings entry names the current pace”
- 本地证据: `runtime/e2e-quality/run-settings.backup.json`、页面 Observed（gitignored）
