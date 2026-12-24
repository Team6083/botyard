import { useTranslation } from 'react-i18next';
import type { Item } from '../../api/part-numbers/client';
import { EditableCell } from '../../components/ui/editable-cell';
import { useCan } from '../projects/useProject';
import { hasSourceAndRevision, itemSchema, revisionText } from './itemForm';
import { useSetRevision } from './queries';

interface Props {
  item: Pick<Item, 'id' | 'name' | 'type' | 'status' | 'revision'>;
}

/** The revision of an item in a table; editors change it there. Only parts have one. */
export function RevisionCell({ item }: Props) {
  const { t } = useTranslation('parts');
  const canEdit = useCan('numbering:edit');
  const set = useSetRevision();
  if (!hasSourceAndRevision(item.type)) return null;
  const shown = item.revision ? revisionText(item.revision) : undefined;
  if (!canEdit || item.status === 'obsolete') return shown ?? null;
  return (
    <EditableCell
      value={item.revision ? String(item.revision) : ''}
      label={t('revisionOf', { name: item.name })}
      display={shown}
      validate={(v) => (itemSchema.shape.revision.safeParse(v).success ? undefined : t('revisionInvalid'))}
      onSave={(v) => set.mutateAsync({ id: item.id, revision: v ? Number(v) : null })}
    />
  );
}
