import { useQuery } from '@tanstack/react-query';
import { useWorkOrders, type WorkOrder } from '../../api/work-orders/client';
import { recentWorkOrdersQuery } from './queries';

/** The texts the latest work orders have in one place, the most frequent first. */
export function usedTexts(workOrders: WorkOrder[], of: (w: WorkOrder) => string): string[] {
  const times = new Map<string, number>();
  for (const w of workOrders) {
    const text = of(w);
    if (text) times.set(text, (times.get(text) ?? 0) + 1);
  }
  return [...times].sort(([a, m], [b, n]) => n - m || a.localeCompare(b)).map(([text]) => text);
}

/** What was filled in before where no API has a list. Without an answer there are simply no choices. */
export function useUsed() {
  const { data = [] } = useQuery(recentWorkOrdersQuery(useWorkOrders()));
  return {
    // A stock chosen from the catalog is not a wording to copy.
    stockSpecs: usedTexts(data, (w) => (w.stockPartId ? '' : w.stockSpec)),
    stockSources: usedTexts(data, (w) => w.stockSource),
    machines: usedTexts(data, (w) => w.machine),
    materials: usedTexts(data, (w) => w.part.material),
  };
}
