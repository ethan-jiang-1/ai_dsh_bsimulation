import type { ProjectionData, ProjectionStep } from './types.ts'

/**
 * The five-stage spine the Lead speaks (Frame, Basis, Simulate, Review, Decide; the copy is in the dictionaries). One pure
 * derivation from fields the projection already carries (`run.phase`, `run.type`, `process.steps`, `ask.hitl`);
 * it reads nothing new and writes nothing. The eight-phase audit view in the Process tab is a different, finer
 * view and is not replaced.
 */
export const STAGE_IDS = ['frame', 'basis', 'simulate', 'review', 'decide'] as const
export type StageId = typeof STAGE_IDS[number]

/** `you`: a human decision is pending; `running`: nothing is needed from the human; `done`: the run is closed. */
export type SpineNeed = 'you' | 'running' | 'done'

export interface StageSpine {
  /** Strip steps with ids `stage.<id>`; the raw evidence steps for a phase this map does not know. */
  readonly steps: readonly ProjectionStep[]
  readonly need: SpineNeed
}

const REVIEW = STAGE_IDS.indexOf('review')
const DECIDE = STAGE_IDS.indexOf('decide')

function started(steps: readonly ProjectionStep[], id: string): boolean {
  const state = steps.find(step => step.id === id)?.state
  return state === 'ran' || state === 'running' || state === 'active'
}

/** Index of the stage in progress; `STAGE_IDS.length` when the run is closed; -1 for an unknown phase. */
function currentStage(phase: string, quick: boolean, steps: readonly ProjectionStep[]): number {
  switch (phase) {
    case 'intake': return 0
    case 'framed':
    case 'basis': return 1
    case 'simulated': return !quick && (started(steps, 'panel') || started(steps, 'pev-a')) ? REVIEW : 2
    case 'reviewed': return quick ? DECIDE : REVIEW
    case 'candidates':
    case 'validated': return DECIDE
    case 'closed': return STAGE_IDS.length
    default: return -1
  }
}

export function deriveStageSpine(p: ProjectionData | null | undefined): StageSpine {
  const phase = p?.run?.phase ?? ''
  const rawSteps = p?.process?.steps ?? []
  const hitl = p?.ask?.hitl?.type ?? null
  const need: SpineNeed = phase === 'closed' ? 'done' : hitl ? 'you' : 'running'
  const quick = p?.run?.type === 'quick_review'
  const current = currentStage(phase, quick, rawSteps)
  if (current < 0) return { steps: rawSteps.filter(step => step.state !== 'n/a'), need }
  const steps = STAGE_IDS.map((id, index): ProjectionStep => {
    const state = quick && index === REVIEW
      ? 'n/a'
      : index < current
        ? 'ran'
        : index === current
          ? (hitl === 'blocked' ? 'blocked' : 'active')
          : 'missing'
    return { id: `stage.${id}`, state }
  })
  return { steps, need }
}
