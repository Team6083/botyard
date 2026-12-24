import { useTranslation } from 'react-i18next';
import type { SpareRule } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';
import { useMaterials } from '../parts/queries';
import { categoryPath } from './categories';
import { useCategories } from './queries';

/** The name of what a spare rule applies to, or why there is none. Rules carry only ids, which are never shown. */
export function useRuleTargetName() {
  const { t } = useTranslation('bom');
  const { user } = useSession();
  const materials = useMaterials().data;
  const categories = useCategories().data;
  return (rule: Pick<SpareRule, 'targetKind' | 'targetId'> & { targetName?: string }): { name: string; known: boolean } => {
    const name =
      rule.targetName ??
      (rule.targetKind === 'material' ? materials?.find((m) => m.id === rule.targetId)?.name : categories && categoryPath(categories, rule.targetId));
    return name ? { name, known: true } : { name: t(user ? 'nameUnavailable' : 'common:signInForName'), known: false };
  };
}
