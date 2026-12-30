const seg = encodeURIComponent;

export const workOrdersPath = '/work-orders';
export const viewPath = (view: string) => `${workOrdersPath}?view=${view}`;
export const ordersPath = `${workOrdersPath}/orders`;
export const newOrderPath = `${workOrdersPath}/new`;
export const settingsPath = `${workOrdersPath}/settings`;
export const outsourcePath = `${workOrdersPath}/outsource`;
export const newOutsourceJobPath = `${outsourcePath}/new`;
export const workOrderPath = (w: { id: string }) => `${workOrdersPath}/${seg(w.id)}`;
export const orderPath = (o: { id: string }) => `${ordersPath}/${seg(o.id)}`;
export const outsourceJobPath = (j: { id: string }) => `${outsourcePath}/${seg(j.id)}`;

/** The numbers as people say them: WO-12 for a work order, #5 for an order, OS-3 for an outsource job. */
export const workOrderNo = (w: { no: number }) => `WO-${w.no}`;
export const orderNo = (o: { no: number }) => `#${o.no}`;
export const outsourceJobNo = (j: { no: number }) => `OS-${j.no}`;
