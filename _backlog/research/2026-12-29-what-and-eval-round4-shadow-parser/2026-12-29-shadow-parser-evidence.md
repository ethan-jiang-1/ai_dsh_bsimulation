---
topic: what-and-eval-round4-shadow-parser
intent: 第 4 轮时点证据台账：6 张 handwritten-yaml-rewrite bug 的 第几轮/升格 字段、手写扫描器的 317 行坐标、宿主 parseEntryYaml 的坐标、三个合法 YAML 形状的实测红（错杀与漏放各一）。
---

# 第 4 轮时点证据：6 张 bug / 317 行扫描器 / 宿主 yaml 坐标 / 3 个合法形状的实测

> HEAD `f6c06737a`（2026-12-29，第三轮收口后）。所有测量都在 `runtime/tmp/round4/` 的 probe 中做；probe 与临时 fixture 不入库，只留命令与观测（`runtime/` gitignored）。

## 1. 6 张 bug 都在 2026-12-25、都 `handwritten-yaml-rewrite`、都是第 3 轮 `input-space-matrix`

```
$ for f in $(grep -l "handwritten-yaml-rewrite" _backlog/_archive/bugs/*.md); do ...
  BUG-1173-pack-config-keys-cleared-by-list-field.md   opened 2026-12-25  P1  source gate   fix round8-pack-gate-truth
  BUG-1174-pack-config-clobber-flow-style-invisible.md opened 2026-12-25  P1  source gate   fix round8-pack-gate-truth
  BUG-1175-pack-vendor-config-keys-union-preset-rows.md opened 2026-12-25  P1  source gate   fix round8-pack-gate-truth
  BUG-1196-pack-config-block-scalar-false-fail.md       opened 2026-12-25  P2  source gate   fix round8-pack-gate-truth
  BUG-1197-pack-config-duplicate-rows-union.md         opened 2026-12-25  P2  source gate   fix round8-pack-gate-truth
  BUG-1198-pack-config-quoted-key-invisible.md          opened 2026-12-25  P2  source gate   fix round8-pack-gate-truth

每张卡 ## 修复编组：
  - 编组: cluster
  - 类别: handwritten-yaml-rewrite
  - 第几轮: 3
  - 升格: input-space-matrix
  - 升格资产: tests/checks/gates/round8-pack-gate-truth.test.ts
  - 共同契约: The pack patch gate reads YAML row configs structurally (block scalars,
    list-valued fields, flow style, quoted keys), uses last-row-wins and contains
    row ids to real entry-level rows; zero-approval scan accepts quoted YAML keys.
```

- 热窗 bug 总数：`ls _backlog/_archive/bugs/*.md | wc -l` → **65**；这 6 张 = **9.2%**。
- `source` 汇总：`contract 28 / gate 15 / audit 11 / toolchain 8 / e2e 2 / runtime 1` → gate+toolchain = **23/65**。
- 升格资产 `tests/checks/gates/round8-pack-gate-truth.test.ts` = 195 行。
- `probes/analyze/defect-families.json` 的 `handwritten-yaml-rewrite` 现行行：`owner: packages/bizsim-pack/scripts/bsim/profile-patch.ts + src/host/credentials.ts`、`asset: tests/cli/round7-cli-truth.e2e.ts + tests/lib/host/host-credentials.spec.ts`、`roundDates: ["2026-12-21","2026-12-23"]` —— **6 张新卡的 owner 没进登记**；roundDates 到了 12-25 才是第 3 轮（`roundOrdinal` 按日期数）。
- 相关升格规则代码：`tools/backlog/defect-class.ts:442-452`（`ESCALATIONS` 含 `input-space-matrix`），`:631-654`（第 3 轮拒绝 local，但 `input-space-matrix` 不是 local）。**规则本身允许它；本轮不改规则。**

## 2. `checks/gates/pack.ts` 仍是 317 行手写扫描器（HEAD `f6c06737a`）

```
$ wc -l checks/gates/pack.ts                         → 820
$ python3 ... range(stripUnquotedComment .. checkPatchRowIds) → 70..386 = 317 lines
  stripUnquotedComment / collectPatchHostPackages / collectRowIds /
  splitFlowEntries / flowEntryKey / flowMapKeys / blockScalarHead /
  isRowLevelEntry / collectRowConfigKeys (+ vendorWebRowIds / vendorWebRowConfigKeys 在段内)
```

扫缩进的 4 个正则常量仍在：`BLOCK_SCALAR_HEADER_RE`、`PATCH_NAME_RE`、`ROW_ID_RE`、`TOP_LEVEL_ROW_ID_RE`（`:61-66`）。
`grep -rn "from 'yaml'\|js-yaml" checks tools probes | grep -v node_modules` → 无（仓库里没直接使用 yaml 解析器）。
`package.json` devDependencies 无 `yaml`；`pnpm-lock.yaml` 已有 `yaml@2.9.0`（vite 依赖）与 `yaml@2.9.1`（host include 依赖），`grep '^  yaml@' pnpm-lock.yaml` 可核。

## 3. 三个合法 YAML 形状的实测（同一 fixture 机制：拷包 + 拷 vendor 两个 bundle 的 patch）

probe：`runtime/tmp/round4/probe.ts`（复刻 `round8-pack-gate-truth.test.ts` 的 `makeFixture`；追加 patch 后调用真实 `checkPack`）。

```
$ pnpm exec tsx runtime/tmp/round4/probe.ts
multiline-flow-preserves false | ... replaces row "session-query-sqlite" config wholesale
    and drops upstream key(s) openAt, path ...
escaped-key-clobber     true  | (no error)
anchor-alias-preserves false | ... drops upstream key(s) openAt, path ...
                            | ... typert-loader ... drops upstream key(s) packages ...
```

三份输入都是合法 YAML（宿主 `parseEntryYaml` 的 `schema: 'core'` + `!!js` 可读）：

```yaml
# 1) 多行 flow mapping，两个上游 key 都在（旧扫描器还是报 drop）
- id: session-query-sqlite
  config: {
    path: ':memory:',
    openAt: never
  }

# 2) 转义后的 key 解码就是 config（旧扫描器看不见，漏放）
- id: session-query-sqlite
  "conf\u0069g":
    path: ':memory:'

# 3) anchor + alias 引用一份完整 config（旧扫描器当空 config，错杀）
- id: session-query-sqlite
  config: &cfg
    path: ':memory:'
    openAt: never
- id: typert-loader
  config: *cfg
```

含义：**同一套 195 行矩阵防不住三个形状**：两个合法 pack 被错杀、一个丢上游 key 被漏放。矩阵是「已想到的输入」，不是「YAML」。
旧扫描器的 `isRowLevelEntry` 还靠最近的低缩进行判断 `- id:` 是 row 还是 config.plugins 里的数据 —— 这也是一份用缩进当 grammar 的影子规范。

## 4. 宿主怎么读同一份文件：`yaml` core + `!!js`，不是 regex

- `vendor/dsh/vendor/include/src/index.ts:34-36`：`const yamlOptions: SchemaOptions = { schema: 'core', customTags: [JsExpr] }`。
- 同文件 `:53`：`export function parseEntryYaml(content: string): unknown`（`parseDocument(content, {...yamlOptions, lineCounter})`；errors+warnings+unresolved alias 的第一条抛出；空文档 → `undefined`）。
- `vendor/dsh/packages/boot/app-boot/src/index.ts:595,664` 调 `parseEntryYaml(content)`（`loadOptionalPatches` / `loadOverlayPatches` 的 patch 列表）。
- `vendor/dsh/vendor/include/package.json:38`：`"yaml": "^2.9.0"`（其 node_modules 装 2.9.1）。
- 宿主 patch 里确实有 `!!js`（如 `vendor/dsh/packages/bundle/web-app/presets/standard.patch.yml` 的 `disabled: !!js ...`），所以 custom tag 不是可选项。
- 已有 imports：`probes/eval/*` 直接从 `vendor/dsh/.../lib/index.js` import，说明 dev 侧引用 vendor 已有先例；本轮用 `yaml` 包 + 同 options（不复制 `parseEntryYaml` 的逻辑），语义与宿主等值。

## 5. 复现命令

```sh
cd "$(git rev-parse --show-toplevel)"
git rev-parse --short HEAD                       # f6c06737a
ls _backlog/_archive/bugs/*.md | wc -l          # 65
wc -l checks/gates/pack.ts                      # 820
pnpm exec tsx runtime/tmp/round4/probe.ts       # 三形状的 false/true/false
grep -n "yamlOptions\|parseEntryYaml" vendor/dsh/vendor/include/src/index.ts
```
