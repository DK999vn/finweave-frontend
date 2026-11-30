import { describe, expect, it } from 'vitest';
import { readCsrfCookie } from '../src/services/csrf';

// P0-04 (G-01): production đặt __Host-fw_csrf / __Host-fw_admin_csrf; local http đặt fw_test_*.
describe('readCsrfCookie', () => {
  it('đọc cookie __Host- ở production, giải mã URL', () => {
    expect(readCsrfCookie('user', 'theme=dark; __Host-fw_csrf=abc%2Ddef; other=1')).toBe('abc-def');
    expect(readCsrfCookie('ops', '__Host-fw_admin_csrf=adm1')).toBe('adm1');
  });

  it('vẫn đọc tên không tiền tố khi chạy local http', () => {
    expect(readCsrfCookie('user', 'fw_test_csrf=loc1')).toBe('loc1');
    expect(readCsrfCookie('ops', 'fw_test_admin_csrf=loc2')).toBe('loc2');
  });

  it('ưu tiên __Host- khi có cả hai, không lẫn cookie của profile khác', () => {
    expect(readCsrfCookie('user', 'fw_test_csrf=old; __Host-fw_csrf=new')).toBe('new');
    expect(readCsrfCookie('user', '__Host-fw_admin_csrf=adm')).toBeUndefined();
    expect(readCsrfCookie('ops', '__Host-fw_csrf=usr')).toBeUndefined();
  });

  it('không có cookie, cookie rỗng hay giá trị rỗng thì trả undefined', () => {
    expect(readCsrfCookie('user', undefined)).toBeUndefined();
    expect(readCsrfCookie('user', '')).toBeUndefined();
    expect(readCsrfCookie('user', '__Host-fw_csrf=')).toBeUndefined();
    expect(readCsrfCookie('user', 'x__Host-fw_csrf=spoof')).toBeUndefined();
  });

  it('giá trị không giải mã được thì trả nguyên văn', () => {
    expect(readCsrfCookie('user', '__Host-fw_csrf=%E0%A4%A')).toBe('%E0%A4%A');
  });
});
