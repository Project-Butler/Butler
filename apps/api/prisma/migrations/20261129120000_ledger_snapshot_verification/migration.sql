-- Created: 2026-11-29 22:27
-- #290 대장 스냅숏으로 공동 소유·소유권 이전 권리자 인증 지원.

-- 호실당 인증된 활성 소유 관계 1개 제약을 없앤다(공동 소유자가 각자 인증한다).
DROP INDEX IF EXISTS "uq_ownership_verified";

-- CreateEnum
CREATE TYPE "unverified_reason" AS ENUM ('NOT_IN_LEDGER', 'EXPIRED');

-- AlterTable: 인증했다가 미인증으로 바뀐 시각·이유
ALTER TABLE "ownerships" ADD COLUMN     "unverified_at" TIMESTAMPTZ(3),
ADD COLUMN     "unverified_reason" "unverified_reason";

-- AlterTable: 인증에 성공한 방법(LEDGER | SNAPSHOT)
ALTER TABLE "ownership_verification_attempts" ADD COLUMN     "verified_via" VARCHAR(20);

-- CreateTable
CREATE TABLE "ledger_snapshots" (
    "id" UUID NOT NULL,
    "target_key" VARCHAR(120) NOT NULL,
    "ledger_kind" VARCHAR(20) NOT NULL,
    "property_id" UUID,
    "complex_id" UUID,
    "building_no" VARCHAR(10),
    "exclusive_area" DECIMAL(8,2),
    "floor" INTEGER,
    "attempt_id" UUID NOT NULL,
    "issued_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ledger_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_snapshot_owners" (
    "snapshot_id" UUID NOT NULL,
    "owner_hash" VARCHAR(64) NOT NULL,
    "acquired_year_month" VARCHAR(7),

    CONSTRAINT "ledger_snapshot_owners_pkey" PRIMARY KEY ("snapshot_id","owner_hash")
);

-- CreateIndex
CREATE UNIQUE INDEX "ledger_snapshots_target_key_key" ON "ledger_snapshots"("target_key");

-- AddForeignKey
ALTER TABLE "ledger_snapshots" ADD CONSTRAINT "ledger_snapshots_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_snapshots" ADD CONSTRAINT "ledger_snapshots_complex_id_fkey" FOREIGN KEY ("complex_id") REFERENCES "complexes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_snapshot_owners" ADD CONSTRAINT "ledger_snapshot_owners_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "ledger_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Supabase Data API로 열리지 않게 RLS를 켠다(정책은 두지 않는다, backend-convention.md)
ALTER TABLE "ledger_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ledger_snapshot_owners" ENABLE ROW LEVEL SECURITY;
