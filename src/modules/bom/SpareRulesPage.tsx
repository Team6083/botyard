import { Button, HStack, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuPencil, LuPlus, LuTrash2 } from 'react-icons/lu';
import { body, ifMatch, type SpareRule } from '../../api/part-numbers/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { pageState } from '../../components/PageStates';
import { useDialogTarget } from '../../components/useDialogTarget';
import { useCan } from '../projects/useProject';
import { ConfirmDelete } from '../../components/ConfirmDelete';
import { useBomMutation, useBomQueries, useCategories } from './queries';
import { SpareRuleDialog } from './SpareRuleDialog';
import { SpareRulesTable } from './SpareRulesTable';
import { useRuleTargetName } from './useRuleTargetName';

export function SpareRulesPage() {
  const { t } = useTranslation('bom');
  const canEdit = useCan('bom:edit');
  const rules = useQuery(useBomQueries().spareRules);
  const categories = useCategories();
  const targetName = useRuleTargetName();
  const [creating, setCreating] = useState(false);
  const editing = useDialogTarget<SpareRule>();
  const deleting = useDialogTarget<SpareRule>();
  const remove = useBomMutation((api, path, rule: SpareRule) =>
    body(api.DELETE('/projects/{org}/{proj}/bom/spare-rules/{ruleId}', { params: { path: { ...path, ruleId: rule.id }, header: ifMatch(rule.version) } })),
  );
  const wait = pageState(rules);
  if (wait || !rules.data) return wait;
  const load = async (id: string) => (await rules.refetch({ throwOnError: true })).data?.find((r) => r.id === id);
  return (
    <Stack gap="4">
      <HStack justify="space-between" align="start">
        <Text color="fg.muted">{t('rulesHelp')}</Text>
        {canEdit && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <LuPlus />
            {t('newRule')}
          </Button>
        )}
      </HStack>
      {/* Only the names of category rules are missing then. */}
      {categories.isError && rules.data.some((r) => r.targetKind === 'partbookCategory') && (
        <ErrorAlert error={categories.error} onRetry={() => void categories.refetch()} />
      )}
      <SpareRulesTable
        rules={rules.data}
        rowActions={canEdit ? (r) => [
          { value: 'edit', label: t('common:actions.edit'), icon: <LuPencil />, onSelect: () => editing.show(r) },
          { value: 'delete', label: t('common:actions.delete'), icon: <LuTrash2 />, danger: true, onSelect: () => deleting.show(r) },
        ] : undefined}
      />
      <SpareRuleDialog open={creating} onClose={() => setCreating(false)} rules={rules.data} />
      {editing.target && <SpareRuleDialog open={editing.open} onClose={editing.close} rules={rules.data} rule={editing.target} load={() => load(editing.target!.id)} />}
      {deleting.target && (
        <ConfirmDelete
          open={deleting.open}
          onClose={deleting.close}
          title={t('deleteRuleTitle')}
          body={t('deleteRuleBody', { name: targetName(deleting.target).name })}
          target={deleting.target}
          load={() => load(deleting.target!.id)}
          remove={remove}
        />
      )}
    </Stack>
  );
}
