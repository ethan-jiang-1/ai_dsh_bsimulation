---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: credential-quoted-refs
---

# BUG-148: credential inheritance misses quoted refs keys the host can read

## 症状

用户 `~/.dsh/.credentials.yaml` 里是 YAML 合法的**带引号**键：

```yaml
refs:
  "DEEPSEEK_API_KEY": sk-…
  'OPENROUTER_API_KEY': sk-…
```

`@deepseek-ai/dsh-credentials-local` 对两个键都返回 `configured:true,
source:file`；但 fresh home 的 `inheritCredentials` 返回
`{copied:[], reason:'empty-source'}`，fresh home 仍然两个都
`configured:false`，Web 客户端继续显示 Add-API-Key。用户手写的合法文件被静默
忽略。

## 根因

[credentials.mjs](../../packages/bizsim-pack/src/host/credentials.mjs) 的
`refsSectionNames` 用 `^ {2}([A-Za-z_][A-Za-z0-9_]*):`，只匹配无引号键；
带引号键（以及带引号的 `refs:` 行）不可见。owner：
`packages/bizsim-pack/src/host/credentials.mjs`。boundary：missing-only、
references-only、无 `refs:`、裸键、块标量、引号**值**的现有行为不变；引号键要
继承。证伪：fresh home 继承两个引号键，这个观察就不成立。

## 复现

一次性 harness 在 `runtime/tmp/explore/contract-first/install/probe3.mjs` 的
case M：mount 真 provider 两个 home；source describe 两个都 configured；scanner
names `[]`；inherit `empty-source`；current describe false。日志
`.../install/probe3.log`。

## 本该红的检查

deployment 的 credential inheritance。现有
[host-credentials.spec.mjs](../../tests/lib/host/host-credentials.spec.mjs) 只喂
裸键；scanner 测试覆盖引号值和块标量，没有覆盖引号键。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/host/host-credentials.spec.mjs` :: `quoted refs keys are inherited`
  同时保持 missing-only、references-only、裸键、引号值、块标量。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/host/credentials.mjs`。同类位置：
[BUG-147](BUG-147-doctor-fails-normal-version-upgrade.md) 的“合法输入被记录/扫描
漏掉”家族。
