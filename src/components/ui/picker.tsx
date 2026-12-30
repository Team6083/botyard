import { Combobox, createListCollection, Field, Portal, Stack, Text, useFilter } from '@chakra-ui/react';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export interface PickerOption {
  value: string;
  label: string;
  /** A second line that tells similar options apart. */
  detail?: string;
}

interface Props {
  label: string;
  options: readonly PickerOption[];
  /** Whether something has to be picked; without it the pick can be taken back. */
  required?: boolean;
  /** The value to start with. */
  defaultValue?: string;
  onChange: (value: string) => void;
  errorText?: string;
  helperText?: ReactNode;
  placeholder?: string;
  /** Shown instead of the options when there are none. */
  emptyText?: string;
  /** Searches elsewhere: gets what the user types, and `options` are shown as they are. */
  onSearch?: (text: string) => void;
}

/** Picks one thing out of many by typing part of its name. */
export function Picker({ label, options, defaultValue, onChange, errorText, helperText, placeholder, emptyText, onSearch, required = true }: Props) {
  const { t } = useTranslation();
  const { contains } = useFilter({ sensitivity: 'base' });
  const [text, setText] = useState('');
  const collection = useMemo(
    () => createListCollection({ items: onSearch ? [...options] : options.filter((o) => contains(o.label, text)) }),
    [options, onSearch, contains, text],
  );
  return (
    <Field.Root invalid={!!errorText} required={required}>
      <Combobox.Root
        collection={collection}
        defaultValue={defaultValue ? [defaultValue] : []}
        openOnClick
        placeholder={placeholder}
        onInputValueChange={(e) => {
          if (e.reason !== 'input-change') return;
          setText(e.inputValue);
          onSearch?.(e.inputValue);
        }}
        onValueChange={(e) => onChange(e.value[0] ?? '')}
        onOpenChange={(e) => {
          if (!e.open) setText('');
        }}
      >
        <Combobox.Label>
          {label} <Field.RequiredIndicator />
        </Combobox.Label>
        <Combobox.Control>
          <Combobox.Input />
          <Combobox.IndicatorGroup>
            {!required && <Combobox.ClearTrigger />}
            <Combobox.Trigger />
          </Combobox.IndicatorGroup>
        </Combobox.Control>
        <Portal>
          <Combobox.Positioner>
            <Combobox.Content>
              <Combobox.Empty>{emptyText ?? t('noMatches')}</Combobox.Empty>
              {collection.items.map((o) => (
                <Combobox.Item key={o.value} item={o}>
                  <Stack gap="0">
                    <Text>{o.label}</Text>
                    {o.detail && <Text textStyle="xs" color="fg.muted">{o.detail}</Text>}
                  </Stack>
                  <Combobox.ItemIndicator />
                </Combobox.Item>
              ))}
            </Combobox.Content>
          </Combobox.Positioner>
        </Portal>
      </Combobox.Root>
      {helperText && <Field.HelperText>{helperText}</Field.HelperText>}
      {errorText && <Field.ErrorText>{errorText}</Field.ErrorText>}
    </Field.Root>
  );
}
