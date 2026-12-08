// 시세 API — /api/v1/market-prices (app.js 에 한 줄). 시세 계획서 1절: 규격의 /complexes/… 는 플랫폼(A팀) 경로라 피처 경로를 따로 쓴다.
// 권한은 로그인(규격 그대로). 응답은 연동 규격 2장 "시세" 와 같은 모양.
// POST …/collect 는 새 지역 바로 모으기(12/8 — 규칙 파일 "새 지역 바로 모으기"). 자격(그 시군구에 활성 소유)은 서비스가 본다
import { Router } from 'express';
import { authGuard } from '../../middlewares/authGuard.js';
import { generalRateLimiter } from '../../middlewares/rateLimiter.js';
import { getComplexMarketPrices, getRegionMarketPrices, postComplexMarketPriceCollection } from './controller.js';

const router = Router();

router.use(authGuard, generalRateLimiter);
router.get('/complexes/:complexId', getComplexMarketPrices);
router.post('/complexes/:complexId/collect', postComplexMarketPriceCollection);
router.get('/regions/:legalDongCode', getRegionMarketPrices);

export default router;
