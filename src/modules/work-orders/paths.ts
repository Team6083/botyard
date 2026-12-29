const seg = encodeURIComponent;

export const workOrdersPath = '/work-orders';
export const ordersPath = `${workOrdersPath}/orders`;
export const newOrderPath = `${workOrdersPath}/new`;
export const settingsPath = `${workOrdersPath}/settings`;
export const workOrderPath = (w: { id: string }) => `${workOrdersPath}/${seg(w.id)}`;
export const orderPath = (o: { id: string }) => `${ordersPath}/${seg(o.id)}`;

/** The numbers as people say them: WO-12 for a work order, #5 for an order. */
export const workOrderNo = (w: { no: number }) => `WO-${w.no}`;
export const orderNo = (o: { no: number }) => `#${o.no}`;
