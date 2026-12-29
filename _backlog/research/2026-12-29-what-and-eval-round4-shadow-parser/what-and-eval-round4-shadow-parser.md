---
topic: what-and-eval-round4-shadow-parser
intent: 回答第三轮里 handwritten-yaml-rewrite 的 input-space-matrix 升格为什么没有止住复发：同一天 6 张 bug 全部落在 checks/gates/pack.ts 的手写 YAML 扫描器；论证第 4 层是删掉影子解析器、交回宿主同款 yaml 解析器，并给出可证伪的最小 change。
---

# 06 第四轮剥洋葱：第三轮升格只加了输入矩阵，没有删掉影子 YAML 解析器

> 时点：2026-12-29，HEAD `f6c06737a`（第三轮 `public-seam-skills` 收口之后，live backlog 为空）。
> 前三轮：[一轮](../../_archive/research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md) · [二轮](../../_archive/research/2026-12-28-what-and-eval-round2-root-remediation/README.md) · [三轮](../../_archive/research/2026-12-28-what-and-eval-round3-unanswered-ask/README.md)。
> 本文**不复述**前三轮已落地或已提过的结论；§1 是防重复清单，§2 起才是第四层。

## 0. 一句话判断

**第三轮真正没做对的是「升格」的对象：`input-space-matrix` 把同一个影子 YAML 规范铺成了 195 行测试矩阵，却没有删掉那个规范本身——`checks/gates/pack.ts` 里 317 行手写 YAML 扫描器。** 只要 pack gate 继续用自己的 YAML 语义读 patch，每个合法的 YAML 新形状就是一个新 P1 的入口：**我们给 YAML 造了第二个 parser，而不是 YAML 没有标准。**

第四层是 **single-owner**：交回宿主读取 patch 用的同一 `yaml` 解析器（core schema + `!!js`）与 `parseEntryYaml` 的语义，把 `checks/gates/pack.ts` 的扫描器整段删掉。这不是「换一个库」的品味问题，是 06 里「公开 seam 就是测试表面」「一个事实一个 owner」在仓库自身门禁上的直接推论。

## 1. 不重复：前三轮已经做到哪

| 轮 | 已落地 | 结果 |
|---|---|---|
| 一轮 Wave 1–4 | eval 接线、agent UX/schema、深 seam SCC、测试替换 | 真模型 organic `4/21 → 6/21`；结构工厂被点名 |
| 二轮 Phase A1 | `organic-eval-oracle-truth`：面板格式、basis 行号锁、explain 读源口径；gold 走 canonical writer | 静态重分级 `6/21 → 10/21`；未重跑真模型 |
| 三轮 | `eval-pending-ask-terminal`；`public-seam-cli`；`public-seam-skills` | 把 pending ask 当合法终态；补 CLI/skill 的 WHAT 载体 |
| 二轮 Phase B–E | 只躺在归档研究里，无 live 卡 | 本轮不重开大蓝图（见 §7） |

前三轮**从未碰** `checks/gates/pack.ts` 里的 YAML 解析；二轮 `Phase C` 提过一次「`checks/gates/pack.ts` 换真实 YAML 解析器」，但那只是蓝图（无 live 卡），且当时把它当作「手写解析器 bug」的局部修补，**没有**指出第三轮 `input-space-matrix` 的升格为什么反而把它盖住了。

## 2. 新证据：第三轮自己用 `input-space-matrix` 升格，同一天又被 6 张同类 bug 打脸

`_backlog/_archive/bugs/` 里 `family: handwritten-yaml-rewrite` 且在 2026-12-25 开的卡共 **6 张**（全库 65 张热窗 bug 的 9.2%；`source: gate` / `toolchain` 合计 23/65，仍是大头）：

| bug | 症状（一句话） | 严重度 |
|---|---|---|
| BUG-1173 | config 里的 list 字段清空整张 key 集合（`preset-standard` clobber 被放过） | P1 |
| BUG-1174 | flow-style 的 config/row 看不见 | P1 |
| BUG-1175 | vendor 行与 preset 行重复时取 union（last-wins 假象） | P1 |
| BUG-1196 | block scalar 里的 `config:` 被当成真 config（合法 pack 被错杀） | P2 |
| BUG-1197 | 重复顶层行 union 掩盖最后一行（被放过） | P2 |
| BUG-1198 | quoted `"config"` key 不可见（被放过） | P2 |

六张卡同一天、同一文件（`checks/gates/pack.ts`）、同一 `fix: round8-pack-gate-truth`、同一个**第几轮: 3 / 升格: input-space-matrix / 升格资产: tests/checks/gates/round8-pack-gate-truth.test.ts（195 行）**。也就是说：

- **这不是「还没遇到」。** 第三轮已经按缺陷类账本要求「升格」了；它选择的是把输入空间再铺大一圈（block scalar、list-valued、flow、quoted key……），并把这 195 行矩阵当成「类级资产」。
- **它没有删掉那个事实。** 「共同契约」写的是 *reads YAML row configs structurally*；实现仍是 317 行按缩进/行猜形状的扫描器（`checks/gates/pack.ts:70-386`，HEAD `f6c06737a`）。每补一个形态，只是一条新分支 + 一个矩阵点。
- 缺陷类注册表里 `handwritten-yaml-rewrite` 的 `owner` 仍写着 `packages/bizsim-pack/scripts/bsim/profile-patch.ts + src/host/credentials.ts`、`asset` 仍指向 12-21/12-23 的旧资产；**6 张新卡的真实 owner `checks/gates/pack.ts` 没有进登记**。注册表自己也在说旧故事。（一句话：**升格没有改变 owner，只改变了测试数量。**）

## 3. 第四层：`input-space-matrix` 对一个影子规范是死路

我在 HEAD 上用同一个 fixture 机制跑了 3 个**合法 YAML** 形状（脚本见 evidence §3，都是宿主 `parseEntryYaml` 能读的 YAML 1.2 core + `!!js`）：

| 形状 | 手写扫描器 | 应该 |
|---|---|---|
| 多行 flow 映射，保留 `path` + `openAt` | `ok=false`，报 drops `openAt, path`（**错杀**） | `ok=true` |
| `"conf\u0069g"`（解码后就是 `config`）只带 `path` | `ok=true`（**漏放**，丢 `openAt` 没人发现） | `ok=false` |
| anchor `&cfg` + alias `*cfg` 引用完整 config | `ok=false`，报 drops（**错杀**） | `ok=true` |

这三个形状都不在 195 行矩阵里。**问题不是矩阵不够大，而是它永远不够大**：YAML 是活规范（缩进、flow、block、anchor/alias、转义、tag），手写扫描器每挡一次就要猜一次边界；而宿主已有一份被 `vendor/dsh` 用的 `yaml` parser——读同一个文件的**第二个语义**就是第二个 owner。

06 的原文（`what-to-evaluate.md`）说：*rewrite the implementation and the tests stay green*；`what-to-build.md` 说：*先锁公开 Seam 与 Schema，内部实现全权自治*。门禁的「公开 seam」就是**文件里的 YAML 语义**。要守的是「这份 patch 会丢掉上游哪个 key」，不是「用缩进扫描怎么拼出这一行」。**我们要删的是规范的第二份拷贝，而不是再写第 6 个补丁。**

还有一条道德：`撤销一个门禁的假设` 比 `加 10 个输入用例` 更便宜。`input-space-matrix` 是合理的升格，但对**标准格式的影子解析器**它不是 class-level——因为 class 是「手写 YAML 解析器」本身，不是「我们还没见到的那个输入」。

## 4. 根因：同一份 host 契约有两个 owner

- 宿主读取 loader patch 用 `parseEntryYaml`（`vendor/dsh/vendor/include/src/index.ts:53`，`yamlOptions = { schema: 'core', customTags: [JsExpr] }` 在 `:34-36`），`app-boot` 在 `:595`/`:664` 调用它 —— 用它自己的 `yaml` 依赖（`"yaml": "^2.9.0"`）。
- 我们 `checks/gates/pack.ts` 用 317 行自写扫描器（函数链见表）复刻了一套更弱的语义。
- `yaml` 已经在 `pnpm-lock.yaml` 里（2.9.0 与 2.9.1 都已存在），加它到根 devDependencies **不引入新的包家族**；并且这是 dev 侧 `checks/`，不触 `R-003`（只约束 `packages/bizsim-pack` 的运行时依赖）。
- 证据：06 的「一个事实一个 owner」在这里的读法是 **same parser as host**，并给它一个 differential/regression 用例；不是再写一个小解析器。

## 5. 本轮的最小 change：single-owner

拟名 `pack-gate-yaml-single-owner`（skip_specs；只动 dev 侧 gate 与它的测试/依赖登记）：

1. 根 `package.json` 加 `yaml`（devDependency），`pnpm-lock.yaml` 随之。
2. `checks/gates/pack.ts`：删除 `stripUnquotedComment` / `collectPatchHostPackages` 的行扫描，`collectRowIds` / `collectRowConfigKeys` / `vendorWebRowIds` / `vendorWebRowConfigKeys` 改为基于 `yaml.parseDocument(patchText, { ...hostOptions })` 的结构读取；`!!js` 用与宿主同形的 custom tag 解析；YAML parse error 作为 gate error 报出，不裸崩。
3. **行/插入行的定义**落到结构上：根数组里带 `id` 的对象是 top-level row；`insert` 数组里的对象是 declared row；`config.plugins` 里带 `id` 的对象**不是** row（旧扫描器靠缩进猜的 `isRowLevelEntry` 语义写成结构判断）。
4. 记下宿主对齐的证据：`yaml` core schema + `!!js` 自定义 tag，`customTags` 与 `parseEntryYaml` 同形。
5. 新测试 `tests/checks/gates/pack-yaml-parser.test.ts`：先把 §3 的三个形状固化为 red（多行 flow / 转义 key / anchor-alias），再验证结构语义（insert vs config.plugins、last-wins、撤销 list clear 等沿用 round8 的已有断言）；把「YAML 语法错 → 一条 gate error」也测上。
6. 数据：`probes/analyze/defect-families.json` 的 `handwritten-yaml-rewrite.owner` 与 `asset` 补上 `checks/gates/pack.ts` 与本轮测试（不改旧 `roundDates`）。
7. 明确不做：不动宿主 `vendor/dsh`；不动 `R-003` 的 pack 运行时依赖；不动 `probes/eval`、oracle、legacy；不重新开 Phase B/D/E；不新增 gate；不改 product spec / prompt / skill。

**验收（可证伪）**：`checks/gates/pack.ts` 内不再有行扫描器；§3 的三条新测试在旧实现上红、在新实现上绿；原 `round8-pack-gate-truth.test.ts` 与 pack 相关 gate 全绿；`pnpm verify:fast`、`openspec:check` 绿；diff 内 `checks/gates/pack.ts` 净行数明显下降（317 行扫描器被约 80-120 行结构读取替代）。

**没有做的事 / 未证明**：没有跑真模型（`probes/eval` 不在本 change；无凭据）；不宣称 bug 总数会立刻下降（只证明这类「第二份 YAML 规范」被删除，形状不再可能从缩进猜测里漏出）；没有动缺陷类升格规则本身（`input-space-matrix` 在 round 3 的合法性是另一个治理问题，本轮只把它的一个实际后果收掉）。

## 6. 与 06 的对照（这一轮剥的是哪一层）

- 一轮是「量尺坏了」；二轮是「量尺的 oracle 是 HOW / 工厂还在」；三轮是「量尺的世界里没有人」。
- 四轮是「**量尺自己也是手写的**」：门禁要读懂一个标准格式，却自己又发明了一份格式的语义。这一层属于「硬功夫没做对」，但根是 06 的 owner 纪律：公开 seam 由宿主拥有，我们只断言行为（drop 了哪个 key），不复刻语义。
- 它不是再一个 `--ablate` prompt 或新 gate；它删掉 317 行 + 第二份规范，并给「第三个同类补丁」关上门（`differential-oracle`/`single-owner` 才是 class-level 的升格）。

## 7. 本轮明确不重开

二轮 Phase B–E 的大蓝图保持归档状态：`lead` 裸 `tool-bash`/5,079 行静态 shell（Phase B）、`decode` 原语（Phase C2）、`openspec.ts` 2,156 LOC 流程瘦身/31 个 `roundN-*`（Phase D）、`--ablate` 瘦身/L4（Phase E）。它们仍无 live trigger；本轮不借“剥洋葱”之名一口气全开。若本轮 single-owner 落地后有力气，只按同一「删第二份事实」的准绳挑下一个，不先承诺数量。
