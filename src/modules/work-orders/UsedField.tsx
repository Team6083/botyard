import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usePartNumbers } from '../../api/part-numbers/client';
import { activeMaterialsQuery } from '../parts/queries';
import { ChoiceField } from './ChoiceField';
import { useUsed } from './used';

interface Props {
  value: string;
  onChange: (value: string) => void;
  errorText?: string;
  helperText?: string;
  /** The choice of none; by default "not set". */
  placeholder?: string;
}

/** The machine or where the stock comes from: one used before, or a new one. */
export function UsedField({ kind, ...props }: Props & { kind: 'machine' | 'stockSource' }) {
  const { t } = useTranslation('work-orders');
  const used = useUsed();
  return <OtherField {...props} label={t(kind)} options={kind === 'machine' ? used.machines : used.stockSources} />;
}

/** One of the materials the part numbers use, or another one. */
export function MaterialField(props: Props) {
  const { t } = useTranslation('work-orders');
  const materials = useQuery(activeMaterialsQuery(usePartNumbers()));
  const used = useUsed();
  return <OtherField {...props} label={t('material')} options={materials.data?.length ? materials.data.map((m) => m.name) : used.materials} />;
}

export function OtherField({ label, options, placeholder, ...props }: Props & { label: string; options: string[] }) {
  const { t } = useTranslation('work-orders');
  return <ChoiceField {...props} label={label} options={options} plainWhenEmpty placeholder={placeholder ?? t('notSet')} otherOption={t('other')} otherLabel={t('otherOf', { what: label })} />;
}
