import type { FastifyInstance } from 'fastify';

export interface DataProcessorEntry {
  id: string;
  adapterKey: string;
  name: string;
  dataSent: string;
  location: string;
  retention: string;
  policyUrl: string;
}

export const DATA_PROCESSORS_REGISTRY: readonly DataProcessorEntry[] = [
  {
    id: 'google_cloud_gemini',
    adapterKey: 'conversation-model',
    name: 'Google Cloud & Gemini API',
    dataSent: 'Câu hỏi đã che PII/tài khoản, ảnh hóa đơn và ảnh giao dịch khi bạn đồng ý (không dùng huấn luyện model công khai)',
    location: 'Hoa Kỳ / Singapore',
    retention: 'Không lưu dùng để huấn luyện; log vận hành theo chính sách API trả phí',
    policyUrl: 'https://ai.google.dev/gemini-api/terms',
  },
  {
    id: 'openrouter_gateway',
    adapterKey: 'openrouter-bridge',
    name: 'OpenRouter (cổng chuyển yêu cầu tới Gemini)',
    dataSent: 'Cùng nội dung gửi tới Gemini: câu hỏi đã che định danh cá nhân, ảnh hóa đơn và ảnh giao dịch khi bạn đồng ý',
    location: 'Hoa Kỳ',
    retention: 'Theo chính sách bảo mật của OpenRouter',
    policyUrl: 'https://openrouter.ai/privacy',
  },
  {
    id: 'browser_speech',
    adapterKey: 'voice-speech-browser',
    name: 'Nhận dạng & đọc giọng nói trên trình duyệt (Chrome/Edge)',
    dataSent: 'Giọng nói khi bạn bấm micro hoặc văn bản đã che số khi đọc câu trả lời',
    location: 'Theo Google / Microsoft',
    retention: 'FinWeave không lưu đoạn thu âm',
    policyUrl: 'https://policies.google.com/privacy',
  },
  {
    id: 'neon_postgres',
    adapterKey: 'postgres-pool',
    name: 'Neon PostgreSQL',
    dataSent: 'Sổ cái giao dịch, kế hoạch, mục tiêu, nhật ký kiểm toán đã mã hóa theo workspace',
    location: 'Singapore (aws-ap-southeast-1)',
    retention: 'Lưu đến khi người dùng xóa tài khoản hoặc hết hạn 12 tháng đối với hash kiểm toán',
    policyUrl: 'https://neon.tech/privacy-policy',
  },
  {
    id: 'cloudflare_edge',
    adapterKey: 'edge-pages-r2-turnstile',
    name: 'Cloudflare (Pages, R2, Turnstile)',
    dataSent: 'Lưu lượng web TLS, tệp export tạm 24h (R2), tín hiệu chống bot (Turnstile)',
    location: 'Biên mạng toàn cầu / Singapore',
    retention: 'Tệp export R2 xóa sau 24 giờ',
    policyUrl: 'https://www.cloudflare.com/privacypolicy/',
  },
  {
    id: 'gmail_otp',
    adapterKey: 'mail-otp-sink',
    name: 'Gmail (Gửi OTP & Cảnh báo)',
    dataSent: 'Địa chỉ email, mã xác thực 1 lần và thông báo bảo mật tài khoản',
    location: 'Hoa Kỳ / Toàn cầu',
    retention: 'Theo hộp thư nhận của người dùng',
    policyUrl: 'https://policies.google.com/privacy',
  },
  {
    id: 'hibp_pwned',
    adapterKey: 'hibp-k-anonymity',
    name: 'Have I Been Pwned (k-anonymity)',
    dataSent: 'Chỉ 5 ký tự đầu của mã băm SHA-1 mật khẩu (không gửi mật khẩu thật)',
    location: 'Úc / CDN Cloudflare',
    retention: 'Không lưu truy vấn cá nhân',
    policyUrl: 'https://haveibeenpwned.com/Privacy',
  },
  {
    id: 'google_search',
    adapterKey: 'web-grounding-search',
    name: 'Google Search Grounding',
    dataSent: 'Từ khóa tra cứu thông tin công khai (giá tham khảo, lãi suất, thuế) đã loại bỏ mọi dữ liệu sổ',
    location: 'Toàn cầu',
    retention: 'Theo truy vấn tìm kiếm công khai, không gắn dữ liệu cá nhân',
    policyUrl: 'https://policies.google.com/privacy',
  },
  {
    id: 'tiki_product_search',
    adapterKey: 'shopping-retail-search',
    name: 'Tiki (tìm sản phẩm khi tư vấn mua sắm)',
    dataSent: 'Chỉ từ khóa tên hàng đã làm sạch (VD "tai nghe chống ồn") và khoảng giá; không gửi sổ cái, tên, email hay số điện thoại',
    location: 'Việt Nam',
    retention: 'Theo chính sách bảo mật của Tiki, không gắn với tài khoản FinWeave',
    policyUrl: 'https://tiki.vn/bao-mat-thong-tin-ca-nhan',
  },
  {
    id: 'groq_chat_fallback',
    adapterKey: 'ai-fallback-groq',
    name: 'Groq (trả lời dự phòng khi Gemini lỗi)',
    dataSent: 'Câu hỏi đã che định danh cá nhân và tóm tắt số liệu sổ cái liên quan (tổng thu, chi trong kỳ); chỉ gửi khi Gemini không trả lời được',
    location: 'Hoa Kỳ',
    retention: 'Theo chính sách bảo mật của Groq',
    policyUrl: 'https://groq.com/privacy-policy/',
  },
  {
    id: 'tavily_web_search',
    adapterKey: 'ai-fallback-tavily',
    name: 'Tavily (tìm web dự phòng khi Google Search lỗi)',
    dataSent: 'Câu hỏi tra cứu thông tin công khai đã che định danh cá nhân; không gửi số liệu sổ cái',
    location: 'Hoa Kỳ',
    retention: 'Theo chính sách bảo mật của Tavily',
    policyUrl: 'https://www.tavily.com/privacy',
  },
];

export function registerDataProcessorRoutes(app: FastifyInstance): void {
  app.get('/v2/privacy/processors', async () => ({
    version: '2026.11',
    count: DATA_PROCESSORS_REGISTRY.length,
    processors: DATA_PROCESSORS_REGISTRY,
  }));
}
