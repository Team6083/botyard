import { Badge, Button, Stack } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, PageColumn, TitleBar, type DataColumn } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuLayers, LuPencil, LuPlus } from 'react-icons/lu';
import { usePartNumbers, type Material } from '../../api/part-numbers/client';
import { pageState } from '../../components/PageStates';
import { useDialogTarget } from '../../components/useDialogTarget';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { useMaterials } from '../parts/queries';
import { meQuery } from '../projects/useMe';
import { MaterialDialog } from './MaterialDialog';

/** The materials every project chooses from. */
export function MaterialsPage() {
  // Asked without a session too: the refusal sends an anonymous visitor to sign in.
  const me = useQuery(meQuery(usePartNumbers()));
  const wait = pageState(me);
  if (wait || !me.data) return wait;
  return me.data.isAdmin ? <MaterialList /> : <NotFoundPage />;
}

function MaterialList() {
  const { t } = useTranslation('admin');
  const materials = useMaterials();
  const [creating, setCreating] = useState(false);
  const editing = useDialogTarget<Material>();
  const wait = pageState(materials);
  if (wait || !materials.data) return wait;
  const columns: DataColumn<Material>[] = [
    { key: 'name', header: t('name'), priority: 'primary', cell: (m) => m.name },
    { key: 'status', header: t('status.label'), width: '10rem', cell: (m) => <Badge colorPalette={m.status === 'active' ? 'green' : undefined}>{t(`status.${m.status}`)}</Badge> },
    { key: 'order', header: t('sortOrder'), numeric: true, width: '8rem', cell: (m) => m.sortOrder },
  ];
  return (
    <PageColumn>
      <Stack gap="6">
        <TitleBar
          level={1}
          title={t('materials')}
          description={t('materialsHelp')}
          end={
            <Button size="sm" onClick={() => setCreating(true)}>
              <LuPlus />
              {t('newMaterial')}
            </Button>
          }
        />
        <DataTable
          aria-label={t('materials')}
          rows={materials.data}
          columns={columns}
          getRowId={(m) => m.id}
          empty={<EmptyState icon={<LuLayers />} title={t('noMaterials')} />}
          rowActions={(m) => [{ value: 'edit', label: t('common:actions.edit'), icon: <LuPencil />, onSelect: () => editing.show(m) }]}
        />
        <MaterialDialog open={creating} onClose={() => setCreating(false)} />
        {editing.target && (
          <MaterialDialog
            open={editing.open}
            onClose={editing.close}
            material={editing.target}
            load={async () => (await materials.refetch({ throwOnError: true })).data?.find((m) => m.id === editing.target!.id)}
          />
        )}
      </Stack>
    </PageColumn>
  );
}
