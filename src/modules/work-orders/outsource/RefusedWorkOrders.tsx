import { List } from '@chakra-ui/react';
import type { WorkOrder } from '../../../api/work-orders/client';
import { workOrderNo } from '../paths';

/** Names the work orders an error is about, inside its alert. */
export function RefusedWorkOrders({ ids, workOrders }: { ids: string[]; workOrders: WorkOrder[] }) {
  const named = workOrders.filter((w) => ids.includes(w.id));
  if (named.length === 0) return null;
  return (
    <List.Root textStyle="sm" ps="4">
      {named.map((w) => <List.Item key={w.id}>{`${workOrderNo(w)} ${w.part.name}`}</List.Item>)}
    </List.Root>
  );
}
