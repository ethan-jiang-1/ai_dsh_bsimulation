# BUG-008: `bin/bsim` 的仓库 fallback 少一级，Windows 没有原生入口

> 严重级别: P1 | 发现: 2026-10-26 | 状态: 已修 
> 修复: none

## 症状

1. 在仓库 `runs/<case>` 里，不设 `BSIM_PACK`、`PATH` 上也没有 `bsim` 时，
   `./bin/bsim status .` 报 “no pack found”，尽管仓库的
   `packages/bizsim-pack` 就在三级之上。
2. `bin/bsim` 是 `#!/usr/bin/env sh`；Windows 用户不能直接 `./bin/bsim`，
   PowerShell 也没有等价入口。

## 根因

- shell wrapper 从 `$here/../..` 推仓库根；case 在 `runs/<case>/bin`，
  需要 `$here/../../..`（bin → case → runs → repo）。
- 只有 POSIX sh 入口，没有 `.cmd` / Node 入口。

## 复现

```sh
# 仓库内 case，PATH 去掉 bsim，BSIM_PACK 不设
cd <repo>/runs/case
PATH=/usr/bin:/bin ./bin/bsim status .
# 旧行为：bsim: no pack found ...
```

Windows：`.\bin\bsim` 不可执行。

## 修好判据

- 仓库内 case 的 `./bin/bsim` 在无 `BSIM_PACK`/PATH bsim 时仍能找到
  `packages/bizsim-pack`；
- case 同时带 `bin/bsim.mjs` 和 `bin/bsim.cmd`；`.cmd` 调用 Node resolver；
- Node resolver 支持 `BSIM_PACK`、仓库 fallback、PATH 上的 `bsim`（排除自身）；
- 回归测试覆盖 shell 与 Node 两条 fallback。

## 修复关联

- none (0-change direct edit, 2026-10-26):
  `src/lib/init.mjs` 的 shell fallback 改为 `../../..`；
  新增 `workspace/templates/run/bin/bsim.mjs` 与 `bin/bsim.cmd`；
  `workspace/AGENTS.md` 增加 Windows 用法；
  `tests/lib/portability.test.mjs` 增加仓库 fallback、Windows shim 用例。
  修复落在 0.1.2 release candidate。
