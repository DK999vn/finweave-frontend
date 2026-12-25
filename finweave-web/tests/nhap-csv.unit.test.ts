// Đọc file sao kê trên trình duyệt: tự nhận cột, và lý do từng dòng (UAT H03: mọi dòng đều ghi sai ngày, kèm mã ROW_INVALID).
import { describe, expect, it } from 'vitest';
import { addImportRows, guessMapping, readCsv, rowProblems } from '../src/domain/import-view';

const limits = { from: '2026-12-01', today: '2026-12-25' };
const problems = (csv: string) => { const cells = readCsv(csv), map = guessMapping(cells); return cells.slice(1).map((r) => rowProblems(cells[0], r, map, limits).join(' ')); };

describe('đọc file sao kê CSV', () => {
  it('nhận tên cột tiếng Việt, có dấu cách và chữ hoa; giữ đúng tên cột trong file', () => {
    const map = guessMapping(readCsv('\uFEFFNgày giao dịch, Nội Dung ,Ghi nợ,Ghi có,Số tham chiếu\n25/12/2026,Ăn trưa,50000,,A1'));
    expect(map).toEqual({ date: 'Ngày giao dịch', description: ' Nội Dung ', debit: 'Ghi nợ', credit: 'Ghi có', reference: 'Số tham chiếu', dateFormat: 'dd/MM/yyyy', amountFormat: 'debit_credit_vnd', encoding: 'UTF-8' });
  });
  it('cột người dùng chọn được ưu tiên hơn cột tự nhận', () => {
    const map = guessMapping(readCsv('date,amount,description,Ghi chú\n2026-12-25,-1,a,b'), { description: 'Ghi chú', dateFormat: 'dd/MM/yyyy' });
    expect(map).toMatchObject({ description: 'Ghi chú', dateFormat: 'dd/MM/yyyy', reference: null });
    expect(map).not.toHaveProperty('currency');
  });
  it('thiếu cột, trùng tên cột, file trống: nói rõ phải làm gì', () => {
    expect(() => guessMapping(readCsv('a,b\n1,2'))).toThrow('Chưa nhận ra cột Ngày, Nội dung, Số tiền (hoặc Tiền ra và Tiền vào). Mở "Ghép cột"');
    expect(() => guessMapping(readCsv('date,date\n1,2'))).toThrow('hai cột cùng tên "date"');
    expect(() => readCsv('date,amount')).toThrow('ít nhất một giao dịch');
  });
  it('mỗi dòng chỉ nói lỗi của chính nó', () => {
    expect(problems(`date,amount,description,currency
2026-13-40,-50000,Sai ngày,VND
2026-12-04,abc,Sai tiền,VND
2026-12-04,-1.000,Có dấu chấm,VND
2026-12-04,-20,Đô la,USD
2026-11-30,-5,Trước ngày theo dõi,VND
2026-12-26,-5,Ngày mai,VND
2026-12-04,0,Số không,VND
2026-12-04,-5,,VND
2026-12-04,-5
2026-12-04,-5,Đúng,VND`)).toEqual([
      'Ngày "2026-13-40" không có thật hoặc không đúng kiểu năm-tháng-ngày.',
      'Số tiền "abc" phải là số nguyên, ví dụ -50000; bỏ dấu chấm, dấu phẩy và chữ.',
      'Số tiền "-1.000" phải là số nguyên, ví dụ -50000; bỏ dấu chấm, dấu phẩy và chữ.',
      'Chỉ nhập được tiền Việt (VND), dòng này ghi USD.',
      'Ngày 30/11/2026 trước ngày bắt đầu theo dõi tài khoản này (01/12/2026).',
      'Ngày 26/12/2026 ở tương lai.',
      'Số tiền bằng 0.',
      'Thiếu nội dung giao dịch.',
      'Dòng có 2 cột, còn hàng tên cột có 4 cột.',
      '',
    ]);
  });
  it('tiền ra và tiền vào cùng có số thì báo; trống cả hai thì báo thiếu', () => {
    expect(problems('ngày,nội dung,nợ,có\n31/02/2026,a,1,\n04/12/2026,b,1,2\n04/12/2026,c,,')).toEqual(['Ngày "31/02/2026" không có thật hoặc không đúng kiểu ngày/tháng/năm.', 'Dòng có cả tiền ra lẫn tiền vào.', 'Thiếu số tiền.']);
  });
  it('số liệu sau khi nhập cộng bằng số nguyên; chỗ chưa biết vẫn là chưa biết', () => {
    const before = { cash: '9007199254740993', assets: null, income: '0', gross: '10', refund: '4', net: '6' };
    expect(addImportRows(before, [{ kind: 'income', amount: '5' }, { kind: 'expense', amount: '2' }])).toEqual({ cash: '9007199254740996', assets: null, income: '5', gross: '12', refund: '4', net: '8' });
  });
});
