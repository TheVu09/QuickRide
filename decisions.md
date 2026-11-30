# Decisions — Nhật ký chọn tech

Chọn: Microservices (gateway, ride, driver, matching)
Thay cho: Modular monolith
Lý do: Thể hiện system design và boundary rõ; nhược điểm là vận hành phức tạp hơn.

Chọn: NestJS + TypeScript
Thay cho: FastAPI, Express thuần, Go
Lý do: Cấu trúc module/DI/guard rõ, hợp WebSocket; nhược điểm là boilerplate.

Chọn: PostgreSQL (mỗi service một database)
Thay cho: MongoDB, SQLite, dùng chung một DB
Lý do: Dữ liệu quan hệ, transaction và ràng buộc chặt; nhược điểm là vận hành nặng hơn SQLite.

Chọn: Redis
Thay cho: PostGIS, Memcached, hàng đợi tự viết
Lý do: GEO + lock + Pub/Sub gọn trong một hạ tầng; nhược điểm là offer/location không bền.

Chọn: RabbitMQ
Thay cho: Kafka, Redis Streams, HTTP đồng bộ
Lý do: Đủ cho event vừa phải, dễ chạy Docker; nhược điểm là thêm một service vận hành.

Chọn: Oracle Cloud Always Free
Thay cho: Render, Railway, Fly.io free tier
Lý do: VM luôn chạy, đủ RAM cho Docker Compose; nhược điểm là phải tự quản trị và có thể bị reclaim khi idle.

Chọn: Docker Compose
Thay cho: Kubernetes, chạy trực tiếp trên VM
Lý do: Đủ cho 4 service + hạ tầng trên một VM; nhược điểm là không tự scale/failover.

Chọn: GitHub Actions + GHCR
Thay cho: GitLab CI, Jenkins, CircleCI
Lý do: Tích hợp sẵn repo, đủ CI/CD và Docker registry; nhược điểm là phụ thuộc GitHub và giới hạn phút free.

Chọn: Caddy
Thay cho: Nginx, Traefik
Lý do: Tự động TLS, cấu hình ngắn; nhược điểm là ít phổ biến hơn Nginx.

Chọn: pnpm workspace + NestJS monorepo
Thay cho: Nx, npm workspaces, nhiều repo riêng
Lý do: Chia sẻ contracts, build matrix gọn; nhược điểm là cần cấu hình workspace.

Chọn: Redis sorted set + poller cho offer expiry
Thay cho: BullMQ, RabbitMQ delayed exchange, keyspace notifications
Lý do: Đơn giản, chạy được với 1 replica; nhược điểm là poll mỗi giây.

Chọn: RabbitMQ cho domain event + Redis Pub/Sub cho location
Thay cho: chỉ dùng một transport, Socket.IO in-memory
Lý do: Tách event bền vững khỏi location tần suất cao; nhược điểm là thêm một transport.

Chọn: Prisma ORM
Thay cho: TypeORM, Drizzle, raw SQL
Lý do: Type-safe, migration rõ, dễ tách schema theo service; nhược điểm là generated client và ít tích hợp Nest native hơn TypeORM.

Chọn: nestjs-pino + pino
Thay cho: Nest Logger mặc định, Winston
Lý do: JSON log, redaction, request-id; nhược điểm là thêm dependency.

Chọn: @nestjs/throttler
Thay cho: rate limit tự viết, API gateway ngoài
Lý do: Tích hợp Nest, đủ cho MVP; nhược điểm là in-memory khi chạy 1 replica.

Chọn: @nestjs/swagger
Thay cho: Postman collection, TypeDoc
Lý do: Sinh OpenAPI từ decorator; nhược điểm là cần decorate DTO.

Chọn: @nestjs/config + Joi
Thay cho: đọc process.env thủ công, zod
Lý do: Validate env lúc khởi động, fail fast; nhược điểm là thêm schema Joi.

Chọn: Bootstrap BFF endpoint
Thay cho: client gọi nhiều API tuần tự
Lý do: Giảm round-trip cho màn hình chính; nhược điểm là endpoint tổng hợp dễ phình to.

Chọn: k6
Thay cho: autocannon, JMeter, Artillery
Lý do: Script JS, đo p95/p99, chạy Docker/CI dễ; nhược điểm là thêm tool.
