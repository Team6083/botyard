import { useSearchParams } from 'react-router';

/** The filters of a list in its address. A change replaces the address; without a value a filter leaves it. */
export function useAddressFilters<T>(read: (params: URLSearchParams) => T) {
  const [params, setParams] = useSearchParams();
  const change = (changes: Record<string, string | undefined>) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  return { filters: read(params), change };
}
