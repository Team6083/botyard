import { Button, Card, HStack, Stack } from '@chakra-ui/react';
import { EmptyState, FactList, SignInButton, TitleBar } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuSettings } from 'react-icons/lu';
import { usePartNumbers } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { AccessSection } from './AccessSection';
import { projectAccess } from './bindings';
import { PrefixDialog } from './PrefixDialog';
import { EditProjectDialog } from './ProjectDialogs';
import { useIsServerAdmin } from './useMe';
import { useCan, useProject } from './useProject';
import { VisibilityBadge } from './VisibilityBadge';

export function SettingsPage() {
  const { t } = useTranslation('projects');
  const project = useProject();
  const api = usePartNumbers();
  const { user, signIn } = useSession();
  const canEdit = useCan('core:manage_settings');
  const canManageMembers = useCan('core:manage_members');
  const isServerAdmin = useIsServerAdmin();
  const [dialog, setDialog] = useState<'edit' | 'prefix' | null>(null);
  if (!user) return <EmptyState icon={<LuSettings />} title={t('settingsSignIn')} actions={<SignInButton onClick={signIn} />} />;
  if (!canEdit && !canManageMembers) return <NotFoundPage />;
  return (
    <Stack gap="8">
      <Stack gap="3" as="section">
        <TitleBar
          title={t('general')}
          end={
            <HStack>
              {isServerAdmin && <Button size="sm" variant="outline" onClick={() => setDialog('prefix')}>{t('changePrefix')}</Button>}
              {canEdit && <Button size="sm" variant="outline" onClick={() => setDialog('edit')}>{t('common:actions.edit')}</Button>}
            </HStack>
          }
        />
        <Card.Root>
          <Card.Body>
            <FactList
              minChildWidth="14rem"
              items={[
                { label: t('name'), value: project.name },
                { label: t('visibility.label'), value: <VisibilityBadge visibility={project.visibility} /> },
                { label: t('prefix'), value: project.prefix },
                ...(project.previousPrefixes.length > 0 ? [{ label: t('previousPrefixes'), value: project.previousPrefixes.join(', ') }] : []),
              ]}
            />
          </Card.Body>
        </Card.Root>
      </Stack>
      {canManageMembers && <AccessSection access={projectAccess(api, { org: project.orgKey, proj: project.key, name: project.name })} />}
      <EditProjectDialog open={dialog === 'edit'} onClose={() => setDialog(null)} project={project} />
      <PrefixDialog open={dialog === 'prefix'} onClose={() => setDialog(null)} project={project} />
    </Stack>
  );
}
