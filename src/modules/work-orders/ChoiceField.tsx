import { Input, Stack } from '@chakra-ui/react';
import { useState, type ReactNode } from 'react';
import { FormField } from '../../components/ui/field';
import { SelectField } from '../../components/ui/select';

/** Stands for "something else" among the options; no real value starts with a space. */
const OTHER = ' other';

interface Props {
  label: string;
  value: string;
  /** `chosen` is false while a new value is being typed. Choosing "other" gives "" first. */
  onChange: (value: string, chosen: boolean) => void;
  /** What the system knows already. */
  options: string[];
  /** The choice for a value that is not among them, and the label of the input it brings up. */
  otherOption: string;
  otherLabel: string;
  placeholder?: string;
  helperText?: ReactNode;
  errorText?: string;
  required?: boolean;
  /** A plain input while there is nothing to choose. */
  plainWhenEmpty?: boolean;
}

/** A text that is mostly one used before: a choice of these, or a new one typed in. */
export function ChoiceField({ label, value, onChange, options, otherOption, otherLabel, placeholder = '', helperText, errorText, required, plainWhenEmpty }: Props) {
  const [typing, setTyping] = useState(false);
  if (plainWhenEmpty && options.length === 0 && (typing || !value)) {
    return (
      <FormField label={label} required={required} helperText={helperText} errorText={errorText}>
        <Input
          autoComplete="off"
          value={value}
          onChange={(e) => {
            setTyping(true);
            onChange(e.currentTarget.value, false);
          }}
        />
      </FormField>
    );
  }
  // The present value stays a choice, also while the options load or without them.
  const known = typing || !value || options.includes(value) ? options : [value, ...options];
  return (
    <Stack gap="2" w="full">
      <SelectField
        label={label}
        required={required}
        helperText={helperText}
        errorText={typing ? undefined : errorText}
        placeholder={placeholder}
        value={typing ? OTHER : value}
        onChange={(v) => {
          setTyping(v === OTHER);
          onChange(v === OTHER ? '' : v, true);
        }}
        options={[...known.map((o) => ({ value: o, label: o })), { value: OTHER, label: otherOption }]}
      />
      {typing && (
        <FormField label={otherLabel} required={required} errorText={errorText}>
          <Input autoFocus autoComplete="off" value={value} onChange={(e) => onChange(e.currentTarget.value, false)} />
        </FormField>
      )}
    </Stack>
  );
}
