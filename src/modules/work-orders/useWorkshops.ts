import { createContext, useContext } from 'react';
import type { Me, WorkOrder, Workshop } from '../../api/work-orders/client';
import type { Viewer } from './rules';

export interface WorkshopState {
  me: Me;
  /** The default one first. There is always at least one. */
  workshops: Workshop[];
}

export const WorkshopsContext = createContext<WorkshopState | null>(null);

export function useWorkshops(): WorkshopState {
  const state = useContext(WorkshopsContext);
  if (!state) throw new Error('useWorkshops used outside WorkOrdersGate');
  return state;
}

/** The user as seen from a work order's workshop. */
export function useViewer(): (w: Pick<WorkOrder, 'workshop'>) => Viewer {
  return viewerIn(useWorkshops());
}

export function viewerIn({ me, workshops }: WorkshopState): (w: Pick<WorkOrder, 'workshop'>) => Viewer {
  return (w) => ({ sub: me.sub, scopes: workshops.find((s) => s.key === w.workshop)?.myScopes ?? [] });
}
