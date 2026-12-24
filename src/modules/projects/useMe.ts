import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { body, usePartNumbers, type PartNumbersClient } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';

export const meQuery = (api: PartNumbersClient) =>
  queryOptions({
    queryKey: ['part-numbers', 'me'],
    queryFn: ({ signal }) => body(api.GET('/me', { signal })),
  });

/** Whether the server says the user is a server admin. False for anonymous visitors and until it has answered. */
export function useIsServerAdmin(): boolean {
  const { user } = useSession();
  return useQuery({ ...meQuery(usePartNumbers()), enabled: !!user }).data?.isAdmin ?? false;
}

/**
 * A change of organizations, projects, access or materials. These show up all over the app (names, prefixes, what the
 * user may do), so everything is read again, also after a refusal: then the data on screen is probably old.
 */
export function useAdminMutation<V, R>(run: (api: PartNumbersClient, input: V) => Promise<R>) {
  const api = usePartNumbers();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: V) => run(api, input),
    onSettled: () => void client.invalidateQueries({ queryKey: ['part-numbers'] }),
  });
}
