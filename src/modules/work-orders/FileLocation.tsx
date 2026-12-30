import { useTranslation } from 'react-i18next';
import { CopyText } from '../../components/CopyText';
import { ExternalLink } from '../../components/ExternalLink';

/** Where the drawing is: a link for a web address, otherwise a path to copy. */
export function FileLocation({ value }: { value: string }) {
  const { t } = useTranslation('work-orders');
  return /^https?:\/\//i.test(value) ? <ExternalLink url={value}>{value}</ExternalLink> : <CopyText value={value} label={t('fileLocation')} />;
}
