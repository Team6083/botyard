import { useQuery } from '@tanstack/react-query';
import { usePartNumbers, type Item } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { useProject } from '../projects/useProject';
import { itemsQuery } from './queries';

/** useBase for an item of the project's list. */
export function useItemBase(item: Item, onLoaded: (latest: Item) => void) {
  const items = useQuery(itemsQuery(usePartNumbers(), useProject()));
  return useBase({
    current: item,
    load: async () => (await items.refetch({ throwOnError: true })).data?.find((i) => i.id === item.id),
    onLoaded,
  });
}
