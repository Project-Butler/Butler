import { PageSkeleton } from '@butler/ui';
import { InviteFrame } from '../InviteFrame';

// 초대 정보를 받는 동안. 글자 없이 줄만 보이고, 스크린 리더에는 "불러오는 중입니다" 한 줄이 읽힌다(#314).
export const LoadingScreen = () => (
  <InviteFrame center>
    <PageSkeleton variant="text" rows={4} className="w-full" />
  </InviteFrame>
);
