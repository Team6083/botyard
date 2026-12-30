import type { OutsourceJob, OutsourceJobSetStage, OutsourceJobSummary, WorkOrder } from '../../../api/work-orders/client';
import { STAGES } from '../filters';
import type { Viewer } from '../rules';

/** What the rules of the server need to know of a job; the job page has all of it. */
type Job = Pick<OutsourceJob, 'stage' | 'assignee' | 'workOrders'>;
/** A stage people set. The later ones follow from the work orders, and `cancelled` is a step of its own. */
export type SettableStage = OutsourceJobSetStage['stage'];

export const MAX_WORK_ORDERS = 100;
const SETTABLE: readonly SettableStage[] = ['draft', 'design_sent', 'quoted', 'confirmed', 'material_sent', 'making', 'ready'];
/** The stages whoever makes parts may set too. */
const PRODUCING: readonly SettableStage[] = ['material_sent', 'making', 'ready'];

const rank = (stage: string) => STAGES.findIndex((s) => s === stage);
/** The vendor was told to make the job, so its work has started. False for a stage the app does not know. */
export const isConfirmed = (stage: string) => rank(stage) >= rank('confirmed') && stage !== 'cancelled';
const isBeforeConfirmed = (stage: string) => rank(stage) >= 0 && rank(stage) < rank('confirmed');
const isOver = (stage: string) => stage === 'closed' || stage === 'cancelled';

const manages = (v: Viewer) => v.scopes.includes('work_orders:manage');
const produces = (v: Viewer) => v.scopes.includes('work_orders:produce') || manages(v);
/** Something was made, so the start of the work can no longer be undone. */
const anyMade = (job: Job) => job.workOrders.some((w) => w.counts.produced > 0 || w.status === 'completed');

/** The work orders that keep the job from being confirmed. */
export const withoutProcess = (job: Pick<OutsourceJob, 'workOrders'>) => job.workOrders.filter((w) => !w.process);

/** Where a move leads: to the start of the work, back before it, or neither. */
export function moveKind(from: string, to: SettableStage): 'confirm' | 'revert' | 'forward' | 'back' {
  if (isConfirmed(from) !== isConfirmed(to)) return isConfirmed(to) ? 'confirm' : 'revert';
  return rank(to) > rank(from) ? 'forward' : 'back';
}

/**
 * The stages to offer. As in ../rules, the server decides again, and a stage the app does not know allows nothing.
 * Confirming is left out while it would be refused; the page says what is missing.
 */
export function stagesFor(job: Job, v: Viewer): SettableStage[] {
  const from = job.stage;
  if (!SETTABLE.some((s) => s === from)) return [];
  return SETTABLE.filter((to) => {
    if (to === from || !(PRODUCING.includes(to) ? produces(v) : manages(v))) return false;
    switch (moveKind(from, to)) {
      case 'confirm':
        return to === 'confirmed' && job.workOrders.length > 0 && withoutProcess(job).length === 0;
      case 'revert':
        return !anyMade(job);
      default:
        return true;
    }
  });
}

/** The usual next step: the stage right after this one, if it may be set. */
export function nextStage(job: Job, v: Viewer): SettableStage | undefined {
  const next = STAGES[rank(job.stage) + 1];
  return stagesFor(job, v).find((s) => s === next);
}

export const JOB_FIELDS = ['vendorName', 'vendorContact', 'assignee', 'expectedAt', 'note'] as const;
export type JobField = (typeof JOB_FIELDS)[number];

export function editableJobFields(job: Pick<OutsourceJobSummary, 'stage' | 'assignee'>, v: Viewer): JobField[] {
  if (rank(job.stage) < 0 || isOver(job.stage)) return [];
  if (manages(v)) return JOB_FIELDS.filter((f) => f !== 'vendorName' || !isConfirmed(job.stage));
  return job.assignee?.id === v.sub ? ['expectedAt', 'note'] : [];
}

/** Whether work orders may be added and removed. */
export const canChangeWorkOrders = (job: Pick<OutsourceJob, 'stage'>, v: Viewer) => manages(v) && isBeforeConfirmed(job.stage);

/** The work orders of which parts may be received; more than what remains is fine. */
export function receivable(job: Job, v: Viewer): WorkOrder[] {
  return produces(v) && isConfirmed(job.stage) && !isOver(job.stage) ? job.workOrders.filter((w) => w.status === 'in_progress') : [];
}

export const canCancelJob = (job: Job, v: Viewer) => manages(v) && rank(job.stage) >= 0 && !isOver(job.stage) && !anyMade(job);
export const cancelJobNeedsReason = (job: Pick<OutsourceJob, 'stage'>) => isConfirmed(job.stage) && !isOver(job.stage);
