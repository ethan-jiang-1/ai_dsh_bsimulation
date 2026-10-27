# BUG-003: pack identity 跟着 package.json 的字节格式变化

> 严重级别: P0 | 发现: 2026-10-26 | 状态: 已修 
> 修复: none

## 症状

同一个 `0.1.1`，两种合法安装方式的 `agent_pack.digest` 不同：

- `bsim setup --link`：`45b56adf16b7…`
- tarball 安装：`2d4867d54044…`

因此 `--link` 创建的 case 换成 tarball 安装后就提示 agent pack mismatch，
即使版本与代码相同。重装/重新打包同一版本也可能改变 digest。

## 根因

`packIdentity()` 把整个 agent surface（含 `package.json`）按原始字节 hash。
pnpm 安装 tarball 时会重排 `package.json` 的 key 顺序并去掉结尾换行；语义没变，
digest 却变了。identity 实际标识了包管理器的排版，而不是 agent/CLI surface。

## 复现

```sh
# 1. link 安装并建 case
bsim setup --link --home /tmp/link-home --data /tmp/link-cases
bsim init /tmp/link-cases/case-a --bp sample.md --type quick_review
# 2. 同版本 tarball 安装并建 case
bsim setup --home /tmp/tar-home --data /tmp/tar-cases
bsim init /tmp/tar-cases/case-b --bp sample.md --type quick_review
# 两个 state.json 的 agent_pack.digest 不同
```

最小复现：复制 pack，反转 `package.json` 的 key 顺序（不改任何值），
旧的 `packIdentity()` 返回不同 digest。

## 修好判据

- 仅重排 key/空白不改变 digest；改语义字段（如 `engines.dsh`）仍会改变；
- 真实 tarball 安装后，安装包 identity 等于源包 identity；
- link 与 tarball 的同版本 case digest 相同；
- 回归测试覆盖格式不变性和安装路径。

## 修复关联

- none (0-change direct edit, 2026-10-26):
  `packages/bizsim-pack/src/lib/pack-id.mjs` 对 `package.json` 使用 canonical JSON
  （递归 key 排序），其他 surface 文件保持字节 hash；
  `tests/lib/pack-id.test.mjs` 增加格式不变性/语义变化测试；
  `checks/release/profile-smoke.mjs` 断言源包与安装包 identity 相等。
