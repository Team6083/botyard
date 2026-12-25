import type { components } from '../../api/part-numbers/schema';

export type PartbookDetails = components['schemas']['PartbookDetails'];

/** What says who makes a used thing. */
export interface Made {
  brand?: string;
  model?: string;
  /** Everything about a partbook part; missing for one last read before the API had it, which then has a brand and model. */
  part?: PartbookDetails;
}

/** Brand and model on one line: "AndyMark / am-0255". */
export const makerText = (p: { brand?: string; model?: string }) => [p.brand, p.model].filter(Boolean).join(' / ');

/** Everyone who makes it, in the API's order, which prefers none. A custom part has the one that was typed in. */
export const makers = (p: Made): string[] =>
  (p.part ? p.part.manufacturerParts.map((m) => makerText({ brand: m.company, model: m.mpn })) : [makerText(p)]).filter(Boolean);
