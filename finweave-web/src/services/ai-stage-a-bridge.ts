import type { Store } from '../domain/model';
import type { AiAgentResponse } from './ai-agent';
import { tryBuildMockAnalyticsResponse, type AnalyticsChartPayload } from '../domain/ai-analytics';
import { tryBuildMockWebSafetyResponse } from '../domain/ai-web-safety';

export interface StageAExtensionFields {
  analyticsChart?: AnalyticsChartPayload;
}

export function runStageAMockExtensions(
  question: string,
  store: Store,
  clockIso: string,
): AiAgentResponse | null {
  const safety = tryBuildMockWebSafetyResponse(question, clockIso);
  if (safety) return safety;
  const analytics = tryBuildMockAnalyticsResponse(question, store, clockIso);
  if (analytics) return analytics;
  return null;
}
