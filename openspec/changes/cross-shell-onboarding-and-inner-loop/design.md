# Design

## Context

`AGENTS.md` 与 `README.md` 规定仓库入口先执行 `source tools/dev/env.sh`，并在无 vendored Web 构建的 clean clone 上使用外部已安装 `dsh` 运行门禁与页面探针。但当前实现绑定了 `bash` 专属变量 `${BASH_SOURCE[0]}` 与 `type -P`，在 macOS 默认交互 shell `zsh` 下直接失败；此外 `checks/test/run.mjs` 在单车道内环强制要求 `suite-census.json` 同步，CI `dom-smoke` 在直推 `master` 下被 `if` 条件跳过，`verify` 常驻 6 条历史告警，且 `vendor/MANIFEST.json` 未跟踪上游 `upgrade-guide`。

## Goals / Non-Goals

- **Goals**：
  1. `tools/dev/env.sh` 在 `bash` 与 `zsh`（含 `-u` 模式）下均可安全 `source`，且不修改调用者 shell 的 `set -u` 标志。
  2. Node 门禁与探针入口自动从 `process.env.PATH` 解析外部可执行文件 `dsh`（当 `DSH_BIN` 未显式传入且需要外部二进制时），彻底淘汰文档与脚本中的 `$(type -P dsh)`。
  3. 单 `--lane` 测试迭代对 `suite-census` 漂移仅输出 `WARN`，而 `--all` 与 `--list` 维持 exit `2` 阻断。
  4. CI 在 `push` 上运行 `dom-smoke` 与 `test:mutants`；`pnpm verify` 常驻告警清零；`vendor` 门禁核对 `upgrade-guide` 目录集。
- **Non-Goals**：
  - 不修改 `packages/bizsim-pack/` 任何业务代码或 `vendor/dsh` 子模块。
  - 不弱化 `pnpm test`（`--all`）、`pnpm test:coverage` 或 `pre-push` 的 `suite-census` 硬门禁。

## Decisions

1. **跨壳脚本定位与父 shell 保护**：
   - `tools/dev/env.sh` 删除顶层 `set -u`，脚本自身路径使用 `_env_src="${BASH_SOURCE[0]:-${(%):-%x}}"` 解析，所有内部变量展开均采用 `${VAR:-}` 安全回退，结束后 `unset` 临时辅助变量。
   - `tools/dev/gui.sh`（作为独立 `bash` 子进程执行）将 `type -P` 替换为 POSIX `PATH` 遍历函数，不依赖 bash 内建选项。
2. **Node 侧 `resolveInstalledDshBin()` 原生 `PATH` 查找**：
   - Shell 函数（如 `env.sh` 定义的 `dsh()`）仅存在于交互 shell 内存，绝不会进入 `process.env.PATH`。在 `checks/release/smoke-run.mjs` 提供 `resolveInstalledDshBin(env, excludeRoot)`：按 `path.delimiter` 扫描 `env.PATH`，返回首个真实存在、可执行且不在当前仓库树下的 `dsh`（Windows 兼容 `.cmd`/`.exe`）。
   - `checks/release/profile-smoke.mjs` 在 `!process.env.DSH_BIN && !fs.existsSync(vendorWeb)` 时自动调用 `resolveInstalledDshBin()` 回退；`probes/e2e/dsh-page.mjs` 在未传 `--dsh-bin` / `DSH_BIN` 时同样自动解析，因此用户与 CI 只需直接运行 `pnpm verify` 或 `pnpm test:page:dsh`。
3. **内环单车道 `census` 分级**：
   - `checks/test/run.mjs` 在 `options.list || options.all || options.lanes.length !== 1` 时保持 `fail(...)`（exit 2）；仅当显式指定单个 `--lane <id>` 时向 `stderr` 输出 `WARN` 并继续运行 `node --test`。
4. **零告警收敛与上游 `upgrade-guide` 门禁**：
   - 从 `docs/reference/surface-redirects.md` 与 `checks/gates/surface.mjs` 同步移除冻结层零引用的 5 个单文件行（`dist-refresh.mjs`、`dist-cleanup.mjs`、`dirty-guard.mjs`、`status-audit.mjs`、`acceptance-setup.mjs`），并在 `surface.test.mjs` 的重命名重定向单测中按需构造合成重命名行，保持门禁判据覆盖度 100% 不退化。
   - 精简 `docs/reference/decisions.md` 部分超长行措辞（不删减任何 `D-*` 锚点、语义或链接），将文件体积压入 `< 15,360 B` 软目标。
   - 在 `vendor/MANIFEST.json` 增加 `"reviewedUpgradeGuides"` 数组列出当前 `vendor/dsh/docs/upgrade-guide/` 全部 8 个版本目录，`checks/gates/vendor.mjs` 双向校验磁盘目录集与已审集合相等。

## Alternatives

- **改教用户用 `DSH_BIN="$(command -v dsh)"` 或 `whence -p dsh`**：失败原因——`source tools/dev/env.sh` 后 `command -v dsh` 在 `bash`/`zsh` 均返回函数名 `'dsh'` 而非绝对路径，`whence -p` 又是 `zsh` 专属语法在 `bash` 下报错；由 Node 直接扫 `process.env.PATH` 才能同时在两壳与 Windows 下零猜测成立。
- **彻底删除 `suite-census.json`**：失败原因——`suite-census` 能捕获测试文件误删或 `test()` 被条件分支吞没；仅在单 `--lane` 迭代降级为 `WARN`、在 `--all` 保持硬失败即可消除摩擦而不丢防线。

## Risks / Trade-offs

- **[Risk] 宿主环境 `PATH` 中的全局 `dsh` 版本与仓库固定版本不一致** → Mitigation：`profile-smoke.mjs` 仅在本地缺失 `vendor/dsh/apps/web/dist/index.html` 且未设 `DSH_BIN` 时启用 `PATH` 回退，且 `surfaceOf` 仍校验组装快照一致性；本地已有 `vendor` Web 构建时行为完全不变。
- **[Risk] 精简 `decisions.md` 破坏锚点或相对链接** → Mitigation：实跑 `checkLedgerRouting` 与 `docs-links` 全量校验，确保 0 error、0 warning。

## Migration Plan

纯仓库开发工具与文档变更，无运行态数据迁移。
