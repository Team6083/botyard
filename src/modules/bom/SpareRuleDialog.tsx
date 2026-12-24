import { Input } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { toaster } from '@team6083/ui';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { body, ifMatch, type SpareRule } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { useFieldError, useServerFieldErrors, wholeNumber } from '../../components/ui/form';
import { Picker } from '../../components/ui/picker';
import { SelectField } from '../../components/ui/select';
import { useMaterials } from '../parts/queries';
import { categoryOptions } from './categories';
import { useBomMutation, useCategories } from './queries';
import { percentOf } from './SpareRulesTable';
import { useRuleTargetName } from './useRuleTargetName';

interface Props {
  open: boolean;
  onClose: () => void;
  /** The rules there are: a target can have only one. */
  rules: readonly SpareRule[];
  /** The rule to edit; none creates one. */
  rule?: SpareRule;
  load?: () => Promise<SpareRule | undefined>;
}

const schema = z.object({
  targetKind: z.enum(['material', 'partbookCategory']),
  targetId: z.string().min(1, 'common:fieldCodes.required'),
  // Percent here, a ratio with two decimals in the API.
  ratio: wholeNumber(0, 1000),
  add: wholeNumber(0, 9999),
  min: wholeNumber(0, 9999),
});
type Values = z.infer<typeof schema>;

const valuesOf = (r?: SpareRule): Values =>
  r
    ? { targetKind: r.targetKind, targetId: r.targetId, ratio: String(percentOf(r.ratio)), add: String(r.add), min: String(r.min) }
    : { targetKind: 'material', targetId: '', ratio: '0', add: '0', min: '0' };

export function SpareRuleDialog({ open, onClose, ...props }: Props) {
  const { t } = useTranslation('bom');
  const targetName = useRuleTargetName();
  return (
    <AppDialog open={open} onClose={onClose} title={props.rule ? t('editRule', { name: targetName(props.rule).name }) : t('newRule')}>
      <SpareRuleForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function SpareRuleForm({ onClose, rules, rule, load }: Omit<Props, 'open'>) {
  const { t } = useTranslation('bom');
  const materials = useMaterials();
  const categories = useCategories();
  const save = useBomMutation((api, path, { base, values }: { base?: SpareRule; values: Values }) => {
    const numbers = { ratio: Number(values.ratio) / 100, add: Number(values.add), min: Number(values.min) };
    return base
      ? body(api.PATCH('/projects/{org}/{proj}/bom/spare-rules/{ruleId}', { params: { path: { ...path, ruleId: base.id }, header: ifMatch(base.version) }, body: numbers }))
      : body(api.POST('/projects/{org}/{proj}/bom/spare-rules', { params: { path }, body: { targetKind: values.targetKind, targetId: values.targetId, ...numbers } }));
  });
  const form = useForm({ resolver: zodResolver(schema), defaultValues: valuesOf(rule) });
  const { base, loading, loadLatest } = useBase({
    current: rule,
    load: async () => load?.(),
    onLoaded: (latest) => {
      form.reset(valuesOf(latest));
      save.reset();
    },
    onGone: () => {
      toaster.info({ title: t('common:goneMeanwhile') });
      onClose();
    },
  });
  const kind = useWatch({ control: form.control, name: 'targetKind' });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, save.error);
  const { errors } = form.formState;
  const taken = new Set(rules.map((r) => r.targetId));
  const setTarget = (id: string) => form.setValue('targetId', id, { shouldValidate: form.formState.isSubmitted });
  const source = kind === 'material' ? materials : categories;
  const options =
    kind === 'material'
      ? (materials.data ?? []).filter((m) => m.status === 'active').map((m) => ({ value: m.id, label: m.name }))
      : categoryOptions(categories.data ?? []);

  return (
    <DialogForm
      submitLabel={t(rule ? 'common:actions.save' : 'common:actions.add')}
      pending={save.isPending}
      locked={!!rule && isVersionConflict(save.error)}
      onSubmit={form.handleSubmit((values) =>
        save.mutate({ base, values }, {
          onSuccess: () => {
            toaster.success({ title: t(rule ? 'common:saved' : 'common:added') });
            onClose();
          },
        }),
      )}
    >
      {!rule && (
        <>
          <Controller
            control={form.control}
            name="targetKind"
            render={({ field }) => (
              <SelectField
                label={t('ruleKind.label')}
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  form.setValue('targetId', '');
                  form.clearErrors('targetId');
                  save.reset();
                }}
                options={(['material', 'partbookCategory'] as const).map((v) => ({ value: v, label: t(`ruleKind.${v}`) }))}
              />
            )}
          />
          <Picker key={kind} label={t(`ruleKind.${kind}`)} options={options.filter((o) => !taken.has(o.value))} onChange={setTarget} errorText={fieldError(errors.targetId)} />
          {source.isError && <ErrorAlert error={source.error} onRetry={() => void source.refetch()} />}
        </>
      )}
      <FormField label={t('ratio')} required helperText={t('ratioHelp')} errorText={fieldError(errors.ratio)}><Input inputMode="numeric" maxW="32" {...form.register('ratio')} /></FormField>
      <FormField label={t('add')} required helperText={t('addHelp')} errorText={fieldError(errors.add)}><Input inputMode="numeric" maxW="32" {...form.register('add')} /></FormField>
      <FormField label={t('min')} required helperText={t('minHelp')} errorText={fieldError(errors.min)}><Input inputMode="numeric" maxW="32" {...form.register('min')} /></FormField>
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={rule ? loadLatest : undefined} loadingLatest={loading} />
    </DialogForm>
  );
}
