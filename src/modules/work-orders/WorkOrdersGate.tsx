import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';
import { Outlet } from 'react-router';
import { WorkOrdersContext, type WorkOrdersClient } from '../../api/work-orders/client';
import { useRejected, useSession } from '../../auth/useSession';
import { NoAccess, pageState } from '../../components/PageStates';
import { SignInRejected } from '../../components/SignInRejected';
import { ErrorTextsContext } from '../../components/useErrorText';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { meQuery, workshopsQuery } from './queries';
import { WorkshopsContext } from './useWorkshops';

/** Around every page of work orders: whether there are any here, and what the user may do. */
export function WorkOrdersGate() {
  const api = useContext(WorkOrdersContext);
  const rejected = useRejected('workOrders');
  const { signIn } = useSession();
  if (!api) return <NotFoundPage />;
  if (rejected) return <SignInRejected onSignIn={signIn} />;
  return (
    <ErrorTextsContext.Provider value="work-orders">
      <Signed api={api} />
    </ErrorTextsContext.Provider>
  );
}

function Signed({ api }: { api: WorkOrdersClient }) {
  // Asked without a session too: the refusal sends an anonymous visitor to sign in.
  const me = useQuery(meQuery(api));
  const workshops = useQuery({ ...workshopsQuery(api), enabled: me.data?.allowed === true });
  if (me.data?.allowed === false) return <NoAccess />;
  const wait = pageState(me, workshops);
  if (wait || !me.data || !workshops.data) return wait;
  return (
    <WorkshopsContext.Provider value={{ me: me.data, workshops: workshops.data }}>
      <Outlet />
    </WorkshopsContext.Provider>
  );
}
