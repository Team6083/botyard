import { Text } from '@chakra-ui/react';
import { toaster } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isVersionConflict } from '../../api/errors';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import type { useBomMutation } from './queries';

interface Props<T> {
  open: boolean;
  onClose: () => void;
  title: string;
  body: ReactNode;
  /** What to delete, as the user sees it. */
  target: T;
  load: () => Promise<T | undefined>;
  remove: ReturnType<typeof useBomMutation<T, unknown>>;
}

/** Confirms deleting a part of the draft. After a conflict the user first loads the latest and decides again. */
export function ConfirmDelete<T>({ open, onClose, title, ...props }: Props<T>) {
  return (
    <AppDialog size="sm" open={open} onClose={onClose} title={title}>
      <ConfirmForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function ConfirmForm<T>({ onClose, body, target, load, remove }: Omit<Props<T>, 'open' | 'title'>) {
  const { t } = useTranslation('bom');
  const done = () => {
    toaster.success({ title: t('deleted') });
    onClose();
  };
  const { base, loading, loadLatest } = useBase({ current: target, load, onLoaded: () => remove.reset(), onGone: done });
  return (
    <DialogForm danger submitLabel={t('common:actions.delete')} pending={remove.isPending} locked={isVersionConflict(remove.error)} onSubmit={() => remove.mutate(base, { onSuccess: done })}>
      <Text>{body}</Text>
      <ErrorAlert error={remove.error} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}
