import { useEffect, useState } from 'react';
import { Button, PageSkeleton, TicketPictogram } from '@butler/ui';
import { ClipboardList, MessageCircle, Wrench, X } from 'lucide-react';
import { getRoomLabel } from '../../../../shared/room';
import { getTicketThreadContext } from '../../../../shared/threads/ticketCard';
import { getTicketCategoryLabel } from '../../../../shared/ticketLabels';
import { TicketStatusText } from '../../../../shared/TicketStatusText';
import { DocumentThumbnail } from '../DocumentThumbnail/DocumentThumbnail';
import { EmptyState } from '../EmptyState/EmptyState';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { useDocumentPreview } from '../../hooks/useDocumentPreview';
import { useGetTicket } from '../../hooks/useGetTicket';
import { usePatchTicket } from '../../hooks/usePatchTicket';
import { getTicketCompletedOn } from '../../../../shared/ticketDates';
import { formatWon } from '../../utils/contract';
import { canCancelTicket, canOpenTicketThread, formatTicketDateTime, getPrimaryTicketAction, getRequesterLabel } from '../../utils/ticketView';
import { useThreadDock } from '../ThreadDock/ThreadDockContext';
import { slashDate } from '../../../../shared/displayDate';

// 이름 · 값 한 줄(회색 카드 안, 아이콘 없이).
const InfoRow = ({ label, children }) => (
  <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] py-1 text-body">
    <dt className="text-ink-3">{label}</dt>
    <dd className="min-w-0 font-num tabular-nums text-ink">{children}</dd>
  </div>
);

const SectionLabel = ({ children }) => <h3 className="mb-1.5 mt-5 text-body font-semibold text-ink-2">{children}</h3>;

// 요청 취소: 한 번 더 묻는다.
const CancelRow = ({ busy, onCancel }) => {
  const [isConfirming, setIsConfirming] = useState(false);
  if (!isConfirming) {
    return (
      <button type="button" disabled={busy} onClick={() => setIsConfirming(true)} className="mx-auto block min-h-11 px-3 text-body font-semibold text-ink-3 hover:text-ink disabled:opacity-50">
        요청 취소
      </button>
    );
  }
  return (
    <div className="w-full space-y-2 rounded-input bg-surface p-3">
      <p className="text-sub text-ink-2">이 요청을 취소할까요? 취소하면 되돌릴 수 없어요.</p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="h44" disabled={busy} onClick={() => setIsConfirming(false)}>
          돌아가기
        </Button>
        <Button size="h44" disabled={busy} onClick={onCancel}>
          {busy ? '취소하는 중' : '요청 취소하기'}
        </Button>
      </div>
    </div>
  );
};

// PC 수리 요청 상세(docs/24 시안: 목록 오른쪽 회색 카드, 버튼은 카드 폭 전체). 동작은 시안 v2.2 ①~③ 그대로.
// - 확인 필요: [요청 취소][처리 시작](바로 처리 중으로) · 처리 중: [요청 취소][완료 처리](onComplete 로 팝업) · 완료: [하우스 로그 보기].
// - 대화는 개수·조회 없이 안내 한 줄(HL H-16). 첨부는 미리보기 팝업(사진·동영상·PDF).
// - canProcess(ticket): 처리 시작·완료 버튼을 보일지(지금 소유 중인 호실인지).
// - onChanged(ticket): 상태가 바뀌면 표·개수를 새로 고치게 알린다. onLoaded(ticket): 처음 불러왔을 때.
// 대화를 열 수 없을 때(임차인이 연결되지 않은 요청 등) 버튼 아래 안내.
const THREAD_OPEN_ERROR_TEXT = { THREAD_CONTEXT_NOT_SUPPORTED: '임차인이 연결되지 않아 대화를 시작할 수 없어요.' };

export const TicketInspector = ({ ticketId, canProcess = () => false, onClose, onComplete, onChanged, onLoaded, onNavigate, onUnauthorized }) => {
  const { data: ticket, error, setData } = useGetTicket(ticketId, { onUnauthorized });
  const loadedId = ticket?.id;
  // 처음 불러왔을 때 한 번 알린다(완료 팝업을 바로 열라는 주소 처리용).
  useEffect(() => {
    if (loadedId) onLoaded?.(ticket);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedId]);
  const { updateTicket, isLoading: isSaving, error: saveError } = usePatchTicket({ onUnauthorized });
  const { openPreview, preview } = useDocumentPreview({ onUnauthorized });
  // 대화 팝업(레이아웃 안에서만). 임차인이 만든 요청이면 상태와 상관없이 [임차인과 대화](앱과 같은 기준).
  const dock = useThreadDock();

  const frame = (children) => (
    <aside aria-label="요청 상세" className="tickets-page__inspector-panel sticky top-6 self-start rounded-card bg-surface-2 px-6 py-5">
      {children}
    </aside>
  );

  if (!ticketId) {
    return frame(<EmptyState icon={Wrench} title="요청을 고르세요" description="목록에서 요청을 누르면 내용·첨부·처리 버튼을 여기서 봐요." />);
  }
  if (!ticket) {
    return frame(
      <div>
        {error ? <NoticeBox>{error.status === 404 ? '요청을 찾을 수 없어요.' : error.message}</NoticeBox> : <PageSkeleton variant="text" rows={6} className="py-4" />}
      </div>,
    );
  }

  // 처리 시작·완료는 지금 소유 중인 호실의 요청만(직접 등록한 요청은 소유가 끝나도 취소만 할 수 있다).
  const action = canProcess(ticket) ? getPrimaryTicketAction(ticket) : null;
  const isDone = ticket.status === 'DONE';
  // [임차인과 대화]로 열 대화방: 계약이 있으면 계약 대화방(#303)
  const threadContext = getTicketThreadContext(ticket);
  const change = async (body) => {
    const result = await updateTicket(ticket.id, body);
    if (result.data) {
      setData(result.data);
      onChanged?.(result.data);
    }
  };

  return frame(
    <>
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 truncate pt-1 text-label text-ink-3">{ticket.property?.displayName}</p>
        <button
          type="button"
          aria-label="요청 상세 닫기"
          onClick={onClose}
          className="-mr-3 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-3 hover:bg-surface hover:text-ink"
        >
          <X size={18} />
        </button>
      </div>
      <div className="flex items-center gap-3">
        <TicketPictogram category={ticket.category} done={isDone} />
        <div className="min-w-0">
          <h2 className="break-keep text-section font-bold text-ink">{ticket.title}</h2>
          <TicketStatusText status={ticket.status} />
        </div>
      </div>
      <dl className="mt-4">
        <InfoRow label="분류">{[getTicketCategoryLabel(ticket.category), getRoomLabel(ticket.room)].filter(Boolean).join(' · ')}</InfoRow>
        <InfoRow label="요청">{getRequesterLabel(ticket)}</InfoRow>
        <InfoRow label="요청일">{slashDate(formatTicketDateTime(ticket.createdAt))}</InfoRow>
        {ticket.occurredOn && <InfoRow label="생긴 날">{slashDate(ticket.occurredOn)}</InfoRow>}
        {isDone && getTicketCompletedOn(ticket) && <InfoRow label="완료일">{slashDate(getTicketCompletedOn(ticket))}</InfoRow>}
        {ticket.status === 'CANCELED' && ticket.closedAt && <InfoRow label="취소일">{slashDate(formatTicketDateTime(ticket.closedAt).slice(0, 10))}</InfoRow>}
        {ticket.cost != null && (
          <InfoRow label="비용">
            <span className="font-bold">{formatWon(ticket.cost)}</span>
          </InfoRow>
        )}
      </dl>
      {ticket.resolutionNote && (
        <>
          <SectionLabel>처리 내용</SectionLabel>
          <p className="whitespace-pre-wrap text-body text-ink">{ticket.resolutionNote}</p>
        </>
      )}
      <SectionLabel>{isDone && ticket.requester?.role === 'TENANT' ? '임차인이 보낸 내용' : '내용'}</SectionLabel>
      <p className="whitespace-pre-wrap text-body text-ink">{ticket.description}</p>
      <SectionLabel>
        첨부 <span className="font-num font-normal tabular-nums text-ink-3">{ticket.attachments.length}</span>
      </SectionLabel>
      {ticket.attachments.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2">
          {ticket.attachments.map((attachment) => (
            <li key={attachment.id}>
              <DocumentThumbnail document={attachment} onUnauthorized={onUnauthorized} onOpen={(document) => openPreview(document, ticket.attachments, { resourceType: 'TICKET' })} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-ink-3">첨부가 없어요.</p>
      )}
      {isDone && ticket.cost != null && <p className="mt-3 text-label text-ink-3">비용은 임대인에게만 보여요.</p>}
      {saveError && <NoticeBox className="mt-4">{saveError.message}</NoticeBox>}
      {/* 버튼은 카드 폭 전체(§7-7): 주요(처리 시작·완료 처리) → 보조(임차인과 대화·하우스 로그) → 글자 버튼(요청 취소). */}
      <div className="mt-5 space-y-2">
        {action === 'START' && (
          <Button size="h44" className="w-full" disabled={isSaving} onClick={() => change({ status: 'IN_PROGRESS' })}>
            {isSaving ? '바꾸는 중' : '처리 시작'}
          </Button>
        )}
        {action === 'COMPLETE' && (
          <Button size="h44" className="w-full" disabled={isSaving} onClick={() => onComplete(ticket)}>
            완료 처리
          </Button>
        )}
        {dock && canOpenTicketThread(ticket) && (
          <>
            <Button variant="secondary" size="h44" className="w-full" disabled={dock.isOpening} onClick={() => dock.openContext(threadContext.contextType, threadContext.contextId)}>
              <MessageCircle size={16} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
              임차인과 대화
            </Button>
            {dock.openError?.contextId === threadContext.contextId && <NoticeBox>{THREAD_OPEN_ERROR_TEXT[dock.openError.code] ?? dock.openError.message}</NoticeBox>}
          </>
        )}
        {ticket.historyLogId && (
          <Button variant="secondary" size="h44" className="w-full" onClick={() => onNavigate('logDetail', { logId: ticket.historyLogId })}>
            <ClipboardList size={15} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
            하우스 로그에 남은 기록 보기
          </Button>
        )}
        {canCancelTicket(ticket) && <CancelRow key={ticket.id} busy={isSaving} onCancel={() => change({ status: 'CANCELED' })} />}
      </div>
      {preview}
    </>,
  );
};
