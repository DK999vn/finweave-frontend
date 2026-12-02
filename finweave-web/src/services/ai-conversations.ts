import { activeWorkspace } from './real-transport';
import { readCsrfCookie } from './csrf';
import type { AiAgentResponse } from './ai-agent';

const apiBase = () => (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';

export interface AgentConversationSummary {
  id: string;
  version: number;
  title: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AgentConversationTurnRecord {
  id: string;
  prompt: string;
  text: string;
  createdAt: string;
  response?: AiAgentResponse;
}

export async function listAgentConversations(
  wsId = activeWorkspace() || '',
  signal?: AbortSignal,
): Promise<AgentConversationSummary[]> {
  const qs = wsId ? `?workspaceId=${encodeURIComponent(wsId)}` : '';
  const r = await fetch(`${apiBase()}/v2/ai/conversations${qs}`, {
    credentials: 'include',
    signal,
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return Array.isArray(j?.conversations) ? j.conversations : [];
}

export async function loadAgentConversationMessages(
  convId: string,
  wsId = activeWorkspace() || '',
  signal?: AbortSignal,
): Promise<AgentConversationTurnRecord[]> {
  const qs = wsId ? `?workspaceId=${encodeURIComponent(wsId)}` : '';
  const r = await fetch(`${apiBase()}/v2/ai/conversations/${encodeURIComponent(convId)}/messages${qs}`, {
    credentials: 'include',
    signal,
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return Array.isArray(j?.messages) ? j.messages : [];
}

export async function renameAgentConversation(
  convId: string,
  title: string,
  wsId = activeWorkspace() || '',
): Promise<void> {
  const csrf = readCsrfCookie('user');
  const r = await fetch(`${apiBase()}/v2/ai/conversations/${encodeURIComponent(convId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-FW-CSRF': csrf } : {}) },
    body: JSON.stringify({ workspaceId: wsId, title }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
}

export async function deleteAgentConversation(
  convId: string,
  wsId = activeWorkspace() || '',
): Promise<void> {
  const csrf = readCsrfCookie('user');
  const qs = wsId ? `?workspaceId=${encodeURIComponent(wsId)}` : '';
  const r = await fetch(`${apiBase()}/v2/ai/conversations/${encodeURIComponent(convId)}${qs}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-FW-CSRF': csrf } : {}) },
    body: JSON.stringify({ workspaceId: wsId }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
}
