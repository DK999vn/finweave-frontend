# ADR-0004. Migration viết bằng SQL là nguồn gốc của schema

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** data-design.md §4; Deploy §10.1

## Bối cảnh

DB có nhiều function, trigger, RLS mà ORM không mô tả được. Bản B đề xuất `drizzle-kit` quản lý migration.

## Quyết định

Migration SQL viết tay, đánh số, có checksum; chạy từ CI bằng role owner, diễn tập trên branch Neon trước, kiểu expand → contract, `lock_timeout` 5 giây. Drizzle chỉ làm query builder, kiểu sinh bằng `drizzle-kit pull`. `docs/data/schema.sql` sinh từ DB sau migration, không viết tay. Không sửa migration cũ.

## Phương án đã cân nhắc

`drizzle-kit push/generate` (loại: không mô tả trigger, RLS) · Prisma (loại: nặng, ít kiểm soát SQL).

## Hệ quả

Lập trình viên phải viết SQL; đổi lại DB là nguồn sự thật duy nhất.
