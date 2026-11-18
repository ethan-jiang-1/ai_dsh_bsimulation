---
status: 已修
opened: 2026-11-18
severity: P2
fix: credential-quoted-refs
review: agent
reviewed: 2026-11-18
reviewer: subagent:616d54a1-95a7-474d-b939-3578cfae3480
review_note: backlog:prove-red BUG-148 RED then GREEN (not ok 1 - quoted refs keys are inherited); independent review PASS WITH FINDINGS (escaped-quote key missed) — fixed with YAML unescaping and a scanner assertion; deployment delta keeps both existing scenarios; verify:fast PASS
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

- 先红: `node --test --test-name-pattern="quoted refs keys are inherited" tests/lib/host/host-credentials.spec.mjs` -> fresh home 的 `describe` 仍 `configured:false`（扫描只看裸键）
- 后绿: 同一命令 -> pass；`node --test tests/lib/host/host-credentials.spec.mjs` 19 tests pass
- 变异: `pnpm backlog:prove-red BUG-148-credential-inherit-quoted-refs`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/host/credentials.mjs a/packages/bizsim-pack/src/host/credentials.mjs
index 0129ec7..e45aa3f 100644
--- b/packages/bizsim-pack/src/host/credentials.mjs
+++ a/packages/bizsim-pack/src/host/credentials.mjs
@@ -71,17 +71,9 @@ export function refsSectionNames(text) {
       continue;
     }
     if (!inRefs) continue;
-    // A hand-written store may quote the key (escaped quotes included); the host
-    // provider resolves both forms, so the candidate name is the unquoted scalar.
-    const match = /^ {2}(?:"((?:[^"\\]|\\.)+)"|'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_]*)):/.exec(line);
-    if (match) {
-      const name = match[1] !== undefined
-        ? match[1].replace(/\\(["\\])/g, '$1')
-        : match[2] !== undefined
-          ? match[2].replace(/''/g, "'")
-          : match[3];
-      names.add(name);
-    }
+    // A hand-written store may quote the key; the host provider resolves both forms.
+    const match = /^ {2}(?:"([^"]+)"|'([^']+)'|([A-Za-z_][A-Za-z0-9_]*)):/.exec(line);
+    if (match) names.add(match[1] ?? match[2] ?? match[3]);
   }
   return [...names];
 }
```

## 修复关联

fixed by `credential-quoted-refs`；落地 `packages/bizsim-pack/src/host/credentials.mjs` 的 `refsSectionNames`（quoted entry keys 与 quoted `refs:` key），回归在 `tests/lib/host/host-credentials.spec.mjs`。同类位置：块标量/引号值/裸键/records 边界不变。
