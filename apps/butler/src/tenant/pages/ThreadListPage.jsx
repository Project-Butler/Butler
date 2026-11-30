import { useLocation, useNavigate } from 'react-router-dom';
import { MobileShell } from '@butler/ui';
import { NoticeBox } from '../../shared/NoticeBox';
import { ThreadList } from '../../shared/threads/ThreadList';
import { useGetThreadList } from '../../shared/threads/useGetThreadList';
import { useTenantTabs } from '../hooks/useTenantTabs';
import { HOME_PATH, threadPath } from '../routes';

const EMPTY_TEXT = '아직 대화가 없어요.\n수리 요청을 보내면 임대인과의 대화방에 진행 상황이 남아요.';

// 임차인 대화 목록(#305). 위 막대 말풍선으로 들어온다. 임대인 앱 대화 목록과 같은 공용 부품(shared/threads)을 쓴다.
// 목록은 30초마다 새로 받고(창이 가려지면 건너뜀), 끝난 대화는 "지난 대화" 칩을 달고 맨 아래에 둔다.
// 뒤로 가기: 들어온 화면으로, 주소로 바로 들어왔으면 홈으로.
export const ThreadListPage = ({ user, onUnauthorized }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const tabs = useTenantTabs();
  const { items, error, isLoading } = useGetThreadList({ onUnauthorized });
  const goBack = () => (location.key === 'default' ? navigate(HOME_PATH, { replace: true }) : navigate(-1));

  return (
    <MobileShell shell="tenant" backBar={{ title: '대화', onBack: goBack }} tabs={tabs}>
      <div className="flex flex-col gap-4">
        {error && <NoticeBox>{error.message}</NoticeBox>}
        {isLoading ? (
          <p role="status" className="py-10 text-center text-body text-ink-3">
            불러오는 중입니다
          </p>
        ) : (
          !error && (
            <ThreadList
              threads={items}
              myUserId={user?.id}
              emptyText={<span className="whitespace-pre-line">{EMPTY_TEXT}</span>}
              onOpen={(thread) => navigate(threadPath(thread.id))}
            />
          )
        )}
      </div>
    </MobileShell>
  );
};
