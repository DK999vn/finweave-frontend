/**
 * Dùng cho thao tác không có bước xem trước ("Ghi chép nhanh", "Để sau").
 * Sổ có thể đổi ngầm trong lúc người dùng gõ: giá tự cập nhật, đang mở trên máy khác. Khi đó máy chủ trả VERSION_CONFLICT
 * và chắc chắn chưa lưu gì, nên đọc lại sổ rồi gửi lại đúng một lần. Lỗi khác, gồm cả chưa rõ kết quả, thì không tự gửi lại.
 */
export async function sendWithLatest<T>(version: number, reload: () => Promise<{ version: number }>, send: (version: number) => Promise<T>): Promise<T> {
  try {
    return await send(version);
  } catch (e) {
    if ((e as { code?: string }).code !== 'VERSION_CONFLICT') throw e;
    return send((await reload()).version);
  }
}
