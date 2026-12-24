import { Combobox, Field, Portal, useFilter, useListCollection } from '@chakra-ui/react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Item } from '../../api/part-numbers/client';

interface Props {
  label: string;
  /** The assemblies to choose from. */
  assemblies: readonly Item[];
  value: string;
  onChange: (id: string) => void;
  errorText?: string;
}

/** Picks an assembly by searching its name or part number. */
export function AssemblyPicker({ label, assemblies, value, onChange, errorText }: Props) {
  const { t } = useTranslation();
  const { contains } = useFilter({ sensitivity: 'base' });
  const options = useMemo(() => assemblies.map((a) => ({ value: a.id, label: `${a.partNumber} ${a.name}` })), [assemblies]);
  const { collection, filter } = useListCollection({ initialItems: options, filter: contains });
  return (
    <Field.Root invalid={!!errorText} required>
      <Combobox.Root
        collection={collection}
        defaultValue={value ? [value] : []}
        openOnClick
        onInputValueChange={(e) => {
          if (e.reason === 'input-change') filter(e.inputValue);
        }}
        onValueChange={(e) => onChange(e.value[0] ?? '')}
        onOpenChange={(e) => {
          if (!e.open) filter('');
        }}
      >
        <Combobox.Label>
          {label} <Field.RequiredIndicator />
        </Combobox.Label>
        <Combobox.Control>
          <Combobox.Input />
          <Combobox.IndicatorGroup>
            <Combobox.Trigger />
          </Combobox.IndicatorGroup>
        </Combobox.Control>
        <Portal>
          <Combobox.Positioner>
            <Combobox.Content>
              <Combobox.Empty>{t('noMatches')}</Combobox.Empty>
              {collection.items.map((o) => (
                <Combobox.Item key={o.value} item={o}>
                  {o.label}
                  <Combobox.ItemIndicator />
                </Combobox.Item>
              ))}
            </Combobox.Content>
          </Combobox.Positioner>
        </Portal>
      </Combobox.Root>
      {errorText && <Field.ErrorText>{errorText}</Field.ErrorText>}
    </Field.Root>
  );
}
