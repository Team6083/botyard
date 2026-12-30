import { z } from 'zod';
import type { OutsourceJobPatch, OutsourceJobReceive, OutsourceJobSummary, WorkOrder } from '../../../api/work-orders/client';
import { optionalText, optionalWholeNumber, requiredText } from '../../../components/ui/form';
import type { JobField } from './rules';

/** "" stands for none. The names are those of the API, so its field errors fit. */
export const jobSchema = z.object({
  vendor: z.object({ name: requiredText(100), contact: optionalText(200) }),
  expectedAt: z.string(),
  assigneeId: z.string(),
  note: optionalText(2000),
});
export type JobValues = z.infer<typeof jobSchema>;

export const jobValuesOf = (j: OutsourceJobSummary): JobValues => ({
  vendor: { name: j.vendor.name, contact: j.vendor.contact.trim() },
  expectedAt: j.expectedAt ?? '',
  assigneeId: j.assignee?.id ?? '',
  note: j.note.trim(),
});

/** Only what changed, of the fields that were shown: the server refuses others by their name alone. */
export function jobPatch(job: OutsourceJobSummary, v: JobValues, fields: readonly JobField[]): OutsourceJobPatch {
  const old = jobValuesOf(job);
  const changed = (field: JobField, from: string, to: string) => fields.includes(field) && from !== to;
  const patch: OutsourceJobPatch = {};
  const name = changed('vendorName', old.vendor.name, v.vendor.name);
  const contact = changed('vendorContact', old.vendor.contact, v.vendor.contact);
  // The server replaces the vendor as a whole.
  if (name || contact) patch.vendor = { name: name ? v.vendor.name : job.vendor.name, contact: contact ? v.vendor.contact : job.vendor.contact };
  if (changed('expectedAt', old.expectedAt, v.expectedAt)) patch.expectedAt = v.expectedAt || null;
  if (changed('assignee', old.assigneeId, v.assigneeId)) patch.assigneeId = v.assigneeId || null;
  if (changed('note', old.note, v.note)) patch.note = v.note;
  return patch;
}

/** Each vendor once, as the newest of its jobs has it; the jobs come newest first. */
export function vendorsOf(jobs: Pick<OutsourceJobSummary, 'vendor'>[]): OutsourceJobSummary['vendor'][] {
  const byName = new Map<string, OutsourceJobSummary['vendor']>();
  for (const { vendor } of jobs) if (!byName.has(vendor.name)) byName.set(vendor.name, vendor);
  return [...byName.values()];
}

const isLeftOut = (quantity: string) => Number(quantity) === 0;

/** What arrived of each work order; a line without a quantity is left out. */
export const receiveSchema = z.object({
  lines: z
    .array(z.object({ workOrderId: z.string(), quantity: optionalWholeNumber(0, 9999), note: optionalText(2000) }))
    .superRefine((lines, ctx) => {
      lines.forEach((l, i) => {
        // The note would be lost without a word.
        if (isLeftOut(l.quantity) && l.note) ctx.addIssue({ code: 'custom', path: [i, 'quantity'], message: 'common:fieldCodes.required' });
      });
    }),
});
export type ReceiveValues = z.infer<typeof receiveSchema>;

export const receiveValuesOf = (workOrders: WorkOrder[]): ReceiveValues => ({
  lines: workOrders.map((w) => ({ workOrderId: w.id, quantity: w.counts.remaining > 0 ? String(w.counts.remaining) : '', note: '' })),
});

export const receiveItems = (v: ReceiveValues): OutsourceJobReceive['items'] =>
  v.lines.filter((l) => !isLeftOut(l.quantity)).map((l) => ({ workOrderId: l.workOrderId, quantity: Number(l.quantity), note: l.note }));
