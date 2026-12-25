import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { fail } from './errors.ts';
import { unitOfWork, type Tx } from './uow.ts';
import { cancelAssistantTurn } from './ai-turn-cancel.ts';

export const GREETING_CATALOG_VERSION = '2026.11-m03';

export const TET_LUNAR_WINDOWS_2026_2036: Record<number, { start: string; end: string }> = {
  2026: { start: '2026-02-10', end: '2026-02-23' },
  2027: { start: '2027-01-30', end: '2027-02-12' },
  2028: { start: '2028-01-19', end: '2028-02-01' },
  2029: { start: '2029-02-06', end: '2029-02-19' },
  2030: { start: '2030-01-26', end: '2030-02-09' },
  2031: { start: '2031-01-16', end: '2031-01-29' },
  2032: { start: '2032-02-04', end: '2032-02-17' },
  2033: { start: '2033-01-24', end: '2033-02-06' },
  2034: { start: '2034-02-12', end: '2034-02-25' },
  2035: { start: '2035-02-01', end: '2035-02-14' },
  2036: { start: '2036-01-21', end: '2036-02-03' },
};

type DayPart = 'sang' | 'trua' | 'chieu' | 'toi' | 'khuya';
type WishContext = 'tet' | 'payday' | 'start_of_month' | 'big_sale' | 'weekend' | 'weekday';

const makePool = (prefix: string, items: string[]) => items.map((text, i) => ({ id: `${prefix}-${i + 1}`, text }));

export const SALUTATION_POOLS: Record<DayPart, { id: string; text: string }[]> = {
  sang: makePool('s', [
    'Chào buổi sáng {name}, chúc ngày mới nhẹ nhàng!',
    'Sáng tốt lành {name}, hôm nay mình đồng hành cùng bạn.',
    'Chào {name}, khởi đầu ngày mới thật rõ ràng nhé.',
    'Buổi sáng an yên nhé {name}!',
    'Xin chào {name}, chúc buổi sáng hiệu quả và thảnh thơi.',
    'Sáng nay bạn muốn xem nhanh điểm nào, {name}?',
    'Chào {name}, chúc một ngày cân bằng tài chính.',
    'Nắng mới rồi {name}, sẵn sàng cho kế hoạch hôm nay chưa?',
    'Chào buổi sáng {name}, mọi con số đều đang sẵn sàng.',
    'Chúc {name} buổi sáng tràn đầy năng lượng!',
    'Sáng vui vẻ nhé {name}, cứ nhắn nếu cần đối chiếu sổ.',
    'Chào {name}, bắt đầu ngày mới bình tĩnh và chủ động nào.',
  ]),
  trua: makePool('tr', [
    'Chào buổi trưa {name}, nghỉ tay ăn ngon nhé!',
    'Giữa trưa thư giãn chút nha {name}.',
    'Chào {name}, buổi trưa nhẹ nhàng cùng bạn.',
    'Trưa mát mẻ nhé {name}, cần ghi nhanh cứ nhắn mình.',
    'Chào trưa {name}, chúc bữa trưa thật ngon miệng!',
    'Nghỉ ngơi nạp năng lượng thôi {name} ơi.',
    'Chào {name}, trưa nay mọi khoản chi vẫn trong tầm mắt bạn.',
    'Buổi trưa an lành nha {name}!',
    'Chào {name}, giữ nhịp chi tiêu ổn định giữa ngày nhé.',
    'Trưa nay cần kiểm tra sổ không {name}?',
    'Chào buổi trưa {name}, chậm lại một nhịp rồi tiếp tục nhé.',
    'Xin chào {name}, chúc buổi trưa dịu nhẹ.',
  ]),
  chieu: makePool('c', [
    'Chào buổi chiều {name}, tiếp tục thật suôn sẻ nhé!',
    'Chiều tốt lành {name}, mình luôn sẵn sàng hỗ trợ.',
    'Chào {name}, chiều nay công việc thế nào rồi?',
    'Buổi chiều tỉnh táo nhé {name}!',
    'Xin chào {name}, chúc buổi chiều hoàn thành gọn gàng mọi việc.',
    'Chào {name}, gần hết ngày làm việc rồi cố lên nhé.',
    'Chiều nhẹ nhàng cùng {name}.',
    'Chào buổi chiều {name}, cần rà lại khoản chi nào cứ hỏi nhé.',
    'Chúc {name} buổi chiều thư thái và rõ ràng.',
    'Chào {name}, giữ vững kế hoạch tuần này nhé.',
    'Buổi chiều nhiều niềm vui nhé {name}!',
    'Chào {name}, mọi dữ liệu đã sẵn sàng khi bạn cần.',
  ]),
  toi: makePool('t', [
    'Chào buổi tối {name}, nghỉ ngơi thoải mái nhé.',
    'Tối bình yên nhé {name}, cùng nhìn lại một ngày gọn ghẽ.',
    'Chào {name}, chúc buổi tối ấm áp bên gia đình.',
    'Buổi tối thư giãn nhé {name}!',
    'Xin chào {name}, tối nay có khoản nào cần ghi nhanh không?',
    'Tối an lành nha {name}, mọi thứ đều trong tầm kiểm soát.',
    'Chào buổi tối {name}, thư thả gác lại lo âu nhé.',
    'Chúc {name} buổi tối dễ chịu và nhẹ lòng.',
    'Chào {name}, tổng kết nhẹ nhàng trước giờ nghỉ nhé.',
    'Buổi tối êm đềm nha {name}!',
    'Chào {name}, cảm ơn bạn đã giữ thói quen theo dõi đều.',
    'Tối vui vẻ nhé {name}, mình ở đây bất cứ lúc nào.',
  ]),
  khuya: makePool('k', [
    'Khuya rồi {name}, giữ gìn sức khỏe nhé.',
    'Chào {name}, đêm muộn thật yên tĩnh để tổng kết nhanh.',
    'Khuya an giấc nhé {name}, mọi việc mai tính tiếp vẫn ổn.',
    'Chào {name}, đừng thức khuya quá nhé.',
    'Đêm bình yên nha {name}.',
    'Chào {name}, cần ghi nốt một dòng rồi nghỉ ngơi nhé.',
    'Khuya rồi {name}, thư giãn chuẩn bị ngủ ngon nào.',
    'Chào {name}, chúc bạn ngủ thật sâu giấc.',
    'Đêm tĩnh lặng nhé {name}, mình vẫn ghi chép gọn giúp bạn.',
    'Chào {name}, giữ nhịp nghỉ ngơi điều độ nhé.',
    'Khuya an lành {name}, ngày mai lại rực rỡ tiếp.',
    'Chào {name}, mọi số liệu đều đã được cất giữ cẩn thận.',
  ]),
};

export const WISH_POOLS: Record<WishContext, { id: string; text: string }[]> = {
  tet: makePool('w-tet', Array.from({ length: 12 }, (_, i) => `Chúc năm mới an khang, vững vàng ngân sách Tết (${i + 1}).`)),
  payday: makePool('w-pay', Array.from({ length: 12 }, (_, i) => `Ngày nhận lương rồi, nhớ chia phần tiết kiệm trước rồi hãy chi tiêu (${i + 1}).`)),
  start_of_month: makePool('w-som', Array.from({ length: 12 }, (_, i) => `Đầu tháng mới nhiều hanh thông, hãy đặt khung chi rõ ràng cho cả tháng (${i + 1}).`)),
  big_sale: makePool('w-sale', Array.from({ length: 12 }, (_, i) => `Đang dịp giảm giá lớn, nhớ đặt ngân sách trước để không chi quá tay (${i + 1}).`)),
  weekend: makePool('w-wknd', Array.from({ length: 12 }, (_, i) => `Cuối tuần thư thái, tận hưởng trọn vẹn trong hạn mức đã định (${i + 1}).`)),
  weekday: makePool('w-wkdy', Array.from({ length: 12 }, (_, i) => `Chúc bạn một ngày minh bạch dòng tiền và an tâm từng quyết định (${i + 1}).`)),
};

export interface AssistantSettings {
  greetingEnabled: boolean;
  mutedAlertTypes: string[];
  priorityAlertTypes: string[];
  voiceEnabled: boolean;
  readAloudMode: 'always' | 'when_spoken' | 'never';
  voiceName: 'HoaiMy' | 'NamMinh';
  speechRate: 0.7 | 0.8 | 1 | 1.2;
  defaultMicMode: 'hold' | 'hands_free';
  bargeInEnabled: boolean;
  saveHistory: boolean;
  retentionDays: 30 | 90 | 365;
  fontSize: 'normal' | 'large';
  version: number;
}

const DEFAULT_SETTINGS: AssistantSettings = {
  greetingEnabled: true,
  mutedAlertTypes: [],
  priorityAlertTypes: ['upcoming_bill', 'low_runway', 'price_creep'],
  voiceEnabled: true,
  readAloudMode: 'when_spoken',
  voiceName: 'HoaiMy',
  speechRate: 1,
  defaultMicMode: 'hold',
  bargeInEnabled: false,
  saveHistory: true,
  retentionDays: 90,
  fontSize: 'normal',
  version: 1,
};

const turnStates = new Map<string, { status: 'streaming' | 'done' | 'cancelled' | 'failed'; partialText: string; updatedAt: number }>();
const recentSalutationsByUser = new Map<string, string[]>();
const recentWishesByUser = new Map<string, string[]>();
const settingsByUser = new Map<string, AssistantSettings>();

export function detectDayPartVn(clockIso: string): DayPart {
  const d = new Date(clockIso);
  const h = Number.isNaN(d.getTime()) ? 9 : (d.getUTCHours() + 7) % 24;
  if (h >= 5 && h <= 10) return 'sang';
  if (h >= 11 && h <= 12) return 'trua';
  if (h >= 13 && h <= 17) return 'chieu';
  if (h >= 18 && h <= 21) return 'toi';
  return 'khuya';
}

export function detectWishContext(clockIso: string, paydayOfMonth?: number | null): WishContext {
  const d = new Date(clockIso);
  const vnMs = (Number.isNaN(d.getTime()) ? Date.now() : d.getTime()) + 7 * 3600 * 1000;
  const vnDate = new Date(vnMs);
  const iso = vnDate.toISOString().slice(0, 10);
  const year = Number(iso.slice(0, 4));
  const month = vnDate.getUTCMonth() + 1;
  const dom = vnDate.getUTCDate();
  const dow = vnDate.getUTCDay();

  const tet = TET_LUNAR_WINDOWS_2026_2036[year];
  if (tet && iso >= tet.start && iso <= tet.end) return 'tet';
  if (paydayOfMonth && dom === paydayOfMonth) return 'payday';
  if (dom >= 1 && dom <= 3) return 'start_of_month';
  const bigSales = [
    `${year}-09-09`, `${year}-10-10`, `${year}-11-11`, `${year}-11-28`, `${year}-12-12`,
  ];
  const dayMs = Date.parse(`${iso}T00:00:00Z`);
  if (bigSales.some((s) => { const dDiff = Math.round((Date.parse(`${s}T00:00:00Z`) - dayMs) / 86_400_000); return dDiff >= 0 && dDiff <= 3; })) return 'big_sale';
  if (dow === 0 || dow === 6) return 'weekend';
  return 'weekday';
}

function pickNonRepeating(pool: { id: string; text: string }[], recentIds: string[]): { chosen: { id: string; text: string }; nextRecent: string[] } {
  const recSet = new Set(recentIds);
  const chosen = pool.find((x) => !recSet.has(x.id)) ?? pool[0];
  const nextRecent = [chosen.id, ...recentIds.filter((id) => id !== chosen.id)].slice(0, 10);
  return { chosen, nextRecent };
}

export function selectHomeGreeting(params: { actorId: string; displayName?: string; clockIso: string; paydayOfMonth?: number | null }) {
  const name = params.displayName?.trim() || 'bạn';
  const dayPart = detectDayPartVn(params.clockIso);
  const ctx = detectWishContext(params.clockIso, params.paydayOfMonth);
  const prevS = recentSalutationsByUser.get(params.actorId) ?? [];
  const prevW = recentWishesByUser.get(params.actorId) ?? [];
  const sPick = pickNonRepeating(SALUTATION_POOLS[dayPart], prevS);
  const wPick = pickNonRepeating(WISH_POOLS[ctx], prevW);
  recentSalutationsByUser.set(params.actorId, sPick.nextRecent);
  recentWishesByUser.set(params.actorId, wPick.nextRecent);
  return {
    catalogVersion: GREETING_CATALOG_VERSION,
    dayPart,
    wishContext: ctx,
    greetingText: sPick.chosen.text.replace(/\{name\}/g, name),
    wishText: wPick.chosen.text,
  };
}

export function isTurnCancelled(turnId: string): boolean {
  return turnStates.get(turnId)?.status === 'cancelled';
}

export function registerAiChatStreamRoutes(
  app: FastifyInstance,
  deps: {
    config: { profile: string; origin: string };
    pool: Pool;
    identity: { actor: (tx: Tx, env: any, http: FastifyRequest) => Promise<any> };
    authorizeWorkspace: (tx: Tx, actor: any, req: any) => Promise<any>;
    ownedWorkspaceIds: (tx: Tx, identityId: string) => Promise<string[]>;
  },
): void {
  const env = (mutate: boolean) => ({ mutate, actorRequired: true });
  const getActor = async (http: FastifyRequest, mutate = false) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(mutate), http);
      return { id: String(actor.identity.id), name: String(actor.identity.name ?? ''), now: actor.now };
    });
  };

  // Tích hợp M03+M05: /v2/ai/home thuộc radar chủ động (ai-proactive.ts); lời chào có đường riêng để không trùng route.
  app.get('/v2/ai/home/greeting', async (http) => {
    const actor = await getActor(http, false);
    const settings = settingsByUser.get(actor.id) ?? DEFAULT_SETTINGS;
    return {
      greeting: settings.greetingEnabled ? selectHomeGreeting({ actorId: actor.id, displayName: actor.name, clockIso: new Date(actor.now).toISOString() }) : null,
      settingsVersion: settings.version,
    };
  });

  app.get('/v2/ai/settings', async (http) => {
    const actor = await getActor(http, false);
    return settingsByUser.get(actor.id) ?? DEFAULT_SETTINGS;
  });

  app.put('/v2/ai/settings', async (http, res) => {
    const actor = await getActor(http, true);
    const body = (http.body ?? {}) as Partial<AssistantSettings>;
    const cur = settingsByUser.get(actor.id) ?? DEFAULT_SETTINGS;
    if (typeof body.version === 'number' && body.version !== cur.version) {
      return res.code(409).send({ saved: false, code: 'SETTINGS_VERSION_CONFLICT', message: 'Cài đặt vừa được đổi ở thiết bị khác.', current: cur });
    }
    const prio = Array.isArray(body.priorityAlertTypes) ? body.priorityAlertTypes.slice(0, 3) : cur.priorityAlertTypes;
    const muted = (Array.isArray(body.mutedAlertTypes) ? body.mutedAlertTypes : cur.mutedAlertTypes).filter((x) => x !== 'security_alert');
    const next: AssistantSettings = {
      ...cur,
      ...body,
      mutedAlertTypes: muted,
      priorityAlertTypes: prio,
      version: cur.version + 1,
    };
    settingsByUser.set(actor.id, next);
    return next;
  });

  app.post('/v2/ai/settings/reset', async (http) => {
    const actor = await getActor(http, true);
    const cur = settingsByUser.get(actor.id) ?? DEFAULT_SETTINGS;
    const reset: AssistantSettings = { ...DEFAULT_SETTINGS, version: cur.version + 1 };
    settingsByUser.set(actor.id, reset);
    return reset;
  });

  app.post('/v2/ai/turns/stream', async (http, res) => {
    const body = (http.body ?? {}) as { turnId?: string; prompt?: string };
    const turnId = (body.turnId || `turn-${Date.now()}`).slice(0, 80);
    turnStates.set(turnId, { status: 'streaming', partialText: '', updatedAt: Date.now() });

    res.raw.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const cleanPrompt = String(body.prompt ?? '').trim().slice(0, 200);
    const chunks = [`Đang xem sổ của bạn… `, `Đã nhận yêu cầu: "${cleanPrompt || 'Hỗ trợ tài chính'}". `, `Mọi số liệu và đề xuất sẽ chờ bạn xác nhận trước khi ghi sổ.`];
    let idx = 0;
    for (const c of chunks) {
      if (isTurnCancelled(turnId)) {
        res.raw.write(`id: ${++idx}\nevent: cancelled\ndata: ${JSON.stringify({ turnId, status: 'cancelled' })}\n\n`);
        res.raw.end();
        return res;
      }
      const cur = turnStates.get(turnId);
      if (cur) cur.partialText += c;
      res.raw.write(`id: ${++idx}\nevent: delta\ndata: ${JSON.stringify({ turnId, text: c })}\n\n`);
    }
    if (!isTurnCancelled(turnId)) {
      const cur = turnStates.get(turnId);
      if (cur) cur.status = 'done';
      res.raw.write(`id: ${++idx}\nevent: done\ndata: ${JSON.stringify({ turnId, status: 'done' })}\n\n`);
    }
    res.raw.end();
    return res;
  });

  app.post('/v2/ai/turns/:id/cancel', async (http) => {
    const actor = await getActor(http, true);
    const turnId = String(((http.params ?? {}) as { id?: string }).id ?? '');
    cancelAssistantTurn(actor.id, turnId);
    const cur = turnStates.get(turnId);
    if (cur) turnStates.set(turnId, { ...cur, status: 'cancelled', updatedAt: Date.now() });
    return { turnId, status: 'cancelled', label: 'Đã dừng' };
  });
}
