import { Alert, Input, Textarea } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { toaster } from '@team6083/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { fieldIssues, isVersionConflict } from '../../api/errors';
import { body, ifMatch, type CustomPart } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { optionalText, requiredText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { PartbookPicker } from './PartbookPicker';
import { useBomMutation } from './queries';

const schema = z.object({
  name: requiredText(200),
  brand: optionalText(100),
  model: optionalText(100),
  url: optionalText(2000).refine((v) => !v || (/^https?:\/\//i.test(v) && URL.canParse(v)), 'bom:urlInvalid'),
  note: optionalText(2000),
});
type Values = z.infer<typeof schema>;

const valuesOf = (p?: CustomPart): Values => ({ name: p?.name ?? '', brand: p?.brand ?? '', model: p?.model ?? '', url: p?.url ?? '', note: p?.note ?? '' });

interface Props {
  open: boolean;
  onClose: () => void;
  /** The part to edit; none creates one. */
  part?: CustomPart;
  load?: () => Promise<CustomPart | undefined>;
}

export function CustomPartDialog({ open, onClose, ...props }: Props) {
  const { t } = useTranslation('bom');
  return (
    <AppDialog open={open} onClose={onClose} title={props.part ? props.part.name : t('newCustomPart')}>
      <CustomPartForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function CustomPartForm({ onClose, part, load }: Omit<Props, 'open'>) {
  const { t } = useTranslation('bom');
  const save = useBomMutation((api, path, { base, values }: { base?: CustomPart; values: Values }) =>
    base
      ? body(api.PATCH('/projects/{org}/{proj}/bom/custom-parts/{customPartId}', { params: { path: { ...path, customPartId: base.id }, header: ifMatch(base.version) }, body: values }))
      : body(api.POST('/projects/{org}/{proj}/bom/custom-parts', { params: { path }, body: values })),
  );
  const form = useForm({ resolver: zodResolver(schema), defaultValues: valuesOf(part) });
  const { base, loading, loadLatest } = useBase({
    current: part,
    load: async () => load?.(),
    onLoaded: (latest) => {
      form.reset(valuesOf(latest));
      save.reset();
    },
  });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, save.error);
  const { errors } = form.formState;
  return (
    <DialogForm
      submitLabel={t(part ? 'common:actions.save' : 'common:actions.add')}
      pending={save.isPending}
      locked={!!part && isVersionConflict(save.error)}
      onSubmit={form.handleSubmit((values) =>
        save.mutate({ base, values }, {
          onSuccess: () => {
            toaster.success({ title: t(part ? 'common:saved' : 'common:added') });
            onClose();
          },
        }),
      )}
    >
      <FormField label={t('name')} required errorText={fieldError(errors.name)}><Input autoComplete="off" {...form.register('name')} /></FormField>
      <FormField label={t('brand')} errorText={fieldError(errors.brand)}><Input autoComplete="off" {...form.register('brand')} /></FormField>
      <FormField label={t('model')} errorText={fieldError(errors.model)}><Input autoComplete="off" {...form.register('model')} /></FormField>
      <FormField label={t('url')} errorText={fieldError(errors.url)}><Input inputMode="url" autoComplete="off" {...form.register('url')} /></FormField>
      <FormField label={t('note')} errorText={fieldError(errors.note)}><Textarea autoresize rows={2} {...form.register('note')} /></FormField>
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={part ? loadLatest : undefined} loadingLatest={loading} />
    </DialogForm>
  );
}

export function LinkCustomPartDialog({ open, onClose, ...props }: Required<Props>) {
  const { t } = useTranslation('bom');
  return (
    <AppDialog open={open} onClose={onClose} title={t('linkTitle', { name: props.part.name })}>
      <LinkForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function LinkForm({ onClose, part, load }: Required<Omit<Props, 'open'>>) {
  const { t } = useTranslation('bom');
  const [partbookId, setPartbookId] = useState('');
  const link = useBomMutation((api, path, base: CustomPart) =>
    body(api.POST('/projects/{org}/{proj}/bom/custom-parts/{customPartId}/link', {
      params: { path: { ...path, customPartId: base.id }, header: ifMatch(base.version) },
      body: { partbookId },
    })),
  );
  const { base, loading, loadLatest } = useBase({ current: part, load, onLoaded: () => link.reset() });
  // Out of range means a merged line would get too large, not that the choice is out of range.
  const issue = fieldIssues(link.error).find((i) => i.field === 'partbookId');
  const issueText = issue && (issue.code === 'out_of_range' ? t('mergeTooLarge') : t([`common:fieldCodes.${issue.code}`, 'common:fieldCodes.invalid']));
  return (
    <DialogForm
      submitLabel={t('link')}
      pending={link.isPending}
      locked={!partbookId || isVersionConflict(link.error)}
      onSubmit={() =>
        link.mutate(base, {
          onSuccess: (r) => {
            toaster.success({ title: t('linkedToast', { count: r.affectedLines }) });
            onClose();
          },
        })
      }
    >
      <Alert.Root status="warning">
        <Alert.Indicator />
        <Alert.Description>{t('linkHelp')}</Alert.Description>
      </Alert.Root>
      <PartbookPicker onChange={setPartbookId} errorText={issueText} />
      <ErrorAlert error={link.error} issues={fieldIssues(link.error).filter((i) => i !== issue && i.field !== 'partbookId')} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}
