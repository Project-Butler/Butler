-- #292 권리자 인증 대장 발급 한도(사용자당 최근 24시간 10건, 부동산별 사용자마다 2번)와 대기 큐.

-- AlterTable: 대기 중 보낼 예정 시각, 실제로 발급을 보낸 시각
ALTER TABLE "ownership_verification_attempts" ADD COLUMN     "dispatched_at" TIMESTAMPTZ(3),
ADD COLUMN     "scheduled_at" TIMESTAMPTZ(3);

-- CreateIndex: 발급 한도 계산
CREATE INDEX "ownership_verification_attempts_requested_by_dispatched_at_idx" ON "ownership_verification_attempts"("requested_by", "dispatched_at");

-- 이중 제출 방지: 진행 중 시도는 소유 관계마다 1건. 대기(QUEUED)도 진행 중으로 본다(호실마다 대기는 최대 1건).
DROP INDEX IF EXISTS "uq_verification_attempt_active";
CREATE UNIQUE INDEX "uq_verification_attempt_active" ON "ownership_verification_attempts" ("ownership_id")
  WHERE "status" IN ('PENDING', 'RUNNING', 'QUEUED');
