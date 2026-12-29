# Design

## Context

- Touched plane: deterministic software plane（dev 侧 `checks/gates/pack.ts` 的 YAML 读取 + 测试 + 依赖登记），不触 model-visible agent plane、产品运行时与 `vendor/dsh`。
- Evidence: 第三轮 `input-space-matrix` 升格后、2026-12-25 同一天仍开 6 张 `handwritten-yaml-rewrite` bug（BUG-1173/1174/1175/1196/1197/1198），修复资产 `tests/checks/gates/round8-pack-gate-truth.test.ts` 195 行；`checks/gates/pack.ts:70-386` 仍是 317 行按缩进猜 YAML 的扫描器；三形状实测见 research evidence §3。
- Checked rejected: `R-003`（只约束 `packages/bizsim-pack` 的运行时依赖 → 根 devDependency `yaml` 不触；Pack 运行时零依赖不变）、`R-060`（静态 Bash 仿真，无关）、`R-015` / `T-034`（可学习面文案，无关）、`R-040`（单一事实源，本 change 正是把 YAML 语义 return 给 host owner，正向支持）。未命中禁止项。
- 宿主对齐：`vendor/dsh/vendor/include/src/index.ts:34-36` 的 `yamlOptions = { schema: 'core', customTags: [JsExpr] }`，`:53` 的 `parseEntryYaml`；`app-boot/src/index.ts:595,664` 用它读 patch。`vendor/dsh/vendor/include/package.json:38` 依赖 `yaml: ^2.9.0`。

## Goals / Non-Goals

- Goals: pack gate 用 `yaml.parseDocument`（core schema + `!!js` custom tag）结构读取 patch；删掉手写扫描器；对三个已知合法 YAML 形状与无效 YAML 有可证伪测试；defect-family owner 归位。
- Non-Goals: 不改 product spec / prompt / skill；不改 `probes/eval` / oracle / legacy；不碰 `vendor/dsh`；不新增 gate；不做 Phase B/D/E；不改变 pack gate 对既有合规形状的判断。

## Decisions

1. **单一 parser owner：`yaml`（与宿主同一个包族、同 `schema: 'core'`、同 `!!js` custom tag）。** 在根 `package.json` 添加 `yaml` devDependency；lockfile 已有 2.9.0/2.9.1，无新包家族。`yamlOptions` 的 `customTags` 形状取宿主 `JsExpr` 的 `resolve`（`!!js` → 一个对象节点，不执行）；不需要复制 `parseEntryYaml` 的全部逻辑（unresolved alias 检查可按 `document.errors/warnings` 的第一条报错）。
2. **结构定义 row**：`parseDocument(...).toJS()` 后，顶层是数组才合法（非数组 → gate error）。根数组里带 string `id` 的对象 = top-level row（替换行）；对象上的 `insert` 数组里带 string `id` 的对象 = declared row；递归只沿 `insert` 数组走，**绝不**把 `config.plugins` 里带 `id` 的对象当 row（旧 `isRowLevelEntry` 的缩进猜测删掉）。
3. **config 语义按结构保真**：row 有 own `config` 属性 → `config` 是对象则 `Object.keys` 为 key 集合（数组/scalar/null 视为空集合）；没有 `config` 属性 → 不影响之前的值；同一 id 后出现带 `config` 的行覆盖之前（last-wins），与旧注释语义一致。顶层 / `insert` 的 `topLevelOnly` 过滤照旧用于 pack patch（只检查顶层替换行）与 vendor patch（全部行）。
4. **`collectPatchHostPackages` 结构遍历**：递归所有 object 的 `name` 键，只收 string 且匹配 `@deepseek-ai/...` 的值后 `toRootPackageName`；`!!js` 的 `{__jsExpr}` 对象不是 string，不收（与旧 regex 不匹配 `!!js` 等价）。
5. **parse 失败 = gate error，不是 crash / 不是静默跳过**：`document.errors`/`warnings` 第一条作为 `bundle patch <rel> is not valid YAML: ...` 的 error 进入 `errors`；host 的 `parseEntryYaml` 同样把 errors/warnings 第一条抛出，行为同向。
6. **不动 defect-class 规则**：`input-space-matrix` 在 round 3 合法是另一个治理问题；本 change 只把 `handwritten-yaml-rewrite` 的 `owner` / `asset` 补成真实 owner（`checks/gates/pack.ts`、新测试），`roundDates` 不改。
7. **不新增 adapter seam**：`pack.ts` 内部函数保持签名（`collectRowIds` 等），结构读取集中在模块内；没有对外 API 改名，不需要 spec delta（skip_specs）。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `checkPatchRowIds` / `collectRowConfigKeys`（pack gate 的 YAML 读取） | 无 `config` 字段的 row 不改变之前的 config；无 `id` 的条目不是 row；无 top-level 替换行则无 config-clobber 检查 | YAML parse error / 顶层不是数组 → 一条 gate `error`（fail-closed）；`!!js` 按对象节点保留，不当 string | 既有 6 个 round8 形状（block scalar、list-valued config、flow、quoted key、duplicate rows）仍按 last-wins 与结构检出 | 结构定义 row：根数组 `id` = 替换行，`insert` 数组 `id` = 声明行，`config.plugins` 的 `id` 不是 row；锚点/别名的 config 解析为对象 | N/A：静态 repo gate（无 session 状态） | 修好 patch 文本 → 同一命令重跑转绿；无持久状态 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `checkPack` 的 patch 文件读取 | `isRegularFile` 用 `lstat` 拒绝 symlink（不变） | 读取失败仍是 fail-closed（异常让 gate 报错，不静默通过；本次未扩大此路径） |

## Alternatives

- 继续加输入矩阵（`input-space-matrix` 再来一轮）：拒绝——6 张同日 bug + 3 个新形状已证明矩阵永远不如标准格式全集；它没有删掉影子规范。
- 只修三个新形状（再补三个分支）：拒绝——还是 317 行扫描器，下一形状再来一张 bug。
- 让 checks import `parseEntryYaml` 的 vendored TS 源：不选——耦合 vendor 内部源路径（vendor 是只读钉版本，跨版本路径不稳）；用同一个 `yaml` 包 + 同 options 已等价。
- 用 `js-yaml`：不选——宿主用的是 `yaml`（eemeli），语义/选项不同源；同包族才能对齐 `!!js` 与 core schema。
- 改 `defect-class` 把 `input-space-matrix` 在 round 3 禁掉：不选——治理规则变更另议；本 change 只收掉实际后果。
- Promote to openspec/rejected/: no (local implementation choice; R-003/R-040 already cover it; no new rejected route)

## Risks / Trade-offs

- `yaml` 的 `parseDocument` 默认 `uniqueKeys` 更严格：重复 mapping key 会进 `document.errors` → 以前扫描器可能视而不见。这是宿主 `parseEntryYaml` 同样会拒绝的输入，属同向更严；测试锁定「重复 top-level row 是 YAML 数组的重复元素，不是 mapping key 重复」，仍合法。
- `!!js` custom tag 若只写 `resolve` 会不会触发 parse warning（未知 tag）需实跑确认；按宿主 `JsExpr` 形状写。
- `toJS()` 对极大/循环 alias 的解析性能与 `document.errors` 的 warning 集：与单文件 patch 规模（vendor 最大 ~池百行）相比可忽略；测试覆盖。
- `collectPatchHostPackages` 从 regex 改为结构遍历可能少收以前被 regex 误收的东西（如注释/block scalar 里的文本——本来就不该收）；现有测试会验证预期集合。
- `package.json` / `pnpm-lock.yaml` 的 root 变更触 `root` gate 的 registry 行（已有 `package.json` / `pnpm-lock.yaml` 行，不需要新行）。`pnpm install --frozen-lockfile` 必须过。

## Migration Plan

none（不迁移数据、不改 schema 版本；没有 persisted 产物变更）。

## Open Questions

none
