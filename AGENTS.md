# AGENTS.md — Quản lý ngữ cảnh & tài liệu

## 1. Bắt đầu session
- Đọc `context.md` trước (nếu có) để nắm kiến trúc; không quét toàn bộ codebase.
- Đọc `handoff.md` (nếu có) để tiếp tục công việc đang dang dở.
- Chỉ đọc thêm các file liên quan trực tiếp đến yêu cầu hiện tại.

## 2. `context.md` — Bản đồ kiến trúc dài hạn
- Nếu chưa có và người dùng yêu cầu khởi tạo hoặc bắt đầu làm việc trên codebase hiện có: tạo file ngắn gọn (tối đa 150–200 dòng) gồm tech stack, cấu trúc thư mục chính, module/entry point quan trọng, luồng dữ liệu chính, lệnh build/test/run.
- Chỉ cập nhật khi có thay đổi lớn về kiến trúc, cấu trúc thư mục, module mới, database/API hoặc quy ước cốt lõi.
- Không ghi lỗi nhỏ, fix bug vặt hay thay đổi UI lặt vặt. Giữ file gọn; sửa/đè nội dung cũ thay vì nối dài vô tận.

## 3. `handoff.md` — Chuyển giao giữa các session
- Khi người dùng yêu cầu bàn giao hoặc context đã cao mà task lớn chưa xong: tạo/cập nhật `handoff.md` ngắn gọn gồm mục tiêu đang làm, những gì đã xong, các file vừa sửa, vấn đề/bug còn tồn tại và bước tiếp theo.
- Sau khi task lớn hoàn tất hoàn toàn: nhắc người dùng xóa `handoff.md`; chỉ cập nhật `context.md` nếu có thay đổi kiến trúc.

## 4. Khi hoàn thành task
- Nếu task làm thay đổi kiến trúc/module/luồng chính: chủ động hỏi hoặc cập nhật `context.md` ngắn gọn, rồi báo lại cho người dùng.

## 5. `recap.md` & `decisions.md`
- Khi hoàn thành task/phiên: tạo/cập nhật `recap.md` tối đa 15 dòng, gạch đầu dòng gồm luồng logic, pattern, stack và trade-off.
- Khi bắt đầu dự án hoặc chọn tech mới: ghi đúng 3 dòng vào `decisions.md` — `Chọn:`, `Thay cho:`, `Lý do:`.
