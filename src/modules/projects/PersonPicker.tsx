import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MemberCombobox, type ComboboxMember } from '@team6083/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorAlert } from '../../components/ErrorAlert';
import { FormField } from '../../components/ui/field';
import type { PeopleSearch } from './access';

interface Props {
  search: PeopleSearch;
  /** Gets the id, or "" when nobody is chosen. */
  onChange: (id: string) => void;
  label: ReactNode;
  helperText?: ReactNode;
  errorText?: string;
  required?: boolean;
  /** Who is chosen to start with. */
  initial?: ComboboxMember;
}

/** Finds someone among the people who have signed in before. The server searches; it returns at most 20. */
export function PersonPicker({ search, onChange, label, helperText, errorText, required, initial }: Props) {
  const { t } = useTranslation('projects');
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const users = useQuery({ ...search(query), placeholderData: keepPreviousData });
  const found = users.data ?? [];
  const members = initial && !found.some((m) => m.id === initial.id) ? [initial, ...found] : found;
  return (
    <>
      <FormField label={label} required={required} helperText={helperText} errorText={errorText}>
        <MemberCombobox
          members={members}
          defaultValue={initial ? [initial.id] : undefined}
          placeholder={t('personPlaceholder')}
          onValueChange={(e) => onChange(e.value[0] ?? '')}
          onInputValueChange={(e) => {
            if (e.reason === 'input-change') setText(e.inputValue);
          }}
        />
      </FormField>
      {users.isError && <ErrorAlert error={users.error} onRetry={() => void users.refetch()} />}
    </>
  );
}
