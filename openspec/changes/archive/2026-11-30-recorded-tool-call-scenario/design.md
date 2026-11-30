# Design

## Context

回放驱动已经能真启动 vendored DSH CLI、装 pack、挂 `llm-replay`、跑一个 Lead 回合并从磁盘 session log 读回组装结果。缺的是把"读回来的东西"从"包含某几个子串"提升到"与提交的期望逐字相等"，以及让场景目录本身是 DSH 能解析的资产。录制发生在 2026-11-13，此后 `lead` persona 改过两轮：录制流仍然有效（答案照常回放），但**当时的 prompt 与今天不同**——这正是 DSH 区分 `replay` 与 `refresh` 的场景。

## Goals / Non-Goals

**Goals.** 组装后的模型输入逐字可比；场景目录是闭集可解析的资产；回放组合不受标题竞态影响；结构规则有毫秒级守卫与负控。

**Non-Goals.** 不重录模型流；不改 persona/skill/工具；不做工具调用场景（需密钥，T-027）；不引入 `workspace.expected`（本场景不写工作区）。

## Decisions

**D1. prompt 只钉稳定段，尾部运行时上下文排除；skill 目录另钉一条 user message。**
组装 prompt 的尾部是 DSH 的运行时上下文（checkout 路径、GUI URL、浏览器事实）——环境绑定，换机器就不同。DSH 自己的归一化也把这一类文本 tokenize 掉。因此 sidecar 存"到 `The runtime context names the DeepSeek Harness implementation checkout.` 之前"的全部文本，测试按同一标记切分后逐字比对，并断言尾部该标记存在。钉住的是本仓控制的面（harness 前言、persona、workspace 指令、工具使用规则），不是机器事实。

**D2. 三个 sidecar 都由 `refresh` 生成，不手写。**
录制流有效而 prompt 已漂移时，正确动作是 DSH 的 `refresh`：按今天的组装重写期望，人工 review diff。实现为 `BSIM_SNAPSHOT_REFRESH=1` 下写三个 sidecar（prompt 稳定段、工具 schema、skill 目录）并打印它们的路径；CI 永不设置。手写 sidecar 会让"期望"变成"我以为的期望"，而不是"组装真的产出的东西"。

**D2b. skill 目录单独成一条 sidecar，因为它不是 system prompt。**
DSH 的 `tool-skill` 把 `<system-reminder>` + `<available_skills>` 作为**user message** 注入（`vendor/dsh/packages/skill/tool-skill/src/index.ts`），workspace 指令同理。把那一段排除在 prompt sidecar 之外、单独钉一份，才既能钉住 skill 描述，又不把运行时上下文卷进来。读者若只钉 system prompt，任何 skill 描述改动都会静默通过。

**D3. 结构守卫与行为守卫分家。**
`snapshot-manifests.spec.mjs` 只读文件系统与 manifest（毫秒级，spec 车道）：闭集解析、世代命名与 header 一致、pin owner 唯一且带 sidecar、`workspace.final` 必须配 oracle、未知键被拒、sidecar 非空壳、回放组合禁 title LLM。`recorded-turn-replay.e2e.mjs` 负责真回放与逐字比对（秒级）。分开的理由是失败信息质量：结构问题不该表现为一次 7 秒回放的断言差异。

**D4. 工具 schema 用深相等，不用名字集合。**
`tool-schemas.expected.json` 存 `{initial: [...], changes: []}`（DSH 的 sidecar 形状）。深相等意味着新增/删除工具、改 description、改参数 schema 都会红；只比名字会漏掉"工具还在但模型看到的参数变了"——那是台阶五最典型的漂移。

**D5. `*.expected.md` 退出文档链接扫描。**
被钉住的 prompt 里含有 prompt 自身教导的示例图片链接（描述加一个尖括号占位路径）。它不是文档，是数据；`docs-links` 的扫描面加一条按文件名后缀的豁免，比给 prompt 加 `<!-- -->` 屏蔽更诚实。

## Alternatives

- **钉整份 prompt（含运行时上下文）。** 否决：换机器/换 checkout 路径必红，且红的原因与行为无关。DSH 的归一化正是为此存在。
- **只钉 persona 子串（现状）。** 否决：23 个工具的 schema 一个字节没钉；`skill` 目录、工具使用规则、workspace 指令全在盲区。
- **手写 sidecar 或从 fixture 里抽旧 prompt。** 否决：fixture 的 prompt 是 2026-11-13 的 persona，与今天不符；从旧 fixture 抽会立刻红且给出错误的方向（暗示应当回滚 persona）。
- **把结构守卫塞进回放 e2e。** 否决：秒级测试承载毫秒级规则，失败定位差，且 CI 里更贵。
- **用 `assertConsumed()` 代替逐字比对。** 否决：它只证明"录制脚本全被消费"，不证明模型输入是什么；两者是不同断言，前者可另加（本变更不加）。

## Risks / Trade-offs

- **逐字断言对 persona 编辑更敏感**：任何措辞改动都会红。这是有意的——它把"改了 prompt"变成一次显式的 refresh + review。
- **refresh 会掩盖退化**：如果没人看 diff，换个词就绿了。缓解：`snapshots/AGENTS.md` 要求每个 refresh diff 人工过目；refresh 只在本地显式开启。
- **`docs-links` 的豁免是后缀级**：任何 `*.expected.md` 都不再被扫。可接受：`*.expected.*` 在本仓的语义就是"期望输出"，与 DSH 的 `*.expected.e2e.ts` 同源。
- **稳定段切分依赖一个 DSH 字面量**：该句由 DSH 持有，若 DSH 改写它，测试会因找不到标记而红，而不是静默通过——失败方向安全。

## Migration Plan

1. 先加结构守卫与逐字断言（红：无 manifest、无 sidecar）。
2. 写 manifest 与 `refresh` 生成 sidecar；review diff（确认差异只是 persona 演进）。
3. 加 title LLM 禁行与守卫。
4. `pnpm test:census`、`pnpm verify`、`pnpm test` 绿后归档。

## Open Questions

none.
