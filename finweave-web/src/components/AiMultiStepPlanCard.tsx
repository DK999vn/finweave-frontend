import { useState } from 'react';
import { ArrowUpRight, CheckCircle2, Layers, XCircle } from 'lucide-react';
import { Badge, Button } from './ui';
import { PrivateText } from '../app/context';
import type { MultiStepPlanDraft } from '../domain/ai-multi-step-plan';

export function AiMultiStepPlanCard({
  draft,
  masked,
  busy,
  onRevise,
  onCommit,
  onCancel,
  onOpenSheet,
}: {
  draft?: MultiStepPlanDraft;
  masked: boolean;
  busy: boolean;
  onRevise: (instruction: string) => void;
  onCommit: (draft: MultiStepPlanDraft) => void;
  onCancel: (draft: MultiStepPlanDraft) => void;
  onOpenSheet: () => void;
}) {
  const [editText, setEditText] = useState('');
  if (!draft) return null;

  const isDone = draft.status === 'saved' || draft.status === 'cancelled';

  return (
    <div className="card stack" style={{ padding: '10px 12px', gap: 8 }} data-testid="ai-multi-step-plan-card">
      <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="row" style={{ gap: 6 }}>
          <Layers size={16} />
          <strong>Dựng kế hoạch nhiều bước · {draft.constraints.goalName}</strong>
        </span>
        <Badge tone={draft.status === 'saved' ? 'positive' : draft.status === 'cancelled' ? 'unknown' : 'warning'}>
          {draft.status === 'collecting_constraints'
            ? `Hỏi ràng buộc (${draft.questionTurn}/${draft.maxQuestionTurns})`
            : draft.status === 'saved'
              ? 'Đã lưu vào kế hoạch'
              : draft.status === 'cancelled'
                ? 'Đã hủy bản nháp'
                : 'Bản nháp liên kết (chưa lưu)'}
        </Badge>
      </div>

      {draft.status === 'collecting_constraints' && draft.missingQuestions.length > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="meta muted small">Còn tối đa {draft.maxQuestionTurns - draft.questionTurn} lượt hỏi trước khi tạm dừng:</span>
          {draft.missingQuestions.map((q) => (
            <span key={q} className="small">• {q}</span>
          ))}
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <Button disabled={masked || busy} onClick={() => onRevise('Quỹ dự phòng 6 tháng, ưu tiên an toàn, hạn 24 tháng')}>
              Quỹ dự phòng 6 tháng · An toàn
            </Button>
            <Button disabled={masked || busy} onClick={() => onRevise('Mục tiêu 200 triệu trong 36 tháng, ưu tiên cân bằng')}>
              200 triệu · 36 tháng · Cân bằng
            </Button>
          </div>
        </div>
      )}

      {draft.status !== 'collecting_constraints' && (
        <div className="grid two" style={{ gap: 8 }}>
          <div className="card" style={{ padding: '6px 8px' }}>
            <span className="meta muted small">Góp hàng tháng</span>
            <div><strong><PrivateText replacement="•••••• ₫">{draft.monthlyContributionVnd.toLocaleString('vi-VN')} ₫</PrivateText></strong></div>
          </div>
          <div className="card" style={{ padding: '6px 8px' }}>
            <span className="meta muted small">Quỹ dự phòng giữ lại ({draft.constraints.emergencyMonths} tháng)</span>
            <div><strong><PrivateText replacement="•••••• ₫">{draft.emergencyTargetVnd.toLocaleString('vi-VN')} ₫</PrivateText></strong></div>
          </div>
        </div>
      )}

      {!isDone && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <input
            aria-label="Chỉnh bản nháp kế hoạch bằng hội thoại"
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            placeholder="Sửa bản nháp (VD: kéo dài 36 tháng, quỹ dự phòng 6 tháng)"
            style={{ flex: 1, minWidth: 220 }}
            disabled={masked || busy}
          />
          <Button
            disabled={masked || busy || !editText.trim()}
            onClick={() => {
              onRevise(editText.trim());
              setEditText('');
            }}
          >
            Sửa bản nháp
          </Button>
        </div>
      )}

      {draft.status === 'draft_ready' && (
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Button variant="primary" disabled={masked || busy} onClick={() => onCommit(draft)}>
            <CheckCircle2 size={14} /> Lưu kế hoạch (1 lần)
          </Button>
          <Button disabled={masked || busy} onClick={() => onCancel(draft)}>
            <XCircle size={14} /> Hủy (không đổi kế hoạch cũ)
          </Button>
        </div>
      )}

      {draft.status === 'saved' && (
        <div className="row">
          <Button variant="primary" disabled={masked} onClick={onOpenSheet}>
            Mở bảng tính kế hoạch (`/plan/sheet`) <ArrowUpRight size={14} />
          </Button>
        </div>
      )}
    </div>
  );
}
