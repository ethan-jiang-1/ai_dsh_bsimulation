---
status: 已结
opened: 2026-12-31
type: Task
review: agent
reviewed: 2026-12-31
reviewer: subagent:final-closeout-review
review_note: Final review APPROVED. AC1: tests/hitl/egress.spec.ts; AC2: openspec/changes/repo-harness-audit-closeout/tasks.md; AC3: packages/bizsim-pack/README.md; AC4: runtime/reports/verify/2026-12-31T08-06-50-193Z.json
---

# Issue: Repo harness audit closeout: host guard and T-037

## 问题与期望结果

本轮只读审计最初列出三条；复核后两条成立，一条撤回：

1. `python3 -m pydoc` 被 `READ_ONLY_PYTHON_MODULES` 当成只读模块，实际可以 import 工作区中的任意 `.py` 并执行顶层代码；`PYTHONPATH` + `json.tool` 还可以在 `-m` 启动时加载 `sitecustomize.py`；`xargs -0 python3 -m pydoc` 与 `env -S "python3 -m pydoc ..."` 也能把同一路径包过 wrapper。这绕开了“受保护文件只能由 `bsim`/人类写入”的围栏，属于 Lead 默认 `tool-bash` 路径上的真实破口。
2. T-037 仍未关闭：Lead 仍挂 `@deepseek-ai/dsh-tool-bash`；`host-grammar-parsegap` 已连续四轮复发，静态 Bash 解析（`shell.ts` + `egress.ts` Bash 段）仍是同一根因的结构源。

**撤回项（原第 2 条）**：`closed + draft_by_agent` 是 round9 `2026-12-25-round9-harness-audit-truth/design.md` 明确记录的 legacy repair contract（`bsim advance --to closed` 要归一化），不是无守卫漏洞；`navigation.ts` 已只在 `closed_unpublished` 时提供 deliver。把该状态硬拒会破坏历史修复，违反 repo 的兼容原则。本轮保留原校验与修复路径，不把该状态当 finding 修。

另外，`packages/bizsim-pack/README.md` 对隐藏 UI 行的计数一处写 26、一处写 28（实际 26），属于已确认的单一事实源漂移。

期望：用一个 OpenSpec change 完成结构修复和回归证据；pydoc/Python 绕过必须被默认拒绝，并在满足 T-037 的凭据与 `repeat >= 3` 真模型门后卸下 Lead 裸 Bash、退役静态 Bash 仿真器。不得用 prose、单个 deny 字符串或新的局部补丁代替结构修复。

## 当前情况

- `READ_ONLY_PYTHON_MODULES` 含 `json.tool`、`pydoc`、`http.server`；`interpreterWriteEntry` 只检查显式 output flag/受保护操作数，不能证明 Python 启动期间不 import 用户代码。
- `RunState` 的 `closed+draft` 接受是 round9 已记录的 legacy repair contract；不得当作本轮缺陷硬拒。
- `openspec/triggers.md` 的 T-037 仍 active；本机 `~/.dsh/.credentials.yaml` 有凭据引用，但没有已导出的 `DEEPSEEK_API_KEY`/`DSH_API_KEY`。是否可执行 live eval 需在任务中实测，不得把 keyless 结果当真模型证据。
- 本轮未修改代码；工作树只有本 issue 与尚未创建的 change。

## 未决问题

- T-037 的 live eval 是否能在本轮获得凭据并达到 parity；若不能，必须保留 trigger 与 `BLOCKED` 证据，不得宣称 no-bash parity。
- Python 模块修复是仅移除 `pydoc`/`http.server`，还是把 `-m` 全部退出只读白名单：以“不能证明任意模块不 import 用户代码”为准，优先删掉默认放行。

## 下一步

1. 创建且只创建一个 change：`repo-harness-audit-closeout`。
2. 先写 red：pydoc/`PYTHONPATH` 拦截与 README 计数单源；保留 `closed+draft` legacy repair 路径。
3. 再实现 host fence；随后按 T-037 门禁跑 live eval，达标后卸 `tool-bash` 并删 Bash 仿真器。
4. 切片跑 `verify:fast`、目标 spec/e2e，再跑 `verify`、`test`、`test:mutants`、pack-install；通过后完成审查与归档。

<!-- 需要预研/调研/实验时先在 _backlog/research/ 开题；结论清楚后，把要做的事显式立成这张 issue，并双向链接。 -->

## 方案与取舍

<!-- 立卡/定性前先查相关域禁区与挂起条件：`pnpm openspec:rejected --domain <domain>` 与 `openspec/triggers.md`；记录命中/排查过的 `R-NNN` 或说明为何未命中。 -->

- 已核对 `openspec/rejected/run.md` 的 `R-019`（`bsim` 唯一 state writer）、`R-060`（封闭 shell/write fence）；`R-054`（凭据 `repeat >= 3` 才能声称 agent 行为改善）、`R-062`（不盲改 prompt/技能）和 `T-037` 的 live-eval 门。
- **结构选择**：pydoc 不是再加一条 `pydoc` denylist 就结束；`-m` 的模块允许表本身不能证明 Python 初始化不执行用户代码（`PYTHONPATH`/`sitecustomize`）。本轮要把“解释器可执行代码”从默认允许集删除；若 T-037 live eval 不达标，至少先得到 fail-closed 的结构边界并如实保留 `BLOCKED`。
- **撤回状态 finding**：不硬拒 legacy repair state，后续不再把 `closed+draft` 算缺陷；避免为了通过审计而破坏已有兼容契约。
- **不扩张**：不修无关 UI、不恢复多个旧解释器帮助分支、不加新 AST 专用全局规则。pydoc 的 negative regression 放进既有 host guard suites。

## OpenSpec 落点

<!-- 待落地前填：直接变成 OpenSpec proposal 的输入；细节留给 change 的 design/tasks。 -->
- capability: `platform/host-runtime`
- 入口: 真实 Lead 会话的 `bash`/typed-tool 调用与 `pnpm probe:eval -- --track organic --repeat 3`
- 看到: 普通 Lead 会话对任意 Python/解释器脚本与 `-m` 代码加载路径 fail closed；T-037 达标时 Lead 工具面不再含 `tool-bash` 且旧 Bash 仿真器退役
- 反例: 把 `pydoc`（或 `PYTHONPATH` + `json.tool`）重新写进允许集、恢复 Lead `tool-bash` → 对应 host guard/trigger 测试红
- 证据面: `tests/hitl/egress.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `pnpm probe:eval -- --self-check`, live `--repeat 3`
- 明确不做: 不伪造凭据/不把 keyless 结果当 live 证据；不恢复 `tool-bash`；不在文里重复规则文本；不更换 `bsim` 单 writer；不改 vendor/dsh

## 验收标准

- [x] AC1: `python3 -m pydoc`、`PYTHONPATH` + `sitecustomize.py` 的 Python `-m` 代码加载路径，以及已列明的 `xargs`/`env -S`/shell `-c` carrier 形式，在 bound case 的 host guard 下 fail closed，返回带路径/原因的可操作拒绝；不新增为仅针对 pydoc 的全文扫描，也不把常见 carrier 修复宣称为任意 shell 语法的完备证明（后者由 T-037 负责）。
- [x] AC2: T-037 live 门已复核：organic `repeat 3` 首 slice 0/3 `outside-case-read`，parity 未成立 → 保留 Lead `tool-bash` 与 Bash 模拟器，trigger 仍 active；没有把 keyless 结果当 live 证据。
- [x] AC3: 修正 `packages/bizsim-pack/README.md` 的 26/28 计数漂移，限制为单一事实源。
- [x] AC4: 目标 lanes、`pnpm verify --strict-warnings`（32 gates，含 pack-install）、build/typecheck 实跑；保留红→绿证据与 Delivery Record；`pnpm test:mutants` 与单入口全量 `pnpm test` 记录为未执行（见 change Delivery Record）。

## Change map

- change_count: 1
- changes: repo-harness-audit-closeout
- why_this_many: 两个剩余发现共用同一个默认 Lead shell 信任边界（pydoc allowlist → T-037 退役），必须由一个 change 统一验收，否则安全修补与退役迁移会留下半成品
- not_split_because: pydoc 的类拒绝和 Lead shell 退役是同一根因；拆开只会让补丁过渡层永久化
- landing_order: repo-harness-audit-closeout

## 落地关联

- change: `repo-harness-audit-closeout` (archived 2026-12-31)
- review coordinates: AC1 `tests/hitl/egress.spec.ts | tests/hitl/bash-differential.e2e.ts | tests/lib/host/host-role-guards.spec.ts`; AC2 `runtime/evals/2026-12-31T07-46-08-openrouter-organic/`; AC3 `packages/bizsim-pack/README.md`; AC4 `runtime/reports/verify/2026-12-31T08-06-50-193Z.json`
