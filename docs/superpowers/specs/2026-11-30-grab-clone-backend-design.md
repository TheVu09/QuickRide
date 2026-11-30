# Thiết kế backend ride-hailing kiểu Grab

- **Ngày:** 2026-11-30
- **Trạng thái:** Approved — có bổ sung performance, chờ xác nhận delta
- **Mục đích:** Dự án portfolio cho vị trí backend junior

## 1. Bối cảnh & mục tiêu

Đây là dự án cá nhân để đưa vào CV và kể trong phỏng vấn. Không phải sản phẩm thương mại.

Mục tiêu:
- Có luồng đặt xe hoàn chỉnh giữa khách hàng và tài xế.
- Thể hiện tư duy thiết kế backend: chia service, quản lý trạng thái, matching, real-time, transaction, idempotency.
- Có CI/CD thật: GitHub Actions build/test, đóng gói Docker, deploy lên Oracle Cloud Always Free.
- Có tài liệu đủ để người khác chạy lại và interviewer đào sâu.

## 2. Người dùng

- **Customer:** đăng ký/đăng nhập, tạo chuyến, theo dõi trạng thái, hủy chuyến, xem lịch sử, đánh giá.
- **Driver:** đăng ký/đăng nhập, bật/tắt nhận chuyến, cập nhật vị trí, nhận/từ chối offer, cập nhật trạng thái chuyến.
- **Admin:** xem chuyến, xem tài xế, khóa tài khoản khi cần. MVP chỉ cần API, chưa cần UI.

## 3. Phạm vi MVP

### Trong phạm vi
- Auth JWT cho customer/driver/admin.
- Hồ sơ tài xế và trạng thái online/offline.
- Cập nhật vị trí tài xế qua WebSocket.
- Tạo chuyến, tính giá cơ bản, matching tài xế gần.
- Offer tuần tự cho tài xế, có timeout, accept/decline.
- State machine của chuyến.
- Theo dõi trạng thái chuyến và vị trí tài xế theo thời gian thực.
- Lịch sử chuyến và đánh giá sau chuyến.
- Admin API tối thiểu.
- Docker Compose, GitHub Actions, deploy Oracle, health check, migration.

### Ngoài phạm vi
- Thanh toán thật, ví điện tử, hoàn tiền.
- Food delivery, logistics, giao hàng.
- Chat trong app.
- App mobile/web hoàn chỉnh.
- Kubernetes, service mesh, Kafka.
- ML matching, surge pricing phức tạp.
- Bảo hiểm, xác minh giấy tờ tài xế.

## 4. Tiêu chí thành công

- Một người mới clone repo, chạy `docker compose up`, seed dữ liệu và demo được luồng khách đặt xe → tài xế nhận → hoàn tất.
- GitHub Actions chạy lint, test, build và deploy thành công lên Oracle.
- Interviewer có thể hỏi sâu về: vì sao tách service, matching, lock, event, idempotency, consistency, CI/CD.
- Repo có README, sơ đồ kiến trúc, API docs và kịch bản demo ngắn.

## 4.1. Hiệu năng & độ chính xác

**Quy mô mục tiêu:** 100 concurrent users + 50 drivers trên Oracle 2 OCPU/12GB.

**Performance budget (server-side, p95):**
- `GET /api/v1/bootstrap`: < 300ms
- `POST /api/v1/rides`: < 200ms
- Bắt đầu matching: < 500ms
- `POST /internal/location`: < 100ms
- Lỗi API: < 1%

**Nguyên tắc:**
- Client chỉ gọi một endpoint bootstrap khi mở app; gateway gọi song song service nội bộ với timeout từng phần.
- Critical path chạy đồng bộ; notification/analytics đẩy async.
- Cache Redis cho config/static; không cache trạng thái chuyến.
- WebSocket cho trạng thái/vị trí; không polling.
- Index DB, tránh N+1, pagination.
- Accuracy: atomic assign, idempotency mọi POST mutating, integer cents, state machine guard.
- Đo bằng k6; log p95/p99; load test trước khi coi là hoàn thành.

## 5. Các phương án đã cân nhắc

### A. Modular monolith
Một NestJS app, chia module nội bộ. Đơn giản, dễ hoàn thành, dễ debug. Nhưng ít thể hiện distributed system.

### B. Microservices
Tách gateway, ride, driver, matching thành các service độc lập; giao tiếp qua HTTP nội bộ và message broker. Thể hiện được boundary, event, CI/CD matrix. Đổi lại: vận hành nặng, dễ thành “distributed monolith” nếu làm ẩu.

### C. Modular monolith + event-driven nội bộ
Như A nhưng thêm BullMQ/Redis Streams và outbox. Là điểm cân bằng tốt, nhưng không phải microservices.

### Quyết định
Chọn **B**, nhưng ở dạng **microservices tối giản, có kiểm soát**:
- 4 service triển khai độc lập.
- Không dùng chung database theo kiểu query chéo.
- Không tách quá nhỏ; auth nằm trong gateway ở MVP.
- Chỉ dùng RabbitMQ + Redis, không Kafka/Kubernetes.

Lý do: người dùng muốn thể hiện kiến trúc microservices trong CV; scope được giới hạn để vẫn hoàn thành được.

## 6. Kiến trúc tổng thể

```
Customer / Driver
        |
   Caddy (TLS, reverse proxy)
        |
   API Gateway (NestJS)
   - Auth/JWT
   - Routing
   - Rate limit
   - WebSocket fan-out
     |          |           |
 Ride Svc   Driver Svc   Matching Svc
     \          |           /
      PostgreSQL  Redis  RabbitMQ
```

### Service boundaries

| Service | Trách nhiệm | Không làm |
|---|---|---|
| `gateway` | Auth, routing, rate limit, WebSocket, bootstrap BFF, chuẩn hóa response | Không chứa logic chuyến |
| `ride-service` | Tạo chuyến, pricing, state machine, lịch sử, rating | Không tìm tài xế |
| `driver-service` | Hồ sơ tài xế, trạng thái, nhận location, cập nhật Redis GEO | Không quyết định matching |
| `matching-service` | Tìm tài xế gần, tạo offer, timeout, accept/decline | Không sở hữu ride DB |

Auth là module trong `gateway` để giảm số service. Nếu sau này cần tách `auth-service`, boundary đã rõ.

## 7. Luồng chính

### 7.0 Mở app
1. Client gọi `GET /api/v1/bootstrap` một lần.
2. Gateway lấy user local, gọi song song ride-service (active ride + recent rides) và pricing config từ cache.
3. Trả một response; phần phụ lỗi thì trả `null`/`[]`, không chặn toàn bộ.
4. Client dùng WebSocket để cập nhật tiếp, không gọi API tuần tự.

### 7.1 Khách đặt chuyến
1. Customer gọi `POST /api/v1/rides` qua gateway.
2. Gateway xác thực JWT, chuyển tiếp sang `ride-service`.
3. `ride-service` kiểm tra input, tính giá dự kiến, tạo ride trạng thái `REQUESTED`, lưu DB.
4. `ride-service` phát event `ride.requested` qua RabbitMQ.
5. `matching-service` nhận event, tìm tài xế phù hợp trong Redis GEO.

### 7.2 Matching
1. Matching lấy danh sách tài xế `ONLINE`, đúng loại xe, trong bán kính cấu hình.
2. Sắp xếp theo khoảng cách, loại tài xế đang có offer khác.
3. Tạo offer trong Redis với TTL 15 giây; ghi `offerId` vào sorted set `offers:expiry`.
4. Phát event `offer.created`; gateway đẩy WebSocket `offer.new` cho tài xế.
5. Matching poller chạy mỗi 1 giây, lấy offer hết hạn bằng `ZRANGEBYSCORE`, `ZREM` atomic; nếu chưa accept thì phát `offer.expired` và thử tài xế tiếp theo.
6. Nếu hết danh sách, phát `ride.no_driver`; ride chuyển `NO_DRIVER`.

### 7.3 Tài xế nhận chuyến
1. Driver gọi `POST /api/v1/offers/:id/accept`.
2. Matching dùng Redis lock/atomic check để đảm bảo chỉ một tài xế thắng.
3. Matching gọi internal API `POST /internal/rides/:id/assign` của `ride-service`.
4. `ride-service` cập nhật ride bằng điều kiện `status = 'MATCHING'`; nếu thất bại, matching trả conflict.
5. Thành công: ride chuyển `ASSIGNED`, phát `ride.assigned`.
6. Driver-service đánh dấu tài xế `BUSY`; gateway đẩy trạng thái mới cho customer.

### 7.4 Di chuyển và hoàn tất
1. Tài xế gửi location qua WebSocket; gateway xác thực rồi gọi internal `POST /internal/location` của `driver-service`.
2. `driver-service` cập nhật Redis GEO, `lastSeen`, và cộng dồn quãng đường khi ride đang `IN_PROGRESS`.
3. Tài xế cập nhật `ARRIVING` → `IN_PROGRESS` → `COMPLETED` qua gateway → `ride-service`.
4. Khi ride `COMPLETED`, `driver-service` phát `ride.trip_summary` gồm quãng đường/thời gian thực tế.
5. `ride-service` nhận summary, tính giá cuối cùng; nếu thiếu summary thì fallback về giá ước tính.
6. Driver-service đưa tài xế về `ONLINE`; customer có thể rating sau chuyến.

### 7.5 Hủy và timeout
- Customer hủy được khi ride ở `REQUESTED`, `MATCHING`, `ASSIGNED`, `ARRIVING`.
- Driver hủy sau khi nhận chuyến; ride chuyển `CANCELLED` và có lý do.
- Offer hết hạn được poller phát hiện và coi là từ chối.
- Matching có timeout tổng; hết hạn chuyển `NO_DRIVER`.
- `NO_DRIVER` là trạng thái cuối; muốn thử lại thì tạo ride mới.

## 8. State machine của chuyến

```
REQUESTED
   |
   v
MATCHING -----> NO_DRIVER
   |
   v
ASSIGNED
   |
   v
ARRIVING
   |
   v
IN_PROGRESS
   |
   v
COMPLETED

CANCELLED: từ REQUESTED, MATCHING, ASSIGNED, ARRIVING
```

Quy tắc:
- Chỉ `ride-service` được đổi trạng thái chính thức.
- Mọi transition phải kiểm tra trạng thái hiện tại.
- Transition không hợp lệ trả `409 Conflict`.
- Mỗi transition ghi vào `ride_events` để audit.
- `COMPLETED`, `CANCELLED`, `NO_DRIVER` là trạng thái cuối; retry tạo ride mới.

## 9. Matching & pricing

### Matching
- Redis GEO để tìm tài xế gần.
- Bán kính mặc định: 3 km, cấu hình được.
- Ưu tiên khoảng cách; rating chỉ hiển thị, không dùng tie-break ở MVP.
- Offer tuần tự, TTL 15 giây; expiry dùng sorted set `offers:expiry` + poller 1 giây, `ZREM` atomic.
- Chống nhận trùng: Redis lock theo `ride:{id}` + atomic update ở `ride-service`.
- `Idempotency-Key` bắt buộc cho tất cả thao tác POST làm thay đổi dữ liệu.

### Pricing
Công thức MVP:

```
fare = base_fare + distance_km * per_km + duration_min * per_min
fare = fare * surge_multiplier
```

- Giá ước tính dùng Haversine từ pickup/dropoff.
- Giá cuối cùng dùng `ride.trip_summary` (quãng đường/thời gian thực tế) do `driver-service` phát khi hoàn tất.
- Nếu thiếu summary, fallback về giá ước tính.
- `surge_multiplier` mặc định 1.0; có thể tăng theo khung giờ hoặc khu vực đơn giản.
- Tiền lưu dạng integer cents để tránh sai số float.

## 10. Dữ liệu

### Nguyên tắc
- Mỗi service sở hữu dữ liệu của mình.
- Dùng chung một Postgres instance trên Oracle để tiết kiệm tài nguyên, nhưng **mỗi service một database riêng**.
- Không query chéo database.
- Dữ liệu tạm thời (offer, location, lock) nằm trong Redis.

### Database
- `grab_auth`: `users`, `refresh_tokens`.
- `grab_rides`: `rides`, `ride_events`, `ratings`.
- `grab_drivers`: `driver_profiles`, `vehicles`.
- `matching-service`: không cần DB; state nằm trong Redis.

### Redis keys chính
- `geo:drivers:{vehicleType}` — GEO set tài xế online.
- `driver:{id}:status` — `ONLINE`, `BUSY`, `OFFLINE`, TTL heartbeat 60s.
- `driver:{id}:lastSeen` — timestamp heartbeat.
- `driver:{id}:activeRide` — ride hiện tại.
- `driver:{id}:tripDistance` — quãng đường tích lũy khi `IN_PROGRESS`.
- `offer:{id}` — JSON offer, TTL 15s.
- `offers:expiry` — sorted set các offer theo thời điểm hết hạn.
- `ride:{id}:activeOffer` — offer đang chờ.
- `lock:ride:{id}` — lock matching/accept.
- `idem:{key}` — idempotency.
- Pub/Sub: `driver:{id}:location` — chỉ location ephemeral; domain event dùng RabbitMQ.

### RabbitMQ events
- `ride.requested`
- `ride.assigned`
- `ride.status_changed`
- `ride.cancelled`
- `ride.no_driver`
- `ride.trip_summary`
- `offer.created`
- `offer.accepted`
- `offer.declined`
- `offer.expired`
- `driver.status_changed`

Consumer phải idempotent; event có `eventId`, `occurredAt`, `version`.

**Realtime:** gateway subscribe RabbitMQ cho domain event (ride/offer/status) và Redis Pub/Sub cho location. Gateway giữ registry socket trong bộ nhớ và fan-out theo `userId`/`rideId`. MVP chấp nhận mất socket khi gateway restart.

## 11. API & WebSocket

### Auth
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/me`

### Customer
- `GET /api/v1/bootstrap`
- `POST /api/v1/rides`
- `GET /api/v1/rides/:id`
- `POST /api/v1/rides/:id/cancel`
- `GET /api/v1/rides`
- `POST /api/v1/rides/:id/rating`

### Driver
- `GET /api/v1/drivers/me`
- `POST /api/v1/drivers/online`
- `POST /api/v1/drivers/offline`
- `POST /api/v1/offers/:id/accept`
- `POST /api/v1/offers/:id/decline`
- `POST /api/v1/rides/:id/arriving`
- `POST /api/v1/rides/:id/start`
- `POST /api/v1/rides/:id/complete`

### Admin
- `GET /api/v1/admin/rides`
- `GET /api/v1/admin/drivers`
- `PATCH /api/v1/admin/users/:id/status`

### Internal
Không public qua Caddy; chỉ gọi trong Docker network:
- `POST /internal/rides/:id/assign` — matching gọi ride-service để claim chuyến.
- `POST /internal/location` — gateway chuyển location của tài xế sang driver-service.
- Health/readiness endpoints.

### WebSocket
Endpoint: `/ws` (JWT qua query/header).

Client → server:
- `driver.location.update`
- `ride.subscribe`
- `ride.unsubscribe`

Server → client:
- `offer.new`
- `offer.expired`
- `ride.status`
- `driver.location`
- `ride.no_driver`

## 12. Bảo mật

- JWT access token ngắn hạn + refresh token.
- Role guard: `CUSTOMER`, `DRIVER`, `ADMIN`.
- Gateway xác thực JWT và inject `x-user-id`, `x-user-role` cho service nội bộ.
- Service nội bộ chỉ tin request từ Docker network + header `x-internal-token`.
- Ride-service kiểm tra caller là đúng tài xế được gán trước khi cho `arriving/start/complete`.
- Rate limit ở gateway.
- Validate toàn bộ input bằng DTO/class-validator.
- Internal service không expose ra Internet.
- Secrets qua GitHub Secrets và `.env` trên server; không commit.
- CORS giới hạn domain demo.
- Swagger có thể bật ở staging, tắt hoặc bảo vệ ở production.

## 13. Độ tin cậy & consistency

- Ride-service là source of truth cho trạng thái chuyến.
- Assign chuyến dùng điều kiện `status = 'MATCHING'` để chống race.
- Redis lock có TTL, luôn giải phóng trong `finally`.
- Event publish sau khi DB commit; consumer idempotent.
- Retry có backoff cho consumer; lỗi quá N lần chuyển DLQ (stretch).
- Offer expiry dùng sorted set + poller 1 giây; không dựa vào Redis keyspace notifications.
- Driver presence dùng heartbeat TTL 60 giây + sweeper định kỳ để xóa khỏi GEO.
- `Idempotency-Key` áp dụng cho mọi POST làm thay đổi dữ liệu, không chỉ accept.
- **MVP chạy 1 replica/service**, chấp nhận downtime ngắn khi deploy; không HA.
- One replica cho phép socket registry/timer trong bộ nhớ; restart sẽ mất socket và offer đang chờ, matching recovery bằng Redis.
- Health check cho từng service và dependency.

## 14. CI/CD & deployment

### Repo
```
apps/
  gateway/
  ride-service/
  driver-service/
  matching-service/
libs/
  contracts/
  common/
infra/
  compose/
  caddy/
.github/workflows/
docs/
```

Dùng pnpm workspace + NestJS monorepo.

### Local
- `docker compose up` chạy toàn bộ hệ thống.
- `docker compose watch` hoặc chạy service bằng `pnpm start:dev` khi code.
- Seed script tạo customer, driver, xe.

### GitHub Actions
**CI (`ci.yml`)** — pull request và push:
1. Setup Node + pnpm, cache.
2. Lint, typecheck.
3. Unit test.
4. Integration test với Postgres/Redis/RabbitMQ service containers.
5. Build tất cả app.
6. Build Docker image (matrix) để kiểm tra Dockerfile.

**CD (`cd.yml`)** — push lên `main`:
1. Build và push image lên GHCR, tag theo commit SHA.
2. SSH vào Oracle.
3. `docker compose pull`.
4. Chạy migration một lần cho từng service.
5. `docker compose up -d`.
6. Gọi health check; nếu fail thì rollback về tag trước.

### Oracle
- Docker Compose: `gateway`, `ride-service`, `driver-service`, `matching-service`, `postgres`, `redis`, `rabbitmq`, `caddy`.
- Caddy lấy TLS tự động; domain có thể dùng DuckDNS hoặc `sslip.io` cho demo.
- Chỉ mở port 80/443 và SSH; Postgres/Redis/RabbitMQ không public.
- Backup: `pg_dump` định kỳ; lưu ngoài container.
- Theo dõi dung lượng RAM/disk vì VM free có giới hạn.

## 15. Testing

- **Unit:** pricing, state machine, matching ranking, transition guards.
- **Integration:** repository, event consumer, Redis lock, offer timeout.
- **E2E:** customer tạo ride → driver online → offer → accept → complete.
- **Contract:** dùng `libs/contracts` cho DTO/event schema; có test serialize/deserialize.
- **Load test:** k6 cho 100 users + 50 drivers; assert p95 budgets ở §4.1.

## 16. Observability

- Structured logging (JSON) với `requestId`, `rideId`, `driverId`.
- Health endpoint: `/health`; readiness: `/ready`.
- Log tập trung qua Docker logs; có thể thêm Loki sau.
- Metrics cơ bản (stretch): Prometheus + Grafana, không đưa vào MVP.

## 17. Milestones

0. **Provisioning:** Oracle VM, domain, SSH key, GHCR access, GitHub Secrets.
1. **Foundation:** monorepo, Docker Compose, auth, health, CI skeleton.
2. **Driver & location:** profile, online/offline, Redis GEO, WebSocket location.
3. **Matching:** request event, offer, timeout, accept/decline, lock.
4. **Ride lifecycle:** state machine, pricing, realtime status, history.
5. **Hardening:** rating, admin API, integration/E2E tests, CD deploy.
6. **Performance:** bootstrap BFF, k6 load test, p95 budgets, query tuning.
7. **Portfolio:** README, architecture diagram, API docs, demo script/video.

Không có deadline; thứ tự theo dependency, không theo thời lượng.

## 18. Rủi ro & tradeoff

- **Microservices là overkill cho junior:** bù lại bằng boundary rõ, tài liệu tốt, demo chạy được. Nếu sa vào distributed monolith sẽ phản tác dụng.
- **Consistency:** assign chuyến và event có thể lệch; giảm bằng source of truth + atomic update + idempotent consumer.
- **Vận hành:** 4 service + 3 hạ tầng trên một VM free; cần giới hạn RAM và log.
- **Oracle idle reclamation:** VM có thể bị thu hồi nếu idle; cần theo dõi, không chỉ ping cho có.
- **Scope creep:** payment/food/chat bị loại khỏi MVP.

## 19. Quyết định đã chốt

- Auth là module trong gateway; chưa tách `auth-service`.
- MVP demo `CAR`; schema vẫn để enum để mở rộng.
- Domain demo dùng `sslip.io` trước.
- Không làm admin UI; chỉ API + Swagger.
- Load test để sau khi E2E ổn.
- Rating chỉ hiển thị, không dùng tie-break matching ở MVP.
- `NO_DRIVER` là terminal; retry tạo ride mới.

## 20. Giải quyết review

- Final fare lấy actual distance/duration từ `ride.trip_summary`; fallback estimate.
- Offer expiry dùng sorted set + poller 1 giây, `ZREM` atomic.
- Realtime: RabbitMQ cho domain event, Redis Pub/Sub cho location; gateway fan-out.
- Identity: gateway inject header; internal token; ride-service check assigned driver.
- MVP 1 replica/service; downtime ngắn chấp nhận.
- Idempotency cho mọi POST mutating.
- Driver offline: heartbeat TTL 60 giây + sweeper.
- CD prerequisites nằm ở milestone 0.
- Không có deadline; làm theo dependency.
- Performance budget: 100 users + 50 drivers; bootstrap p95 < 300ms; có k6 load test.

## 21. Phê duyệt

Cần người dùng duyệt thiết kế này trước khi lập kế hoạch triển khai và viết code.
