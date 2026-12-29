import { z } from 'zod';
import type { ManualItem, WorkOrder, WorkOrderPatch } from '../../api/work-orders/client';
import { optionalText, requiredText, wholeNumber } from '../../components/ui/form';
import type { FieldGroup } from './rules';

/** What the person who orders fills in; "" stands for none. The names are those of the API, so its field errors fit. */
export const itemSchema = z.object({
  part: z.object({
    name: requiredText(100),
    partNumber: optionalText(60),
    revision: optionalText(20),
    material: optionalText(100),
    fileLocation: optionalText(500),
  }),
  quantity: wholeNumber(1, 9999),
  dueDate: z.string(),
  note: optionalText(2000),
  processId: z.string(),
  stockSpec: optionalText(200),
  stockSource: optionalText(100),
});
export type ItemValues = z.infer<typeof itemSchema>;

export const emptyItem = (): ItemValues => ({
  part: { name: '', partNumber: '', revision: '', material: '', fileLocation: '' },
  quantity: '1',
  dueDate: '',
  note: '',
  processId: '',
  stockSpec: '',
  stockSource: '',
});

export const orderSchema = z.object({ title: requiredText(100), items: z.array(itemSchema).min(1).max(100) });
export type OrderValues = z.infer<typeof orderSchema>;

export const itemBody = (v: ItemValues): ManualItem => ({ ...v, quantity: Number(v.quantity), dueDate: v.dueDate || null, processId: v.processId || null });

export const workOrderSchema = itemSchema.extend({
  machine: optionalText(100),
  fulfillment: z.enum(['in_house', 'outsourced']),
  assigneeId: z.string(),
  priority: z.enum(['low', 'normal', 'high']),
});
export type WorkOrderValues = z.infer<typeof workOrderSchema>;

export const valuesOf = (w: WorkOrder): WorkOrderValues => ({
  part: { ...w.part },
  quantity: String(w.quantity),
  dueDate: w.dueDate ?? '',
  note: w.note.trim(),
  processId: w.process?.id ?? '',
  stockSpec: w.stockSpec,
  stockSource: w.stockSource,
  machine: w.machine,
  fulfillment: w.fulfillment,
  assigneeId: w.assignee?.id ?? '',
  priority: w.priority,
});

const FIELDS: Record<FieldGroup, (keyof WorkOrderValues)[]> = {
  part: ['part'],
  request: ['quantity', 'dueDate', 'note'],
  making: ['processId', 'stockSpec', 'stockSource'],
  machine: ['machine'],
  fulfillment: ['fulfillment'],
  planning: ['assigneeId', 'priority'],
};

/** Only what changed, of the fields that were shown: the server refuses others by their name alone. */
export function patchBody(w: WorkOrder, v: WorkOrderValues, groups: readonly FieldGroup[]): WorkOrderPatch {
  const old = valuesOf(w);
  const patch: WorkOrderPatch = {
    part: v.part,
    quantity: Number(v.quantity),
    dueDate: v.dueDate || null,
    note: v.note,
    processId: v.processId || null,
    stockSpec: v.stockSpec,
    stockSource: v.stockSource,
    machine: v.machine,
    fulfillment: v.fulfillment,
    assigneeId: v.assigneeId || null,
    priority: v.priority,
  };
  const partChanged = Object.entries(v.part).some(([key, value]) => value !== old.part[key as keyof typeof old.part]);
  const changed = groups.flatMap((g) => FIELDS[g]).filter((f) => (f === 'part' ? partChanged : v[f] !== old[f]));
  return Object.fromEntries(changed.map((f) => [f, patch[f]]));
}
