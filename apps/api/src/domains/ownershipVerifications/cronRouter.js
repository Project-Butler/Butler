// Created: 2026-11-30 00:04
// 권리자 인증 정기 실행 경로(app.js 에 app.use(ownershipVerificationCronRouter) 한 줄). 인증은 A팀 cronGuard 를 가져다 쓴다(고치지 않는다).
// 권리자 인증 API 라우터는 /api/v1/ownership-verifications 에 붙어 있어서, 커뮤니티 · 시세처럼 경로를 품은 라우터를 따로 둔다.
// 일정은 identityVerification.js 의 PURGE_SCHEDULE, 아래 QUEUE_SCHEDULE — 실제 등록은 apps/api/vercel.json(A팀 파일)의 crons.
//   /api/cron/ownership-identity-verifications  보관 기간이 지난 본인인증 사용 기록(하루)·대장 스냅숏(발급 + 6개월) 삭제, 매일 01:00 KST
//   /api/cron/ownership-verification-queue      보낼 때가 된 발급 대기(#292) 보내기, 매일 09:00 KST
//     대기는 사용자가 인증을 요청하거나 진행 상황을 볼 때도 보낸다. cron은 아무도 보지 않을 때를 위한 것이다.
import { Router } from 'express';
import { cronGuard } from '../../middlewares/cronGuard.js';
import { runIdentityVerificationUsePurge, runVerificationQueueRelease } from './controller.js';
import { PURGE_SCHEDULE } from './identityVerification.js';

export const QUEUE_SCHEDULE = { path: '/api/cron/ownership-verification-queue', cron: '0 0 * * *', kst: '매일 09:00' };

const router = Router();

router.get(PURGE_SCHEDULE.path, cronGuard, runIdentityVerificationUsePurge);
router.get(QUEUE_SCHEDULE.path, cronGuard, runVerificationQueueRelease);

export default router;
