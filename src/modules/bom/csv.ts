import type { TFunction } from 'i18next';
import type { BomRelease, BomTotals } from '../../api/part-numbers/client';
import { revisionText } from '../parts/itemForm';
import { makers } from './maker';

type Cell = string | number | null | undefined;

/** Text a spreadsheet would run as a formula gets a leading apostrophe; quotes, commas and line breaks are quoted. */
function cellText(value: Cell): string {
  if (typeof value === 'number') return String(value);
  const text = value ?? '';
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** A CSV file; it starts with a byte order mark, without which Excel garbles Chinese. */
export const toCsv = (rows: Cell[][]) => `\uFEFF${rows.map((r) => `${r.map(cellText).join(',')}\r\n`).join('')}`;

/** `t` is the one of the `bom` namespace, for both files. */
export function itemsCsv(t: TFunction<'bom'>, items: BomTotals['items']): string {
  return toCsv([
    [t('parts:partNumber'), t('name'), t('type'), t('parts:material'), t('parts:revision'), t('total'), t('spares'), t('required')],
    ...items.map((r) => [r.partNumber, r.name, t(`parts:typeTag.${r.type}`), r.material?.name, r.revision ? revisionText(r.revision) : '', r.total, r.spares, r.required]),
  ]);
}

/** One row for each part, so that the quantities add up: everyone who makes it is in one cell. `details`: the purchased parts of a release's snapshot, which have the link and note of custom ones. */
export function purchasedCsv(t: TFunction<'bom'>, purchased: BomTotals['purchased'], details?: BomRelease['snapshot']['purchased']): string {
  const detail = (r: BomTotals['purchased'][number]) => details?.find((d) => d.kind === r.kind && d.id === r.id);
  return toCsv([
    [t('name'), t('maker'), t('type'), t('total'), t('spares'), t('required'), ...(details ? [t('url'), t('note')] : [])],
    ...purchased.map((r) => [
      r.name || t(r.kind === 'partbook' ? 'uncachedPart' : 'unknown'), makers(r).join('; '), t(`kindTag.${r.kind}`), r.total, r.spares, r.required,
      ...(details ? [detail(r)?.url, detail(r)?.note] : []),
    ]),
  ]);
}

export function downloadCsv(fileName: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  // After the browser has started reading it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
