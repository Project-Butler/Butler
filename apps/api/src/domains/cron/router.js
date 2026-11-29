// Vercel Cron이 부르는 주기 작업. api-contract의 /api/v1 경로가 아니라 /api/cron 아래에 둔다
// (프론트가 부르는 API가 아님). 스케줄은 apps/api/vercel.json의 crons.
//   주간 /api/cron/kapt-complexes: K-apt 단지 목록 동기화 + 외부 API 상태 점검
//   매일 /api/cron/reference-data: juso 공식 연계 API로 변동 적용 + 새 K-apt 단지 기본정보 + 단지 kaptCode·검색 저장본 정리
//   주간 /api/cron/kapt-basis: K-apt 최신 기본정보 엑셀 갱신(같은 일을 CLI refresh:kapt-basis로도 한다)
//   매일 /api/cron/unverified-ownerships: 유효기간이 지난 인증을 미인증으로 바꾸고(#296), 기한 안에 다시 인증하지 않은 미인증 소유 관계 종료
//   매일 /api/cron/contract-reminders: 계약 만료 임박·갱신 거절 통지 기간·월세 입금일 알림(KST 08:00, #159)
import { Router } from 'express';
import { cronGuard } from '../../middlewares/cronGuard.js';
import {
  runContractReminderSweep,
  runKaptBasisRefresh,
  runKaptComplexSync,
  runReferenceData,
  runUnverifiedOwnershipSweep,
} from './controller.js';

const router = Router();

router.get('/api/cron/kapt-complexes', cronGuard, runKaptComplexSync);
router.get('/api/cron/reference-data', cronGuard, runReferenceData);
router.get('/api/cron/kapt-basis', cronGuard, runKaptBasisRefresh);
router.get('/api/cron/unverified-ownerships', cronGuard, runUnverifiedOwnershipSweep);
router.get('/api/cron/contract-reminders', cronGuard, runContractReminderSweep);

export default router;
