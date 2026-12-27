#!/usr/bin/env bash
# tools/dev/vendor-build.sh —— 驱动 vendor/dsh 原生 `build:artifacts` 完整产物构建（本仓驱动，零修改 vendor 内容）。
#
# 自 DSH 0.2.2 起，上游 `scripts/build.ts --scope artifacts` 原生完成：
#   native addon → source-only Host Typert → host compiler/bundle → desktop bundle →
#   client compiler/bundle → apps/web/dist 前端壳构建，且自动跳过聚合测试 typecheck。
# 本脚本在其前后保留两层守卫：
#   ① 预检 vendor/dsh devDependencies 已安装（缺则 fail-loud 指明安装命令）；
#   ② 构建后按 workspace 各包 manifest 主入口做落地断言，防止任一包空入口漏网。
#
# 用法：bash tools/dev/vendor-build.sh [--clean] [--no-install]
#   --clean      先执行上游 `pnpm run clean` 清理全部陈旧构建产物（换 pin 后必做）。
#   --no-install 仅检查 vendor/dsh/node_modules，不自动执行冻结依赖安装。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VENDOR="$ROOT/vendor/dsh"
if [ -z "${NODE_COMPILE_CACHE+x}" ] && [ -z "${NODE_DISABLE_COMPILE_CACHE:-}" ]; then
  _ncc_base="${XDG_CACHE_HOME:-}"
  if [ -z "$_ncc_base" ] && [ -n "${HOME:-}" ]; then _ncc_base="$HOME/.cache"; fi
  if [ -n "$_ncc_base" ]; then export NODE_COMPILE_CACHE="$_ncc_base/node-compile-cache"; fi
  unset _ncc_base
fi

CLEAN=0
AUTO_INSTALL=1
for arg in "$@"; do
  case "$arg" in
    --clean) CLEAN=1 ;;
    --no-install) AUTO_INSTALL=0 ;;
    *)
      echo "vendor-build.sh: unknown option: $arg (expected --clean | --no-install)" >&2
      exit 2
      ;;
  esac
done

if [ ! -d "$VENDOR/node_modules" ]; then
  if [ "$AUTO_INSTALL" -eq 1 ]; then
    echo "⓪ 安装 vendor/dsh 冻结依赖（不改动 vendor/dsh 跟踪文件）…"
    CI=true pnpm --dir "$VENDOR" install --frozen-lockfile --pm-on-fail=ignore
  else
    cat >&2 <<'MSG'
vendor-build.sh: full vendor build needs the vendor tree's devDependencies.
  Source CLI works without it:  pnpm dsh --version
  To build the full host/client artifacts:
    CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore
    bash tools/dev/vendor-build.sh
MSG
    exit 2
  fi
fi

if [ "$CLEAN" -eq 1 ]; then
  echo "① 清理陈旧构建产物（vendor/dsh run clean，均在 .gitignore 内）…"
  CI=true pnpm --dir "$VENDOR" --pm-on-fail=ignore run clean
fi

echo "② 执行上游原生构建（vendor/dsh run build:artifacts：native + typert + host + desktop + client + web）…"
CI=true pnpm --dir "$VENDOR" --pm-on-fail=ignore run build:artifacts

echo "③ 入口产物断言（每个 workspace 包的 manifest 主入口必须落地）…"
(
  cd "$VENDOR"
  node -e '
const fs = require("node:fs"), path = require("node:path")
const root = process.cwd()
const skip = new Set(["node_modules", "tests", "dist", "lib"])
const SKIP_PKGS = new Set(["@deepseek-ai/dsh-desktop"])
const bad = []
const walk = (dir) => {
  let ents = []
  try { ents = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of ents) {
    if (!e.isDirectory() || skip.has(e.name)) continue
    const p = path.join(dir, e.name)
    const manifest = path.join(p, "package.json")
    if (fs.existsSync(manifest)) {
      let pkg = null
      try { pkg = JSON.parse(fs.readFileSync(manifest, "utf8")) } catch { continue }
      if (pkg.private === true && pkg.name === undefined) { walk(p); continue }
      const main = pkg.main ?? (typeof pkg.exports?.["."] === "string" ? pkg.exports["."] : pkg.exports?.["."]?.default)
      if (typeof pkg.name === "string" && typeof main === "string" && main.startsWith("lib/")
        && !SKIP_PKGS.has(pkg.name) && !fs.existsSync(path.join(p, main))) {
        bad.push(`${pkg.name}  ${path.relative(root, p)}  →  ${main}`)
      }
    }
    walk(p)
  }
}
for (const top of ["packages", "apps", "vendor"]) walk(path.join(root, top))
if (bad.length > 0) {
  console.error(`  失败：${bad.length} 个包的 manifest 主入口不存在（构建遍未覆盖）：`)
  for (const line of bad) console.error(`    ${line}`)
  process.exit(1)
}
console.log("  全部 workspace 包的主入口已落地")
'
)

echo "vendor-build: 完成（vendor tracked 内容未改；构建产物在 gitignored 的 lib/ 与 apps/web/dist）"
