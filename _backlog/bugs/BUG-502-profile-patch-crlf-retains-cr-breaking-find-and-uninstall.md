---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
---

# BUG-502: bsim profile-patch splitRows retains trailing \r in CRLF cordis.patch.yml causing findBlockRow and uninstall to miss rows

## 症状

当用户的 `cordis.patch.yml` 文件使用 CRLF（`\r\n`）换行时，`findBlockRow(crlfPatch, 'bar')` 返回 `{"found":false,"unsupported":null}`，`bsim uninstall --legacy-rows` 等命令无法识别并清理已有的插件配置行。

## 根因

`splitRows`（`packages/bizsim-pack/scripts/bsim/profile-patch.mjs`）直接按 `'\n'` 切行，未清除行尾 `'\r'`。后续匹配、缩进判定与比较时，`block.lines` 及标量解析残留 `'\r'`，导致 `findBlockRow`、`hasBlockRow` 与 `removeRows` 在 CRLF 文档中静默失配。

- Boundary：LF 格式的 `cordis.patch.yml` 增删查行为与格式保留不受影响。
- Falsification：若将带 CRLF 的 `plugins:\r\n  bizsim:\r\n    - name: foo\r\n      id: bar\r\n` 传入 `findBlockRow(..., 'bar')` 返回 `found: true`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { findBlockRow } from "./packages/bizsim-pack/scripts/bsim/profile-patch.mjs";
const crlfPatch = "plugins:\r\n  bizsim:\r\n    - name: foo\r\n      id: bar\r\n";
console.log(JSON.stringify(findBlockRow(crlfPatch, "bar")));
'
```

实测输出：`{"found":false,"unsupported":null}`。

## 本该红的检查

`tests/` 中所有 `profile-patch` 与 `bsim uninstall` 测试均使用纯 LF 文本。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
