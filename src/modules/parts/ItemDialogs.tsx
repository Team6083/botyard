import { Button, Dialog, List, Stack, Text } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError, toaster } from '@team6083/ui';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { hasCode, isVersionConflict } from '../../api/errors';
import type { BomConflictLine, Item } from '../../api/part-numbers/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogFooter } from '../../components/ui/dialog';
import { useServerFieldErrors } from '../../components/ui/form';
import { Picker } from '../../components/ui/picker';
import { ItemFields } from './ItemFields';
import { itemOption, itemSchema, patchBody, valuesOf } from './itemForm';
import { useSetObsolete, useUpdateItem } from './queries';
import { subtreeIds } from './tree';
import { useItemBase } from './useItemBase';

interface Props {
  item: Item;
  items: readonly Item[];
  open: boolean;
  onClose: () => void;
}

export function EditItemDialog({ open, onClose, ...props }: Props) {
  const { t } = useTranslation('parts');
  return (
    <AppDialog open={open} onClose={onClose} title={t('edit', { partNumber: props.item.partNumber })}>
      <EditItemForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function EditItemForm({ item, items, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('parts');
  const update = useUpdateItem();
  const form = useForm({ resolver: zodResolver(itemSchema), defaultValues: valuesOf(item) });
  const { base, loading, loadLatest } = useItemBase(item, (latest) => {
    form.reset(valuesOf(latest));
    update.reset();
  });
  const rest = useServerFieldErrors(form, update.error);
  const submit = form.handleSubmit((values) => {
    const patch = patchBody(base, values);
    if (Object.keys(patch).length === 0) return onClose();
    update.mutate({ item: base, patch }, {
      onSuccess: () => {
        toaster.success({ title: t('saved') });
        onClose();
      },
    });
  });
  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <Dialog.Body>
        <Stack gap="4">
          <ItemFields form={form} items={items} item={base} />
          <ErrorAlert error={update.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} />
        </Stack>
      </Dialog.Body>
      <DialogFooter>
        <Button size="sm" type="submit" loading={update.isPending} disabled={isVersionConflict(update.error)}>{t('common:actions.save')}</Button>
      </DialogFooter>
    </form>
  );
}

export function MoveItemDialog({ open, onClose, ...props }: Props) {
  const { t } = useTranslation('parts');
  return (
    <AppDialog open={open} onClose={onClose} title={t('moveTitle', { partNumber: props.item.partNumber })}>
      <MoveItemForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function MoveItemForm({ item, items, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('parts');
  const move = useUpdateItem();
  const { base, loading, loadLatest } = useItemBase(item, () => move.reset());
  const [parentId, setParentId] = useState('');
  const targets = useMemo(() => {
    const own = subtreeIds(items, item.id);
    return items.filter((i) => i.type === 'assembly' && i.status === 'active' && !own.has(i.id) && i.id !== base.parentId);
  }, [items, item.id, base.parentId]);
  const parent = items.find((i) => i.id === base.parentId);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!parentId) return;
        move.mutate({ item: base, patch: { parentId } }, {
          onSuccess: () => {
            toaster.success({ title: t('moved') });
            onClose();
          },
        });
      }}
    >
      <Dialog.Body>
        <Stack gap="4">
          {parent && <Text>{t('moveFrom', { name: `${parent.partNumber} ${parent.name}` })}</Text>}
          <Picker label={t('newParent')} options={targets.map(itemOption)} onChange={setParentId} />
          <Text color="fg.muted">{t('moveHelp')}</Text>
          <ErrorAlert error={move.error} onLoadLatest={loadLatest} loadingLatest={loading}>
            <BlockedBy error={move.error} items={items} />
          </ErrorAlert>
        </Stack>
      </Dialog.Body>
      <DialogFooter>
        <Button size="sm" type="submit" loading={move.isPending} disabled={!parentId || isVersionConflict(move.error)}>{t('move')}</Button>
      </DialogFooter>
    </form>
  );
}

/** The BOM lines (bom_conflict) that stand in the way of a move, by name. */
function BlockedBy({ error, items }: { error: unknown; items: readonly Item[] }) {
  const { t } = useTranslation('parts');
  if (!hasCode(error, 'bom_conflict')) return null;
  const name = (id: string) => {
    const item = items.find((i) => i.id === id);
    return item ? `${item.partNumber} ${item.name}` : t('unknownItem');
  };
  return (
    <List.Root ps="4">
      {conflictLines(error).map((l) => (
        <List.Item key={l.lineId}>{t('conflictLine', { parent: name(l.parentItemId), child: name(l.childItemId) })}</List.Item>
      ))}
    </List.Root>
  );
}

function conflictLines(error: ApiError): BomConflictLine[] {
  return Array.isArray(error.details.lines) ? (error.details.lines as BomConflictLine[]) : [];
}

/** Confirms marking an active item obsolete, or restoring an obsolete one. */
export function ObsoleteDialog({ open, onClose, item }: Omit<Props, 'items'>) {
  const { t } = useTranslation('parts');
  const obsolete = item.status === 'active';
  return (
    <AppDialog size="sm" open={open} onClose={onClose} title={t(obsolete ? 'obsoleteTitle' : 'restoreTitle', { partNumber: item.partNumber })}>
      <ObsoleteForm item={item} obsolete={obsolete} onClose={onClose} />
    </AppDialog>
  );
}

function ObsoleteForm({ item, obsolete, onClose }: { item: Item; obsolete: boolean; onClose: () => void }) {
  const { t } = useTranslation('parts');
  const change = useSetObsolete();
  const { base, loading, loadLatest } = useItemBase(item, () => change.reset());
  const run = () =>
    change.mutate({ item: base, obsolete }, {
      onSuccess: () => {
        toaster.success({ title: t(obsolete ? 'obsoleted' : 'restored') });
        onClose();
      },
    });
  return (
    <>
      <Dialog.Body>
        <Stack gap="4">
          <Text>{t(obsolete ? 'obsoleteBody' : 'restoreBody', { name: base.name })}</Text>
          <ErrorAlert error={change.error} onLoadLatest={loadLatest} loadingLatest={loading} />
        </Stack>
      </Dialog.Body>
      <DialogFooter>
        <Button size="sm" colorPalette={obsolete ? 'red' : undefined} loading={change.isPending} disabled={isVersionConflict(change.error)} onClick={run}>
          {t(obsolete ? 'markObsolete' : 'restore')}
        </Button>
      </DialogFooter>
    </>
  );
}
