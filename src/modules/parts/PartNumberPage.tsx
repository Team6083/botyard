import { useQuery } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router';
import { hasCode } from '../../api/errors';
import { body, usePartNumbers } from '../../api/part-numbers/client';
import { PageError, PageSkeleton } from '../../components/PageStates';
import { PartNumberMatches } from './PartNumberMatches';
import { itemPath } from './paths';

/** Opens the item of a full part number. An old prefix still works; the item page then says so. */
export function PartNumberPage() {
  const { partNumber = '' } = useParams();
  const api = usePartNumbers();
  const query = useQuery({
    queryKey: ['part-numbers', 'lookup', partNumber],
    queryFn: ({ signal }) => body(api.GET('/part-numbers/{partNumber}', { params: { path: { partNumber } }, signal })),
    // The number may have been given out since.
    staleTime: 0,
  });
  if (query.isPending) return <PageSkeleton />;
  // 400: characters no part number has.
  if (hasCode(query.error, 'not_found') || hasCode(query.error, 'invalid_request')) return <PartNumberMatches text={partNumber} />;
  if (query.isError) return <PageError error={query.error} onRetry={() => void query.refetch()} />;
  const [orgKey = '', key = ''] = query.data.projectKey.split('/');
  return <Navigate replace to={itemPath({ orgKey, key }, query.data)} state={query.data.matchedAlias ? { alias: partNumber } : null} />;
}
