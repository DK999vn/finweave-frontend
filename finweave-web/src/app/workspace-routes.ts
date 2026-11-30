import { lazy } from 'react';

const home = () => import('../features/Home').then(m => ({ default: m.Home }));
const transactions = () => import('../features/Transactions').then(m => ({ default: m.Transactions }));
const plan = () => import('../features/Plan').then(m => ({ default: m.Plan }));
const data = () => import('../features/Data').then(m => ({ default: m.Data }));
const assistant = () => import('../features/Assistant').then(m => ({ default: m.Assistant }));
const evidence = () => import('../features/AssistantEvidence').then(m => ({ default: m.AssistantEvidence }));
const design = __FW_INCLUDE_DESIGN__ ? () => import('../design/DesignPage').then(m => ({ default: m.DesignPage })) : null;
const privacyCenter = () => import('../features/PrivacyCenter').then(m => ({ default: m.PrivacyCenter }));
const aiSystem = () => import('../features/AiSystemPage').then(m => ({ default: m.AiSystemPage }));

export const Home = lazy(home);
export const Transactions = lazy(transactions);
export const Plan = lazy(plan);
export const Data = lazy(data);
export const Assistant = lazy(assistant);
export const AssistantEvidence = lazy(evidence);
export const DesignPage = design ? lazy(design) : null;
export const PrivacyCenter = lazy(privacyCenter);
export const AiSystemPage = lazy(aiSystem);

const bySection = new Map<string, () => Promise<unknown>>([
  ['', home], ['dashboard', home], ['home', home], ['transactions', transactions], ['plan', plan],
  ['data', data], ['ai', assistant], ...(design ? [['design', design] as const] : []), ['privacy-center', privacyCenter], ['me', privacyCenter], ['ai-system', aiSystem],
]);

export function preloadWorkspaceRoute(pathname: string) {
  const [, section = '', subsection] = pathname.toLowerCase().split('/');
  const load = section === 'ai' && subsection === 'evidence' ? evidence : bySection.get(section);
  // A speculative load must not reject outside the route's lazy component.
  if (load) void load().catch(() => {});
}
