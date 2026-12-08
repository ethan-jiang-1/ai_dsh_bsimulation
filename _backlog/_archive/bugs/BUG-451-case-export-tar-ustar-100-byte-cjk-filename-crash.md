---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-case-tar-long-cjk-paths
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e46e0411-b2e9-4cdd-b0bd-92a74629337f
review_note: backlog:prove-red BUG-451-case-export-tar-ustar-100-byte-cjk-filename-crash RED then GREEN; 32/32 tar/export tests + verify:fast pass
---

# BUG-451: bsim export / case-tar 仅支持 100 字节 ustar name，中文文件名超过 33 字即报 tar path is too long 失败

## 症状

当案件目录内（例如 `work/` 或 `deliverables/`）包含文件名 UTF-8 编码超过 100 字节的文档（中文 34 个字即超 100 字节，如 `work/关于人工智能基础设施与商业化路径深度调研报告第一部分核心测算说明文件版本一.md`）时，调用 `exportCase` / `bsim export` 直接抛错 `tar path is too long: ...`，无法导出案件归档。

## 根因

`packages/bizsim-pack/src/lib/case-tar.mjs` 自实现的 `headerFor` / `splitName` / `readTar` 仅支持经典 POSIX `ustar` 固定字段（`prefix` <= 155 字节 + `name` <= 100 字节，且必须能在 `/` 处切分），未实现 PAX extended header（type `'x'` path）或 GNU LongLink（`'L'`）。trigger 为案件内任意中文文件名达 34+ 汉字（或任意单段文件名 > 100 UTF-8 字节），mechanism 为 `work/` 仅 4 字节导致 `name` 必超 100 字节、`splitName` 找不到合法切分点即抛出错误，symptom 为真实中文科研/交付产物存在时整包 `bsim export` 失败。Adjacent boundary：100 字节以内 `ustar` 兼容路径的确定性打包与路径安全校验（拒绝 `..`/绝对路径/反斜杠）须保持不变；可通过对比 33 汉字 vs 34 汉字文件名的 `exportCase` 成败证伪。

## 复现

```sh
# 在任意合法 case 目录 work/ 下创建 34+ 汉字文件名文件后执行 bsim export：
# work/关于人工智能基础设施与商业化路径深度调研报告第一部分核心测算说明文件版本一.md
node packages/bizsim-pack/scripts/bsim/cli.mjs export <runDir> --out /tmp/out.tar.gz
# 失败报错: tar path is too long: work/关于人工智能基础设施与商业化路径深度调研报告第一部分核心测算说明文件版本一.md
```

## 本该红的检查

`tests/` 对 `case-export` / `case-tar` 的测试仅使用短 ASCII 路径及多级斜杠拆分的长 ASCII 路径，未测单段中文文件名（UTF-8 每字 3 字节）超 100 字节场景。

## 修复编组

- 编组: solo
- 不并组: 仅 `case-tar.mjs` 归档层 USTAR/PAX 路径编码契约。

## 修好判据

- 永久回归: tests/lib/case/case-tar.spec.mjs :: buildTar and readTar round-trip long single-segment CJK filenames via PAX extended headers
- 边界保持绿色: 100 字节内 USTAR 路径保持字节级兼容；不安全路径（`..`、绝对路径、`\`、`\0`）与超上限（>4096 字节）路径仍拒收。

## 红绿证据

- 先红: `node --test --test-name-pattern="buildTar and readTar round-trip long single-segment CJK filenames via PAX extended headers" tests/lib/case/case-tar.spec.mjs` -> `Error: tar path is too long`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-451-case-export-tar-ustar-100-byte-cjk-filename-crash`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/case-tar.mjs
+++ b/packages/bizsim-pack/src/lib/case-tar.mjs
@@ -89,4 +89,5 @@
     return [encodeHeaderBlock(split.name, split.prefix, data.length, 0x30), data, Buffer.alloc(pad(data.length), 0)];
   }
+  throw new Error(`tar path is too long: ${rel}`);
   if (Buffer.byteLength(rel, 'utf8') > MAX_PATH_BYTES) {
     throw new Error(`tar path is too long: ${rel}`);
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-case-tar-long-cjk-paths/proposal.md`
- `packages/bizsim-pack/src/lib/case-tar.mjs`
- `tests/lib/case/case-tar.spec.mjs`
