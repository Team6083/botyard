import { Editable, useEditableContext, type EditablePreviewProps, type EditableTextareaProps } from '@chakra-ui/react';
import { toaster } from '@team6083/ui';
import { useRef, useState, type KeyboardEvent, type ReactNode, type RefAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { isVersionConflict } from '../../api/errors';
import { useErrorText } from '../useErrorText';

interface Props {
  /** The value as it is typed; "" for none. */
  value: string;
  /** What the value is and of what, for screen readers: "Quantity of Wheel". */
  label: string;
  /** Shown while not editing, when it differs from the value. */
  display?: ReactNode;
  /** Says what is wrong with an input, if anything. */
  validate?: (value: string) => string | undefined;
  /** Saves and then reloads the value. */
  onSave: (value: string) => Promise<unknown>;
  numeric?: boolean;
  /** Several lines: Enter still saves, Shift+Enter starts a new line. */
  multiline?: boolean;
  maxLength?: number;
}

/** A click beside the field is there to finish editing, not to open the table row it lands on. */
function ignoreNextRowClick() {
  const guard = (e: MouseEvent) => {
    if (!(e.target instanceof Element && e.target.closest('a, button, input, select, textarea, label, [role]:not([role=row], [role=cell], [role=table])'))) e.stopPropagation();
  };
  document.addEventListener('click', guard, { capture: true, once: true });
}

/**
 * A value edited where it stands. Enter or leaving the field saves, Escape cancels. What cannot be saved is not kept
 * in the table, where it would look saved: the current value comes back and a message says what was not saved, and why.
 */
export function EditableCell({ value, label, display, validate, onSave, numeric, multiline, maxLength }: Props) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const started = useRef(value);
  const preview = useRef<HTMLSpanElement>(null);

  const refuse = (title: string, input: string) => toaster.error({ title, description: input ? t('notSaved', { value: input }) : undefined });
  const commit = async (typed: string) => {
    const input = typed.trim();
    const wrong = input === started.current ? undefined : validate?.(input);
    if (input === started.current || wrong) {
      if (wrong) refuse(wrong, input);
      setDraft(null);
      return;
    }
    // A reload brought someone else's change while the user was typing over the old value.
    if (value !== started.current) {
      refuse(t('changedMeanwhile'), input);
      setDraft(null);
      return;
    }
    setDraft(input);
    setSaving(true);
    try {
      await onSave(input);
    } catch (error) {
      refuse(isVersionConflict(error) ? t('changedMeanwhile') : errorText(error), input);
    } finally {
      setSaving(false);
      setDraft(null);
    }
  };

  // The text and the field take the same room, only as much as the value needs, so the columns keep their widths when
  // editing starts and the table shares out the rest. Do not give a column of these a fixed width.
  const box = { minH: '6', py: '0', px: '1', textAlign: numeric ? 'end' : 'start', fontVariantNumeric: 'tabular-nums' } as const;
  // A note is as wide as its column instead, and never too narrow to type in.
  const width = multiline ? ({ w: 'full', minW: '32' } as const) : ({ w: 'fit-content', minW: '4ch' } as const);
  return (
    <Editable.Root
      size="sm"
      display={multiline ? 'flex' : 'inline-flex'}
      w={multiline ? 'auto' : 'fit-content'}
      // Undoes the padding, so the value lines up with the header.
      mx="-1"
      verticalAlign="middle"
      // Not on focus: the field would replace the text while the mouse is down, and the click would land on the table row.
      activationMode="click"
      value={draft ?? value}
      invalid={draft !== null && draft.trim() !== value && !!validate?.(draft.trim())}
      disabled={saving}
      aria-busy={saving}
      maxLength={maxLength}
      selectOnFocus={!multiline}
      translations={{ input: label, edit: `${label}: ${value || '—'}` }}
      finalFocusEl={() => preview.current}
      onPointerDownOutside={ignoreNextRowClick}
      onEditChange={(e) => {
        if (e.edit) started.current = value;
      }}
      onValueChange={(e) => setDraft(e.value)}
      onValueRevert={() => setDraft(null)}
      onValueCommit={(e) => void commit(e.value)}
    >
      <Preview
        ref={preview}
        {...box}
        {...width}
        justifyContent={numeric ? 'end' : 'start'}
        whiteSpace="pre-wrap"
        overflowWrap="anywhere"
        borderBottomWidth="1px"
        borderStyle="dashed"
        borderColor="border.emphasized"
        opacity={saving ? 0.5 : undefined}
      >
        {(draft === null ? display : undefined) ?? ((draft ?? value) || '—')}
      </Preview>
      {multiline ? (
        <MultilineInput {...box} {...width} />
      ) : (
        <Editable.Input {...box} {...width} fieldSizing="content" inputMode={numeric ? 'numeric' : undefined} autoComplete="off" _invalid={{ focusRingColor: 'border.error' }} />
      )}
    </Editable.Root>
  );
}

/** The value as a button: Enter and Space edit it too. */
function Preview(props: EditablePreviewProps & RefAttributes<HTMLSpanElement>) {
  const { edit } = useEditableContext();
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    edit();
  };
  return <Editable.Preview role="button" onKeyDown={onKeyDown} {...props} />;
}

function MultilineInput(props: EditableTextareaProps) {
  const { submit } = useEditableContext();
  const onKeyDown = (e: KeyboardEvent) => {
    // Enter also picks a word in an input method, e.g. for Chinese.
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    submit();
  };
  return <Editable.Textarea rows={1} resize="none" fieldSizing="content" onKeyDown={onKeyDown} {...props} />;
}
