---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-356: one unreadable or looping session group makes bsim trace --orphans exit 2 with no output

## 症状

`trace --orphans` 的 group 循环里，`insidePath(root, groupDir)` / `fs.statSync(groupDir)` / `fs.readdirSync(groupDir)`
没有 try/catch（session 级读取是有保护的：`catch { /* an unreadable log is invisible here, not fatal */ }`）。
于是**一个坏 group** 把整个扫描打断：`bsim: cannot scan sessions: …`、**exit 2、stdout 为空**，几千份可读会话的结果全丢。

一份 home 只放一个坏条目，实测矩阵：

| group 条目 | exit | stderr |
|---|---|---|
| dangling symlink | 0 | （containment 静默跳过） |
| 普通文件 | 0 | （静默跳过） |
| **符号链接环** | **2** | `bsim: cannot scan sessions: G18: symlink cycle while resolving <home>/sessions/--loop-group--` |
| **目录 chmod 000** | **2** | `bsim: cannot scan sessions: EACCES: permission denied, scandir '<home>/sessions/--locked-group--'` |
| session 目录是 symlink | 0 | （静默跳过） |

契约出处：作战卡 C3 的 Oracle「坏日志只能跳过并给出可读告警，不能让整条命令失败或卡住」。这里是坏 **group**，同一份代码里 session 级策略是"跳过"、group 级却升级为致命，粒度不一致；`findWorkspaceSessions(runDir, { includeUnreadable })` 的参数也说明作者本意是"能列的都列"。

同族：BUG-345、BUG-346、BUG-347（同一"会话扫描"家族的读取边界/容错）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号； -->

## 复现

```sh
H=runtime/explore/c3-2026-12-02/home/hostile-locked   # 该 home 的 sessions/ 下有一个 chmod 000 的 group
DSH_HOME=$PWD/$H pnpm -s bsim trace runtime/explore/c3-2026-12-02/ws/runs/<case> --orphans --json
#   exit 2, stdout empty, stderr: cannot scan sessions: EACCES …
```

证据：`runtime/explore/c3-2026-12-02/evidence/bad-home-matrix.txt`、
`evidence/empty~hostile.trace-orphans-json.stderr.diff`。

## 本该红的检查

- **坏 home 矩阵**：C3 的差分只覆盖"坏日志"，没有"坏 group"这一格；`trace --orphans` 没有部分输出断言。
- **粒度一致**：同一函数里 session 级跳过、group 级致命，没有测试把这个差异钉住。

## 修复编组

- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

- 永久回归: <file> :: <test title>

## 红绿证据

- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。 -->
