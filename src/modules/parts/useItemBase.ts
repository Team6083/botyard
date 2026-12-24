import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { usePartNumbers, type Item } from '../../api/part-numbers/client';
import { useProject } from '../projects/useProject';
import { itemsQuery } from './queries';

/**
 * The item a dialog works from: as it was when the dialog opened, until the user loads the latest after a version
 * conflict. A background refresh therefore never slips a newer version under old input.
 */
export function useItemBase(item: Item, onLoaded: (latest: Item) => void) {
  const items = useQuery(itemsQuery(usePartNumbers(), useProject()));
  const [base, setBase] = useState(item);
  const [loading, setLoading] = useState(false);
  const loadLatest = async () => {
    setLoading(true);
    const latest = (await items.refetch()).data?.find((i) => i.id === item.id);
    setLoading(false);
    if (!latest) return;
    setBase(latest);
    onLoaded(latest);
  };
  return { base, loading, loadLatest: () => void loadLatest() };
}
