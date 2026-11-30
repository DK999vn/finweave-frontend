import type { Store } from '../domain/model';
import type { AiAgentResponse } from './ai-agent';
import { tryBuildMockShoppingAdvisorResponse, type ShoppingAdvisorPayload } from '../domain/shopping-advisor';

export interface ShoppingBridgeFields {
  shoppingAdvisor?: ShoppingAdvisorPayload;
}

export function runShoppingAdvisorMock(
  question: string,
  store: Store,
  clockIso: string,
): AiAgentResponse | null {
  return tryBuildMockShoppingAdvisorResponse(question, store, clockIso);
}
