import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, PageSkeleton, TicketPictogram } from '@butler/ui';
import { ChevronLeft } from 'lucide-react';
import { postDocumentDownloadUrl } from '@butler/api-client';
import { StatusMessage } from '../components/StatusMessage/StatusMessage';
import { ROLE_LABEL } from '../constants/labels';
import { useGetAdminTicket } from '../hooks/useGetAdminTicket';
import { formatDateTime } from '../utils/formatDate';
import { SharedDocuments } from '../../shared/documentViewer/SharedDocuments';
import { getTicketCompletedOn } from '../../shared/ticketDates';
import { getRoomLabel } from '../../shared/room';
import { getTicketCategoryLabel } from '../../shared/ticketLabels';
import { TicketStatusText } from '../../shared/TicketStatusText';
import { slashDate } from '../../shared/displayDate';

const InfoRow = ({ label, children }) => (
  <div className="flex gap-4 py-1.5">
    <dt className="w-24 shrink-0 text-body text-ink-3">{label}</dt>
    <dd className="min-w-0 text-body text-ink">{children ?? '-'}</dd>
  </div>
);

// 유지보수(수리·점검 요청) 상세(읽기 전용). 운영자는 처리하지 않는다 — 상태·처리 메모·비용은 그 호실의 활성 소유자만 바꾼다(계약 5장).
// 처리 비용(cost)은 서버가 운영자에게 null로 주므로 보여 주지 않는다.
export const TicketDetailPage = ({ onNavigate, onUnauthorized }) => {
  const { ticketId } = useParams();
  const location = useLocation();
  const routerNavigate = useNavigate();
  const { data: ticket, error, isLoading, refetch } = useGetAdminTicket(ticketId, { onUnauthorized });

  // 다른 화면에서 왔으면 뒤로 가고(목록의 필터·쪽 번호 유지), 주소로 바로 들어왔으면 목록으로 보낸다.
  const goBack = () => (location.key === 'default' ? onNavigate('tickets') : routerNavigate(-1));
  const openAuditLogs = () =>
    onNavigate('auditLogs', undefined, `?${new URLSearchParams({ resourceType: 'TICKET', resourceId: ticketId })}`);

  return (
    <div className="space-y-4">
      <button type="button" onClick={goBack} className="flex items-center gap-1 text-body text-ink-2 hover:text-ink">
        <ChevronLeft size={18} aria-hidden="true" />
        뒤로
      </button>

      {error && (
        <StatusMessage tone="error" onRetry={error.code === 'TICKET_NOT_FOUND' ? undefined : refetch}>
          {error.message}
        </StatusMessage>
      )}
      {isLoading && !ticket && <PageSkeleton variant="detail" />}

      {ticket && (
        <>
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <TicketPictogram category={ticket.category} done={ticket.status === 'DONE'} size={56} />
              <div className="min-w-0">
                <p className="truncate text-body text-ink-3">{ticket.property?.displayName ?? '-'}</p>
                <h2 className="truncate text-h1 font-bold text-ink">{ticket.title}</h2>
                <div className="mt-0.5 flex items-center gap-3">
                  <TicketStatusText status={ticket.status} role="ADMIN" />
                  <span className="font-num text-label text-ink-3">{ticket.id}</span>
                </div>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={openAuditLogs}>
              이 요청의 감사 로그
            </Button>
          </div>

          <div className="grid grid-cols-[minmax(0,1.95fr)_minmax(0,1fr)] items-start gap-7">
            <div className="space-y-7">
              <section aria-label="요청 내용">
                <h3 className="text-section font-bold text-ink">요청 내용</h3>
                <dl className="mt-2">
                  <InfoRow label="분류">{getTicketCategoryLabel(ticket.category)}</InfoRow>
                  <InfoRow label="위치">{getRoomLabel(ticket.room)}</InfoRow>
                  <InfoRow label="요청자">
                    {ticket.requester && (
                      <button
                        type="button"
                        onClick={() => onNavigate('userDetail', { userId: ticket.requester.id })}
                        className="text-accent hover:underline"
                      >
                        {ticket.requester.name}
                      </button>
                    )}
                    {ticket.requester?.role && <span className="ml-2 text-chip text-ink-3">{ROLE_LABEL[ticket.requester.role] ?? ticket.requester.role}</span>}
                  </InfoRow>
                  <InfoRow label="접수">
                    <span className="font-num">{formatDateTime(ticket.createdAt)}</span>
                  </InfoRow>
                  <InfoRow label="계약">
                    {ticket.contractId && (
                      <button
                        type="button"
                        onClick={() => onNavigate('contractDetail', { contractId: ticket.contractId })}
                        className="font-num text-chip text-accent hover:underline"
                      >
                        {ticket.contractId}
                      </button>
                    )}
                  </InfoRow>
                </dl>
                <p className="mt-4 whitespace-pre-wrap rounded-card bg-surface-2 px-4 py-3.5 text-body text-ink">{ticket.description}</p>
              </section>

              {ticket.attachments?.length > 0 && (
                <div className="border-t border-line pt-6">
                  <SharedDocuments documents={ticket.attachments} fetchUrl={postDocumentDownloadUrl} title="첨부" inlineClassName="" photoLayout="whole" viewer="web" resourceType="TICKET" />
                </div>
              )}

              <p className="text-label text-ink-3">마지막 변경 {formatDateTime(ticket.updatedAt)}</p>
            </div>

            <aside aria-label="처리" className="rounded-card bg-surface-2 px-6 py-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-section font-bold text-ink">처리</h3>
                <TicketStatusText status={ticket.status} role="ADMIN" />
              </div>
              <dl className="mt-3">
                <InfoRow label="처리 메모">
                  {ticket.resolutionNote && <span className="whitespace-pre-wrap">{ticket.resolutionNote}</span>}
                </InfoRow>
                <InfoRow label={ticket.status === 'DONE' ? '완료일' : '끝난 시각'}>
                  {ticket.status === 'DONE' ? (
                    getTicketCompletedOn(ticket) && <span className="font-num">{slashDate(getTicketCompletedOn(ticket))}</span>
                  ) : (
                    ticket.closedAt && <span className="font-num">{formatDateTime(ticket.closedAt)}</span>
                  )}
                </InfoRow>
                <InfoRow label="하우스 로그">{ticket.historyLogId ? '완료 요약 기록됨' : null}</InfoRow>
              </dl>
              <p className="mt-4 text-label text-ink-3">처리는 그 호실의 임대인이 해요. 관리자는 보기만 해요.</p>
            </aside>
          </div>
        </>
      )}
    </div>
  );
};
