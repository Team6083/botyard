import { Badge, Button, HStack, Link, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, type DataColumn } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuLink, LuPencil, LuPlus, LuShoppingCart } from 'react-icons/lu';
import type { CustomPart } from '../../api/part-numbers/client';
import { pageState } from '../../components/PageStates';
import { useDialogTarget } from '../../components/useDialogTarget';
import { useCan } from '../projects/useProject';
import { CustomPartDialog, LinkCustomPartDialog } from './CustomPartDialogs';
import { useBomQueries } from './queries';

/** Purchased parts that are not in partbook. */
export function CustomPartsPage() {
  const { t } = useTranslation('bom');
  const canEdit = useCan('bom:edit');
  const parts = useQuery(useBomQueries().customParts);
  const [creating, setCreating] = useState(false);
  const editing = useDialogTarget<CustomPart>();
  const linking = useDialogTarget<CustomPart>();
  const wait = pageState(parts);
  if (wait || !parts.data) return wait;
  const load = async (id: string) => (await parts.refetch({ throwOnError: true })).data?.find((p) => p.id === id);

  const columns: DataColumn<CustomPart>[] = [
    {
      key: 'name',
      header: t('name'),
      priority: 'primary',
      cell: (p) => (
        <HStack>
          {p.name}
          {p.linkedPartbookId && <Badge colorPalette="green">{t('linked')}</Badge>}
        </HStack>
      ),
    },
    { key: 'brand', header: t('brand'), cell: (p) => p.brand },
    { key: 'model', header: t('model'), cell: (p) => p.model },
    {
      key: 'url',
      header: t('url'),
      // Only web links; the API checks this too.
      cell: (p) => /^https?:\/\//i.test(p.url) && <Link href={p.url} target="_blank" rel="noopener noreferrer" variant="underline">{new URL(p.url).hostname}</Link>,
    },
    { key: 'note', header: t('note'), priority: 'secondary', cell: (p) => p.note && <Text whiteSpace="pre-wrap">{p.note}</Text> },
  ];
  return (
    <Stack gap="4">
      <HStack justify="space-between" align="start">
        <Text color="fg.muted">{t('customPartsHelp')}</Text>
        {canEdit && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <LuPlus />
            {t('newCustomPart')}
          </Button>
        )}
      </HStack>
      <DataTable
        aria-label={t('customParts')}
        rows={parts.data}
        columns={columns}
        getRowId={(p) => p.id}
        emptyCell="—"
        empty={<EmptyState icon={<LuShoppingCart />} title={t('noCustomParts')} />}
        // A linked part is read-only.
        rowActions={canEdit ? (p) => (p.linkedPartbookId ? [] : [
          { value: 'edit', label: t('common:actions.edit'), icon: <LuPencil />, onSelect: () => editing.show(p) },
          { value: 'link', label: t('link'), icon: <LuLink />, onSelect: () => linking.show(p) },
        ]) : undefined}
      />
      <CustomPartDialog open={creating} onClose={() => setCreating(false)} />
      {editing.target && <CustomPartDialog open={editing.open} onClose={editing.close} part={editing.target} load={() => load(editing.target!.id)} />}
      {linking.target && <LinkCustomPartDialog open={linking.open} onClose={linking.close} part={linking.target} load={() => load(linking.target!.id)} />}
    </Stack>
  );
}
