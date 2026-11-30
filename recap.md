# Recap — 2026-11-30

- **Luồng:** Customer → Gateway → Ride Service → RabbitMQ → Matching → Redis GEO/Offer → Driver accept → Ride cập nhật trạng thái → Gateway WebSocket → Customer.
- **Pattern:** Microservices — tách gateway/ride/driver/matching theo domain, giao tiếp HTTP nội bộ + event.
- **Pattern:** Database per service — mỗi service sở hữu DB riêng, không query chéo.
- **Pattern:** State machine — ride chỉ chuyển trạng thái hợp lệ, ghi audit event.
- **Pattern:** Redis lock + atomic update — chống 2 tài xế nhận cùng chuyến.
- **Pattern:** Idempotency — chống tạo chuyến/nhận chuyến trùng khi retry.
- **Stack:** NestJS + TypeScript — framework backend có module/DI/guard.
- **Stack:** PostgreSQL + Redis + RabbitMQ — lưu dữ liệu, GEO/lock/PubSub, event bus.
- **Stack:** Docker Compose + Caddy + GitHub Actions/GHCR — chạy local/Oracle, TLS, CI/CD.
- **Perf:** Bootstrap BFF gom API, k6 100 users/50 drivers, p95 bootstrap <300ms, atomic assign + idempotency.
- **Trade-off:** Chọn microservices thay vì monolith để thể hiện system design; nhược điểm: vận hành phức tạp, dễ thành distributed monolith.
- **Trade-off:** Chọn Oracle Always Free thay vì Render/Railway để có server luôn chạy; nhược điểm: phải tự quản trị, có thể bị reclaim khi idle.
