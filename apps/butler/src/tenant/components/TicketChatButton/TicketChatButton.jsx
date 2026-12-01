import { useNavigate } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { Button } from '@butler/ui';
import { getTicketThreadContext } from '../../../shared/threads/ticketCard';
import { useOpenThread } from '../../../shared/threads/useOpenThread';
import { threadPath } from '../../routes';

// 요청 상세의 [임대인과 대화하기](#320). 그 계약의 임대인 대화방을 열고(POST /threads, 이미 있으면 그 대화) 대화 화면으로 간다.
// 대화방에는 이 요청의 진행 카드가 쌓여 있다(#284·#286). 계약이 없는 요청은 대화할 임대인이 없어 버튼을 두지 않는다.
// 열지 못하면(계약이 끝나 대화를 열 수 없는 경우 등) 버튼 아래에 서버 안내를 보여 준다.
// 상세의 주요 버튼(docs/24 시안 A-상세)이라 기본은 primary. className 은 감싸는 칸에 붙는다(하단 고정 칸에서 flex-1 등).
export const TicketChatButton = ({ ticket, onUnauthorized, className = '' }) => {
  const navigate = useNavigate();
  const { openThread, isLoading, error } = useOpenThread({ onUnauthorized });

  if (!ticket.contractId) return null;

  const handleClick = async () => {
    const { contextType, contextId } = getTicketThreadContext(ticket);
    const result = await openThread(contextType, contextId);
    if (result.data) navigate(threadPath(result.data.id));
  };

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <Button size="h52" className="w-full" disabled={isLoading} onClick={handleClick}>
        <MessageCircle size={18} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
        {isLoading ? '대화방 여는 중' : '임대인과 대화하기'}
      </Button>
      {error && (
        <p role="alert" className="text-m-sub text-crit-ink">
          {error.message}
        </p>
      )}
    </div>
  );
};
