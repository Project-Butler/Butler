import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, MobileFormLayout, MobileShell, PageSkeleton, TicketPictogram } from '@butler/ui';
import { getTicket, patchTicket, postDocumentDownloadUrl } from '@butler/api-client';
import { isUnauthorizedError, toApiError } from '../../shared/apiError';
import { SharedDocuments } from '../../shared/documentViewer/SharedDocuments';
import { getRoomLabel } from '../../shared/room';
import { getTicketCategoryLabel } from '../../shared/ticketLabels';
import { TicketStatusText } from '../../shared/TicketStatusText';
import { TicketChatButton } from '../components/TicketChatButton/TicketChatButton';
import { TicketStepBar } from '../components/TicketStepBar/TicketStepBar';
import { useLoad } from '../hooks/useLoad';
import { useTenantTabs } from '../hooks/useTenantTabs';
import { ticketEditPath, TICKETS_PATH } from '../routes';
import { canChangeTicket, formatTicketDateTime, formatTicketDoneDate, formatTicketShortDate } from '../utils/tickets';

// 앱 C안 흰 카드(design.md §8-3). 테두리·그림자 없음.
const CARD = 'rounded-panel bg-surface p-4';
const CARD_TITLE = 'text-m-label font-semibold text-ink-2';

// 진행 카드 아래 한 줄. 완료는 단계 막대에 완료일이 붙어 따로 적지 않는다.
const STEP_NOTES = { OPEN: '임대인이 확인하면 바뀌어요', IN_PROGRESS: '임대인이 처리하고 있어요' };

// 주제별 흰 카드(docs/24 시안 A-상세): 요청 머리(그림 · 제목 · 분류·방·보낸 때) / 진행 / 처리 내용 / 내용 / 첨부.
const TicketBody = ({ ticket }) => {
  const roomLabel = getRoomLabel(ticket.room);
  const isDone = ticket.status === 'DONE';
  const sentAt = formatTicketDateTime(ticket.createdAt)?.replaceAll('-', '.');
  return (
    <div className="flex flex-col gap-3">
      <section className={CARD}>
        <div className="flex items-center gap-3">
          <TicketPictogram category={ticket.category} done={isDone} size={44} />
          <div className="min-w-0">
            <h1 className="text-[18px] font-bold leading-snug text-ink">{ticket.title}</h1>
            <p className="mt-0.5 text-m-sub text-ink-3">
              {getTicketCategoryLabel(ticket.category)}
              {roomLabel && <> · {roomLabel}</>} · <span className="font-num tabular-nums">{sentAt}</span>
            </p>
          </div>
        </div>
        <p className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-m-sub text-ink-3">
          <span className="min-w-0 truncate">{ticket.property?.displayName}</span>
          <TicketStatusText status={ticket.status} role="TENANT" size="sm" className="text-m-sub" />
        </p>
      </section>

      <section aria-label="진행" className={CARD}>
        <h2 className={CARD_TITLE}>진행</h2>
        {ticket.status === 'CANCELED' ? (
          <p className="mt-2 text-body text-ink-2">
            취소된 요청이에요 · <span className="font-num tabular-nums">{formatTicketShortDate(ticket.closedAt)}</span>
          </p>
        ) : (
          <div className="mt-4">
            <TicketStepBar status={ticket.status} doneLabel={formatTicketDoneDate(ticket)} />
            {STEP_NOTES[ticket.status] && <p className="mt-3 text-center text-m-sub text-ink-3">{STEP_NOTES[ticket.status]}</p>}
          </div>
        )}
      </section>

      {ticket.resolutionNote && (
        <section className={CARD}>
          <h2 className={CARD_TITLE}>처리 내용</h2>
          <p className="mt-1.5 whitespace-pre-line text-body text-ink">{ticket.resolutionNote}</p>
        </section>
      )}

      <section className={CARD}>
        <h2 className={CARD_TITLE}>{isDone ? '내가 보낸 내용' : '내용'}</h2>
        <p className="mt-1.5 whitespace-pre-line text-body text-ink">{ticket.description}</p>
      </section>

      {ticket.attachments?.length > 0 && (
        <SharedDocuments documents={ticket.attachments} fetchUrl={postDocumentDownloadUrl} title="첨부" inlineClassName={CARD} />
      )}
    </div>
  );
};

// 임차인 요청 상세(docs/24 시안 A-상세).
// 접수(OPEN)면 하단 탭 없이 아래 고정 칸에 [고치기](보조) · [임대인과 대화하기](주요), 취소는 위험한 동작이라 본문 아래 글자 버튼.
// 그 밖(처리 중·완료·취소)은 하단 탭이 있는 상세이고, [임대인과 대화하기]는 본문 맨 아래. 처리 비용은 서버가 임차인에게 null로 주므로 보이지 않는다.
export const TicketDetailPage = ({ onUnauthorized }) => {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const tabs = useTenantTabs();
  const ticket = useLoad(`tenant-ticket:${ticketId}`, () => getTicket(ticketId), { onUnauthorized });
  const [confirming, setConfirming] = useState(false);
  const [cancel, setCancel] = useState({ isLoading: false, error: null });

  const goBack = () => (location.key === 'default' ? navigate(TICKETS_PATH, { replace: true }) : navigate(-1));
  const topBar = { title: '요청 상세', onBack: goBack };
  const canChange = ticket.data && canChangeTicket(ticket.data);

  const handleCancel = async () => {
    setCancel({ isLoading: true, error: null });
    try {
      await patchTicket(ticketId, { status: 'CANCELED' });
      setConfirming(false);
      setCancel({ isLoading: false, error: null });
      ticket.refetch();
    } catch (error) {
      if (isUnauthorizedError(error)) {
        onUnauthorized?.();
        return;
      }
      setCancel({ isLoading: false, error: toApiError(error) });
      ticket.refetch();
    }
  };

  const content = (
    <>
      {ticket.isLoading && !ticket.data && <PageSkeleton variant="detail" />}
      {ticket.error && (
        <section className={CARD}>
          <p role="alert" className="text-body text-crit-ink">
            {ticket.error.status === 404 ? '요청을 찾을 수 없어요.' : ticket.error.message}
          </p>
          {ticket.error.status !== 404 && (
            <Button variant="secondary" size="h44" className="mt-3 w-full" onClick={ticket.refetch}>
              다시 불러오기
            </Button>
          )}
        </section>
      )}
      {ticket.data && <TicketBody ticket={ticket.data} />}
      {cancel.error && (
        <p role="alert" className="text-m-sub text-crit-ink">
          {cancel.error.message}
        </p>
      )}
    </>
  );

  if (canChange) {
    const cta = confirming ? (
      <div className="flex w-full flex-col gap-2">
        <p className="text-center text-m-sub text-ink-2">이 요청을 취소할까요? 취소하면 되돌릴 수 없어요.</p>
        <div className="flex gap-2.5">
          <Button variant="secondary" size="h52" className="flex-1" disabled={cancel.isLoading} onClick={() => setConfirming(false)}>
            돌아가기
          </Button>
          <Button variant="secondary" size="h52" className="flex-1 !text-crit-ink" disabled={cancel.isLoading} onClick={handleCancel}>
            {cancel.isLoading ? '취소하는 중' : '요청 취소하기'}
          </Button>
        </div>
      </div>
    ) : (
      <>
        <Button variant="secondary" size="h52" className={ticket.data.contractId ? 'shrink-0 px-6' : 'flex-1'} onClick={() => navigate(ticketEditPath(ticketId))}>
          고치기
        </Button>
        <TicketChatButton ticket={ticket.data} onUnauthorized={onUnauthorized} className="min-w-0 flex-1" />
      </>
    );
    return (
      <MobileFormLayout shell="tenant-form" topBar={topBar} cta={cta}>
        {content}
        {!confirming && (
          <div className="flex flex-col items-center gap-1">
            <button type="button" onClick={() => setConfirming(true)} className="min-h-11 px-3 text-body font-semibold text-crit-ink">
              요청 취소
            </button>
            <p className="text-center text-m-sub text-ink-3">임대인이 처리를 시작하면 고치거나 취소할 수 없어요.</p>
          </div>
        )}
      </MobileFormLayout>
    );
  }

  return (
    <MobileShell shell="tenant" backBar={topBar} tabs={tabs}>
      <div className="flex flex-col gap-3">
        {content}
        {ticket.data && <TicketChatButton ticket={ticket.data} onUnauthorized={onUnauthorized} />}
      </div>
    </MobileShell>
  );
};
