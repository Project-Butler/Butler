import { useEffect, useState } from 'react';
import { Button, TicketPictogram } from '@butler/ui';
import { getRoomLabel } from '../../../../shared/room';
import { getTicketCategoryLabel } from '../../../../shared/ticketLabels';
import { remainingCount } from '../../../../shared/completionAttachments';
import { todayDateInputValue } from '../../../../shared/ticketDates';
import { useAttachmentUploads } from '../../../../shared/upload/useAttachmentUploads';
import { AttachmentPicker } from '../AttachmentPicker/AttachmentPicker';
import { Modal } from '../../../../shared/Modal/Modal';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { buildDefaultLogTitle, toCompleteBody } from '../../utils/ticketView';
import { slashDate } from '../../../../shared/displayDate';

const MAX_NOTE_LENGTH = 3000;
const MAX_LOG_TITLE_LENGTH = 100;
const FIELD_CLASS = 'w-full rounded-input border border-dash bg-surface px-3.5 text-card-sm text-ink outline-none focus:border-accent focus:ring-1 focus:ring-inset focus:ring-accent disabled:bg-surface-2';

// PC [완료 처리] 팝업(docs/24 2차 시안: 폼 팝업, 위에 요청 요약 한 줄, 미리보기는 하우스 로그 줄 모양). 칸·동작은 시안 v2.2 ⑤, D5 그대로.
// - isVerified: 그 호실 소유 관계가 인증 상태인지(완료 요약이 호실 이력인지 나만 보기인지 안내).
// - extraFields: 본문 아래에 더할 칸. 지금은 쓰지 않는다(제목·완료일·사진·영상·영수증은 이 팝업이 직접 가진다).
// - onSubmit(payload): PATCH 바디({ status: 'DONE', resolutionNote?, cost? })를 받아 { data, error } 를 돌려준다.
export const TicketCompleteModal = ({ ticket, isVerified = false, extraFields = null, onSubmit, onClose, onUnauthorized }) => {
  const defaultTitle = buildDefaultLogTitle(ticket);
  const [form, setForm] = useState({ resolutionNote: '', cost: '', completedOn: todayDateInputValue(), logTitle: defaultTitle });
  const [state, setState] = useState({ isLoading: false, error: null });
  // 사진·영상과 영수증은 합쳐서 10개까지: 서로의 개수만큼 남은 자리를 줄인다.
  const [counts, setCounts] = useState({ media: 0, receipts: 0 });
  const media = useAttachmentUploads([], { onUnauthorized, resourceType: 'MANAGEMENT_LOG', imagePolicy: 'photo', maxCount: remainingCount(counts.receipts) });
  const receipts = useAttachmentUploads([], { onUnauthorized, imagePolicy: 'document', documentType: 'RECEIPT', maxCount: remainingCount(counts.media) });
  useEffect(() => {
    setCounts({ media: media.items.length, receipts: receipts.items.length });
  }, [media.items.length, receipts.items.length]);
  const roomLabel = getRoomLabel(ticket.room);
  const summaryTitle = form.logTitle.trim() || defaultTitle;
  const isTitleAuto = form.logTitle.trim() === defaultTitle;
  const isUploading = media.isUploading || receipts.isUploading;
  const hasFailed = media.hasFailed || receipts.hasFailed;
  const mediaCount = media.documentIds.length;
  const receiptCount = receipts.documentIds.length;

  const handleSubmit = async () => {
    if (state.isLoading || isUploading || hasFailed) return;
    setState({ isLoading: true, error: null });
    const { error } = await onSubmit(toCompleteBody({ ...form, ticket, completionDocumentIds: [...media.documentIds, ...receipts.documentIds] }));
    // 성공하면 쓰는 쪽이 닫는다. 401은 쓰는 쪽 hook 이 로그인으로 보낸다.
    setState({ isLoading: false, error: error ?? null });
  };

  const costDigits = form.cost.replace(/[^0-9]/g, '');
  const costText = costDigits ? Number(costDigits).toLocaleString('ko-KR') : '';

  return (
    <Modal
      title="완료 처리"
      subtitle="처리한 내용을 남기면 하우스 로그에 기록돼요."
      variant="form"
      onClose={onClose}
      footer={
        <>
          <p className="mr-auto text-label text-ink-3">완료하면 이후에는 바꿀 수 없어요.</p>
          <Button variant="secondary" size="h48" className="min-w-[120px]" onClick={onClose} disabled={state.isLoading}>
            닫기
          </Button>
          <Button size="h48" className="min-w-[120px]" onClick={handleSubmit} disabled={state.isLoading || isUploading || hasFailed}>
            {state.isLoading ? '완료 처리 중' : isUploading ? '올리는 중' : '완료 처리'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-btn border border-line px-3.5 py-3">
          <TicketPictogram category={ticket.category} />
          <div className="min-w-0">
            <p className="truncate text-card-sm font-semibold text-ink">{ticket.title}</p>
            <p className="truncate text-label text-ink-3">{[getTicketCategoryLabel(ticket.category), ticket.property?.displayName, roomLabel].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-complete-date" className="text-label font-semibold text-ink">
            완료한 날
          </label>
          <input
            id="ticket-complete-date"
            type="date"
            value={form.completedOn}
            disabled={state.isLoading}
            onChange={(event) => setForm((prev) => ({ ...prev, completedOn: event.target.value }))}
            className={`${FIELD_CLASS} h-12 font-num tabular-nums`}
          />
          <p className="text-label text-ink-3">기본은 오늘이에요. 앞뒤 날짜도 고를 수 있어요.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-complete-title" className="text-label font-semibold text-ink">
            하우스 로그 제목
          </label>
          <div className="relative">
            <input
              id="ticket-complete-title"
              value={form.logTitle}
              maxLength={MAX_LOG_TITLE_LENGTH}
              disabled={state.isLoading}
              onChange={(event) => setForm((prev) => ({ ...prev, logTitle: event.target.value }))}
              className={`${FIELD_CLASS} h-12 ${isTitleAuto ? 'pr-24' : ''}`}
            />
            {isTitleAuto && (
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full bg-surface-2 px-2 py-0.5 text-chip text-ink-3">자동 제목</span>
            )}
          </div>
          <p className="text-label text-ink-3">고치지 않으면 자동 제목 그대로 남아요. 요청 제목(임차인 글)은 하우스 로그에 쓰지 않아요.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-complete-note" className="text-label font-semibold text-ink">
            처리 내용 <span className="font-medium text-ink-3">선택</span>
          </label>
          <textarea
            id="ticket-complete-note"
            value={form.resolutionNote}
            maxLength={MAX_NOTE_LENGTH}
            disabled={state.isLoading}
            placeholder="예) 싱크대 하부 배관 연결부 패킹 교체"
            onChange={(event) => setForm((prev) => ({ ...prev, resolutionNote: event.target.value }))}
            className={`${FIELD_CLASS} min-h-28 py-3`}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-complete-cost" className="text-label font-semibold text-ink">
            비용 <span className="font-medium text-ink-3">선택</span>
          </label>
          <div className="relative">
            <input
              id="ticket-complete-cost"
              inputMode="numeric"
              value={costText}
              disabled={state.isLoading}
              placeholder="0"
              onChange={(event) => setForm((prev) => ({ ...prev, cost: event.target.value }))}
              className={`${FIELD_CLASS} h-12 pr-10 font-num tabular-nums`}
            />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-body text-ink-3">원</span>
          </div>
          <p className="text-label text-ink-3">비용은 임대인에게만 보여요.</p>
        </div>
        <AttachmentPicker uploads={media} label="완료 사진·영상 (선택)" onUnauthorized={onUnauthorized} previewInPopup />
        <div className="flex flex-col gap-1.5">
          <AttachmentPicker uploads={receipts} label="영수증 (선택)" addLabel="영수증 추가" onUnauthorized={onUnauthorized} previewInPopup />
          <p className="text-label text-ink-3">
            <b className="font-semibold text-ink-2">영수증은 나만 봐요.</b> 사진·영상은 호실 이력으로 다음 소유자에게도 넘어가요. 임차인 수리 요청 화면에는 나오지 않아요.
          </p>
        </div>
        {extraFields}
        <div className="rounded-btn bg-surface-2 px-4 py-3.5">
          <p className="text-label font-semibold text-ink-2">하우스 로그에 이렇게 남아요</p>
          <div className="mt-2 flex items-center gap-3">
            <TicketPictogram category={ticket.category} done />
            <p className="min-w-0 flex-1 truncate text-card-sm font-semibold text-ink">{summaryTitle}</p>
            {costDigits && <span className="shrink-0 font-num text-body font-semibold tabular-nums text-ink">{costText}원</span>}
          </div>
          <p className="mt-2 text-label text-ink-2">
            수리 요청 완료{roomLabel ? ` · ${roomLabel}` : ''}
            {form.completedOn ? ` · ${slashDate(form.completedOn.slice(5))}` : ''}
            {mediaCount > 0 ? ` · 사진·영상 ${mediaCount}` : ''}
            {receiptCount > 0 ? ` · 영수증 ${receiptCount}` : ''}:{' '}
            {isVerified ? (
              <>
                인증된 호실이라 <b className="text-ink">호실 이력</b>으로 남고 다음 소유자도 봐요.
              </>
            ) : (
              <>
                <b className="text-ink">나만 보기</b>로 남아요.
              </>
            )}{' '}
            임차인이 쓴 글은 넣지 않아요.
          </p>
        </div>
        {state.error && <NoticeBox>{state.error.message}</NoticeBox>}
      </div>
    </Modal>
  );
};
