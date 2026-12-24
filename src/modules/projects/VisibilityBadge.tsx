import { Badge } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import type { Project } from '../../api/part-numbers/client';

export function VisibilityBadge({ visibility }: { visibility: Project['visibility'] }) {
  const { t } = useTranslation('projects');
  return <Badge>{t(`visibility.${visibility}`)}</Badge>;
}
