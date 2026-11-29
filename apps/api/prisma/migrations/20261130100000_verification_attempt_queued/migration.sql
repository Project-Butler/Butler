-- #292 권리자 인증 시도 상태에 발급 대기(QUEUED)를 더한다.
-- Postgres는 새 enum 값을 같은 트랜잭션에서 쓸 수 없어, 이 값을 쓰는 인덱스는 다음 마이그레이션에서 만든다.
ALTER TYPE "verification_attempt_status" ADD VALUE 'QUEUED';
