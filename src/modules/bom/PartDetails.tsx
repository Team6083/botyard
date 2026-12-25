import { Dialog, Link, Stack, Text } from '@chakra-ui/react';
import { DataTable, FactList, TitleBar, type DataColumn, type Fact } from '@team6083/ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink } from '../../components/ExternalLink';
import { AppDialog } from '../../components/ui/dialog';
import { makers, type Made, type PartbookDetails } from './maker';

/** Text that opens everything known about a partbook part. */
export function PartDetailsLink({ part, label, children }: { part: PartbookDetails; label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Link as="button" variant="underline" textAlign="start" aria-haspopup="dialog" aria-label={label} onClick={() => setOpen(true)}>{children}</Link>
      <AppDialog open={open} onClose={() => setOpen(false)} title={part.name} size="xl">
        <Dialog.Body><Details part={part} /></Dialog.Body>
      </AppDialog>
    </>
  );
}

const SHOWN = 2;

/** Who makes a used thing: the first few, and the rest in its details. */
export function Makers({ child }: { child: Made }) {
  const { t } = useTranslation('bom');
  const all = makers(child);
  const rest = all.length - SHOWN;
  if (all.length === 0) return null;
  return (
    <Stack gap="0" align="start">
      {all.slice(0, SHOWN).map((m, i) => <Text key={i} as="span" overflowWrap="anywhere">{m}</Text>)}
      {rest > 0 && child.part && (
        <PartDetailsLink part={child.part} label={t('moreMakersOf', { count: rest, name: child.part.name })}>{t('moreMakers', { count: rest })}</PartDetailsLink>
      )}
    </Stack>
  );
}

function Details({ part }: { part: PartbookDetails }) {
  const { t, i18n } = useTranslation('bom');
  const unit = part.unit ?? t('pieces');
  const company = (name: string) => name || <Text as="span" color="fg.muted">{t('companyGone')}</Text>;
  const description = (text: string) => text && <Text whiteSpace="pre-wrap">{text}</Text>;
  const facts: Fact[] = [
    ...(part.category.length > 0 ? [{ label: t('category'), value: part.category.join(' / ') }] : []),
    { label: t('countedIn'), value: unit },
    { label: t('readAt'), value: new Date(part.fetchedAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) },
  ];
  const makerColumns: DataColumn<PartbookDetails['manufacturerParts'][number]>[] = [
    { key: 'company', header: t('brand'), priority: 'primary', cell: (m) => company(m.company) },
    { key: 'mpn', header: t('model'), cell: (m) => <ExternalLink url={m.url}>{m.mpn}</ExternalLink> },
    { key: 'description', header: t('description'), cell: (m) => description(m.description) },
  ];
  const supplierColumns: DataColumn<PartbookDetails['supplierParts'][number]>[] = [
    { key: 'company', header: t('supplier'), priority: 'primary', cell: (s) => company(s.company) },
    { key: 'sku', header: t('sku'), cell: (s) => <ExternalLink url={s.url}>{s.sku}</ExternalLink> },
    {
      key: 'for',
      header: t('model'),
      // One that is not in the list is no longer active.
      cell: (s) => s.manufacturerPartId && (part.manufacturerParts.find((m) => m.id === s.manufacturerPartId)?.mpn ?? <Text as="span" color="fg.muted">{t('inactiveModel')}</Text>),
    },
    { key: 'pack', header: t('pack'), cell: (s) => `${s.packQuantity} ${s.packUnit ?? unit}` },
    { key: 'description', header: t('description'), cell: (s) => description(s.description) },
  ];
  return (
    <Stack gap="6">
      {part.description && <Text whiteSpace="pre-wrap">{part.description}</Text>}
      <FactList items={facts} minChildWidth="12rem" />
      {part.parameters.length > 0 && (
        <Section title={t('specifications')}>
          <FactList items={part.parameters.map((p) => ({ label: p.name, value: [p.value, p.unit].filter(Boolean).join(' ') }))} minChildWidth="12rem" />
        </Section>
      )}
      <Section title={t('maker')}>
        <DataTable aria-label={t('maker')} rows={part.manufacturerParts} columns={makerColumns} getRowId={(m) => m.id} emptyCell="—" empty={<Text color="fg.muted">{t('noMakers')}</Text>} />
      </Section>
      <Section title={t('suppliers')}>
        <DataTable aria-label={t('suppliers')} rows={part.supplierParts} columns={supplierColumns} getRowId={(s) => s.id} emptyCell="—" empty={<Text color="fg.muted">{t('noSuppliers')}</Text>} />
      </Section>
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="3" as="section">
      <TitleBar title={title} />
      {children}
    </Stack>
  );
}
