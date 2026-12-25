import { Alert, Button, Card, HStack, IconButton, Menu, Portal, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, FactList, TitleBar, type DataColumn, type Fact } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuEllipsis, LuPackage, LuPencil, LuPlus } from 'react-icons/lu';
import { useLocation, useNavigate, useParams } from 'react-router';
import { usePartNumbers, type Item } from '../../api/part-numbers/client';
import { personName } from '../../api/part-numbers/personName';
import { CopyText } from '../../components/CopyText';
import { PageError, PageSkeleton } from '../../components/PageStates';
import { RouteAnchor, RouteButton } from '../../components/RouteLinks';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { useCan, useProject } from '../projects/useProject';
import { CreateItemDialog } from './CreateItemDialog';
import { ItemBadges } from './ItemBadges';
import { EditItemDialog, MoveItemDialog, ObsoleteDialog } from './ItemDialogs';
import { RevisionCell } from './RevisionCell';
import { hasMaterial, hasSourceAndRevision, revisionText } from './itemForm';
import { itemPath, partsPath } from './paths';
import { itemsQuery } from './queries';
import { childrenByParent } from './tree';

export function ItemPage() {
  const { code = '' } = useParams();
  const query = useQuery(itemsQuery(usePartNumbers(), useProject()));
  if (!query.data) return query.isPending ? <PageSkeleton /> : <PageError error={query.error} onRetry={() => void query.refetch()} />;
  const item = query.data.find((i) => i.code.toLowerCase() === code.toLowerCase());
  if (!item) return <NotFoundPage />;
  // A dialog left open must not carry over to another item.
  return <ItemDetails key={item.id} item={item} items={query.data} />;
}

type OpenDialog = 'edit' | 'move' | 'obsolete' | 'create' | null;

function ItemDetails({ item, items }: { item: Item; items: Item[] }) {
  const { t } = useTranslation('parts');
  const project = useProject();
  const canEdit = useCan('numbering:edit');
  const canObsolete = useCan('numbering:admin');
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const close = () => setDialog(null);
  const alias = (useLocation().state as { alias?: string } | null)?.alias;

  const isTop = item.parentId === null;
  const active = item.status === 'active';
  const canMove = canEdit && item.type === 'assembly' && !isTop && active;
  const canChangeStatus = canObsolete && !isTop;
  const parent = items.find((i) => i.id === item.parentId);

  return (
    <Stack gap="6">
      <TitleBar
        start={<RouteButton to={partsPath(project)} variant="ghost" size="sm" px="2" aria-label={t('back')}><LuArrowLeft /></RouteButton>}
        title={item.name}
        after={<ItemBadges item={item} />}
        description={item.description ? <Text as="span" whiteSpace="pre-wrap" overflowWrap="anywhere">{item.description}</Text> : undefined}
        end={
          <HStack>
            {canEdit && (
              <Button size="sm" variant="outline" onClick={() => setDialog('edit')}>
                <LuPencil />
                {t('editShort')}
              </Button>
            )}
            {(canMove || canChangeStatus) && (
              <Menu.Root>
                <Menu.Trigger asChild>
                  <IconButton size="sm" variant="outline" aria-label={t('more')}><LuEllipsis /></IconButton>
                </Menu.Trigger>
                <Portal>
                  <Menu.Positioner>
                    <Menu.Content>
                      {canMove && <Menu.Item value="move" onSelect={() => setDialog('move')}>{t('move')}</Menu.Item>}
                      {canChangeStatus && (
                        <Menu.Item value="obsolete" color={active ? 'fg.error' : undefined} onSelect={() => setDialog('obsolete')}>
                          {t(active ? 'markObsolete' : 'restore')}
                        </Menu.Item>
                      )}
                    </Menu.Content>
                  </Menu.Positioner>
                </Portal>
              </Menu.Root>
            )}
          </HStack>
        }
      />
      {alias && (
        <Alert.Root status="info">
          <Alert.Indicator />
          <Alert.Title>{t('oldNumber', { old: alias, now: item.partNumber })}</Alert.Title>
        </Alert.Root>
      )}
      <Card.Root>
        <Card.Body>
          <FactList minChildWidth="16rem" items={useFacts(item, items, parent)} />
        </Card.Body>
      </Card.Root>
      {item.type === 'assembly' && (
        <Related
          title={t('contents')}
          items={childrenByParent(items).get(item.id) ?? []}
          action={canEdit && active && (
            <Button size="sm" onClick={() => setDialog('create')}>
              <LuPlus />
              {t('create')}
            </Button>
          )}
        />
      )}
      {item.type === 'multibody' && (
        <Related
          title={t('madeFromThis')}
          items={items.filter((i) => i.sourceId === item.id)}
          action={canEdit && active && (
            <Button size="sm" onClick={() => setDialog('create')}>
              <LuPlus />
              {t('addMade')}
            </Button>
          )}
        />
      )}

      <EditItemDialog open={dialog === 'edit'} onClose={close} item={item} items={items} />
      <MoveItemDialog open={dialog === 'move'} onClose={close} item={item} items={items} />
      <ObsoleteDialog open={dialog === 'obsolete'} onClose={close} item={item} />
      <CreateItemDialog open={dialog === 'create'} onClose={close} items={items} {...(item.type === 'multibody' ? { source: item } : { parent: item })} />
    </Stack>
  );
}

function useFacts(item: Item, items: readonly Item[], parent: Item | undefined): Fact[] {
  const { t, i18n } = useTranslation('parts');
  const project = useProject();
  const none = <Text color="fg.muted">—</Text>;
  const link = (to: Item | undefined) => (to ? <RouteAnchor to={itemPath(project, to)}>{to.name}</RouteAnchor> : none);
  const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language);
  const facts: Fact[] = [
    { label: t('partNumber'), value: <CopyText value={item.partNumber} label={t('partNumber')} /> },
    { label: t('folder'), value: item.folderPath ? <CopyText value={item.folderPath} label={t('folder')} /> : t('rootFolder') },
  ];
  if (parent) facts.push({ label: t('parent'), value: link(parent) });
  if (hasMaterial(item.type)) facts.push({ label: t('material'), value: item.material?.name ?? none });
  if (hasSourceAndRevision(item.type)) {
    facts.push({ label: t('revision'), value: item.revision ? revisionText(item.revision) : none });
    facts.push({ label: t('source'), value: link(items.find((i) => i.id === item.sourceId)) });
  }
  // Left out for anonymous visitors.
  facts.push({ label: t('createdAt'), value: item.createdBy ? t('createdBy', { date: day(item.createdAt), name: personName(item.createdBy) }) : day(item.createdAt) });
  return facts;
}

/** Items that belong to this one, e.g. what an assembly holds. */
function Related({ title, items, action }: { title: string; items: Item[]; action?: React.ReactNode }) {
  const { t } = useTranslation('parts');
  const project = useProject();
  const navigate = useNavigate();
  const columns: DataColumn<Item>[] = [
    {
      key: 'name',
      header: t('name'),
      priority: 'primary',
      cell: (i) => (
        <HStack>
          <RouteAnchor to={itemPath(project, i)}>{i.name}</RouteAnchor>
          <ItemBadges item={i} />
        </HStack>
      ),
    },
    { key: 'partNumber', header: t('partNumber'), cell: (i) => <CopyText value={i.partNumber} label={t('partNumber')} /> },
    { key: 'material', header: t('material'), priority: 'secondary', cell: (i) => i.material?.name },
    { key: 'revision', header: t('revision'), priority: 'secondary', cell: (i) => i.type === 'part' && <RevisionCell item={i} /> },
  ];
  return (
    <Stack gap="3" as="section">
      <TitleBar level={3} title={title} end={action} />
      <DataTable
        aria-label={title}
        rows={items}
        columns={columns}
        getRowId={(i) => i.id}
        emptyCell="—"
        empty={<EmptyState icon={<LuPackage />} title={t('nothingHere')} />}
        onRowClick={(i, e) => {
          if (!e.metaKey && !e.ctrlKey) void navigate(itemPath(project, i));
        }}
      />
    </Stack>
  );
}
