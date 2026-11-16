import React from 'react';
import { Badge } from '../src/components/ui';
import type { OpsState } from './contracts';

export type JobItem = OpsState['jobs'][number];
export type SourceItem = OpsState['sources'][number];

export const label: Record<string, string> = {
  enabled: 'Đang bật',
  disabled: 'Đã tắt',
  degraded: 'Cần kiểm tra',
  queued: 'Đang chờ',
  running: 'Đang chạy',
  failed: 'Thất bại',
  succeeded: 'Hoàn tất',
  paused: 'Tạm dừng',
  cancelled: 'Đã hủy',
  active: 'Hoạt động',
  suspended: 'Tạm ngừng',
  online: 'Có kết nối',
  offline: 'Mất kết nối',
  unknown: 'Chưa xác định',
  open: 'Đang mở',
  resolved: 'Đã xử lý',
  warning: 'Cảnh báo',
  critical: 'Nghiêm trọng',
  info: 'Thông tin',
  price_refresh: 'Cập nhật giá',
  ingestion: 'Tiếp nhận dữ liệu',
  sync: 'Đồng bộ',
  import: 'Nhập khẩu CSV',
  forecast: 'Dự báo tài chính',
  agent: 'Trợ lý tài chính AI',
  retry_job: 'Thử lại tác vụ',
  disable_source: 'Tắt nguồn',
  pause_ai: 'Tạm dừng AI Engine',
  resume_ai: 'Kích hoạt lại AI Engine',
  cancel_job: 'Hủy tác vụ',
  set_quota_cooldown: 'Đặt cooldown hạn mức',
  TRANSIENT: 'Lỗi tạm thời mạng / IO',
  RATE_LIMITED: 'Quá hạn mức tốc độ',
  LEASE_EXPIRED: 'Hết hạn khóa xử lý',
  BUDGET_EXHAUSTED: 'Hết hạn ngạch chi phí AI',
  AUTHORITY_REVOKED: 'Quyền đã bị thu hồi',
  PROVIDER_INVALID: 'Nhà cung cấp trả về lỗi',
  JOB_FAILED: 'Tác vụ thất bại',
};

export const time = (value: string | null | undefined): string =>
  value ? new Date(value).toLocaleString('vi-VN') : 'Chưa có';

export function StatusBadge({ value }: { value: string }) {
  const tone = ['failed', 'critical', 'unavailable'].includes(value)
    ? 'error'
    : ['degraded', 'warning', 'paused', 'offline', 'unknown', 'cancelled', 'denied'].includes(value)
      ? 'warning'
      : ['disabled', 'suspended'].includes(value)
        ? 'unknown'
        : '';
  return <Badge tone={tone}>{label[value] ?? value}</Badge>;
}

export function canRetry(
  job: JobItem,
  sources: SourceItem[],
  now = Date.now()
): boolean {
  if (job.state !== 'failed') return false;
  if (!['ingestion', 'price_refresh'].includes(job.type)) return false;
  if (job.errorCode && !['TRANSIENT', 'RATE_LIMITED', 'LEASE_EXPIRED'].includes(job.errorCode)) return false;
  if (job.leaseUntil && Date.parse(job.leaseUntil) > now) return false;
  const src = sources.find(s => s.id === job.sourceId);
  if (src && src.status === 'disabled') return false;
  return true;
}
