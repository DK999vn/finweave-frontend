// FR-DASH-01: ghi sổ ở một tab thì các tab khác cùng workspace tải lại số liệu ngay (yêu cầu ≤ 30 giây).
// Chỉ báo "sổ đã đổi" kèm phiên bản, không gửi số liệu tài chính qua kênh. Ở chế độ backend vẫn còn vòng kiểm
// getSyncState 5 giây và tải lại khi tab được mở lại, nên trình duyệt không có BroadcastChannel vẫn đạt yêu cầu.
export const LEDGER_CHANNEL = 'finweave-ledger-v1';
type LedgerMessage = { type: 'ledger-changed'; workspace: string; version: number; sender: string };

/** Định danh tab hiện tại, để tab không tự nhận tin của chính mình. */
export const tabId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : String(Math.random());

export function announceLedgerChange(workspace: string, version: number, sender = tabId): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(LEDGER_CHANNEL);
  try { channel.postMessage({ type: 'ledger-changed', workspace, version, sender } satisfies LedgerMessage); } finally { channel.close(); }
}

export function onLedgerChange(workspace: string, listener: (version: number) => void, self = tabId): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const channel = new BroadcastChannel(LEDGER_CHANNEL);
  channel.onmessage = event => {
    const message = event.data as Partial<LedgerMessage> | null;
    if (message?.type === 'ledger-changed' && message.workspace === workspace && message.sender !== self && typeof message.version === 'number') listener(message.version);
  };
  return () => channel.close();
}
