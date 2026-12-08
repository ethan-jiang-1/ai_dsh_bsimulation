---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-ooxml-and-folder-ingest-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:09af8835-3ed0-468c-a39c-6caf1cf85586
review_note: backlog:prove-red BUG-465-pptx-extract-includes-hidden-slides RED then GREEN; archived in 2026-12-04-fix-ooxml-and-folder-ingest-fidelity
---

# BUG-465: extractPptxMarkdown 未跳过隐藏幻灯片 show="0"，把演讲者隐藏/草稿页直接合并进 BP 正文

## 症状

将包含隐藏幻灯片（PowerPoint 中右键“隐藏幻灯片”，XML 根节点带 `<p:sld show="0">`）的 `.pptx` 文件传入 `extractPptxMarkdown`（`bsim ingest` / 文件夹导入）时，隐藏幻灯片的全部正文同样被提取为正常 `## Slide 2`，混入 `BP.md` 成为商业计划正文的事实依据（实测 `<p:sld show="0">` 内的 `HIDDEN INTERNAL SLIDE DO NOT SHARE` 被无警告直接提取输出）。

## 根因

`packages/bizsim-pack/src/lib/ingest-ooxml.mjs` 中 `extractPptxMarkdown` 按 `orderedSlides` 遍历全部 `ppt/slides/slide*.xml` 后直接提取 `<a:t>`，未检查 `<p:sld ... show="0">`（或 `show="false"`）属性（以及隐藏批注/占位弃用页语义）。trigger 为演示文稿中含有演讲者刻意隐藏的备用/草稿页（常见于融资 BP 删减页或内部敏感试算页），mechanism 为 `extractPptxMarkdown` 忽略 OOXML PresentationML `show="0"` 隐藏标记，symptom 为隐藏幻灯片中的废弃假设或敏感信息被当作正式路演正文进入 `BP.md`。Adjacent boundary：未设置 `show="0"`（含显式 `show="1"`）的所有可见幻灯片及对应 speaker notes 必须正常按序提取；可通过构造 1 页可见 + 1 页 `show="0"` 的 `.pptx` 检验 `extractPptxMarkdown` 输出证伪。

## 复现

```sh
node --input-type=module -e '
import { extractPptxMarkdown } from "./packages/bizsim-pack/src/lib/ingest-ooxml.mjs";
// 构造 slide1.xml（无 show="0"）与 slide2.xml（<p:sld show="0">...</p:sld>）的 .pptx Buffer：
// extractPptxMarkdown(buf).markdown 将同时包含 slide2 的全部文本
'
```

## 本该红的检查

`tests/lib/intake/` 对 PPTX 的测试未覆盖 `<p:sld show="0">` 隐藏幻灯片属性。

## 修复编组

- 编组: cluster
- 共同契约: `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`
- 同组: BUG-440

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPptxMarkdown skips hidden slides marked with show="0" or show="false"
- 边界保持绿色: 未设置 `show` 或 `show="1"` 的可见幻灯片及其演讲者备注保持正常顺序输出。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPptxMarkdown skips hidden slides marked with show=\"0\" or show=\"false\"" tests/lib/run/ingest.spec.mjs` -> `AssertionError: 3 !== 1`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-465-pptx-extract-includes-hidden-slides`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
@@ -352,4 +352,3 @@
 function isHiddenSlideXml(xml) {
-  const sldTag = /<p:sld\b([^>]*)>/i.exec(stripXmlComments(xml));
-  return Boolean(sldTag && /\bshow\s*=\s*["'](?:0|false)["']/i.test(sldTag[1]));
+  return false;
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ooxml-and-folder-ingest-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`
- `tests/lib/run/ingest.spec.mjs`
