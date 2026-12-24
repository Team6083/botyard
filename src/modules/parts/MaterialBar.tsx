import { Box, Button } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { SelectionBar, toaster } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePartNumbers, type Item } from '../../api/part-numbers/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { SelectField } from '../../components/ui/select';
import { activeMaterialsQuery, useSetMaterials } from './queries';

/** The choice that takes the material away; no material has this id. */
const NONE = 'none';

interface Props {
  picked: Item[];
  onClear: () => void;
  /** Called with the ids that need no more work; the ones that failed stay picked, to try again. */
  onDone: (ids: string[]) => void;
}

/** Gives the picked parts one material. */
export function MaterialBar({ picked, onClear, onDone }: Props) {
  const { t } = useTranslation('parts');
  const materials = useQuery({ ...activeMaterialsQuery(usePartNumbers()), enabled: picked.length > 0 });
  const [choice, setChoice] = useState('');
  const set = useSetMaterials();
  const failed = set.data?.failed ?? [];
  const apply = () =>
    set.mutate({ items: picked, materialId: choice === NONE ? null : choice }, {
      onSuccess: ({ done, failed }) => {
        if (done.length > 0) toaster.success({ title: t('materialSet', { count: done.length }) });
        if (failed.length === 0) setChoice('');
        onDone(done);
      },
    });
  return (
    <SelectionBar
      count={picked.length}
      onClear={() => {
        set.reset();
        setChoice('');
        onClear();
      }}
    >
      {materials.isError && <ErrorAlert error={materials.error} onRetry={() => void materials.refetch()} />}
      {failed[0] && !set.isPending && (
        <Box w="full">
          <ErrorAlert error={failed[0].error}>{t('materialNotSet', { count: failed.length })}</ErrorAlert>
        </Box>
      )}
      <SelectField
        size="sm"
        w="48"
        aria-label={t('setMaterial')}
        placeholder={t('setMaterial')}
        value={choice}
        onChange={setChoice}
        disabled={set.isPending}
        options={[...(materials.data ?? []).map((m) => ({ value: m.id, label: m.name })), { value: NONE, label: t('clearMaterial') }]}
      />
      {choice && <Button size="sm" loading={set.isPending} onClick={apply}>{t('apply')}</Button>}
    </SelectionBar>
  );
}
