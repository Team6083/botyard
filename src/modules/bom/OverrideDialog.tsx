import { Input, Skeleton, Text } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { body, ifMatch, type BomChildKind, type BomOverride } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { optionalWholeNumber, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { SelectField } from '../../components/ui/select';
import { useMaterials } from '../parts/queries';
import { useBomMutation, useBomQueries } from './queries';

export interface OverrideTarget {
  kind: BomChildKind;
  id: string;
  name: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  target: OverrideTarget;
}

const schema = z.object({ materialId: z.string(), spares: optionalWholeNumber(0, 9999) });
type Values = z.infer<typeof schema>;
const valuesOf = (o: BomOverride | null): Values => ({ materialId: o?.materialId ?? '', spares: o?.spares?.toString() ?? '' });

/** Sets the spares, and for a part the material, of one thing in this BOM only. */
export function OverrideDialog({ open, onClose, target }: Props) {
  const { t } = useTranslation('bom');
  const overrides = useQuery(useBomQueries().overrides);
  return (
    <AppDialog open={open} onClose={onClose} title={t('adjustTitle', { name: target.name })}>
      {overrides.data ? (
        <OverrideForm target={target} current={overrides.data.find((o) => o.targetKind === target.kind && o.targetId === target.id) ?? null} onClose={onClose} />
      ) : (
        <DialogForm submitLabel={t('common:actions.save')} pending={false} locked onSubmit={() => undefined}>
          {overrides.isError ? <ErrorAlert error={overrides.error} onRetry={() => void overrides.refetch()} /> : <Skeleton h="24" />}
        </DialogForm>
      )}
    </AppDialog>
  );
}

function OverrideForm({ target, current, onClose }: { target: OverrideTarget; current: BomOverride | null; onClose: () => void }) {
  const { t } = useTranslation('bom');
  const overrides = useQuery(useBomQueries().overrides);
  const materials = useMaterials();
  const save = useBomMutation((api, path, { base, values }: { base: BomOverride | null; values: Values }) =>
    body(api.PUT('/projects/{org}/{proj}/bom/overrides/{targetKind}/{targetId}', {
      params: { path: { ...path, targetKind: target.kind, targetId: target.id }, header: base ? ifMatch(base.version) : { 'If-None-Match': '*' } },
      body: { ...(target.kind === 'item' ? { materialId: values.materialId || null } : {}), spares: values.spares === '' ? null : Number(values.spares) },
    })),
  );
  const form = useForm({ resolver: zodResolver(schema), defaultValues: valuesOf(current) });
  // Null: there is no override (yet, or any more), so saving creates one.
  const { base, loading, loadLatest } = useBase<BomOverride | null>({
    current,
    load: async () => (await overrides.refetch({ throwOnError: true })).data?.find((o) => o.targetKind === target.kind && o.targetId === target.id) ?? null,
    onLoaded: (latest) => {
      form.reset(valuesOf(latest));
      save.reset();
    },
  });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, save.error);
  const { errors } = form.formState;
  const choices = (materials.data ?? [])
    .filter((m) => m.status === 'active' || m.id === base?.materialId)
    .map((m) => ({ value: m.id, label: m.status === 'active' ? m.name : t('parts:retiredMaterial', { name: m.name }) }));

  return (
    <DialogForm
      submitLabel={t('common:actions.save')}
      pending={save.isPending}
      locked={isVersionConflict(save.error)}
      onSubmit={form.handleSubmit((values) => {
        // Nothing to override and nothing to remove.
        if (!base && !values.materialId && values.spares === '') return onClose();
        save.mutate({ base, values }, {
          onSuccess: () => {
            toaster.success({ title: t('common:saved') });
            onClose();
          },
        });
      })}
    >
      <Text color="fg.muted">{t(target.kind === 'item' ? 'adjustHelp' : 'adjustHelpSpares')}</Text>
      {target.kind === 'item' && (
        <Controller
          control={form.control}
          name="materialId"
          render={({ field }) => (
            <SelectField
              label={t('parts:material')}
              errorText={fieldError(errors.materialId)}
              name={field.name}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              placeholder={t('ownMaterial')}
              options={choices}
            />
          )}
        />
      )}
      {target.kind === 'item' && materials.isError && <ErrorAlert error={materials.error} onRetry={() => void materials.refetch()} />}
      <FormField label={t('spares')} helperText={t('sparesHelp')} errorText={fieldError(errors.spares)}>
        <Input inputMode="numeric" maxW="32" autoComplete="off" {...form.register('spares')} />
      </FormField>
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}
