---
status: 调查中
opened: 2026-12-21
severity: P0
source: contract
fix: none
family: none
---

# BUG-859: caseFiles.read validates the canonical target but reads the lexical path (symlink + .. escapes the case)

## 症状

`caseFiles(runDir).read('jump/../../secret.txt')` 通过 G18 containment（canonical target 解析为 case 内的 `secret.txt`），却返回 case 外的 `OUTSIDE_SECRET\n`；同一输入 `readTextResult(runDir, ...)` 返回 case 内的 `INSIDE_SECRET\n`。`caseFiles.path()` 也返回词法上在 case 外的 `<tmp>/secret.txt`。违反 G18「realpath before containment」与 `read.ts` 的 caseFiles 契约（every target stays inside the case）。

实测（干净 seed）：

```text
assertContainedPath.target = .../case/secret.txt
lexical path.resolve       = .../secret.txt   (case 外)
readTextResult             = "INSIDE_SECRET\n"
caseFiles.read             = "OUTSIDE_SECRET\n"
```

## 根因

BUG-821 的修复让 `assertContainedPath()` 返回 canonicalTarget 作为 `.target`，`readTextResult` 使用 canonical；但 `caseFiles.read()` 通过 `contained(target)` 校验 canonical 之后，仍对 `lexical(target)`（`path.resolve(root, target)`）执行 `fs.readFileSync`。内部 symlink `jump -> x/y` 让 walker 的 `..` 折叠停在 root 内（`root/x/y/../.. = root`）而通过，但词法 root/jump/../../secret.txt 落到 `<tmp>/secret.txt`。boundary: `readTextResult` 与无 `..`、非 symlink 的 `caseFiles.read` 必须保持原值。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-01-casefiles-read-symlink-dotdot.ts`

脚本在临时 case 里建 `jump -> x/y` 与 root/secret.txt / `<tmp>/secret.txt`，比较 `readTextResult` 与 `caseFiles.read`（见上）。当前 in-tree 调用点多数用 `readTextResult`；这是导出的唯一读入口 API 的不变量缺口，`caseFiles.path()` 同样受影响。

## 本该红的检查

Round 1 的 symlink+`..` 回归用 `jump -> a/b/c`，walker 本身落到 case 外（ENOENT）而抛错；没有 canonical 仍在 case 内、词法拼写逃出的用例，也没有 `caseFiles(root).read(t) === readTextResult(root, t).value` 的 roundtrip 不变量。

## 修复编组

- 编组: solo
- 不并组: BUG-821: 旧 canonical 修复已归档；此卡是 `read.ts` 仍用 lexical 读取的残余

## 修好判据

- 永久回归: tests/lib/run/round2-containment-residuals.spec.ts :: `caseFiles.read reads the canonical target, not the lexical path`
- 必须保持：`readTextResult`、合法 `caseFiles.read`、G17/G18 拒绝路径。

## 红绿证据

未修（调查中）。修就绪时补先红/后绿与 reverse diff。

## 修复关联

- `packages/bizsim-pack/src/lib/read.ts`（`caseFiles.read` / `.path` 与 `readTextResult`）
- `packages/bizsim-pack/src/lib/paths.ts`（`assertContainedPath`）
- 契约：`openspec/specs/run/gates/spec.md` "Case artifact reads stay contained…" · G18
