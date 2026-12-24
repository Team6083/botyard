import { Badge, HStack, Text } from '@chakra-ui/react';
import { DataTable, EmptyState, type DataColumn, type RowAction } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuScale } from 'react-icons/lu';
import type { SpareRule } from '../../api/part-numbers/client';
import { useRuleTargetName } from './useRuleTargetName';

/** A rule of the draft or of a release. */
export type RuleRow = Pick<SpareRule, 'id' | 'targetKind' | 'targetId' | 'ratio' | 'add' | 'min'> & { targetName?: string };

/** 0.5 -> 50. */
export const percentOf = (ratio: number) => Math.round(ratio * 100);

export function SpareRulesTable<T extends RuleRow>({ rules, rowActions }: { rules: T[]; rowActions?: (rule: T) => RowAction[] }) {
  const { t } = useTranslation('bom');
  const targetName = useRuleTargetName();
  const columns: DataColumn<T>[] = [
    {
      key: 'target',
      header: t('ruleTarget'),
      priority: 'primary',
      cell: (r) => {
        const { name, known } = targetName(r);
        return (
          <HStack>
            <Text color={known ? undefined : 'fg.muted'}>{name}</Text>
            <Badge variant="outline">{t(`ruleKind.${r.targetKind}`)}</Badge>
          </HStack>
        );
      },
    },
    { key: 'ratio', header: t('ratio'), numeric: true, cell: (r) => `${percentOf(r.ratio)}%` },
    { key: 'add', header: t('add'), numeric: true, cell: (r) => r.add.toLocaleString() },
    { key: 'min', header: t('min'), numeric: true, cell: (r) => r.min.toLocaleString() },
  ];
  return (
    <DataTable aria-label={t('spareRules')} rows={rules} columns={columns} getRowId={(r) => r.id} empty={<EmptyState icon={<LuScale />} title={t('noRules')} />} rowActions={rowActions} />
  );
}
