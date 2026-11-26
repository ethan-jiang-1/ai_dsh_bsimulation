---
status: 调查中
opened: 2026-11-27
severity: P2
fix: none
---

# BUG-291: probes/e2e/dom-replay.mjs --locale en 断言旧文案 No go 导致失败

## 症状

运行英文无模型 DOM 回放探针 `node probes/e2e/dom-replay.mjs --locale en --out runtime/e2e/audit/wave1/dom-en.png` 失败退出（退出码 1）：`real DOM replay failed: {"exit":true,"screenshot":true,"doc":true,"run":true,"copy":false,...}`，虽然截图生成正确（实际渲染为 `No-go` 且 `296` 条字典无任何键泄露）。同时探针内嵌的 `THEME` 缺少 `--dsw-radius-*` 与深色主题完整语义变量，无法覆盖浅/深双色与其余 5 个表面检查。

## 根因

- **Trigger → Mechanism → Symptom**: `dictionaries-en.mjs` 已按最新双语文案规范使用连字符 `'No-go'`，而 `probes/e2e/dom-replay.mjs` 的 `checks.copy` 仍硬编码检查不含连字符的旧文案 `visible.includes('No go')`，导致英文 `dom-replay` 必败；此外该探针尚未同步 `Brief`/`Cases`/`Process`/`Ambient`/暗色主题回放能力。
- **Adjacent boundaries**: 修复 `--locale en` 文案检查与补充扩展矩阵后，`--locale zh` 现有检查与零字典键泄露校验必须继续保持严格有效。
- **Falsifiable observation**: 将断言改为匹配字典真实值 `'No-go'` 后，`node probes/e2e/dom-replay.mjs --locale en` 立即返回 `ok: true`（退出码 `0`）。

## 复现

```sh
node probes/e2e/dom-replay.mjs --locale en --out runtime/e2e/audit/wave1/dom-en.png
```
实测输出报错退出 `1`，`checks.copy: false`。

## 本该红的检查

- `pnpm verify:fast` 只在部分默认路径跑 `dom-replay.mjs --locale zh`，未将 `--locale en` 纳入默认必跑检查，致使英文文案微调后探针失同步。

## 修复编组

- 编组: cluster
- 共同契约: `probes/e2e/` 必须与最新 UI 信息架构（左栏 `Cases` + 右栏合一 `BizSim` 分段 Tab）及 `45-cockpit-copy.md` 现行双语文案保持同步。
- 同组: BUG-290

## 修好判据

- `node probes/e2e/dom-replay.mjs --locale zh` 与 `node probes/e2e/dom-replay.mjs --locale en` 均零报错通过（退出码 `0`），并具备覆盖新面板与深浅双色的回放检查。
- 永久回归: `probes/e2e/dom-replay.mjs` :: `dom-replay --locale en checks Decision copy and SettingsEntry without leaked keys`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `probes/e2e/dom-replay.mjs`
- `packages/bizsim-pack/src/client/dictionaries-en.mjs`
