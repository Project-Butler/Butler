import { Lock } from 'lucide-react';
import { Button } from '@butler/ui';

// 잠금 안내 제목 — 앱 상세 화면(app CommunityAppPostDetailPage · CommunityAppPollDetailPage)도 같은 문구
export const LOCKED_TITLE = '인증한 임대인만 볼 수 있어요';

// 미인증 미리보기의 잠금 자리(웹 상세 패널의 글 본문 · 투표 선택지 자리). 서버가 내용을 주지 않으므로 여기서 숨기는 것은 없다 — 안내만 한다.
// 이미 회색 패널 안이라 카드 없이 안쪽만 그린다(카드를 겹치면 면이 구분되지 않는다). 자물쇠 원은 흰 면(회색 패널 위에서 보이게).
// description: 무엇이 잠겼는지 한 줄 · onVerify: 권리자 인증 화면으로(모르면 버튼을 막는다)
export const LockedCard = ({ description, onVerify }) => (
  <div className="flex flex-col items-center gap-3 py-6 text-center">
    <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink-3">
      <Lock size={20} strokeWidth={2} />
    </span>
    <p className="text-card font-semibold text-ink">{LOCKED_TITLE}</p>
    <p className="break-keep text-body text-ink-2">{description}</p>
    <Button variant="verify" onClick={onVerify} disabled={!onVerify}>
      권리자 인증하기
    </Button>
  </div>
);
