import {it,expect} from 'vitest';
import {screenshotDateError} from '../src/services/screenshots';

it('allows movements on the opening date and blocks older or future movements with an actionable message',()=>{
 expect(screenshotDateError('2026-11-17','2026-11-17','2026-11-17')).toBeNull();
 expect(screenshotDateError('2026-11-13','2026-11-17','2026-11-17')).toContain('trước ngày bắt đầu ghi nhận 17/11/2026');
 expect(screenshotDateError('2026-11-18','2026-11-17','2026-11-17')).toContain('sau ngày hiện tại');
});
