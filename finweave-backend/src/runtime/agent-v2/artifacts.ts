// Agent v2: những gì một lượt gom lại từ các công cụ (thẻ đề xuất, biểu đồ, nguồn...) và bộ định dạng tiền dùng chung.
import type { AnalyticsChartPayload } from '../ai-analytics.ts';
import type { AiCitation, LiveMarketQuoteSummary, NeedInputResult, ToolCallProposal } from '../ai-function-calling.ts';
import type { GoalRoadmapResult } from '../ai-planning-engine.ts';
import { fmtVnd } from '../ai-routing-helpers.ts';
import type { ShoppingDecisionPayload } from '../shopping-decision.ts';

export interface ToolArtifacts {
  proposals: ToolCallProposal[];
  needInput?: NeedInputResult;
  analyticsChart?: AnalyticsChartPayload;
  shoppingDecision?: ShoppingDecisionPayload;
  goalRoadmap?: GoalRoadmapResult;
  citations: AiCitation[];
  liveMarketQuotes: LiveMarketQuoteSummary[];
  toolsUsed: string[];
  /** Mọi số tiền (VND, giá trị tuyệt đối) công cụ đã đưa cho model. */
  amounts: Set<number>;
  /** ask_user đã hỏi lại: lượt kết thúc, không gọi model thêm. */
  endTurn: boolean;
}

export const newArtifacts = (): ToolArtifacts => ({ proposals: [], citations: [], liveMarketQuotes: [], toolsUsed: [], amounts: new Set(), endTurn: false });

/** Định dạng tiền và ghi lại để bộ đối chiếu số biết con số này có nguồn. */
export function moneyText(art: ToolArtifacts, v: bigint | number): string {
  const n = Math.round(Number(v));
  art.amounts.add(Math.abs(n));
  return fmtVnd(typeof v === 'bigint' ? v : n);
}

export const pctText = (n: number): string => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
