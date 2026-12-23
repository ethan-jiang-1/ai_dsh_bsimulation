---
status: 已修
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: round7-unanchored-substring-match
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1123-vendor-gitmodules-url-substring-bypass RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1123: checkVendor validates .gitmodules upstream URL with unanchored text.includes(urlStr)

## 症状

Setting `.gitmodules` `url = https://evil.example/fork.git?orig=<urlStr>` passes `checkVendor` cleanly.

## 根因

`checks/gates/vendor.ts` (`checkVendor`) checks `if (!urlStr || !text.includes(urlStr))` instead of parsing `submodule.<name>.url` and comparing exact equality. Boundary: exact matching URL stays accepted.

## 复现

Temp repo with `MANIFEST.json` url `https://github.com/example/dsh.git` and `.gitmodules` `url = https://evil.example/fork.git?orig=https://github.com/example/dsh.git`:
- `r.errors.filter(e => e.includes("gitmodules") || e.includes("URL"))` → `[]`.

## 本该红的检查

`vendor.test.ts` 缺少包含原 URL 子串的恶意 `.gitmodules` URL 反例。

## 修复编组

- 编组: cluster
- 共同契约: Version range and immutable upstream URL checks must parse and compare exact boundaries instead of using unanchored `.includes()`.
- 同组: BUG-1122, BUG-1123

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.ts` :: `requires exact submodule URL equality in .gitmodules`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "requires exact submodule URL equality in .gitmodules" tests/checks/gates/repo-gates.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1123-vendor-gitmodules-url-substring-bypass`（反向补丁见下）

```diff
diff --git b/checks/gates/vendor.ts a/checks/gates/vendor.ts
index f0ea0a15..e3b69b1d 100644
--- b/checks/gates/vendor.ts
+++ a/checks/gates/vendor.ts
@@ -61,29 +61,8 @@ export function checkVendor(root: string): { ok: boolean; errors: string[] } {
     errors.push('missing .gitmodules (vendor/dsh must be a submodule)')
   } else {
     const text = fs.readFileSync(modules, 'utf8')
-    const sections: Array<{ path?: string | undefined; url?: string | undefined }> = []
-    let current: { path?: string | undefined; url?: string | undefined } | null = null
-    for (const rawLine of text.split(/\r?\n/)) {
-      const line = rawLine.trim()
-      if (!line || line.startsWith('#') || line.startsWith(';')) continue
-      if (line.startsWith('[')) {
-        if (/^\[submodule\s+"[^"]+"\]$/.test(line)) {
-          current = {}
-          sections.push(current)
-        } else {
-          current = null
-        }
-        continue
-      }
-      if (!current) continue
-      const pathMatch = /^path\s*=\s*(.+)$/.exec(line)
-      if (pathMatch) current.path = pathMatch[1]?.trim()
-      const urlMatch = /^url\s*=\s*(.+)$/.exec(line)
-      if (urlMatch) current.url = urlMatch[1]?.trim()
-    }
-    const vendorSection = sections.find(section => section.path === 'vendor/dsh')
-    if (!vendorSection) errors.push('.gitmodules missing path = vendor/dsh')
-    if (!urlStr || vendorSection?.url !== urlStr) errors.push('.gitmodules URL does not match MANIFEST.json')
+    if (!text.includes('path = vendor/dsh')) errors.push('.gitmodules missing path = vendor/dsh')
+    if (!urlStr || !text.includes(urlStr)) errors.push('.gitmodules URL does not match MANIFEST.json')
   }
 
   try {
```

## 修复关联

- `tests/checks/gates/repo-gates.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `checks/gates/vendor.ts` (`checkVendor`)
- 来源：Round 7 Hunter #5。
