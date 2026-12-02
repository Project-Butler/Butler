import { ShieldAlert } from 'lucide-react';
import { InviteFrame, StatusBlock } from '../InviteFrame';

export const DailyLimitScreen = ({ onBack }) => {
  return (
    <InviteFrame
      top={{ title: '본인 확인', onBack }}
      center
      cta={<p className="text-center text-m-sub text-ink-3">내일 다시 시도할 수도 있어요</p>}
    >
      <StatusBlock icon={ShieldAlert} title="오늘은 더 확인할 수 없어요">
        본인 확인을 여러 번 틀렸어요.
        <br />
        관리자에게 문의해 주세요.
      </StatusBlock>
    </InviteFrame>
  );
};
