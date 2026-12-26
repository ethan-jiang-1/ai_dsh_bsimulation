---
status: 已结
opened: 2026-12-26
type: Feature
review: agent
reviewed: 2026-12-26
reviewer: subagent:3ee74dae-84ab-455a-8ac7-f48d7009cfca
review_note: Independent re-review PASS_WITH_NOTES (0 Critical/High/Medium after post-review hardening). AC1: tests/contracts/cockpit-client.spec.ts, runtime/e2e/ia1-sighting/report.json; AC2: tests/contracts/dsh-whole-client-assembly.vitest.ts, runtime/e2e/ia1-specimen-sighting/report.json; AC3: tests/contracts/dsh-whole-client-assembly.vitest.ts, runtime/e2e/ia1-specimen-sighting/report.json; AC4: tests/lib/cockpit/specimen.spec.ts, runtime/logs/specimen-falsifier-red.log, runtime/logs/specimen-falsifier-green.log; AC5: tests/lib/method/calc.spec.ts, tests/contracts/owner-pair-parity.spec.ts, tests/contracts/cockpit-studio.spec.ts, runtime/e2e/ia1-specimen-sighting/report.json; AC6: runtime/reports/verify/2026-12-26T04-35-00-221Z.json, runtime/reports/e2e/page-evidence.json, runtime/e2e/ia1-specimen-sighting/report.json.
---

# Issue: UX v9 · IA-1：极净主台 + 左下角「推演原理与示例」→ 独立页

> 研究来源：[首访体验研究](../research/2026-12-26-first-run-trust-and-brand-ux/README.md) · [交互原型](../research/2026-12-26-first-run-trust-and-brand-ux/ux/index.html)

## 问题与期望结果

经营者还没提交商业计划时，需要先弄明白工具做什么、数字从哪里来、自己能核对什么。当前中文侧栏只显示 `BizSim`；`runSampleDemo()` 调用 `inputActions.submit()`，看示例和发起正式推演没有分开。

**2026-12-26 Owner 确认按 IA-1 定稿推进落地。** 以链接原型的工作台和独立页为验收基准。「极净」指不在主台堆原理说明，不是重做首页。保留「商业推演工作台」、工作区与推演节奏、幕僚接待台三张卡、文件提示及原生输入框。原型实验工具条、透视开关和模拟状态不进入产品。

## 方案与取舍

- 原理入口不挤占常用导航。工作区一行保留「怎么推演的？」轻链，设置上方入口首次带静态小点，看过或已有案件后去掉高亮和小点。第三张卡直接看成品示例。
- 原理页用「这家咖啡店能在 14 个月内回本吗？」串起依据、算账、分歧、拍板四步，默认第二步。看示例不提交草稿、不生成案件。示意数据和真实档案分开标明；不承诺耗时、预测准确率或正式推演的本地处理范围。
- [现行首屏契约](../../openspec/specs/cockpit/ui/spec.md#L181-L208)要求第三卡提交和副标题下单列路线。第一片同时替换这两条：路线并入一句副标题，第三卡直达明确标注的静态示例结果，不假装有滑块。第二片接入只读决策台，不能以静态页代替最终验收。
- [现行 UI 契约](../../openspec/specs/cockpit/ui/spec.md#L149-L174)包含三张接待卡和限定公式。保留单文件、资料夹和想法的原生入口；不能把研究原型的简化公式复制进客户端。无会话时 `conversation.hero.options` 可能不渲染，须验证冷启动备用入口。
- 对照 [拒绝路线](../../openspec/rejected/cockpit.md#L11-L81)及[触发器](../../openspec/triggers.md)：R-037–043 禁止客户端写案件、扫盘、接管输入区、影子试算、并行建案、劫持品牌与右栏等。R-044 要求按路径读取时校验合法运行包并防越界，不代表已支持随包样本；R-045 限制案件发现范围，示例不能混入个人历史。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/ui/spec.md`, `openspec/specs/cockpit/projection/spec.md`, `openspec/specs/artifacts/scenarios/spec.md`
- 入口: `sidebar.brand.name`、`sidebar.footer.action`、空白 Lead 会话可用的原生提示槽、注册的 `main` 面板和只读样本投影。
- 看到: 原工作台三卡与输入区保持原位；独立页四步切换、三栏拆解；示例决策台可核对回本条件；返回保留原会话和草稿。
- 反例: 收起侧栏后入口消失；预览触发提交、建案或写盘；把目标当作事实、把月毛利扣固定费用当作净现金流；示例不可用时展示编造结果。
- 证据面: `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、样本校验与投影边界测试、隔离 GUI 的首访与返回路径、`pnpm verify`。
- 明确不做: 不改 `vendor/dsh`，不改页面标题或右栏指南，不另建输入框、试算引擎或案件入口，不让示例自动开始正式推演。

## 验收标准

- **AC1**：中文展开态单行「商业推演 · BizSim」，英文 `BizSim`，折叠态只留图标；同步 `cockpit-copy` 及双语词典，使用宿主主题变量。
- **AC2**：主台按原型保留计划书／文件夹、商业想法、成品示例三卡，前两卡和单文件上传保持原生行为。设置上方入口常驻，首次提示看过即退；图标有可访问名称。冷启动、无案件、已读、已有案件、折叠及 390px 窄屏均有可用入口。
- **AC3**：原理页四步可用键盘切换，桌面三栏「输入 → 推演 → 交付」，窄屏按阅读顺序排列。第三卡直达示例结果。空草稿、已有文字及附件、输入受限时预览均不触发填入或提交、不调用模型、不写工作区。返回原会话，草稿与附件不变；无会话不因预览建会话。
- **AC4**：原生只读样本须通过 `bsim check`、打包和投影验证，覆盖无效包、路径越界与符号链接逃逸；不注册为个人案件。读取方式须经契约验证，不预设新端点。
- **AC5**：交互试算仅复用经验证的原生能力。按研究口径，日均 240 杯对应月毛利扣固定费用 44,808 元、静态回本约 19 个月；151 杯覆盖固定费用，271 杯未达 14 个月目标，272 杯达标。缺少原生公式支持时不得冒充可交互，须先解决契约缺口再验收。
- **AC6**：隔离 GUI 实测中英文、明暗、窄屏、键盘往返和草稿保持；执行 `pnpm build:pack`、`pnpm test:client:whole`、`pnpm test:page:dsh` 及 `pnpm verify`。原型检查不能替代生产验收。

## Change map

- change_count: 3
- changes: brand-bilingual-and-anti-magic-hero, unit-payback-closed-formulas, native-readonly-specimen-case
- why_this_many: 首片完成品牌、主台、入口和可独立阅读的示意推导；第二片补齐 AC5 所需的四条闭式单店回本公式契约；第三片验证随包样本、受控只读投影和原生交互视图。
- not_split_because: 入口与说明须同时可用；闭式公式契约独立归属 `artifacts/scenarios` 以满足增量上限；样本、投影和原生视图作为同一条只读路径验收，避免出现死链。
- landing_order: brand-bilingual-and-anti-magic-hero → unit-payback-closed-formulas → native-readonly-specimen-case

## 交付与证据边界

- 第一片：AC1–AC3、AC6 的工作台与原理页路径。用定稿对照 1280×800 和 390×820 的产品截图；记录往返前后会话、文字、附件及零提交证据。此片归档后本卡仍待落地。
- 第二片：AC5 的原生闭式单店回本公式契约（`unit-payback-closed-formulas`），核对 `44808 / 18.97 / 151 / 272` 及单位/域校验。此片归档后本卡仍待落地。
- 第三片：AC4–AC5、AC6 的完整回归（`native-readonly-specimen-case`）。示例决策台三项联动（日均杯数、每杯售价、月固定成本），重置回 240 杯、26 元、7.5 万元。核对 150/151 杯、271/272 杯两组边界，样本无效时只展示静态推导。完成三片并逐条给出证据后方可关闭。

## 落地关联

- change: `brand-bilingual-and-anti-magic-hero` (archived 2026-12-26)
- change: `unit-payback-closed-formulas` (archived 2026-12-26)
- change: `native-readonly-specimen-case` (archived 2026-12-26)

## AC1–AC6 验收对账

| AC | 结论 | 对应变更 / 提交 | 实测证据与坐标 | 说明 / 已知边界 |
|---|---|---|---|---|
| **AC1** | 通过 | `brand-bilingual-and-anti-magic-hero`（`439d25a0` / 归档 `82dccd42`） | `cockpit-client.spec.ts`；`runtime/e2e/ia1-sighting/report.json`；`runtime/e2e/ia1-specimen-sighting/report.json`（zh `商业推演 · BizSim` / en `BizSim` / 折叠态仅留图标） | `cockpit-copy.md` 与双语词典已同步，使用宿主主题变量；示例档案正文随 `state.json` `language: "zh"` 保持中文，UI 外壳与指标标签/横幅已完整英文化（`hasLeakedKey: false`, `bannerHasCjk: false`）。 |
| **AC2** | 通过 | `brand-bilingual-and-anti-magic-hero`（`439d25a0` / `82dccd42`）+ `native-readonly-specimen-case`（本变更） | `runtime/e2e/ia1-sighting/report.json`；`dsh-whole-client-assembly.vitest.ts`；`runtime/e2e/ia1-specimen-sighting/report.json`（`entryUsed: "card3"`） | 保留原三张接待卡与原生输入区；设置上方入口常驻，首次小点看过/有案即退；覆盖冷启动、折叠及 390px 窄屏。 |
| **AC3** | 通过 | `brand-bilingual-and-anti-magic-hero`（`439d25a0` / `82dccd42`）+ `native-readonly-specimen-case`（本变更） | `dsh-whole-client-assembly.vitest.ts`；`runtime/e2e/ia1-specimen-sighting/report.json`（`draftPreservation: { typed: true, preserved: true, closedViaEscape: true }`, `runsUnchanged: true`） | 四步键盘切换与 `Escape` 返回经验证；预览与试算零提交、零建案、不改草稿与附件。 |
| **AC4** | 通过 | `native-readonly-specimen-case`（本变更，复审 `subagent:3ee74dae-84ab-455a-8ac7-f48d7009cfca` `PASS_WITH_NOTES`） | `tests/lib/cockpit/specimen.spec.ts`（3/3 PASS：14 门校验、路径脱敏、无宿主机路径/OS errno 泄露、穿越/符号链接/重复参数/`specimen+session` 绕过 `agents.get`/损坏 `state.json`/非法 `drivers` 拒绝、`Cases` 隔离、保持 10 条路由）；`pack-artifact` & `pack-install` 均 PASS；`runtime/logs/specimen-falsifier-{red,green}.log`（篡改 `RC=1` → 还原 `RC=0`） | 无新增 HTTP 端点；`FINAL` 链接指向 `bizsim/final?specimen=cafe-payback`；`specimens/cafe-payback/` 无 `runs/` 残留、无 `bin/bsim.mjs`（保留 `structure.ts` 所需的只读 `bin/bsim` stub）。 |
| **AC5** | 通过 | `unit-payback-closed-formulas`（`e055cfde` / 归档 `467a13d8`）+ `native-readonly-specimen-case`（本变更） | `tests/lib/method/calc.spec.ts`、`tests/contracts/owner-pair-parity.spec.ts`（>=9 公式 + R-033 域校验同构）；`tests/contracts/cockpit-studio.spec.ts`；`runtime/e2e/ia1-specimen-sighting/report.json`（`240/26/75000` → `44808 / 18.97 / 151 / 272`；`150` → `-120 / 无法回本`；`151` → `379.2 / 2241.56`；`271` → `60283.2 / 14.1`；`272` → `60782.4 / 13.98 已达 14 个月目标`；`272/30/80000` → `76672 / 11.09 / 139 / 245`；重置恢复基准） | 零影子公式引擎；`model.drivers` 校验不通过或接口失败时诚实回退静态推导说明（0 `<input>` 滑块）。 |
| **AC6** | 通过（附覆盖说明） | 全部三片变更（`brand-bilingual-and-anti-magic-hero`、`unit-payback-closed-formulas`、`native-readonly-specimen-case`） | `pnpm build:pack`；`pnpm test:client:whole`（6/6, 49/49, `MAX_DEPTH_COUNT=0`）；`pnpm test:page`（PASS, `dictionaryKeys: 694`）；`pnpm test:page:dsh`（PASS, `dsh-v0.3.0-rc.4`, `runtime/reports/e2e/page-evidence.json`）；`pnpm verify:closeout --base HEAD`（exit 0：`verify --strict-warnings` 32/32 0 warnings `runtime/reports/verify/2026-12-26T04-35-00-221Z.json`、`test:spec` 187/187 1,881、`test:e2e` 69/69 664、`test:checks` 119/119 1,021）；`runtime/e2e/ia1-specimen-sighting/report.json`（`ok: true`, `failedChecks: []`, 7 张截图已目检） | 覆盖说明：`ia1-specimen-sighting` 英文实测为 1280 浅色（未额外截取 1280 深色/390 英文），且示例正文保留中文原档语义；静态回退由 `dsh-whole-client-assembly.vitest.ts` 覆盖。`vendor/dsh/` 全程零改动。 |
