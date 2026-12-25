import { Dialog, Link, Stack, Text } from '@chakra-ui/react';
import { FactList, TitleBar, type Fact } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink } from '../../components/ExternalLink';
import { AppDialog } from '../../components/ui/dialog';
import type { Made, PartbookDetails } from './maker';

/** What can be known about a purchased part besides its name. */
export interface Purchased extends Made {
  url?: string;
  note?: string;
}

/** The name of a purchased part. It opens what is known about the part; without anything it is only text. */
export function PurchasedName({ name, child }: { name: string; child: Purchased }) {
  const [open, setOpen] = useState(false);
  if (!child.part && !child.brand && !child.model && !child.url && !child.note) return <Text>{name}</Text>;
  return (
    <>
      {/* The underline is the only sign that there is more. A button centers a name that wraps. */}
      <Link as="button" variant="underline" textAlign="start" onClick={() => setOpen(true)}>{name}</Link>
      <AppDialog open={open} onClose={() => setOpen(false)} title={name}>
        <Dialog.Body>{child.part ? <PartbookFacts part={child.part} /> : <TypedFacts child={child} />}</Dialog.Body>
      </AppDialog>
    </>
  );
}

/** A custom part, or a partbook part that was not read again since the API returns all of it. */
function TypedFacts({ child }: { child: Purchased }) {
  const { t } = useTranslation('bom');
  const facts: Fact[] = [
    ...(child.brand ? [{ label: t('brand'), value: child.brand }] : []),
    ...(child.model ? [{ label: t('model'), value: child.model }] : []),
    ...(child.url ? [{ label: t('url'), value: <ExternalLink url={child.url} /> }] : []),
    ...(child.note ? [{ label: t('note'), value: <Text whiteSpace="pre-wrap">{child.note}</Text> }] : []),
  ];
  return <FactList items={facts} />;
}

function PartbookFacts({ part }: { part: PartbookDetails }) {
  const { t, i18n } = useTranslation('bom');
  const company = (name: string) => name || t('companyGone');
  // One that is not in the list is no longer active.
  const modelOf = (id: string) => part.manufacturerParts.find((m) => m.id === id)?.mpn ?? t('inactiveModel');
  return (
    <Stack gap="6">
      {part.description && <Text whiteSpace="pre-wrap">{part.description}</Text>}
      <FactList
        items={[
          ...(part.category.length > 0 ? [{ label: t('category'), value: part.category.join(' / ') }] : []),
          ...(part.unit ? [{ label: t('countedIn'), value: part.unit }] : []),
          { label: t('readAt'), value: new Date(part.fetchedAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) },
        ]}
      />
      <Facts title={t('specifications')} items={part.parameters.map((p) => ({ label: p.name, value: [p.value, p.unit].filter(Boolean).join(' ') }))} />
      <Facts
        title={t('maker')}
        items={part.manufacturerParts.map((m) => ({
          label: company(m.company),
          value: (
            <Stack gap="1">
              <ExternalLink url={m.url}>{m.mpn}</ExternalLink>
              {m.description && <Text color="fg.muted">{m.description}</Text>}
            </Stack>
          ),
        }))}
      />
      <Facts
        title={t('suppliers')}
        items={part.supplierParts.map((s) => ({
          label: company(s.company),
          value: (
            <Stack gap="1">
              <ExternalLink url={s.url}>{s.sku}</ExternalLink>
              {s.manufacturerPartId && <Text>{t('forModel', { model: modelOf(s.manufacturerPartId) })}</Text>}
              {(s.packQuantity !== '1' || s.packUnit) && <Text>{t('packOf', { quantity: s.packQuantity, unit: s.packUnit ?? part.unit ?? t('pieces') })}</Text>}
              {s.description && <Text color="fg.muted">{s.description}</Text>}
            </Stack>
          ),
        }))}
      />
    </Stack>
  );
}

/** Left out when partbook has none. */
function Facts({ title, items }: { title: string; items: Fact[] }) {
  if (items.length === 0) return null;
  return (
    <Stack gap="3" as="section">
      <TitleBar level={3} title={title} />
      <FactList items={items} />
    </Stack>
  );
}
