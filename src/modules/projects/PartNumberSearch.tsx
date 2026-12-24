import { Button, HStack, Input } from '@chakra-ui/react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { LuSearch } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import { FormField } from '../../components/ui/field';

/** Opens an item by its part number; part of one lists what matches. */
export function PartNumberSearch({ initial = '' }: { initial?: string }) {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  const [value, setValue] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const partNumber = value.trim();
    if (partNumber) void navigate(`/pn/${encodeURIComponent(partNumber)}`);
  };
  return (
    <form onSubmit={submit} role="search">
      <HStack align="end" maxW="lg">
        <FormField label={t('search.label')} flex="1">
          <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={t('search.placeholder')} autoComplete="off" spellCheck={false} />
        </FormField>
        <Button type="submit" variant="outline">
          <LuSearch />
          {t('search.submit')}
        </Button>
      </HStack>
    </form>
  );
}
