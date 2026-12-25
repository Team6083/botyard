import { Alert, Button, Card, Skeleton, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { TitleBar, toaster } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { hasCode } from '../../api/errors';
import { body } from '../../api/part-numbers/client';
import { personName } from '../../api/part-numbers/personName';
import { useSession } from '../../auth/useSession';
import { ConfirmDelete } from '../../components/ConfirmDelete';
import { CopyText } from '../../components/CopyText';
import { ErrorAlert } from '../../components/ErrorAlert';
import { useDialogTarget } from '../../components/useDialogTarget';
import { withBase } from '../../config';
import { useCan, useProject } from '../projects/useProject';
import { sharedReleasePath } from './paths';
import { useBomMutation, useBomQueries, type ShareLink } from './queries';

/**
 * The public link of a release, for those who may release. In an archived organization nobody has that scope, but an
 * existing link can still be deleted: there the server's answer to reading the link says who may.
 */
export function ShareLinkSection({ releaseNo }: { releaseNo: number }) {
  const canRelease = useCan('bom:release');
  const archived = useProject().orgStatus === 'archived';
  const { user } = useSession();
  return canRelease || (archived && user) ? <ShareLinkContent releaseNo={releaseNo} canCreate={canRelease} /> : null;
}

function ShareLinkContent({ releaseNo, canCreate }: { releaseNo: number; canCreate: boolean }) {
  const { t, i18n } = useTranslation('bom');
  const query = useQuery(useBomQueries().shareLink(releaseNo));
  const deleting = useDialogTarget<ShareLink>();
  const create = useBomMutation((api, path) => body(api.POST('/projects/{org}/{proj}/bom/releases/{releaseNo}/share-link', { params: { path: { ...path, releaseNo } } })));
  const remove = useBomMutation((api, path, link: ShareLink) =>
    api.DELETE('/projects/{org}/{proj}/bom/releases/{releaseNo}/share-link', { params: { path: { ...path, releaseNo }, header: { 'If-Match': link.etag } } }),
  );
  const link = query.data;
  if (!canCreate && !link && !deleting.open) return null;
  return (
    <Stack gap="3" as="section">
      <TitleBar
        title={t('shareLink')}
        description={t('shareLinkHelp')}
        end={link ? (
          <Button size="sm" variant="outline" colorPalette="red" onClick={() => deleting.show(link)}>{t('deleteShareLink')}</Button>
        ) : link === null && canCreate && (
          <Button size="sm" variant="outline" loading={create.isPending} onClick={() => create.mutate(undefined, { onSuccess: () => toaster.success({ title: t('shareLinkCreated') }) })}>
            {t('createShareLink')}
          </Button>
        )}
      />
      {link ? (
        <Card.Root>
          <Card.Body gap="2">
            {link.token === null ? (
              <Text>{t('shareLinkHidden')}</Text>
            ) : (
              <CopyText value={`${window.location.origin}${withBase(sharedReleasePath(link.token))}`} label={t('shareLink')} />
            )}
            <Text color="fg.muted" textStyle="sm">
              {t('shareLinkCreatedBy', { name: personName(link.createdBy), at: new Date(link.createdAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) })}
            </Text>
          </Card.Body>
        </Card.Root>
      ) : query.isError ? (
        <ErrorAlert error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        query.isPending && <Skeleton h="16" />
      )}
      {!link && (hasCode(create.error, 'invalid_request') ? (
        // Creating sends nothing that could be wrong, so a refusal is about share links themselves.
        <Alert.Root status="error" role="alert">
          <Alert.Indicator />
          <Alert.Description>{t('shareLinksOff')}</Alert.Description>
        </Alert.Root>
      ) : (
        <ErrorAlert error={create.error} />
      ))}
      {deleting.target && (
        <ConfirmDelete
          open={deleting.open}
          onClose={deleting.close}
          title={t('deleteShareLinkTitle')}
          body={t('deleteShareLinkBody')}
          target={deleting.target}
          load={async () => (await query.refetch({ throwOnError: true })).data ?? undefined}
          remove={remove}
        />
      )}
    </Stack>
  );
}
