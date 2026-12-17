// Agent v2: khai báo công cụ cho model (JSON Schema kiểu OpenAI). Giữ cố định từng byte giữa các lượt để được cache.
// Mỗi công cụ làm trọn một việc; số tiền luôn do code tính và trả kèm chuỗi hiển thị "1.234.567 ₫".
import type { LlmToolSpec } from './llm.ts';
import { GROUP_BY, PERIOD_PRESETS } from './ledger.ts';

const period = {
  type: 'string',
  description:
    'Kỳ thời gian: một trong ' + PERIOD_PRESETS.join(', ') + '; hoặc "YYYY-MM" (một tháng); hoặc "YYYY-MM-DD/YYYY-MM-DD" (từ ngày/đến ngày). Kỳ hiện tại chỉ tính tới hôm nay.',
};

const filters = {
  kinds: { type: 'array', items: { type: 'string', enum: ['expense', 'income', 'transfer', 'refund'] }, description: 'Lọc loại giao dịch' },
  categories: { type: 'array', items: { type: 'string' }, description: 'Lọc theo tên danh mục đúng như trong sổ (VD "Ăn uống", "Cà phê")' },
  accounts: { type: 'array', items: { type: 'string' }, description: 'Lọc theo tên tài khoản (VD "MoMo", "Tiền mặt")' },
  keyword: { type: 'string', description: 'Từ khóa trong mô tả giao dịch (VD "grab", "phở", "netflix")' },
};

const txItem = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['expense', 'income', 'transfer'], description: 'transfer = chuyển giữa hai tài khoản CỦA CHÍNH người dùng (kể cả rút tiền mặt ATM)' },
    amount_vnd: { type: 'integer', description: 'Số tiền VND, số nguyên. "25k" = 25000, "3tr5" = 3500000, "12 củ" = 12000000. Bỏ trống nếu người dùng chưa nói' },
    date: { type: 'string', description: 'YYYY-MM-DD. Bỏ trống = hôm nay. "hôm qua", "sáng nay" tự quy đổi. Ngày mơ hồ ("hôm trước", "bữa nọ") thì không gọi công cụ này mà hỏi lại bằng ask_user' },
    category: { type: 'string', description: 'Một danh mục trong danh sách của sổ' },
    account: { type: 'string', description: 'Tên tài khoản chi/nhận; bỏ trống = tài khoản chính' },
    to_account: { type: 'string', description: 'Chỉ cho transfer: tài khoản nhận' },
    description: { type: 'string', description: 'Mô tả ngắn bằng lời người dùng (VD "cà phê sáng", "lương tháng 12")' },
  },
  required: ['kind', 'description'],
  additionalProperties: false,
};

export const AGENT_TOOLS: LlmToolSpec[] = [
  {
    type: 'function',
    function: {
      name: 'ledger_metrics',
      description:
        'Tổng chi, tổng thu, chênh lệch và số giao dịch trong một kỳ, có lọc và nhóm. Dùng cho mọi câu "tiêu bao nhiêu", "chi cho X bao nhiêu", "so với tháng trước", "khoản nào tốn nhất", "vẽ biểu đồ", "phân tích chi tiêu".',
      parameters: {
        type: 'object',
        properties: {
          period,
          ...filters,
          group_by: { type: 'string', enum: [...GROUP_BY], description: 'Nhóm kết quả. Mặc định none' },
          metric: { type: 'string', enum: ['expense', 'income'], description: 'Đại lượng để nhóm. Mặc định expense' },
          compare_previous: { type: 'boolean', description: 'Kèm kỳ liền trước cùng độ dài và mức tăng giảm' },
          chart: { type: 'boolean', description: 'Hiện biểu đồ cho người dùng (khi họ xin biểu đồ hoặc phân tích)' },
        },
        required: ['period'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ledger_transactions',
      description: 'Liệt kê giao dịch đã ghi (có id) theo kỳ và bộ lọc. Dùng để tìm giao dịch cần sửa/hoàn tác, khoản lớn nhất, giao dịch vừa ghi.',
      parameters: {
        type: 'object',
        properties: {
          period,
          ...filters,
          sort: { type: 'string', enum: ['newest', 'largest'], description: 'Mặc định newest' },
          limit: { type: 'integer', minimum: 1, maximum: 20 },
        },
        required: ['period'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'financial_overview',
      description:
        'Tình hình hiện tại: Tiền hiện có theo từng tài khoản, Tiêu được hôm nay và tới kỳ lương, hóa đơn/khoản định kỳ sắp tới, ngân sách tháng, mục tiêu, dự báo cuối tháng.',
      parameters: {
        type: 'object',
        properties: {
          sections: {
            type: 'array',
            items: { type: 'string', enum: ['balances', 'safe_to_spend', 'upcoming_bills', 'budgets', 'goals', 'month_end_forecast', 'income_profile'] },
          },
        },
        required: ['sections'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'finance_calculator',
      description: 'Máy tính tài chính chính xác: lãi đơn, lãi kép, trả góp đều, lãi thực của trả góp 0% có phí, thuế TNCN Việt Nam, tiền cần để dành mỗi tháng, quỹ dự phòng, phần trăm của một số tiền (percent_of).',
      parameters: {
        type: 'object',
        properties: {
          formula: {
            type: 'string',
            enum: ['simple_interest', 'compound_interest', 'loan_payment', 'installment_real_rate', 'personal_income_tax', 'monthly_savings_target', 'emergency_fund', 'percent_of'],
          },
          principal_vnd: { type: 'integer' },
          annual_rate_pct: { type: 'number' },
          months: { type: 'integer' },
          monthly_contribution_vnd: { type: 'integer' },
          conversion_fee_pct: { type: 'number' },
          gross_income_vnd: { type: 'integer', description: 'Thu nhập tháng trước thuế' },
          dependents: { type: 'integer' },
          target_vnd: { type: 'integer' },
          monthly_essential_vnd: { type: 'integer' },
          base_vnd: { type: 'integer', description: 'percent_of: số tiền gốc lấy từ công cụ (ví dụ luong_gan_nhat)' },
          pct: { type: 'number', description: 'percent_of: số phần trăm, ví dụ 10' },
        },
        required: ['formula'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'evaluate_purchase',
      description: 'Đánh giá có nên mua một món với giá cho trước, dựa trên Tiêu được, Tiền hiện có, mục tiêu và phương án trả góp. Không đặt hàng.',
      parameters: {
        type: 'object',
        properties: {
          item: { type: 'string' },
          price_vnd: { type: 'integer' },
          installment_months: { type: 'integer' },
          conversion_fee_pct: { type: 'number' },
        },
        required: ['item', 'price_vnd'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_products',
      description: 'Tìm sản phẩm đang bán ở Việt Nam để tham khảo giá (không có dữ liệu hoa hồng, không đặt hàng). Dùng khi người dùng muốn tìm hoặc so sánh sản phẩm cụ thể.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string' }, max_price_vnd: { type: 'integer' } },
        required: ['query'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_knowledge',
      description:
        'Tra kho kiến thức tài chính đã kiểm duyệt của FinWeave (lãi suất, thuế, quy tắc 50/30/20, quỹ dự phòng, vay) hoặc chính sách dữ liệu của FinWeave (bên xử lý dữ liệu, che thông tin cá nhân, quyền rút đồng ý).',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string' }, scope: { type: 'string', enum: ['finance_knowledge', 'privacy_policy'] } },
        required: ['query', 'scope'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'market_prices',
      description: 'Giá vàng (PNJ) và giá cổ phiếu niêm yết hiện tại. Chỉ để tham khảo, không khuyến nghị mua bán.',
      parameters: {
        type: 'object',
        properties: { gold: { type: 'boolean' }, stock_symbols: { type: 'array', items: { type: 'string' }, maxItems: 10 } },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_transactions',
      description:
        'Chuẩn bị thẻ đề xuất ghi một hoặc nhiều khoản chi/thu/chuyển nội bộ. KHÔNG ghi sổ: người dùng phải bấm Xác nhận trên thẻ. Câu có nhiều khoản ("sách 120k với áo 250k") thì mỗi khoản một item.',
      parameters: {
        type: 'object',
        properties: { items: { type: 'array', items: txItem, minItems: 1, maxItems: 10 } },
        required: ['items'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_transaction_change',
      description: 'Chuẩn bị thẻ sửa (action update: số tiền, danh mục, mô tả) hoặc hoàn tác/xóa (action delete) một giao dịch ĐÃ có trong sổ, theo id trong khối trạng thái hoặc từ ledger_transactions. KHÔNG ghi sổ.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['update', 'delete'] },
          event_id: { type: 'string' },
          amount_vnd: { type: 'integer' },
          category: { type: 'string' },
          description: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['action', 'event_id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_plan_change',
      description: 'Chuẩn bị thẻ đặt/xóa ngân sách tháng cho một danh mục, hoặc tạo/sửa mục tiêu tiết kiệm (kèm lộ trình). KHÔNG ghi sổ.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['create_budget', 'delete_budget', 'create_goal', 'update_goal'] },
          category: { type: 'string' },
          amount_vnd: { type: 'integer' },
          month: { type: 'string', description: 'YYYY-MM; mặc định tháng này' },
          goal_name: { type: 'string' },
          target_vnd: { type: 'integer' },
          months: { type: 'integer', description: 'Số tháng để đạt mục tiêu' },
        },
        required: ['action'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ask_user',
      description: 'Hỏi lại người dùng đúng một câu khi thiếu thông tin bắt buộc để ghi (số tiền, ngày, tài khoản). Nhắc lại các chi tiết đã biết trong câu hỏi. Kết thúc lượt.',
      parameters: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          missing: { type: 'array', items: { type: 'string', enum: ['amountVnd', 'date', 'accountId', 'category', 'toAccountId'] } },
        },
        required: ['question', 'missing'],
        additionalProperties: false,
      },
    },
  },
];

export const AGENT_TOOL_NAMES = new Set(AGENT_TOOLS.map((t) => t.function.name));
