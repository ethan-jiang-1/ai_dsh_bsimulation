---
status: 已修
opened: 2026-11-03
severity: P2
fix: run-set-workspace-reads-as-empty
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: route code + classifier + three panel branches tested; verify+test green after archive
---

# BUG-009: run-set-workspace-reads-as-empty

## 症状

DSH 允许把**任何目录**注册成 workspace（`workspaceRegistry.create()` 只要求是已存在目录，
按 canonical 路径去重，无父子检查）。用户于是可以把项目的 `runs/` 目录当成 workspace 打开：
会话 cwd 就是 run set，读路由解析 `<runSet>/runs` → 找不到 → 返回 `no-run`，页面显示
"这个会话还没有打开案件"。

字面为真（这个会话确实没绑案件），因果误导（二十个案件就在上一级目录）。CLI 侧已经拒绝
这个输入，**host 侧还留着这扇门，而且是最容易被真人撞上的那扇**——DSH 的 UI 不拦。

## 根因

`runFrom()` 把所有"存在且没有 `state.json`"的 `?run=` 值当成 workspace，交给
`resolveRunForSession` 做单 run 规则，得到 `<value>/runs`。它没有 run-set 判据，所以
"这是 run set" 和 "这是空项目" 收敛成同一个 `no-run`。

## 复现

```sh
# 一个项目，runs/ 里有案件
bsim init --workspace "$P" ...            # 或已有案件
# 在 DSH UI 里把 "$P/runs" 注册成 workspace，打开会话，切到 BizSim 决策 tab
# → "这个会话还没有打开案件"
curl "/bizsim/projection?run=$P/runs"      # 404 {"code":"no-run"}
```

## 修好判据

- 读路由对"`?run=` 是 run set 且不是 workspace"返回可判别的
  `code: 'run-set-as-workspace'` 与 `workspace: <父目录>`，不再返回 `no-run`。
- 客户端把它渲染成专门的状态：说明"这个工作区是案件目录本身"，并给出要打开的项目目录；
  三个面板（Brief/Decision/Process）都有这个分支。
- 负例：路由码与父目录；分类器映射；三个面板都接线。
- `pnpm verify` + `pnpm test` + `pnpm openspec:check` 绿。

## 修复关联

fix change `run-set-workspace-reads-as-empty`（一条 MODIFIED cockpit requirement）。
