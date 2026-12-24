import { Badge } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import type { Item } from '../../api/part-numbers/client';

export function ItemBadges({ item }: { item: Item }) {
  const { t } = useTranslation('parts');
  return (
    <>
      <Badge variant="outline">{t(`typeTag.${item.type}`)}</Badge>
      {item.status === 'obsolete' && <Badge colorPalette="red">{t('obsolete')}</Badge>}
    </>
  );
}
