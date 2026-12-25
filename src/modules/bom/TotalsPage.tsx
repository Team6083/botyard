import { Button, Stack } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuRefreshCw, LuSlidersHorizontal } from 'react-icons/lu';
import { body } from '../../api/part-numbers/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { pageState } from '../../components/PageStates';
import { useDialogTarget } from '../../components/useDialogTarget';
import { itemPath } from '../parts/paths';
import { useCan, useProject } from '../projects/useProject';
import { useChildName } from './LineChild';
import { OverrideDialog, type OverrideTarget } from './OverrideDialog';
import { MissingFromTotals } from './MissingFromTotals';
import { useBomMutation, useBomQueries } from './queries';
import { SparesCell } from './SparesCell';
import { TotalsTables } from './TotalsTables';

export function TotalsPage() {
  const { t } = useTranslation('bom');
  const project = useProject();
  const queries = useBomQueries();
  const canEdit = useCan('bom:edit');
  const childName = useChildName();
  const totals = useQuery(queries.totals);
  const overrides = useQuery(queries.overrides);
  const adjusting = useDialogTarget<OverrideTarget>();
  const refresh = useBomMutation((api, path) => body(api.POST('/projects/{org}/{proj}/bom/partbook-refresh', { params: { path } })));
  const wait = pageState(totals);
  if (wait || !totals.data) return wait;

  const canSync = canEdit && totals.data.purchased.some((p) => p.kind === 'partbook');
  const adjust = (target: OverrideTarget) => [
    { value: 'adjust', label: t('adjust'), icon: <LuSlidersHorizontal />, onSelect: () => adjusting.show(target) },
  ];
  return (
    <Stack gap="6">
      <ErrorAlert error={refresh.error} />
      <MissingFromTotals />
      <TotalsTables
        totals={totals.data}
        exportName={`${project.prefix}-BOM-draft`}
        overrides={overrides.data}
        itemLink={(r) => itemPath(project, r)}
        sparesCell={canEdit && overrides.data ? (r) => {
          if ('itemId' in r) return r.type === 'part' ? <SparesCell target={{ kind: 'item', id: r.itemId, name: r.name }} spares={r.spares} /> : undefined;
          return <SparesCell target={{ kind: r.kind, id: r.id, name: childName(r.kind, r) }} spares={r.spares} />;
        } : undefined}
        itemActions={canEdit ? (r) => (r.type === 'part' ? adjust({ kind: 'item', id: r.itemId, name: r.name }) : []) : undefined}
        purchasedActions={canEdit ? (r) => adjust({ kind: r.kind, id: r.id, name: childName(r.kind, r) }) : undefined}
        purchasedHelp={canSync && t('refreshHelp')}
        purchasedEnd={canSync && (
          <Button
            size="sm"
            variant="outline"
            loading={refresh.isPending}
            onClick={() => refresh.mutate(undefined, { onSuccess: (r) => toaster.success({ title: t('refreshed', { count: r.updated }) }) })}
          >
            <LuRefreshCw />
            {t('refresh')}
          </Button>
        )}
      />
      {adjusting.target && <OverrideDialog open={adjusting.open} onClose={adjusting.close} target={adjusting.target} />}
    </Stack>
  );
}
