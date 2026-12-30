import { describe, expect, it } from 'vitest';
import type { WorkOrder } from '../../api/work-orders/client';
import { patchBody, valuesOf } from './workOrderForm';

const w = { part: {}, quantity: 1, dueDate: null, note: '', process: null, stockPartId: 's1', stockSpec: 'PC sheet', stockSource: '', machine: '', fulfillment: 'in_house', assignee: null, priority: 'normal' } as unknown as WorkOrder;
const change = (from: WorkOrder, to: object) => patchBody(from, { ...valuesOf(from), ...to }, ['making']);

describe('a change of the stock', () => {
  it('leaves an unchanged one out', () => expect(change(w, {})).toEqual({}));
  it('sends only the id of another stock part', () => expect(change(w, { stockPartId: 's2', stockSpec: 'Tube' })).toEqual({ stockPartId: 's2' }));
  it('takes the stock part away for words, also when they are its name', () => {
    expect(change(w, { stockPartId: '' })).toEqual({ stockPartId: null, stockSpec: 'PC sheet' });
    expect(change(w, { stockPartId: '', stockSpec: '' })).toEqual({ stockPartId: null, stockSpec: '' });
  });
  it('sends only the text when there was no stock part', () => expect(change({ ...w, stockPartId: null }, { stockSpec: 'Tube' })).toEqual({ stockSpec: 'Tube' }));
});
