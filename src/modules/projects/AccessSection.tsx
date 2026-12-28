import { Badge, Button, HStack, Skeleton, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, TitleBar, type DataColumn } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuPencil, LuPlus, LuTrash2, LuUsers } from 'react-icons/lu';
import { usePartNumbers, type Binding } from '../../api/part-numbers/client';
import { personName, subjectName } from '../../api/part-numbers/personName';
import { ConfirmDelete } from '../../components/ConfirmDelete';
import { ErrorAlert } from '../../components/ErrorAlert';
import { useDialogTarget } from '../../components/useDialogTarget';
import { AddAccessDialog, EditAccessDialog } from './AccessDialogs';
import { bindingsApi, rolesQuery, useRoleText, type BindingScope } from './bindings';
import { useAdminMutation } from './useMe';

/** Who has which roles on an organization or a project. Only for those who may manage its members. */
export function AccessSection({ scope }: { scope: BindingScope }) {
  const { t } = useTranslation('projects');
  const api = usePartNumbers();
  const bindings = useQuery(bindingsApi(api, scope).list);
  const roles = useQuery(rolesQuery(api));
  const roleText = useRoleText();
  const [adding, setAdding] = useState(false);
  const editing = useDialogTarget<Binding>();
  const deleting = useDialogTarget<Binding>();
  const remove = useAdminMutation((api, b: Binding) => bindingsApi(api, scope).remove(b));
  const load = async (id: string) => (await bindings.refetch({ throwOnError: true })).data?.find((b) => b.id === id);

  const columns: DataColumn<Binding>[] = [
    {
      key: 'who',
      header: t('who'),
      priority: 'primary',
      cell: (b) => (
        <HStack wrap="wrap">
          <Text>{subjectName(b)}</Text>
          <Badge variant="outline">{t(`subject.${b.subjectType}`)}</Badge>
        </HStack>
      ),
    },
    {
      key: 'roles',
      header: t('role'),
      width: '14rem',
      cell: (b) => (
        <HStack wrap="wrap" gap="1">
          {b.roles.map((key) => <Badge key={key}>{roleText(key, roles.data?.find((r) => r.key === key)).name}</Badge>)}
        </HStack>
      ),
    },
    { key: 'by', header: t('givenBy'), width: '14rem', cell: (b) => personName(b.createdBy) },
  ];
  return (
    <Stack gap="3" as="section">
      <TitleBar
        title={t('access')}
        description={t(scope.proj === undefined ? 'accessOrgHelp' : 'accessProjectHelp')}
        end={
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <LuPlus />
            {t('addAccess')}
          </Button>
        }
      />
      {roles.isError && !roles.data && <ErrorAlert error={roles.error} onRetry={() => void roles.refetch()} />}
      {bindings.data ? (
        <DataTable
          aria-label={t('access')}
          rows={bindings.data}
          columns={columns}
          getRowId={(b) => b.id}
          emptyCell="—"
          empty={<EmptyState icon={<LuUsers />} title={t('noAccess')} />}
          rowActions={(b) => [
            { value: 'edit', label: t('common:actions.edit'), icon: <LuPencil />, onSelect: () => editing.show(b) },
            { value: 'delete', label: t('common:actions.delete'), icon: <LuTrash2 />, danger: true, onSelect: () => deleting.show(b) },
          ]}
        />
      ) : bindings.isError ? (
        <ErrorAlert error={bindings.error} onRetry={() => void bindings.refetch()} />
      ) : (
        <Skeleton h="24" />
      )}
      <AddAccessDialog open={adding} onClose={() => setAdding(false)} scope={scope} />
      {editing.target && <EditAccessDialog open={editing.open} onClose={editing.close} scope={scope} binding={editing.target} load={() => load(editing.target!.id)} />}
      {deleting.target && (
        <ConfirmDelete
          open={deleting.open}
          onClose={deleting.close}
          title={t('deleteAccessTitle')}
          body={t('deleteAccessBody', { name: subjectName(deleting.target) })}
          target={deleting.target}
          load={() => load(deleting.target!.id)}
          remove={remove}
        />
      )}
    </Stack>
  );
}
