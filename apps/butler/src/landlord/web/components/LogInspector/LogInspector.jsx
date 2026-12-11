import { useState } from 'react';
import { Button, PageSkeleton } from '@butler/ui';
import { Building2, ClipboardCheck, History, Link2, Lock, Pencil, Search, StickyNote, Wrench, X } from 'lucide-react';
import { splitCompletionAttachments } from '../../../../shared/completionAttachments';
import { getRoomLabel } from '../../../../shared/room';
import { DocumentThumbnail } from '../DocumentThumbnail/DocumentThumbnail';
import { EmptyState } from '../EmptyState/EmptyState';
import { LogPictogram } from '../LogPictogram/LogPictogram';
import { ManagementLogBadges } from '../ManagementLogBadges/ManagementLogBadges';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { useDeleteManagementLog } from '../../hooks/useDeleteManagementLog';
import { useDocumentPreview } from '../../hooks/useDocumentPreview';
import { useGetManagementLog } from '../../hooks/useGetManagementLog';
import { formatWon } from '../../utils/contract';
import { slashDate } from '../../../../shared/displayDate';

export const LOG_TYPE_ICON = { REPAIR: Wrench, INSPECTION: Search, NOTE: StickyNote, TICKET_SUMMARY: ClipboardCheck };

// 이름 · 값 한 줄(회색 카드 안, 아이콘 없이).
const InfoRow = ({ label, children }) => (
  <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] py-1 text-body">
    <dt className="text-ink-3">{label}</dt>
    <dd className="min-w-0 font-num tabular-nums text-ink">{children}</dd>
  </div>
);

const SectionLabel = ({ children }) => <h3 className="mb-1.5 mt-5 text-body font-semibold text-ink-2">{children}</h3>;

// 삭제: [삭제] → 안내 → [취소]·[삭제] 2단계(빨강 없음). 지울 수 있는지는 서버가 준 isDeletable(H-36·H-47).
// isHideOnly(매도 뒤 판 사람의 넘어간 기록)는 내 화면에서만 지운다(H-41).
const DeleteRow = ({ log, onDeleted, onUnauthorized }) => {
  const remove = useDeleteManagementLog({ onUnauthorized });
  const [isConfirming, setIsConfirming] = useState(false);

  const handleDelete = async () => {
    const { data } = await remove.mutate(log.id);
    if (data) onDeleted();
  };

  if (!isConfirming) {
    return (
      <button type="button" onClick={() => setIsConfirming(true)} className="mx-auto block min-h-11 px-3 text-body font-semibold text-ink-3 hover:text-ink">
        {log.isHideOnly ? '내 화면에서 삭제' : '기록 삭제'}
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded-input bg-surface p-3">
      <p className="text-sub text-ink-2">
        {log.isHideOnly ? '내 화면에서만 지워요. 새 임대인에게는 그대로 보여요.' : '이 기록을 삭제할까요? 삭제하면 되돌릴 수 없어요.'}
      </p>
      {remove.error && <NoticeBox>{remove.error.message}</NoticeBox>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={() => setIsConfirming(false)} disabled={remove.isLoading}>
          취소
        </Button>
        <Button size="sm" onClick={handleDelete} disabled={remove.isLoading}>
          {remove.isLoading ? '삭제 중' : '삭제'}
        </Button>
      </div>
    </div>
  );
};

// 하우스 로그 오른쪽 기록 상세(docs/24 시안: 목록 오른쪽 회색 카드, 버튼은 카드 폭 전체). 기록 상세 페이지를 대신한다.
// 수정은 isReadOnly가 아닐 때, 삭제는 isDeletable일 때.
export const LogInspector = ({ logId, onClose, onEdit, onDeleted, onNavigate, onUnauthorized }) => {
  const { data: log, error } = useGetManagementLog(logId, { onUnauthorized });
  // 사진·동영상·PDF는 새 탭 대신 미리보기 팝업으로 연다.
  const { openPreview, preview } = useDocumentPreview({ onUnauthorized });

  const frame = (children) => (
    <aside className="logs-page__inspector-panel sticky top-6 self-start rounded-card bg-surface-2 px-6 py-5" aria-label="기록 상세">
      {children}
    </aside>
  );

  if (!logId) {
    return frame(<EmptyState icon={History} title="기록을 고르세요" description="목록이나 타임라인 점을 누르면 내용·사진·비용을 여기서 봐요." />);
  }
  if (!log) {
    return frame(
      <div>{error ? <NoticeBox>{error.message}</NoticeBox> : <PageSkeleton variant="text" rows={4} />}</div>,
    );
  }

  // 영수증은 사진·영상과 따로 묶는다(영수증은 올린 임대인에게만 오고 다음 소유자에게 넘어가지 않는다).
  const { receipts, media } = splitCompletionAttachments(log.attachments);
  const isFromTicket = log.source?.resourceType === 'TICKET';

  return frame(
    <>
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 truncate pt-1 text-label text-ink-3">{log.property.displayName}</p>
        <button
          type="button"
          aria-label="기록 상세 닫기"
          onClick={onClose}
          className="-mr-3 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-3 hover:bg-surface hover:text-ink"
        >
          <X size={18} />
        </button>
      </div>
      <div className="flex items-center gap-3">
        <LogPictogram type={log.type} />
        <h2 className="min-w-0 break-keep text-section font-bold text-ink">{log.title}</h2>
      </div>
      <div className="mt-2.5">
        <ManagementLogBadges log={log} />
      </div>
      <dl className="mt-4">
        <InfoRow label="날짜">{slashDate(log.occurredOn)}</InfoRow>
        <InfoRow label="방">{getRoomLabel(log.room) ?? '-'}</InfoRow>
        {log.cost != null && (
          <InfoRow label="비용">
            <span className="font-bold">{formatWon(log.cost)}</span>
          </InfoRow>
        )}
      </dl>
      <SectionLabel>내용</SectionLabel>
      <p className={`whitespace-pre-wrap text-body ${log.content ? 'text-ink' : 'text-ink-3'}`}>{log.content || '내용이 없어요.'}</p>
      <SectionLabel>
        {isFromTicket ? '완료 사진·영상' : '사진'} <span className="font-num font-normal tabular-nums text-ink-3">{media.length}</span>
      </SectionLabel>
      {media.length > 0 ? (
        // 다운로드 URL은 패널을 열 때 문서마다 받는다(5분 유효). 사진을 누르면 미리보기 팝업으로 연다.
        <ul className="grid grid-cols-3 gap-2">
          {media.map((attachment) => (
            <li key={attachment.id}>
              <DocumentThumbnail document={attachment} onUnauthorized={onUnauthorized} onOpen={(document) => openPreview(document, media, { resourceType: 'MANAGEMENT_LOG' })} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-ink-3">{isFromTicket ? '사진·영상이 없어요.' : '사진이 없어요.'}</p>
      )}
      {receipts.length > 0 && (
        <>
          <SectionLabel>
            <span className="flex flex-wrap items-center gap-x-2">
              <span>
                영수증 <span className="font-num font-normal tabular-nums text-ink-3">{receipts.length}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-label font-medium text-ink-3">
                <Lock size={12} aria-hidden="true" />
                나만 보기 · 다음 소유자에게 안 넘어가요
              </span>
            </span>
          </SectionLabel>
          <ul className="grid grid-cols-3 gap-2">
            {receipts.map((attachment) => (
              <li key={attachment.id}>
                <DocumentThumbnail document={attachment} onUnauthorized={onUnauthorized} onOpen={(document) => openPreview(document, receipts, { resourceType: 'MANAGEMENT_LOG' })} />
              </li>
            ))}
          </ul>
        </>
      )}
      {log.isReadOnly && (
        <p className="mt-4 text-label text-ink-3">소유가 끝난 호실의 기록, 다른 소유자의 기록, 인증이 끊긴 호실의 호실 이력·자동 기록은 수정할 수 없어요.</p>
      )}
      {/* 버튼은 카드 폭 전체(§7-7): 수정(주요) → 호실 보기(보조) → 기록 삭제(글자 버튼). */}
      <div className="mt-5 space-y-2">
        {!log.isReadOnly && (
          <Button size="h44" className="w-full" onClick={() => onEdit(log.id)}>
            <Pencil size={15} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
            수정
          </Button>
        )}
        {isFromTicket && log.source.resourceId && (
          <Button variant="secondary" size="h44" className="w-full" onClick={() => onNavigate('ticketDetail', { ticketId: log.source.resourceId })}>
            <Link2 size={15} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
            수리 요청 보기
          </Button>
        )}
        <Button variant="secondary" size="h44" className="w-full" onClick={() => onNavigate('propertyDetail', { propertyId: log.propertyId })}>
          <Building2 size={15} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
          호실 보기
        </Button>
        {log.isDeletable && <DeleteRow key={log.id} log={log} onDeleted={onDeleted} onUnauthorized={onUnauthorized} />}
      </div>
      {preview}
    </>,
  );
};
