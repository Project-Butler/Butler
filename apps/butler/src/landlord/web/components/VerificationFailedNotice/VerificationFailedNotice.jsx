import { NoticeBox } from '../NoticeBox/NoticeBox';
import { VERIFICATION_FAILED_MESSAGE } from '../../utils/ownershipVerification';

// 인증 실패 안내. 임대인에게는 상세 사유를 보여 주지 않는다(계획 4장 존재 노출 방지).
export const VerificationFailedNotice = () => <NoticeBox>{VERIFICATION_FAILED_MESSAGE}</NoticeBox>;
