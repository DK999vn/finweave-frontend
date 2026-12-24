import { Navigate } from 'react-router';
import { useApp } from '../app/context';
import { DataHubTabs } from '../components/DataHubTabs';
import { DataLanding } from './DataLanding';
import { AndroidSetup, Devices } from './Devices';
import { ReviewPage } from './ReviewPage';
import { SourceDetails } from './SourceDetails';

export function Data() {
  return <div className="stack"><DataHubTabs /><DataSection /></div>;
}

function DataSection() {
  const { store, location } = useApp();
  if (!store) return null;
  if (location.pathname === '/data') return <DataLanding />;
  if (location.pathname === '/data/review') return <ReviewPage />;
  if (location.pathname === '/data/devices') return <Devices />;
  if (location.pathname === '/data/android') return <AndroidSetup />;
  if (location.pathname.startsWith('/data/sources/')) return <SourceDetails />;
  return <Navigate replace to={'/data' + location.search} />;
}
