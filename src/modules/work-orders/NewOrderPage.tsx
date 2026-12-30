import { Button, Card, HStack, Input, SimpleGrid, Stack, Textarea } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError, TitleBar, toaster } from '@team6083/ui';
import { useEffect, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuChevronDown, LuChevronRight, LuCopy, LuPlus, LuTrash2 } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import { hasCode } from '../../api/errors';
import { ErrorAlert } from '../../components/ErrorAlert';
import { RouteButton } from '../../components/RouteLinks';
import { FormField } from '../../components/ui/field';
import { useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { orderNo, orderPath, workOrdersPath } from './paths';
import { PartFields } from './PartFields';
import { ProcessField } from './ProcessField';
import { useCreateOrder } from './queries';
import { StockField } from './StockField';
import { UsedField } from './UsedField';
import { useWorkshops } from './useWorkshops';
import { itemBody, nextItem, orderSchema, type OrderValues } from './workOrderForm';

const MAX_ITEMS = 100;

/** The items of a 409 process_unavailable, by their place in the order. */
function unavailable(error: unknown): number[] {
  if (!(error instanceof ApiError) || !hasCode(error, 'process_unavailable') || !Array.isArray(error.details.items)) return [];
  return error.details.items.flatMap((i: unknown) => {
    const index = (i as { index?: unknown } | null)?.index;
    return typeof index === 'number' ? [index] : [];
  });
}

export function NewOrderPage() {
  const { t } = useTranslation('work-orders');
  const navigate = useNavigate();
  // Orders go to the default workshop, which the server lists first.
  const workshop = useWorkshops().workshops[0];
  const create = useCreateOrder();
  const form = useForm<OrderValues>({ resolver: zodResolver(orderSchema), defaultValues: { title: '', items: [nextItem()] } });
  const items = useFieldArray({ control: form.control, name: 'items' });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, create.error);
  const { setError } = form;
  useEffect(() => {
    for (const i of unavailable(create.error)) setError(`items.${i}.processId`, { type: 'server', message: 'work-orders:errors.process_unavailable' });
  }, [create.error, setError]);
  if (!workshop?.myScopes.includes('work_orders:create')) return <NotFoundPage />;
  const full = items.fields.length >= MAX_ITEMS;
  const submit = form.handleSubmit((v) =>
    create.mutate({ title: v.title, items: v.items.map(itemBody) }, {
      onSuccess: (order) => {
        toaster.success({ title: t('done.order', { no: orderNo(order) }) });
        void navigate(orderPath(order));
      },
    }),
  );
  return (
    <form noValidate onSubmit={(e) => void submit(e)}>
      <Stack gap="6">
        <TitleBar
          level={1}
          start={<RouteButton to={workOrdersPath} variant="ghost" px="2" aria-label={t('backToWorkOrders')}><LuArrowLeft /></RouteButton>}
          title={t('newOrder')}
          description={t('newOrderHelp')}
        />
        <FormField label={t('orderTitle')} required helperText={t('orderTitleHelp')} errorText={fieldError(form.formState.errors.title)}>
          <Input autoComplete="off" {...form.register('title')} />
        </FormField>
        {items.fields.map((field, index) => (
          <ItemCard
            key={field.id}
            form={form}
            index={index}
            workshop={workshop.key}
            onCopy={full ? undefined : () => items.insert(index + 1, structuredClone(form.getValues(`items.${index}`)))}
            onRemove={items.fields.length > 1 ? () => items.remove(index) : undefined}
          />
        ))}
        <Button size="sm" variant="outline" alignSelf="start" disabled={full} onClick={() => items.append(nextItem(form.getValues('items').at(-1)))}>
          <LuPlus />
          {t('addItem')}
        </Button>
        <ErrorAlert error={create.error} issues={rest} />
        <HStack justify="flex-end">
          <RouteButton to={workOrdersPath} variant="outline">{t('common:actions.cancel')}</RouteButton>
          <Button size="sm" type="submit" loading={create.isPending}>{t('submitOrder')}</Button>
        </HStack>
      </Stack>
    </form>
  );
}

interface ItemProps {
  form: UseFormReturn<OrderValues>;
  index: number;
  workshop: string;
  onCopy?: () => void;
  onRemove?: () => void;
}

function ItemCard({ form, index, workshop, onCopy, onRemove }: ItemProps) {
  const { t } = useTranslation('work-orders');
  const fieldError = useFieldError();
  const errors = form.formState.errors.items?.[index];
  const at = `items.${index}` as const;
  const { register } = form;
  const [itemId, stockPartId, stockSpec] = useWatch({ control: form.control, name: [`${at}.itemId`, `${at}.stockPartId`, `${at}.stockSpec`] });
  const [more, setMore] = useState(false);
  // An error is never out of sight.
  const open = more || !!(errors?.stockSource ?? errors?.note ?? errors?.part?.partNumber ?? errors?.part?.revision);
  const title = t('itemNo', { no: index + 1 });
  return (
    <Card.Root role="group" aria-label={title}>
      <Card.Body>
        <Stack gap="4">
          <TitleBar
            level={3}
            title={title}
            end={
              <HStack>
                {onCopy && <Button size="xs" variant="ghost" onClick={onCopy}><LuCopy />{t('duplicate')}</Button>}
                {onRemove && <Button size="xs" variant="ghost" onClick={onRemove}><LuTrash2 />{t('remove')}</Button>}
              </HStack>
            }
          />
          <PartFields form={form} index={index} />
          <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
            <FormField label={t('quantity')} required errorText={fieldError(errors?.quantity)}><Input inputMode="numeric" autoComplete="off" {...register(`${at}.quantity`)} /></FormField>
            <FormField label={t('dueDate')} errorText={fieldError(errors?.dueDate)}><Input type="date" {...register(`${at}.dueDate`)} /></FormField>
            <Controller
              control={form.control}
              name={`${at}.processId`}
              render={({ field }) => <ProcessField workshop={workshop} value={field.value} onChange={field.onChange} errorText={fieldError(errors?.processId)} />}
            />
            <StockField
              workshop={workshop}
              value={{ stockPartId, stockSpec }}
              onChange={(stock) => {
                form.setValue(`${at}.stockPartId`, stock.stockPartId, { shouldDirty: true });
                form.setValue(`${at}.stockSpec`, stock.stockSpec, { shouldDirty: true });
                form.clearErrors([`${at}.stockPartId`, `${at}.stockSpec`]);
              }}
              errorText={fieldError(errors?.stockPartId ?? errors?.stockSpec)}
            />
          </SimpleGrid>
          <Button size="xs" variant="ghost" alignSelf="start" aria-expanded={open} onClick={() => setMore(!open)}>
            {open ? <LuChevronDown /> : <LuChevronRight />}
            {t('moreFields')}
          </Button>
          {open && (
            <>
              <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
                <Controller control={form.control} name={`${at}.stockSource`} render={({ field }) => <UsedField kind="stockSource" value={field.value} onChange={field.onChange} errorText={fieldError(errors?.stockSource)} />} />
                {!itemId && (
                  <>
                    <FormField label={t('partNumber')} errorText={fieldError(errors?.part?.partNumber)}><Input autoComplete="off" {...register(`${at}.part.partNumber`)} /></FormField>
                    <FormField label={t('revision')} errorText={fieldError(errors?.part?.revision)}><Input autoComplete="off" {...register(`${at}.part.revision`)} /></FormField>
                  </>
                )}
              </SimpleGrid>
              <FormField label={t('note')} errorText={fieldError(errors?.note)}><Textarea autoresize rows={2} {...register(`${at}.note`)} /></FormField>
            </>
          )}
        </Stack>
      </Card.Body>
    </Card.Root>
  );
}
