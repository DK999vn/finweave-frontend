import './configure-validation';
import React, { lazy, Suspense, useEffect } from 'react';import ReactDOM from 'react-dom/client';import {BrowserRouter,useLocation} from 'react-router';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import './design/tokens.css';import './design/base.css';import './design/layout.css';import {AppProvider} from './app/context';
import {AuthProvider,AuthGate} from './features/Auth';import {dataMode,setSyntheticWakeup} from './services/api';
import {Capacitor} from '@capacitor/core';
import {bootstrapNative} from './native/bootstrap';
import {preloadWorkspaceRoute} from './app/workspace-routes';
const client=new QueryClient({defaultOptions:{queries:{staleTime:Infinity,refetchOnWindowFocus:false,retry:false},mutations:{retry:false}}});
const App = lazy(() => import('./app/App').then(({ App }) => ({ default: App })));
function WorkspaceEntry() {
  const { pathname } = useLocation();
  useEffect(() => preloadWorkspaceRoute(pathname), [pathname]);
  return <AppProvider>
    <Suspense fallback={<p role="status">Đang tải FinWeave…</p>}><App /></Suspense>
  </AppProvider>;
}
async function start(){if(!['synthetic_mock','backend'].includes(dataMode))throw Error('VITE_DATA_MODE không hợp lệ.');bootstrapNative();if(dataMode==='synthetic_mock'){if(Capacitor.isNativePlatform()){const{startNativeSyntheticNetwork}=await import('./mocks/native-network');startNativeSyntheticNetwork();}else{const{startSyntheticNetwork,wakeSyntheticNetwork}=await import('./mocks/browser');await startSyntheticNetwork();setSyntheticWakeup(wakeSyntheticNetwork);}}else{const registrations=await navigator.serviceWorker?.getRegistrations();await Promise.all((registrations??[]).filter(r=>r.active?.scriptURL.endsWith('/mockServiceWorker.js')).map(r=>r.unregister()));navigator.serviceWorker?.register('/sw.js').catch(()=>{});}ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter><QueryClientProvider client={client}><AuthProvider><AuthGate><WorkspaceEntry/></AuthGate></AuthProvider></QueryClientProvider></BrowserRouter></React.StrictMode>);}
start().catch(e=>{document.getElementById('root')!.textContent='Không khởi động được FinWeave. '+e.message;});

