// Nút Dừng của Trợ lý (lỗi B31, UAT 25/12/2026): trước đây máy chủ vẫn hỏi model đến hết và lưu câu trả lời đã bị dừng.
// Trình duyệt gửi turnId kèm câu hỏi rồi gọi /v2/ai/turns/:id/cancel. Khóa gồm người dùng nên không ai dừng được lượt của người khác.
const turns = new Map<string, { controller: AbortController; atMs: number }>();
const KEEP_MS = 5 * 60_000;
const keyOf = (actorId: string, turnId: string) => `${actorId}:${turnId}`;

function entry(key: string) {
  const now = Date.now();
  for (const [k, t] of turns) if (now - t.atMs > KEEP_MS) turns.delete(k);
  const found = turns.get(key) ?? { controller: new AbortController(), atMs: now };
  turns.set(key, found);
  return found.controller;
}

/** Yêu cầu Dừng có thể tới trước khi câu hỏi được nhận, nên hai bên cùng dùng một mục. */
export function beginAssistantTurn(actorId: string, turnId: unknown): { signal?: AbortSignal; end: () => void } {
  if (typeof turnId !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(turnId)) return { end: () => {} };
  const key = keyOf(actorId, turnId);
  return { signal: entry(key).signal, end: () => { turns.delete(key); } };
}

export function cancelAssistantTurn(actorId: string, turnId: string): void {
  if (/^[A-Za-z0-9_-]{8,80}$/.test(turnId)) entry(keyOf(actorId, turnId)).abort();
}
