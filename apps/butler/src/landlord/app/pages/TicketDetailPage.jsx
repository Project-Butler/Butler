import { useState } from 'react';
import { ChevronRight, Lock } from 'lucide-react';
import { postDocumentDownloadUrl } from '@butler/api-client';
import { Button, MobileFormLayout, PageSkeleton, TicketPictogram } from '@butler/ui';
import { DocumentViewer } from '../../../shared/documentViewer/DocumentViewer';
import { isVideoDocument } from '../../../shared/documentViewer/documentFiles';
import { useDocumentUrls } from '../../../shared/documentViewer/useDocumentUrls';
import { getTicketThreadContext } from '../../../shared/threads/ticketCard';
import { TicketStatusText } from '../../../shared/TicketStatusText';
import { DocumentThumbnail } from '../../web/components/DocumentThumbnail/DocumentThumbnail';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { remainingCount } from '../../../shared/completionAttachments';
import { todayDateInputValue } from '../../../shared/ticketDates';
import { formatAttachmentCount } from '../../../shared/upload/attachment';
import { useAttachmentUploads } from '../../../shared/upload/useAttachmentUploads';
import { AttachmentPicker } from '../../web/components/AttachmentPicker/AttachmentPicker';
import { useGetTicket } from '../../web/hooks/useGetTicket';
import { useOpenThread } from '../../web/hooks/useOpenThread';
import { usePatchTicket } from '../../web/hooks/usePatchTicket';
import { formatUnitLabel } from '../../web/utils/unitAddress';
import { BottomSheet, useBottomSheet } from '../components/BottomSheet/BottomSheet';
import { useGoBack, useGoTo } from '../utils/navigation';
import {
  buildDefaultLogTitle,
  canCancelTicket,
  canOpenTicketThread,
  getPrimaryTicketAction,
  toCompleteBody,
  toTicketRows,
} from '../../web/utils/ticketView';

// 앱 흰 카드(design.md §7-2): 회색 바탕 위 흰 면, 모서리 20, 테두리 없음.
const CARD_CLASS = 'rounded-panel bg-surface';
const TEXTAREA_CLASS =
  'min-h-28 w-full rounded-input border border-dash bg-surface px-3 py-2.5 text-body text-ink outline-none focus:border-accent disabled:bg-surface-2';
const MAX_RESOLUTION_NOTE_LENGTH = 3000;
const MAX_LOG_TITLE_LENGTH = 100;
const INPUT_CLASS =
  'h-12 w-full rounded-input border border-dash bg-surface px-3.5 text-body text-ink outline-none focus:border-accent disabled:bg-surface-2';

// 완료 처리: 처리 내용(선택)·비용(선택)을 적고 DONE 으로 바꾼다. 완료되면 서버가 하우스 로그(TICKET_SUMMARY)를 자동으로 남긴다.
// onSubmit(body)는 바뀐 요청(실패면 null)을 돌려준다. 성공하면 시트가 내려간 뒤 onDone(바뀐 요청)을 부른다.
const CompleteSheet = ({ ticket, isSubmitting, error, onSubmit, onDone, onClose, onUnauthorized }) => {
  const sheet = useBottomSheet();
  const defaultTitle = buildDefaultLogTitle(ticket);
  const [completedOn, setCompletedOn] = useState(() => todayDateInputValue());
  const [logTitle, setLogTitle] = useState(defaultTitle);
  const [resolutionNote, setResolutionNote] = useState('');
  const [cost, setCost] = useState('');
  // 사진·동영상과 영수증은 합쳐서 10개까지: 한쪽이 찬 만큼 다른 쪽 한도가 줄어든다.
  const [mediaCount, setMediaCount] = useState(0);
  const [receiptCount, setReceiptCount] = useState(0);
  const media = useAttachmentUploads([], { onUnauthorized, resourceType: 'MANAGEMENT_LOG', imagePolicy: 'photo', maxCount: remainingCount(receiptCount) });
  const receipts = useAttachmentUploads([], { onUnauthorized, documentType: 'RECEIPT', imagePolicy: 'document', maxCount: remainingCount(mediaCount) });
  if (mediaCount !== media.items.length) setMediaCount(media.items.length);
  if (receiptCount !== receipts.items.length) setReceiptCount(receipts.items.length);
  const isUploading = media.isUploading || receipts.isUploading;
  const hasFailed = media.hasFailed || receipts.hasFailed;
  const isBusy = isSubmitting || isUploading;

  return (
    <BottomSheet label="완료 처리" onClose={onClose} sheet={sheet}>
      <form
        noValidate
        className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto"
        onSubmit={async (event) => {
          event.preventDefault();
          const updated = await onSubmit(
            toCompleteBody({
              resolutionNote,
              cost,
              completedOn,
              logTitle,
              ticket,
              completionDocumentIds: [...media.documentIds, ...receipts.documentIds],
            }),
          );
          if (updated) sheet.close(() => onDone(updated));
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-completed-on" className="text-m-label font-semibold text-ink">
            완료한 날
          </label>
          <input
            id="ticket-completed-on"
            type="date"
            value={completedOn}
            disabled={isSubmitting}
            onChange={(event) => setCompletedOn(event.target.value)}
            className={`${INPUT_CLASS} font-num tabular-nums`}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-log-title" className="flex items-center gap-1.5 text-m-label font-semibold text-ink">
            하우스 로그 제목
            {logTitle === defaultTitle && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-chip font-medium text-ink-3">자동 제목</span>}
          </label>
          <input
            id="ticket-log-title"
            value={logTitle}
            maxLength={MAX_LOG_TITLE_LENGTH}
            disabled={isSubmitting}
            onChange={(event) => setLogTitle(event.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-resolution-note" className="text-m-label font-semibold text-ink">
            처리 내용 <span className="font-medium text-ink-3">선택</span>
          </label>
          <textarea
            id="ticket-resolution-note"
            value={resolutionNote}
            maxLength={MAX_RESOLUTION_NOTE_LENGTH}
            disabled={isSubmitting}
            onChange={(event) => setResolutionNote(event.target.value)}
            placeholder="예) 보일러 순환 펌프 교체"
            className={TEXTAREA_CLASS}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-cost" className="text-m-label font-semibold text-ink">
            비용 <span className="font-medium text-ink-3">선택</span>
          </label>
          <div className="flex h-12 items-center gap-2 rounded-input border border-dash bg-surface px-3.5 focus-within:border-accent">
            <input
              id="ticket-cost"
              inputMode="numeric"
              value={cost}
              disabled={isSubmitting}
              onChange={(event) => setCost(event.target.value.replace(/[^0-9]/g, ''))}
              placeholder="0"
              className="min-w-0 flex-1 bg-transparent font-num text-num-body tabular-nums text-ink outline-none"
            />
            <span className="text-m-sub text-ink-3">원</span>
          </div>
          <p className="text-m-sub text-ink-3">비용은 임대인에게만 보여요.</p>
        </div>
        <AttachmentPicker uploads={media} label="사진·동영상 (선택)" disabled={isSubmitting} onUnauthorized={onUnauthorized} />
        <AttachmentPicker uploads={receipts} label="영수증 (선택)" addLabel="영수증 추가" disabled={isSubmitting} onUnauthorized={onUnauthorized} />
        <p className="flex items-center gap-1.5 text-m-sub text-ink-3">
          <Lock size={12} aria-hidden="true" />
          영수증은 나만 볼 수 있어요. 완료하면 이후에는 바꿀 수 없어요.
        </p>
        {error && <NoticeBox>{error}</NoticeBox>}
        <div className="flex gap-2.5">
          <Button variant="secondary" size="h52" onClick={() => sheet.close(onClose)} disabled={isSubmitting}>
            닫기
          </Button>
          <Button type="submit" size="h52" className="flex-1" disabled={isBusy || hasFailed}>
            {isSubmitting ? '처리 중' : isUploading ? '올리는 중' : '완료 처리'}
          </Button>
        </div>
      </form>
    </BottomSheet>
  );
};

// onConfirm()은 바뀐 요청(실패면 null)을 돌려준다. 성공하면 시트가 내려간 뒤 onDone(바뀐 요청)을 부른다.
const CancelSheet = ({ isSubmitting, error, onConfirm, onDone, onClose }) => {
  const sheet = useBottomSheet();
  const handleConfirm = async () => {
    const updated = await onConfirm();
    if (updated) sheet.close(() => onDone(updated));
  };
  return (
    <BottomSheet label="요청 취소" onClose={onClose} sheet={sheet}>
      <p className="text-body text-ink-2">이 요청을 취소할까요? 취소한 요청은 다시 열 수 없어요.</p>
      {error && <NoticeBox>{error}</NoticeBox>}
      <div className="flex gap-2.5">
        <Button variant="secondary" size="h52" className="flex-1" onClick={() => sheet.close(onClose)} disabled={isSubmitting}>
          닫기
        </Button>
        <Button size="h52" className="flex-1" onClick={handleConfirm} disabled={isSubmitting}>
          {isSubmitting ? '취소 중' : '요청 취소'}
        </Button>
      </div>
    </BottomSheet>
  );
};

// 임대인 앱 수리·점검 요청 상세(docs/24 시안 A-상세: 주제별 흰 카드 + 하단 고정 바). 하단에 대화하기·처리 시작/완료 처리.
// openComplete: 목록의 [완료 처리]로 들어오면 완료 시트를 바로 연다.
export const TicketDetailPage = ({ ticketId, openComplete = false, onUnauthorized }) => {
  const goTo = useGoTo();
  const goBack = useGoBack('tickets');
  const { data: ticket, error, setData } = useGetTicket(ticketId, { onUnauthorized });
  const { updateTicket, isLoading: isUpdating } = usePatchTicket({ onUnauthorized });
  const { openThread, isLoading: isOpening } = useOpenThread({ onUnauthorized });
  const [sheet, setSheet] = useState(openComplete ? 'complete' : null);
  const [actionError, setActionError] = useState(null);
  // 동영상 첨부는 새 탭(MOV는 브라우저가 내려받아 버린다) 대신 공용 뷰어에서 재생한다.
  const [playing, setPlaying] = useState(null);
  const urls = useDocumentUrls(postDocumentDownloadUrl);

  if (!ticket) {
    return (
      <MobileFormLayout shell="landlord-app-detail" topBar={{ title: '수리·점검', onBack: goBack }}>
        {error ? (
          <NoticeBox>{error.message}</NoticeBox>
        ) : (
          <PageSkeleton variant="detail" />
        )}
      </MobileFormLayout>
    );
  }

  const action = getPrimaryTicketAction(ticket);
  const canChat = canOpenTicketThread(ticket);
  const busy = isUpdating || isOpening;
  // 이미 끝난 요청이면 목록에서 들고 온 완료 시트를 열지 않는다.
  const openSheet = action === 'COMPLETE' || sheet === 'cancel' ? sheet : null;

  const closeSheet = () => {
    setSheet(null);
    setActionError(null);
  };

  // 시트에서 부른다. 바뀐 요청을 돌려주고, 화면 반영(handleSheetDone)은 시트가 내려간 뒤에 한다(먼저 반영하면 완료된 요청이라 시트가 바로 사라진다).
  const patch = async (body) => {
    setActionError(null);
    const result = await updateTicket(ticket.id, body);
    if (result.error) {
      setActionError(result.error.message);
      return null;
    }
    return result.data ?? null;
  };

  const handleSheetDone = (updated) => {
    setData(updated);
    setSheet(null);
  };

  // [처리 시작]은 시트 없이 바로 반영한다.
  const handleStart = async () => {
    const updated = await patch({ status: 'IN_PROGRESS' });
    if (updated) setData(updated);
  };

  const handleChat = async () => {
    setActionError(null);
    const { contextType, contextId } = getTicketThreadContext(ticket);
    const result = await openThread(contextType, contextId);
    if (result.error) setActionError(result.error.message);
    else if (result.data) goTo('thread', { threadId: result.data.id });
  };

  const rows = toTicketRows(ticket);

  return (
    <MobileFormLayout
      shell="landlord-app-detail"
      topBar={{ title: '수리·점검', onBack: goBack }}
      overlay={
        openSheet === 'complete' ? (
          <CompleteSheet ticket={ticket} isSubmitting={isUpdating} error={actionError} onSubmit={patch} onDone={handleSheetDone} onClose={closeSheet} onUnauthorized={onUnauthorized} />
        ) : openSheet === 'cancel' ? (
          <CancelSheet
            isSubmitting={isUpdating}
            error={actionError}
            onConfirm={() => patch({ status: 'CANCELED' })}
            onDone={handleSheetDone}
            onClose={closeSheet}
          />
        ) : null
      }
      cta={
        (canChat || action) && (
          <>
            {canChat && (
              <Button variant="secondary" size="h52" className={action ? '' : 'flex-1'} disabled={busy} onClick={handleChat}>
                대화하기
              </Button>
            )}
            {action === 'START' && (
              <Button size="h52" className="flex-1" disabled={busy} onClick={handleStart}>
                {isUpdating ? '처리 중' : '처리 시작'}
              </Button>
            )}
            {action === 'COMPLETE' && (
              <Button size="h52" className="flex-1" disabled={busy} onClick={() => setSheet('complete')}>
                완료 처리
              </Button>
            )}
          </>
        )
      }
    >
      {actionError && !openSheet && <NoticeBox>{actionError}</NoticeBox>}

      <section aria-label="요청 내용" className={`${CARD_CLASS} flex flex-col gap-3 px-4 py-4`}>
        <div className="flex items-center gap-3">
          <TicketPictogram category={ticket.category} done={ticket.status === 'DONE'} size={44} />
          <div className="min-w-0">
            <h2 className="text-section font-bold text-ink">{ticket.title}</h2>
            <p className="truncate text-m-label text-ink-3">
              {ticket.property.complex.name} {formatUnitLabel(ticket.property.buildingNo, ticket.property.unitNo)}
            </p>
          </div>
        </div>
        <TicketStatusText status={ticket.status} />
        <p className="whitespace-pre-wrap text-card-sm text-ink">{ticket.description}</p>
      </section>

      <section aria-label="요청 정보" className={`${CARD_CLASS} px-4`}>
        <dl>
          {rows.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
              <dt className="shrink-0 text-m-label text-ink-3">{row.label}</dt>
              <dd className={`min-w-0 text-right text-body text-ink ${row.numeric ? 'font-num tabular-nums' : ''}`}>{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {ticket.resolutionNote && (
        <section aria-label="처리 내용" className={`${CARD_CLASS} flex flex-col gap-1.5 p-4`}>
          <h2 className="text-section font-bold text-ink">처리 내용</h2>
          <p className="whitespace-pre-wrap text-body text-ink">{ticket.resolutionNote}</p>
        </section>
      )}

      {ticket.attachments.length > 0 && (
        // 동영상이 섞이면 '첨부 n개'. 동영상 칸은 누르면 새 탭에서 재생한다(DocumentThumbnail).
        <section aria-label="첨부" className={`${CARD_CLASS} flex flex-col gap-2 px-4 py-3`}>
          <h2 className="text-section font-bold text-ink">{formatAttachmentCount(ticket.attachments)}</h2>
          <ul className="grid grid-cols-3 gap-2">
            {ticket.attachments.map((document) => (
              <li key={document.id}>
                <DocumentThumbnail
                  document={document}
                  onUnauthorized={onUnauthorized}
                  onOpen={isVideoDocument(document) ? () => setPlaying(document) : undefined}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {ticket.historyLogId && (
        <button
          type="button"
          onClick={() => goTo('logDetail', { logId: ticket.historyLogId })}
          className={`${CARD_CLASS} flex items-center justify-between gap-2 px-4 py-3.5 text-left text-card-sm font-medium text-ink`}
        >
          하우스 로그에 남은 기록 보기
          <ChevronRight size={16} strokeWidth={1.8} className="text-slot" aria-hidden="true" />
        </button>
      )}

      {canCancelTicket(ticket) && (
        <button type="button" disabled={busy} onClick={() => setSheet('cancel')} className="min-h-11 self-center px-3 text-m-label font-semibold text-ink-3 disabled:opacity-50">
          요청 취소
        </button>
      )}
      {playing && <DocumentViewer documents={[playing]} urls={urls} onClose={() => setPlaying(null)} />}
    </MobileFormLayout>
  );
};
