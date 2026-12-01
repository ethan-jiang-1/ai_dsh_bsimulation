---
status: 推敲中
opened: 2026-12-01
type: 未定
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
  [BUG-331](../_archive/bugs/BUG-331-gui-permission-inherits-caller-sandbox.md)。
- 仓内已做的处置：wrapper 侧加了探针与 `permissionEffective`（`gui-permission-effective`
  change），让启动器不再把请求值当交付值。这是**本仓能做的部分**。
- 未处置：宿主对模型的那句声明仍然无条件（`vendor/dsh` 只读，不在本仓修）。

## 未决问题

1. 宿主能否在不改语义的前提下探测"继承的 profile 是否比请求更窄"（例如尝试一次
   profile 外的写入），或至少把 `sandbox_apply` 的可用性纳入会话横幅？
2. 若不能：这条横幅的措辞是否应改为"DSH 层策略"而不是"文件沙箱不限制修改"？
3. 继承断面是否应作为会话的一个可见字段（类似 `sandbox/mode` 事件）写进 session log，
   让 `bsim trace` 与取证能读到？

## 下一步

- 上游（`vendor/dsh`）确认 1/2/3 的可行性；本仓只保留 wrapper 侧的探针与声明。
- 上游有结论后，删除或收窄 [dev-environment.md](../../docs/engineering/dev-environment.md)
  的 Permission mode 段落里"outer sandbox can be the caller's own"的警告，改为直接契约。

## 方案与取舍

- 探测并降级声明：最诚实，但需要在宿主启动时做一次写入探针，可能误判只读 home。
- 只改措辞：零成本，但模型仍可能先读到"不限制"再撞墙。
- 不动：现状——每次遇到都只能靠 wrapper 侧的 `permissionEffective` 兜底，宿主侧不知情。

## 验收标准

- [ ] 上面对 1/2/3 有明确答复，并落到一个 vendor bump 或一个明确的"记录为 host gap"结论
- [ ] 宿主对模型的策略声明与其可写断面不再互相矛盾（或在同一处说明边界）
