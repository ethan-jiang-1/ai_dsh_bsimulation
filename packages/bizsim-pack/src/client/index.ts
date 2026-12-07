import type { ClientPluginContext } from './contract/types.ts'
import { apply as registerApply, inject as registerInject } from './registration.tsx'

export const inject = registerInject

export function apply(ctx: ClientPluginContext): void {
  registerApply(ctx)
}
