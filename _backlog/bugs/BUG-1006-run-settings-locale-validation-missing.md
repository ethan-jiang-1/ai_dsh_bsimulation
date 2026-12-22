---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cli-flags-contract
---

# BUG-1006: validateRunSettingsInput omits locale validation so invalid or null locale silently succeeds

## 症状

调用 `writeRunSettings(workspace, { locale: 'invalid-locale' })` 或 `writeRunSettings(workspace, { locale: null })` 不会抛出 `RunSettingsError`，而是静默返回成功并保留原有的 `locale: 'en'`（既未拒绝非法值，也未按 `null` 清除已记录值）。

对照同文件对 `pace`、`evidence`、`output`、`v` 的严格校验契约（注释明确说明 `POST is validated, not normalized: an unknown value is a client error`），`locale` 被遗漏在校验表之外。

## 根因

Trigger → mechanism → symptom：
- `validateRunSettingsInput`（`packages/bizsim-pack/src/lib/run-settings.ts`）的 `enums` 仅包含 `pace`、`evidence`、`output`，不包含 `locale`。
- `writeRunSettings` 随后的归一化逻辑对非 `'zh'`/`'en'` 值（含 `null` 与任意非法字符串）静默回退为 `recorded`，导致客户端错误被吞没。

Owner：`packages/bizsim-pack/src/lib/run-settings.ts`（`validateRunSettingsInput`、`writeRunSettings`）。

Boundary：
- 省略 `locale` 字段的局部更新必须继续保留已记录的 `locale`。
- 传入 `'zh'`、`'en'`（含首尾空白）仍正常保存；对 `null` 应明确选择清除还是拒绝并保持 `validateRunSettingsInput` 与 `writeRunSettings` 一致。

## 复现

在隔离临时目录执行（`laneC-repro.ts` C-10）：

```ts
const s1 = writeRunSettings(ws, { locale: 'en' })
const s2 = writeRunSettings(ws, { locale: 'invalid-locale' })
const s3 = writeRunSettings(ws, { locale: null })
```

观察输出：

```text
C-10 OBSERVED: {
  s1Locale: 'en',
  s2InvalidLocaleAccepted: 'en',
  s3NullLocaleIgnored: 'en'
}
```

预期输出：`writeRunSettings(ws, { locale: 'invalid-locale' })` 抛出 `RunSettingsError`（`code: 'invalid-settings-value'`, `field: 'locale'`）；`{ locale: null }` 按明确契约清除 `locale` 或抛出校验错误，而非静默保留 `'en'`。

## 本该红的检查

**缺失检查面：断言**。现有 run-settings 测试覆盖了 `pace`/`evidence`/`output` 的非法值与空 `custom` 文本，未覆盖非法或 `null` 的 `locale`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/run/run-settings.spec.ts` :: `writeRunSettings rejects invalid locale values and preserves omitted locale`
- boundary：未传 `locale` 的局部编辑继续保留既有 `locale`；合法 `'zh'`/`'en'` 继续保存成功。

## 红绿证据

待修复阶段补齐（当前状态：`调查中`）。

- 先红: pending
- 后绿: pending
- 变异: pending

## 修复关联

- `packages/bizsim-pack/src/lib/run-settings.ts`（`validateRunSettingsInput`、`writeRunSettings`）
- `packages/bizsim-pack/src/shared/contracts.ts`（`LOCALE_VALUES`）
