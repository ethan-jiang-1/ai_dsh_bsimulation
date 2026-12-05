/**
 * Read-only TypeScript contract bridge importing authentic compiled `.d.ts`
 * contracts from `vendor/dsh` for `tests/contracts/dsh-client-contracts.spec.mjs`.
 * Never imported by `packages/bizsim-pack/` at runtime (`host-boundary` intact).
 */
import type { IConversation } from '../../vendor/dsh/packages/client/ui-conversation/lib/types/client/service.d.ts';
import type { ComposerBlock, ComposerBlocks } from '../../vendor/dsh/packages/client/ui-conversation/lib/types/client/contract/composer-blocks.d.ts';
import type { InputActions } from '../../vendor/dsh/packages/client/ui-conversation/lib/types/client/contract/input.d.ts';
import type {
  PreparingToolCall,
  StartedToolCall,
  ToolArgs,
  ToolResultNode,
} from '../../vendor/dsh/packages/client/ui-conversation/lib/types/client/contract/records.d.ts';
import type { LayoutController } from '../../vendor/dsh/packages/client/ui-layout/lib/types/client/service.d.ts';
import type { SidebarRightController } from '../../vendor/dsh/packages/client/ui-sidebar-right/lib/types/client/service.d.ts';
import type { SidebarRightTabRegistry } from '../../vendor/dsh/packages/client/ui-sidebar-right/lib/types/client/tab-registry.d.ts';
import type { CommandUiRuntime } from '../../vendor/dsh/packages/client/ui-commands/lib/types/client/service.d.ts';
import type { Shortcuts } from '../../vendor/dsh/packages/client/shortcuts/lib/types/client/types.d.ts';
import type { UiWorkspace } from '../../vendor/dsh/packages/client/ui-workspace/lib/types/client/navigation.d.ts';
import type { MarkdownCodeLabels, MarkdownLabels } from '../../vendor/dsh/packages/client/ui-primitives/lib/types/markdown/MarkdownText.d.ts';
import type {
  ISessions,
  SessionListState,
  SessionSummary,
} from '../../vendor/dsh/packages/api/session-controller/lib/types/client/index.d.ts';
import type {
  IWorkspaces,
  WorkspaceSnapshot,
} from '../../vendor/dsh/packages/api/workspace-controller/lib/types/client/service.d.ts';
import type { WorkspaceFilesNamespace } from '../../vendor/dsh/packages/api/workspace-files/lib/types/client/remote.d.ts';
import type { SessionStatus, UseSessionStatus } from '../../vendor/dsh/packages/client/ui-session/lib/types/client/index.d.ts';
import type { PartialArguments } from '../../vendor/dsh/packages/util/values/lib/types/partial-json.d.ts';

export interface BizSimDshClientBridge {
  layout: LayoutController;
  inputActions: InputActions;
  sidebarRight: SidebarRightController;
  sidebarRightTabs: SidebarRightTabRegistry;
  commandUi: CommandUiRuntime;
  shortcuts: Shortcuts;
  uiWorkspace: UiWorkspace;
  conversation: IConversation;
  composerBlock: ComposerBlock;
  composerBlocks: ComposerBlocks;
  sessions: ISessions;
  sessionListState: SessionListState;
  sessionSummary: SessionSummary;
  sessionStatus: SessionStatus;
  useSessionStatus: UseSessionStatus;
  workspaces: IWorkspaces;
  workspaceSnapshot: WorkspaceSnapshot;
  workspaceFiles: WorkspaceFilesNamespace;
  startedToolCall: StartedToolCall;
  preparingToolCall: PreparingToolCall;
  toolResultNode: ToolResultNode;
  toolArgs: ToolArgs;
  partialArguments: PartialArguments;
  markdownLabels: MarkdownLabels;
  markdownCodeLabels: MarkdownCodeLabels;
}
