import { useNavigate, useParams } from 'react-router-dom';
import { Button, TicketPictogram } from '@butler/ui';
import { getTicket } from '@butler/api-client';
import { getRoomLabel } from '../../shared/room';
import { getTicketCategoryLabel } from '../../shared/ticketLabels';
import { TicketStatusText } from '../../shared/TicketStatusText';
import { useLoad } from '../hooks/useLoad';
import { HOME_PATH, ticketPath } from '../routes';

// 요청을 보낸 뒤(docs/24 시안). 초록 면 없이 흰 카드 하나: 완료 그림 · 제목 · 안내, 보낸 요청 한 줄, 아래 버튼 두 개.
// 임대인이 처리를 시작하거나 끝내면 알림(위 막대 종)으로 알려 준다. 요청 한 줄을 못 읽어도 화면은 그대로 쓴다.
export const TicketSentPage = ({ onUnauthorized }) => {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const ticket = useLoad(`tenant-ticket:${ticketId}`, () => getTicket(ticketId), { onUnauthorized });
  const sent = ticket.data;
  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-panel bg-surface px-4 pb-4 pt-8">
        <div className="flex flex-col items-center text-center">
          <TicketPictogram done size={64} />
          <h1 className="mt-4 text-m-h1 font-bold text-ink">요청을 보냈어요</h1>
          <p className="mt-1.5 text-body text-ink-2">
            임대인이 확인하면 알림으로 알려 드려요.
            <br />
            처리가 시작되기 전까지는 고치거나 취소할 수 있어요.
          </p>
        </div>
        {sent && (
          <div className="mt-6 grid grid-cols-[40px_minmax(0,1fr)] items-center gap-3 border-t border-line pt-3">
            <TicketPictogram category={sent.category} />
            <span className="min-w-0">
              <span className="block truncate text-card-sm font-medium text-ink">{sent.title}</span>
              <span className="flex min-w-0 items-center gap-1 text-m-label text-ink-3">
                <TicketStatusText status={sent.status} role="TENANT" size="sm" />
                <span className="truncate">· {getRoomLabel(sent.room) ?? getTicketCategoryLabel(sent.category)} · 방금</span>
              </span>
            </span>
          </div>
        )}
      </section>
      <div className="flex gap-2.5">
        <Button variant="secondary" size="h52" className="flex-1" onClick={() => navigate(HOME_PATH, { replace: true })}>
          홈으로
        </Button>
        <Button size="h52" className="flex-1" onClick={() => navigate(ticketPath(ticketId), { replace: true })}>
          요청 보기
        </Button>
      </div>
    </div>
  );
};
