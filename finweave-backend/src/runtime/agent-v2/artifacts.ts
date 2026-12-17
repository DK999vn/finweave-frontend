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
  /** Số tiền do công cụ trả về trong lượt này (không gồm khối trạng thái): nguồn hợp lệ cho số tiền trên thẻ ghi. */
  toolAmounts: Set<number>;
  /** Đang dựng khối trạng thái: số tiền ghi vào amounts nhưng không vào toolAmounts. */
  stateMode?: boolean;
  /** ask_user đã hỏi lại: lượt kết thúc, không gọi model thêm. */
  endTurn: boolean;
}

export const newArtifacts = (): ToolArtifacts => ({ proposals: [], citations: [], liveMarketQuotes: [], toolsUsed: [], amounts: new Set(), toolAmounts: new Set(), endTurn: false });

/** Định dạng tiền và ghi lại để bộ đối chiếu số biết con số này có nguồn. */
export function moneyText(art: ToolArtifacts, v: bigint | number): string {
  const n = Math.round(Number(v));
  art.amounts.add(Math.abs(n));
  if (!art.stateMode) art.toolAmounts.add(Math.abs(n));
  return fmtVnd(typeof v === 'bigint' ? v : n);
}

export const pctText = (n: number): string => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;

/** Tỷ lệ phần trăm, làm tròn một chữ số thập phân (chia bigint thì cắt bỏ phần lẻ: 10,99% thành 10,9%). */
export const pctOf = (part: bigint | number, whole: bigint | number): number =>
  Number(whole) === 0 ? 0 : Math.round((Number(part) * 1000) / Number(whole)) / 10;
