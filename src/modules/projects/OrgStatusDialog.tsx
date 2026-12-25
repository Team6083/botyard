import { Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { isVersionConflict } from '../../api/errors';
import { body, ifMatch, usePartNumbers, type Org } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { orgQuery } from './queries';
import { useAdminMutation } from './useMe';

interface Props {
  open: boolean;
  onClose: () => void;
  org: Org;
  /** Archives the organization, or makes it writable again. */
  action: 'archive' | 'unarchive';
}

export function OrgStatusDialog({ open, onClose, org, action }: Props) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog size="sm" open={open} onClose={onClose} title={t(`${action}Title`, { name: org.name })}>
      <OrgStatusForm org={org} action={action} onClose={onClose} />
    </AppDialog>
  );
}

function OrgStatusForm({ org, action, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('projects');
  const query = useQuery(orgQuery(usePartNumbers(), org.key));
  const change = useAdminMutation((api, base: Org) => {
    const init = { params: { path: { org: base.key }, header: ifMatch(base.version) } };
    return body(action === 'archive' ? api.POST('/orgs/{org}/archive', init) : api.POST('/orgs/{org}/unarchive', init));
  });
  const { base, loading, loadLatest } = useBase({
    current: org,
    load: async () => (await query.refetch({ throwOnError: true })).data,
    onLoaded: () => change.reset(),
  });
  return (
    <DialogForm
      danger={action === 'archive'}
      submitLabel={t(action)}
      pending={change.isPending}
      locked={isVersionConflict(change.error)}
      onSubmit={() =>
        change.mutate(base, {
          onSuccess: () => {
            toaster.success({ title: t(`${action}Done`) });
            onClose();
          },
        })
      }
    >
      <Text>{t(`${action}Body`)}</Text>
      <ErrorAlert error={change.error} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}
