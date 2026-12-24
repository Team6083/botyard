import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { body, ifMatch, type BomChildKind } from '../../api/part-numbers/client';
import { EditableCell } from '../../components/ui/editable-cell';
import { optionalWholeNumber } from '../../components/ui/form';
import { useBomMutation, useBomQueries } from './queries';

interface Props {
  target: { kind: BomChildKind; id: string; name: string };
  /** The spares shown now, set by hand or not; undefined for none. */
  spares: number | undefined;
}

const sparesText = optionalWholeNumber(0, 9999);

/** The spares of a thing, set by hand by typing over them. Emptying it goes back to the spare rules. */
export function SparesCell({ target, spares }: Props) {
  const { t } = useTranslation('bom');
  const client = useQueryClient();
  const { queryKey } = useBomQueries().overrides;
  const save = useBomMutation(async (api, path, value: number | null) => {
    const old = client.getQueryData(queryKey)?.find((o) => o.targetKind === target.kind && o.targetId === target.id);
    // Nothing set by hand, so nothing to go back from.
    if (!old && value === null) return;
    await body(api.PUT('/projects/{org}/{proj}/bom/overrides/{targetKind}/{targetId}', {
      params: { path: { ...path, targetKind: target.kind, targetId: target.id }, header: old ? ifMatch(old.version) : { 'If-None-Match': '*' } },
      // Both fields are replaced, so a material set by hand has to be sent again.
      body: { ...(target.kind === 'item' ? { materialId: old?.materialId ?? null } : {}), spares: value },
    }));
  }, { inline: true });
  return (
    <EditableCell
      numeric
      value={spares === undefined ? '' : String(spares)}
      display={spares?.toLocaleString()}
      label={t('sparesOf', { name: target.name })}
      validate={(v) => (sparesText.safeParse(v).success ? undefined : t('sparesInvalid'))}
      onSave={(v) => save.mutateAsync(v === '' ? null : Number(v))}
    />
  );
}
