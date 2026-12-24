import { zodResolver } from '@hookform/resolvers/zod';
import { toaster } from '@team6083/ui';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { body, ifMatch, type BomLine } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { optionalText, useFieldError, useServerFieldErrors, wholeNumber } from '../../components/ui/form';
import { LineFields } from './AddLineDialog';
import { useChildName } from './LineChild';
import { useBomMutation } from './queries';

interface Props {
  open: boolean;
  onClose: () => void;
  line: BomLine;
  load: () => Promise<BomLine | undefined>;
}

const schema = z.object({ quantity: wholeNumber(1, 9999), note: optionalText(500) });
const valuesOf = (line: BomLine) => ({ quantity: String(line.quantity), note: line.note });

export function EditLineDialog({ open, onClose, ...props }: Props) {
  const title = useChildName()(props.line.childKind, props.line.child);
  return (
    <AppDialog open={open} onClose={onClose} title={title}>
      <EditLineForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function EditLineForm({ onClose, line, load }: Omit<Props, 'open'>) {
  const { t } = useTranslation('bom');
  const save = useBomMutation((api, path, { base, values }: { base: BomLine; values: z.infer<typeof schema> }) =>
    body(api.PATCH('/projects/{org}/{proj}/bom/lines/{lineId}', {
      params: { path: { ...path, lineId: base.id }, header: ifMatch(base.version) },
      body: { quantity: Number(values.quantity), note: values.note },
    })),
  );
  const form = useForm({ resolver: zodResolver(schema), defaultValues: valuesOf(line) });
  const { base, loading, loadLatest } = useBase({
    current: line,
    load,
    onLoaded: (latest) => {
      form.reset(valuesOf(latest));
      save.reset();
    },
    onGone: () => {
      toaster.info({ title: t('common:goneMeanwhile') });
      onClose();
    },
  });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, save.error);
  const { errors } = form.formState;
  return (
    <DialogForm
      submitLabel={t('common:actions.save')}
      pending={save.isPending}
      locked={isVersionConflict(save.error)}
      onSubmit={form.handleSubmit((values) =>
        save.mutate({ base, values }, {
          onSuccess: () => {
            toaster.success({ title: t('common:saved') });
            onClose();
          },
        }),
      )}
    >
      <LineFields form={{ quantity: form.register('quantity'), note: form.register('note') }} errors={{ quantity: fieldError(errors.quantity), note: fieldError(errors.note) }} />
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}
