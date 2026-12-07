/**
 * Read-only TypeScript contract bridge importing authentic compiled `.d.ts`
 * contracts from `vendor/dsh` for `tests/contracts/dsh-host-contracts.spec.mjs`.
 * Never imported by `packages/bizsim-pack/` at runtime (`host-boundary` intact).
 */
import type { Session, SessionStore } from '../../vendor/dsh/packages/core/session/lib/types/index.d.ts';
import type { Agent, AgentRegistry } from '../../vendor/dsh/packages/core/agent/lib/types/index.d.ts';
import type {
  PreToolDecision,
  ToolErrorInfo,
  ToolExecution,
  ToolExecutionResult,
  ToolFailure,
} from '../../vendor/dsh/packages/core/tools/lib/types/contracts.d.ts';
import type { ToolsService } from '../../vendor/dsh/packages/core/tools/lib/types/index.d.ts';
import type {} from '../../vendor/dsh/packages/core/tools/lib/types/events.d.ts';
import type { WebRoute, WebServer } from '../../vendor/dsh/packages/host/webserver/lib/types/index.d.ts';
import type { WorkingDirectoryService } from '../../vendor/dsh/packages/session/working-directory/lib/types/index.d.ts';
import type { WorkspaceController, WorkspaceValue } from '../../vendor/dsh/packages/api/workspace-controller/lib/types/index.d.ts';
import type { InspectorService } from '../../vendor/dsh/packages/experimental/inspector/lib/types/shared/service.d.ts';
import type { InspectorJsonValue } from '../../vendor/dsh/packages/experimental/inspector/lib/types/shared/json.d.ts';

export type {
  Agent,
  AgentRegistry,
  InspectorJsonValue,
  InspectorService,
  PreToolDecision,
  Session,
  SessionStore,
  ToolErrorInfo,
  ToolExecution,
  ToolExecutionResult,
  ToolFailure,
  ToolsService,
  WebRoute,
  WebServer,
  WorkingDirectoryService,
  WorkspaceController,
  WorkspaceValue,
};

export interface BizSimDshHostBridge {
  session: Session;
  sessionStore: SessionStore;
  agent: Agent;
  agentRegistry: AgentRegistry;
  toolsService: ToolsService;
  toolExecution: ToolExecution;
  toolExecutionResult: ToolExecutionResult;
  toolFailure: ToolFailure;
  toolErrorInfo: ToolErrorInfo;
  preToolDecision: PreToolDecision;
  webServer: WebServer;
  webRoute: WebRoute;
  workingDirectory: WorkingDirectoryService;
  workspaceController: WorkspaceController;
  workspaceValue: WorkspaceValue;
  inspector: InspectorService;
}

export type BizSimPolicyDenyDecision = {
  kind: 'deny';
  reason: string;
  info: {
    name: string;
    code: string;
  };
};

// Compile-time structural compatibility pin: fails tsc if upstream PreToolDecision drops or reshapes `info`.
export type AssertPolicyDenyAssignable<T extends PreToolDecision = BizSimPolicyDenyDecision> = T;
