# Delta for cockpit

## ADDED Requirements

### Requirement: The client uses DSH native primitives and token hierarchy with graceful fallback

`createClient(react, primitives)` SHALL accept optional `@deepseek-ai/dsh-client-ui-primitives` with zero runtime npm dependency, delegating tags, buttons, phase dots, and markdown when present and falling back to HTML elements when absent. `SURFACE_CSS` SHALL use valid `--dsw-alias-*` tokens (`--dsw-alias-state-error-primary`), `0.5px` neutral hairlines, `--dsw-radius-*` corners, `-tertiary` soft fills, and `--dsw-alias-link`.

#### Scenario: Native primitives supplied by the DSH host

- **WHEN** the host bundle resolves `@deepseek-ai/dsh-client-ui-primitives` and passes it to `createClient`
- **THEN** the adapter reports primitives active and shared tags, buttons, and phase dots delegate to the host primitives

#### Scenario: Missing host primitives fall back cleanly

- **WHEN** `@deepseek-ai/dsh-client-ui-primitives` is unavailable or `require` throws
- **THEN** `createClient` succeeds without throwing, reports fallback mode, and renders readable token-styled HTML elements

#### Scenario: Token-only stylesheet uses valid error, hairline, and radius tokens

- **WHEN** `SURFACE_CSS` is inspected
- **THEN** it contains zero `--dsw-alias-label-error` references, zero hex literals, `0.5px` neutral borders, `--dsw-radius-*` tokens, `corner-shape: round`, `--dsw-alias-state-business-primary`, `--dsw-alias-state-success-tertiary`, `--dsw-alias-state-warn-tertiary`, `--dsw-alias-state-error-primary`, and soft error `color-mix` fills

### Requirement: The cockpit opens FINAL and case evidence in DSH native document preview

When a bound session id, case run path, and `sidebarRight.openResource` are available, `FinalLink` and case evidence document controls SHALL build a `dsh-resource://file/session/<encodedSessionId>/<encodedPath>` URI and call `ctx.sidebarRight.openResource(address, { preferNewPane: true })`. When any required context is absent or `openResource` throws, `FINAL` SHALL fall back cleanly to its read-only `/bizsim/final` link target without writing a run file.

#### Scenario: Native split-pane preview opens FINAL and case artifacts

- **WHEN** the user activates `FINAL` or an evidence document link inside a bound session with `sidebarRight.openResource`
- **THEN** the client invokes `openResource` with the session-scoped `dsh-resource://file/session/...` URI and `{ preferNewPane: true }` and suppresses browser navigation

#### Scenario: Missing context or preview failure preserves fallback

- **WHEN** `openResource` is absent or throws an error
- **THEN** `FinalLink` retains its read-only `/bizsim/final` `href` fallback and does not throw or write to disk

## MODIFIED Requirements

### Requirement: The client identifies the pack in the sidebar

The client SHALL register root-scoped `sidebar.brand.mark`, `sidebar.brand.name`, and `conversation.hero.brand.mark` (`priority: -1`) using `BizSimMark` (owner `size`, optional `className`, `currentColor`) and `BizSim`, leaving hero copy, hero layout, and document title host-owned. Every BizSim Start-page `guide` entry SHALL supply `BizSimMark` as its `icon`.

#### Scenario: The brand registers

- **WHEN** the client bundle applies with the slots service
- **THEN** it registers `sidebar.brand.mark`, `sidebar.brand.name`, and `conversation.hero.brand.mark` at root scope with priority `-1`

#### Scenario: The collapsed rail

- **WHEN** the sidebar renders its 24px rail mark
- **THEN** the BizSim mark uses the owner-provided size and `currentColor`, with no hardcoded hex

#### Scenario: The blank-session hero mark

- **WHEN** DSH renders `conversation.hero.brand.mark` with `{ size: 34, className }`
- **THEN** the slot renders `BizSimMark` with that size, `className`, and `currentColor` without replacing hero copy or layout slots

#### Scenario: Start-page guide icons

- **WHEN** BizSim registers its Start-page `guide` entries
- **THEN** every `guide` entry carries `icon` rendering the `currentColor` compass mark rather than leaving `icon` undefined

#### Scenario: The host title

- **WHEN** the pack is active
- **THEN** `document.title` remains host-owned and the pack changes only the permitted brand mark/name slots
