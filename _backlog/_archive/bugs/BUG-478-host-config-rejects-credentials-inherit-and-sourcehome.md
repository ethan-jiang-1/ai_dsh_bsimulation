---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-host-config-and-credential-home
family: none
review: agent
reviewed: 2026-12-04
reviewer: agent
review_note: backlog:prove-red BUG-478 RED then GREEN; 39/39 host-exports/credentials/loader/defensive pass
---

# BUG-478: host Config schema rejects credentials.inherit and credentials.sourceHome read by installCredentialInheritance

## 症状

`packages/bizsim-pack/src/host/credentials.mjs` 在模块注释及 `installCredentialInheritance` 实现中声明并读取 `config.credentials` 的 `inherit`（legacy boolean）与 `sourceHome`（源凭证目录字符串）；但在真实 DSH `profile-patch` 配置校验链路中，宿主机向 `packages/bizsim-pack/src/index.js` 导出的标准 schema `Config['~standard'].validate` 传入 `{ credentials: { inherit: true, sourceHome: '/tmp/h' } }` 时直接校验报错 `credentials.inherit is not a known option` 与 `credentials.sourceHome is not a known option`。

## 根因

`Config['~standard'].validate`（`packages/bizsim-pack/src/index.js`）中的 `checkLeaf('credentials', { enabled: 'boolean', home: 'string' })` 与 `installCredentialInheritance`（`packages/bizsim-pack/src/host/credentials.mjs`）接受的字段名脱节，遗漏了 `inherit: 'boolean'` 与 `sourceHome: 'string'` 两个实际被消费者读取的配置项。

- Boundary：对未知错拼字段（如 `credentials.enbled`、`defaultWorkspac`）以及非布尔/非字符串类型的严格拒绝保持不变。
- Falsification：若 `Config['~standard'].validate({ credentials: { enabled: true, inherit: false, home: '/tmp/a', sourceHome: '/tmp/b' } })` 返回 `{ value: ... }` 且无 issues，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { Config } from "./packages/bizsim-pack/src/index.js";
console.log(JSON.stringify(Config["~standard"].validate({
  credentials: { inherit: true, sourceHome: "/tmp/h" },
})));
'
```

实测输出：`{"issues":[{"message":"credentials.inherit is not a known option","path":["credentials","inherit"]},{"message":"credentials.sourceHome is not a known option","path":["credentials","sourceHome"]}]}`。

## 本该红的检查

`tests/` 验证了 `Config` 拒绝拼错键和 `inheritCredentials({ sourceHome })` 功能本身，但未把 `credentials.mjs` 文档/代码读取的所有合法配置键喂进 `Config['~standard'].validate` 做往返契约测试。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: `platform/host-boundary` — 宿主插件 `Config` schema 必须与消费者实际读取的选项键与类型严格一致，且凭据目录解析统一支持 `BSIM_HOME` 兜底与 `~` 展开。
- 同组: BUG-478-host-config-rejects-credentials-inherit-and-sourcehome, BUG-503-host-config-default-workspace-env-typed-string-instead-of-object, BUG-489-credentials-inherit-ignores-bsim-home-and-tilde
- 不并组: BUG-477, BUG-509, BUG-490 (session directory & receipt isolation contract)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/contracts/host-exports.spec.mjs :: Config accepts credentials.inherit/sourceHome and defaultWorkspace.env object while rejecting invalid types
- 边界保持绿色: 未知配置键（如 `defaultWorkspac`）与错类型字段继续被 `Config` 拒绝。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="Config accepts credentials\\.inherit/sourceHome" tests/contracts/host-exports.spec.mjs` -> FAIL (`expected valid credentials config, got {"issues":[{"message":"credentials.inherit is not a known option"...}]}`)
- 后绿: 同一命令 -> pass (`tests/contracts/host-exports.spec.mjs`, 5/5 pass)
- 变异: `pnpm backlog:prove-red BUG-478`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/index.js
+++ b/packages/bizsim-pack/src/index.js
@@ -112,7 +112,7 @@ export const Config = {
       };
 
       checkLeaf('hostLog', { logDir: 'string', home: 'string', enabled: 'boolean', maxBytes: 'number' });
-      checkLeaf('credentials', { enabled: 'boolean', inherit: 'boolean', home: 'string', sourceHome: 'string' });
+      checkLeaf('credentials', { enabled: 'boolean', home: 'string' });
       checkLeaf('defaultWorkspace', {
         enabled: 'boolean',
         home: 'string',
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-host-config-and-credential-home/`
- `packages/bizsim-pack/src/index.js` (`Config['~standard'].validate`)
- `packages/bizsim-pack/src/host/credentials.mjs` (`installCredentialInheritance`)
- `tests/contracts/host-exports.spec.mjs` (`Config accepts credentials.inherit/sourceHome ...`)
