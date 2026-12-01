---
status: 已结
opened: 2026-12-01
type: Task
review: agent
reviewed: 2026-12-01
reviewer: subagent:0a979143-f8b2-4a6e-ba4d-9068b7274e8b
review_note: Independent review subagent:0a979143-f8b2-4a6e-ba4d-9068b7274e8b (APPROVE after one REJECT round: post-move link depths, the BUG-331 backlink, and the bsim trace display claim were fixed; it replayed the archived link resolution). AC1: vendor/dsh/packages/sandbox/sandbox-local/src/index.ts:509-521; vendor/dsh/packages/sandbox/sandbox-policy/src/index.ts:42-56. AC2: docs/engineering/dev-environment.md:274-295. pnpm verify:fast PASS after the move (14s).
---

# Issue: danger-full-access 不放宽调用方继承的 profile，宿主对此没有任何交代

## 问题与期望结果

DSH 的 `danger-full-access` 语义是"DSH 自己不加约束"。但宿主进程是某个 shell 的子进程，
macOS 的 sandbox profile 跨 fork/exec 继承（`detached: true` 只换进程组）：调用方若已被
沙箱化（agent 的 bash、任何沙箱终端），宿主的写域就是调用方的写域，`danger-full-access`
无法放宽它。

宿主随后仍在**会话运行时横幅**里告诉模型
"Current DSH file policy: danger-full-access. The DSH file sandbox does not restrict
file modifications"（2026-12-01 的 `session-196d17c9-…` 实录）。模型据此认为自己可以写任何
路径，而实际写入 `~/Documents` 直接 EPERM。

期望：宿主知道自己的策略是"DSH 层"的，并把"继承的 profile 可能更窄"这件事在横幅/状态面上
说明白，或者在启动时探测并降级声明；至少不要让模型读到一句与自己观察相反的断言。

## 当前情况

- 触发：2026-12-01 01:06，`tools/dev/gui.sh` 从 agent 会话的 bash 启动 dev host 后，
  该 host 上的 BizSim 会话写 `~/Documents/...` 全部 `Operation not permitted`；
  同一 host 上 `runtime/` 与 `/tmp` 可写。完整证据见
  [BUG-331](../bugs/BUG-331-gui-permission-inherits-caller-sandbox.md)。
- 仓内已做的处置：wrapper 侧加了探针与 `permissionEffective`（`gui-permission-effective`
  change），让启动器不再把请求值当交付值。这是**本仓能做的部分**。
- 未处置：宿主对模型的那句声明仍然无条件（`vendor/dsh` 只读，不在本仓修）。

## 未决问题

答复（2026-12-01，源码级调查；坐标均在 `vendor/dsh`）：

1. **宿主能否探测"继承的 profile 是否比请求更窄"？**
   - 能廉价判定"自己已被沙箱化"，不能测量精确断面。darwin 上执行一次
     `sandbox-exec -p '(version 1)(allow default)' /bin/echo ok`：未沙箱化 → 0；
     已继承 seatbelt → 71（`sandbox_apply: Operation not permitted`）。本仓
     workspace-write 会话里实测两次（加不加 `(deny file-write*)` 都 71），与 BUG-331 取证一致。
   - 但宿主现在**不探**：`vendor/dsh/packages/sandbox/sandbox-local/src/index.ts` 的 darwin 链是
     单候选，`chainVerdict()` 对单候选直接返回、不调用 `probeRunner`；只有多候选择链才做
     功能探针。而 `danger-full-access` 在宿主挂载的 `dsh-bash-sandbox`
     （`vendor/dsh/packages/bundle/base/cordis.patch.yml`）里直接绕过 provider
     （`vendor/dsh/packages/shell/bash-sandbox/README.md`：the provider is never consulted），
     即使探到也不会进入横幅。
   - 探针只能回答"有继承断面"，不能回答"比请求窄多少"；也不能拿它反过来启用 DSH 自己的
     confinement——在上述受约束 shell 里连更窄的 profile 都 apply 失败（本机实测 71），所以
     它只能当"外部断面存在"的声明。放进会话横幅在技术上可行（一次 spawn，仅 darwin），
     未实现。
   - 结论：可行但未实现；语义上无法精确测量。
2. **若不能：横幅措辞是否应改成"DSH 层策略"？**
   - 是。该句在 `vendor/dsh/packages/sandbox/sandbox-policy/src/index.ts` 的 `renderPolicyContext()`
     （`danger-full-access` 分支），只陈述 DSH 层，读起来却是能力断言。建议改为
     "DSH adds no file restriction; the operating system, the parent process's sandbox,
     and file permissions still apply"一类。精确期望文本在
     `vendor/dsh/packages/sandbox/sandbox-policy/tests/policy.spec.ts`，需同步改。属 vendor 变更。
3. **继承断面是否应作为会话可见字段写进 session log？**
   - 现在没有这样的字段。`sandbox/mode` 是 log-only 的 override 事件
     （`vendor/dsh/packages/sandbox/sandbox-policy/src/session-mode.ts`），不是实测断面；横幅是
     `systemPrompt.context` 的 `sandbox:policy`，随 runtime-context 快照写进模型历史
     （`vendor/dsh/packages/sandbox/sandbox-policy/src/index.ts` 的模块注释；
     `session-mode.ts` 只说明 log-only override）。原始日志里有那句话，但 `bsim trace` 的
     timeline 只保留每条消息前 160 字符、只取尾部若干行，投影里看不到它——更读不到一个事实字段。
   - 新增 log-only 事件/头字段（如 `sandbox/inherited`）在 vendor 侧可行；本仓
     `bsim trace` 对未知事件类型是宽容的，不会因新事件崩溃。本仓现有的替代坐标是
     wrapper 的 `permissionEffective`（`--json`；`runtime/gui.state` 的键是 `GUI_PERMISSION_EFFECTIVE`）。

## 下一步

- 本仓侧已完成：wrapper 写域探针 + `permissionEffective`（`gui-permission-effective`）。
- 本次收口：把上面的答复与 vendor 坐标记录在本卡；把
  [dev-environment.md](../../../docs/engineering/dev-environment.md#permission-mode-of-the-dev-host)
  的 Permission mode 段收紧成直接契约——横幅只描述 DSH 层，实际可写断面以
  `permissionEffective`/实测为准——并明确"模型可见句仍未修"是记录的 host gap。
- 不可做（需 vendor bump）：改横幅措辞、把继承断面写进 session log。上游若将来修，删掉
  该段 warning，改为指向 vendor 契约。

## 方案与取舍

- 探测并降级声明：最诚实，但需要在宿主启动时做一次写入探针；本机实测证明它只能判定
  "被继承"，且"只读 home"会误判。
- 只改措辞：零成本，但模型仍可能先读到"不限制"再撞墙。
- 不动：现状——每次遇到都只能靠 wrapper 侧的 `permissionEffective` 兜底，宿主侧不知情。
- **决定（2026-12-01）**：记录为 host gap（AC1 要求的结论），本仓只保留 wrapper 探针
  与直接契约，不伪造 vendor 能力；不为了关卡而声称横幅已修。

## 验收标准

- AC1: 未决问题 1/2/3 有书面答复（含 vendor 文件坐标），并明确记录为 host gap（无 vendor bump）。
- AC2: `docs/engineering/dev-environment.md` 的 Permission mode 段在同一处说明边界：运行时横幅
  只描述 DSH 层，实际可写断面以 `permissionEffective`/实测为准，模型可见句未修。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: docs-only contract correction plus a host-gap decision; this repo's observable runtime behavior does not change.
- not_split_because: one decision and one documentation home; there is no second capability boundary.
- landing_order: 1/1 — the documentation edit and this card's close land together

## 落地关联

- change: none (direct: docs-only contract correction plus a host-gap decision; this repo's observable runtime behavior does not change.)
