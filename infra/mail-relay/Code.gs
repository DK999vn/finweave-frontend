// FinWeave mail relay (Google Apps Script). Backend gọi qua HTTPS vì máy chủ không mở được cổng SMTP.
// Cài đặt: Project Settings → Script Properties → thêm RELAY_SECRET (>= 32 ký tự, giống MAIL_WEBHOOK_SECRET),
// rồi Deploy → Web app, "Execute as: Me", "Who has access: Anyone".
// Ai cũng gọi được địa chỉ web app, nên chỉ thư có chữ ký HMAC đúng, còn mới và chưa gửi mới được chuyển đi.
// Không ghi log nội dung thư: thư chứa mã xác nhận.

var MAX_AGE_MS = 5 * 60 * 1000;

function doPost(e) {
  try {
    var secret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET') || '';
    if (secret.length < 32) return reply_({ ok: false, error: 'config' });
    var body = JSON.parse(e.postData.contents);
    var expected = toHex_(Utilities.computeHmacSha256Signature(String(body.payload), secret, Utilities.Charset.UTF_8));
    if (!safeEqual_(expected, String(body.signature || ''))) return reply_({ ok: false, error: 'signature' });
    var mail = JSON.parse(body.payload);
    if (!(Math.abs(Date.now() - mail.ts) <= MAX_AGE_MS)) return reply_({ ok: false, error: 'stale' });
    if (!/^[^\s<>@,;]+@[^\s<>@,;]+\.[A-Za-z]{2,}$/.test(mail.to) || /[\r\n]/.test(mail.subject) ||
        !/^[0-9a-f]{64}$/.test(mail.id) || String(mail.text).length > 5000) {
      return reply_({ ok: false, error: 'bad_request' });
    }
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var cache = CacheService.getScriptCache();
      if (cache.get(mail.id)) return reply_({ ok: true, duplicate: true });
      if (MailApp.getRemainingDailyQuota() < 1) return reply_({ ok: false, error: 'quota' });
      MailApp.sendEmail({ to: mail.to, subject: String(mail.subject), body: String(mail.text), name: 'FinWeave Security' });
      cache.put(mail.id, '1', 600);
    } finally {
      lock.releaseLock();
    }
    return reply_({ ok: true });
  } catch (err) {
    return reply_({ ok: false, error: 'internal' });
  }
}

function toHex_(bytes) {
  return bytes.map(function (b) { return ((b & 0xff) + 0x100).toString(16).slice(1); }).join('');
}

// So sánh không dừng sớm ở ký tự sai đầu tiên.
function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function reply_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

// Chạy tay một lần trong trình soạn để Google hỏi cấp quyền gửi thư.
function authorize() {
  MailApp.getRemainingDailyQuota();
}
