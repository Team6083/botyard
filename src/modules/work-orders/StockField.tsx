import { Button, Input, Stack } from '@chakra-ui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkOrders } from '../../api/work-orders/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { FormField } from '../../components/ui/field';
import { Picker } from '../../components/ui/picker';
import { STOCK_PARTS, stockPartsQuery, stockSpecsQuery } from './queries';
import { OtherField } from './UsedField';
import { useDebounced } from './useDebounced';
import { useUsed } from './used';
import { useWorkshops } from './useWorkshops';

/** Stock from the catalog has an id and its name; stock in words has no id. Both empty: none. */
export interface Stock {
  stockPartId: string;
  stockSpec: string;
}

interface Props {
  workshop: string;
  value: Stock;
  onChange: (stock: Stock) => void;
  errorText?: string;
  placeholder?: string;
}

/** The raw material: found in the parts catalog where the workshop has one, or in words. Give it another key when the form starts over. */
export function StockField({ workshop, value, onChange, errorText, placeholder }: Props) {
  const { t } = useTranslation('work-orders');
  const { workshops } = useWorkshops();
  const enabled = workshops.find((w) => w.key === workshop)?.stockPartsEnabled ?? false;
  const [typing, setTyping] = useState(!value.stockPartId && value.stockSpec !== '');
  const used = useUsed();
  const inWords = (stockSpec: string) => onChange({ stockPartId: '', stockSpec });
  if (!enabled) return <OtherField label={t('stockSpec')} value={value.stockSpec} onChange={inWords} options={used.stockSpecs} placeholder={placeholder} errorText={errorText} helperText={t('stockSpecHelp')} />;
  return (
    <Stack gap="1" align="flex-start" w="full">
      {typing ? <StockWords value={value.stockSpec} onChange={inWords} errorText={errorText} /> : <StockPartPicker value={value} onChange={onChange} errorText={errorText} />}
      <Button
        size="xs"
        variant="plain"
        px="0"
        onClick={() => {
          setTyping(!typing);
          inWords('');
        }}
      >
        {t(typing ? 'stockSearchInstead' : 'stockTypeInstead')}
      </Button>
    </Stack>
  );
}

function StockPartPicker({ value, onChange, errorText }: Omit<Props, 'workshop'>) {
  const { t } = useTranslation('work-orders');
  const [text, setText] = useState('');
  const query = useDebounced(text.trim());
  const search = useQuery({ ...stockPartsQuery(useWorkOrders(), query), placeholderData: keepPreviousData });
  const found = search.data ?? [];
  const options = found.map((p) => ({ value: p.id, label: p.name, detail: p.description }));
  // The present choice stays one, whatever is searched for.
  if (value.stockPartId && !options.some((o) => o.value === value.stockPartId)) options.unshift({ value: value.stockPartId, label: value.stockSpec, detail: '' });
  return (
    <>
      <Picker
        label={t('stockSpec')}
        required={false}
        placeholder={t('stockSearch')}
        options={options}
        defaultValue={value.stockPartId}
        onSearch={setText}
        onChange={(id) => onChange({ stockPartId: id, stockSpec: options.find((o) => o.value === id)?.label ?? '' })}
        errorText={errorText}
        emptyText={search.isFetching || text.trim() !== query ? t('searching') : undefined}
        helperText={found.length >= STOCK_PARTS ? t('stockMore', { count: STOCK_PARTS }) : undefined}
      />
      {search.isError && <ErrorAlert error={search.error} onRetry={() => void search.refetch()} />}
    </>
  );
}

/** Suggests how it was written before, so that the same stock is grouped together. Without suggestions it is a plain input. */
function StockWords({ value, onChange, errorText }: { value: string; onChange: (text: string) => void; errorText?: string }) {
  const { t } = useTranslation('work-orders');
  const id = useId();
  const specs = useQuery({ ...stockSpecsQuery(useWorkOrders(), useDebounced(value.trim())), placeholderData: keepPreviousData });
  return (
    <>
      <FormField label={t('stockSpec')} helperText={t('stockSpecHelp')} errorText={errorText}>
        <Input autoComplete="off" list={id} value={value} onChange={(e) => onChange(e.currentTarget.value)} />
      </FormField>
      <datalist id={id}>{(specs.data ?? []).map((s) => <option key={s.stockKey} value={s.stockSpec} />)}</datalist>
    </>
  );
}
