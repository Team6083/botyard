import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { body, usePartNumbers } from '../../api/part-numbers/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { Picker } from '../../components/ui/picker';
import { categoryPath } from './categories';
import { useCategories } from './queries';

const LIMIT = 20;

/** Finds a partbook part by name. Results carry no brand or model, so the category tells similar names apart. */
export function PartbookPicker({ onChange, errorText }: { onChange: (partbookId: string) => void; errorText?: string }) {
  const { t } = useTranslation('bom');
  const api = usePartNumbers();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const search = useQuery({
    queryKey: ['part-numbers', 'partbook', 'search', q],
    queryFn: async ({ signal }) => (await body(api.GET('/partbook/parts', { params: { query: { q, limit: LIMIT } }, signal }))).items,
    enabled: q !== '',
    retry: false,
  });
  const categories = useCategories().data ?? [];
  const options = (q && search.data ? search.data : []).map((p) => ({ value: p.partbookId, label: p.name, detail: categoryPath(categories, p.categoryId) }));
  const searching = text.trim() !== q || search.isFetching;
  return (
    <>
      <Picker
        label={t('partbookPart')}
        placeholder={t('partbookPlaceholder')}
        options={options}
        onSearch={setText}
        onChange={onChange}
        errorText={errorText}
        emptyText={!text.trim() ? t('typeToSearch') : searching ? t('searching') : undefined}
        helperText={options.length >= LIMIT ? t('moreResults', { count: LIMIT }) : t('partbookHelp')}
      />
      {search.isError && <ErrorAlert error={search.error} onRetry={() => void search.refetch()} />}
    </>
  );
}
