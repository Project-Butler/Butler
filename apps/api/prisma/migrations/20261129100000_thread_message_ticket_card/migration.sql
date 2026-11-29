-- #282 대화 메시지에 수리 요청 카드 종류를 더한다. 기존 메시지는 모두 사람이 쓴 글(TEXT)이다.
-- CreateEnum
CREATE TYPE "thread_message_kind" AS ENUM ('TEXT', 'TICKET_EVENT');

-- AlterTable
ALTER TABLE "thread_messages" ADD COLUMN     "kind" "thread_message_kind" NOT NULL DEFAULT 'TEXT',
ADD COLUMN     "ticket_id" UUID,
ADD COLUMN     "ticket_status" "ticket_status";
