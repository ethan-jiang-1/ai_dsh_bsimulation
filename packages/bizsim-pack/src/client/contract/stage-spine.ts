import { RUN_PHASES, assertNever, classifyRunStatus, isKnownRunStatus, type RunPhase } from '../../shared/contracts.ts'
import type { ProjectionData, ProjectionStep } from './types.ts'

/**
 * The five-stage spine the Lead speaks (Frame, Basis, Simulate, Review, Decide; the copy is in the dictionaries). One pure
 * derivation from fields the projection already carries (`run.phase`, `run.type`, `process.steps`, `ask.hitl`);
 * it reads nothing new and writes nothing. The eight-phase audit view in the Process tab is a different, finer
 * view and is not replaced.
 */
export const STAGE_IDS = ['frame', 'basis', 'simulate', 'review', 'decide'] as const

/**
 * `you`: a human decision is pending (or a refusal needs a human); `running`: nothing is needed from the human;
 * `stopped`: the human chose to stop at the route choice; `done`: the run is closed.
 */
export type SpineNeed = 'you' | 'running' | 'stopped' | 'done'

export interface StageSpine {
  /** Strip steps with ids `stage.<id>`; the raw evidence steps for a phase this map does not know. */
  readonly steps: readonly ProjectionStep[]
  readonly need: SpineNeed
}

const REVIEW = STAGE_IDS.indexOf('review')
const DECIDE = STAGE_IDS.indexOf('decide')

function isRunPhase(value: string): value is RunPhase {
  return (RUN_PHASES as readonly string[]).includes(value)
}

function started(steps: readonly ProjectionStep[], id: string): boolean {
  const state = steps.find(step => step.id === id)?.state
  return state === 'ran' || state === 'running' || state === 'active'
}

/** Index of the stage in progress; `STAGE_IDS.length` when the run is closed; -1 for an unknown phase. */
function currentStage(
  phase: string, quick: boolean, steps: readonly ProjectionStep[], hitl: string | null, stopped: boolean, answeredRoute: boolean,
): number {
  if (!isRunPhase(phase)) return -1
  switch (phase) {
    case 'intake': return 0
    case 'framed':
    case 'basis': return 1
    case 'simulated': return !quick && (started(steps, 'panel') || started(steps, 'pev-a')) ? REVIEW : 2
    // The route choice (H1) is the last Review act; once it is answered the finalize/H2 work is Decide.
    case 'reviewed': return !quick && (hitl === 'review_route' || (hitl === 'blocked' && !answeredRoute) || stopped) ? REVIEW : DECIDE
    case 'candidates':
    case 'validated': return DECIDE
    case 'closed': return STAGE_IDS.length
    default: return assertNever(phase, 'RunPhase')
  }
}

export function deriveStageSpine(p: ProjectionData | null | undefined): StageSpine {
  const phase = p?.run?.phase ?? ''
  const rawSteps = p?.process?.steps ?? []
  const hitl = p?.ask?.hitl?.type ?? null
  const refusals = p?.process?.refusals ?? []
  const stopped = refusals.includes('review_route: stop')
  const answeredRoute = (p?.decisions ?? []).some(decision => decision.type === 'review_route' && (decision.option === 'finalize' || decision.option === 'candidates'))
  const status = p?.run?.status
  const statusClass = isKnownRunStatus(status) ? classifyRunStatus(status) : null
  const superseded = statusClass === 'superseded'
  const need: SpineNeed = phase === 'closed' || superseded
    ? 'done'
    : hitl
      ? 'you'
      : stopped
        ? 'stopped'
        : statusClass === 'blocked' || statusClass === 'human_wait' || refusals.length > 0 ? 'you' : 'running'
  const quick = p?.run?.type === 'quick_review'
  const current = currentStage(phase, quick, rawSteps, hitl, stopped, answeredRoute)
  if (current < 0) return { steps: rawSteps.filter(step => step.state !== 'n/a'), need }
  const steps = STAGE_IDS.map((id, index): ProjectionStep => {
    const state = quick && index === REVIEW
      ? 'n/a'
      : index < current
        ? 'ran'
        : index === current
          ? (superseded ? 'superseded' : (hitl === 'blocked' || statusClass === 'blocked') ? 'blocked' : 'active')
          : 'missing'
    return { id: `stage.${id}`, state }
  })
  return { steps, need }
}
