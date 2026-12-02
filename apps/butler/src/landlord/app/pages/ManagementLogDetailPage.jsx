import { ChevronRight, Lock } from 'lucide-react';
import { PageSkeleton } from '@butler/ui';
import { splitCompletionAttachments } from '../../../shared/completionAttachments';
import { getRoomLabel } from '../../../shared/room';
import { DocumentThumbnail } from '../../web/components/DocumentThumbnail/DocumentThumbnail';
import { LogPictogram } from '../../web/components/LogPictogram/LogPictogram';
import { ManagementLogBadges } from '../../web/components/ManagementLogBadges/ManagementLogBadges';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useDocumentPreview } from '../../web/hooks/useDocumentPreview';
import { useGetManagementLog } from '../../web/hooks/useGetManagementLog';
import { formatWon } from '../../web/utils/contract';
import { getLogTypeLabel } from '../../web/utils/managementLog';
import { AppTabShell } from '../components/AppTabShell/AppTabShell';
import { useGoBack, useGoTo } from '../utils/navigation';

// 앱 흰 카드(design.md §7-2): 회색 바탕 위 흰 면, 모서리 20, 테두리 없음.
const CARD_CLASS = 'rounded-panel bg-surface px-4 py-3.5';

const InfoRow = ({ label, children }) => (
  <div className="grid grid-cols-[4rem_minmax(0,1fr)] py-1 text-body">
    <dt className="text-ink-3">{label}</dt>
    <dd className="min-w-0 font-num tabular-nums text-ink">{children}</dd>
  </div>
);

// 임대인 앱 하우스 로그 기록 상세(docs/24 시안 A-상세, 새로 만듦 — 전에는 '준비 중').
// 보기만 한다: 하우스 로그는 앱에서 고치거나 지우지 않는다(수정·삭제는 웹). 하단 탭은 그대로 둔다(빼는 것은 A-전체 화면뿐).
export const ManagementLogDetailPage = ({ logId, onUnauthorized }) => {
  const goTo = useGoTo();
  const goBack = useGoBack('logs');
  const { data: log, error } = useGetManagementLog(logId, { onUnauthorized });
  // 사진·동영상·PDF는 공용 미리보기 팝업으로 연다(웹 기록 상세와 같다).
  const { openPreview, preview } = useDocumentPreview({ onUnauthorized });
  const { receipts, media } = splitCompletionAttachments(log?.attachments);
  const isTicketLog = log?.source?.resourceType === 'TICKET' && Boolean(log.source.resourceId);

  return (
    <AppTabShell backBar={{ title: '기록', onBack: goBack }}>
      {!log ? (
        error ? (
          <NoticeBox>{error.status === 404 ? '기록을 찾을 수 없어요.' : error.message}</NoticeBox>
        ) : (
          <PageSkeleton variant="detail" />
        )
      ) : (
        <div className="flex flex-col gap-3">
          <section aria-label="기록" className={CARD_CLASS}>
            <div className="flex items-center gap-3">
              <LogPictogram type={log.type} size={44} />
              <div className="min-w-0">
                <h2 className="text-section font-bold text-ink">{log.title}</h2>
                <p className="truncate font-num text-m-label tabular-nums text-ink-3">
                  {log.property.displayName} · {log.occurredOn}
                </p>
              </div>
            </div>
            <div className="mt-3">
              <ManagementLogBadges log={log} />
            </div>
            <dl className="mt-3">
              <InfoRow label="구분">{[getLogTypeLabel(log.type), getRoomLabel(log.room)].filter(Boolean).join(' · ')}</InfoRow>
              {log.cost != null && (
                <InfoRow label="비용">
                  <span className="font-bold">{formatWon(log.cost)}</span>
                </InfoRow>
              )}
            </dl>
          </section>

          <section aria-label="내용" className={CARD_CLASS}>
            <h2 className="pb-1.5 text-section font-bold text-ink">내용</h2>
            <p className={`whitespace-pre-wrap text-card-sm ${log.content ? 'text-ink' : 'text-ink-3'}`}>{log.content || '내용이 없어요.'}</p>
            {!isTicketLog && log.attachments.length > 0 && (
              <ul className="mt-3 grid grid-cols-3 gap-2">
                {log.attachments.map((attachment) => (
                  <li key={attachment.id}>
                    <DocumentThumbnail document={attachment} onUnauthorized={onUnauthorized} onOpen={(document) => openPreview(document, log.attachments)} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {isTicketLog && log.attachments.length > 0 && (
            <section aria-label="완료 사진·영수증" className={CARD_CLASS}>
              <h2 className="pb-1.5 text-section font-bold text-ink">완료 사진·영수증</h2>
              {media.length > 0 && (
                <ul className="grid grid-cols-3 gap-2">
                  {media.map((attachment) => (
                    <li key={attachment.id}>
                      <DocumentThumbnail document={attachment} onUnauthorized={onUnauthorized} onOpen={(document) => openPreview(document, media)} />
                    </li>
                  ))}
                </ul>
              )}
              {receipts.length > 0 && (
                <ul className={media.length > 0 ? 'mt-3' : ''}>
                  {receipts.map((attachment) => (
                    <li key={attachment.id} className="flex items-center justify-between gap-2 border-b border-line py-2.5 last:border-b-0">
                      <button type="button" onClick={() => openPreview(attachment, receipts)} className="min-w-0 truncate text-left text-card-sm font-medium text-ink">
                        {attachment.fileName}
                      </button>
                      <span className="flex shrink-0 items-center gap-1 text-m-sub text-ink-3">
                        <Lock size={12} aria-hidden="true" />
                        나만 보기
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {isTicketLog && (
            <button
              type="button"
              onClick={() => goTo('ticketDetail', { ticketId: log.source.resourceId })}
              className={`${CARD_CLASS} flex items-center justify-between gap-2 text-left text-card-sm font-medium text-ink`}
            >
              수리 요청 보기
              <ChevronRight size={16} strokeWidth={1.8} className="text-slot" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => goTo('propertyDetail', { propertyId: log.propertyId })}
            className={`${CARD_CLASS} flex items-center justify-between gap-2 text-left text-card-sm font-medium text-ink`}
          >
            호실 보기
            <ChevronRight size={16} strokeWidth={1.8} className="text-slot" aria-hidden="true" />
          </button>
          <p className="px-1 text-m-label text-ink-3">기록 수정·삭제는 PC 하우스 로그에서 할 수 있어요.</p>
        </div>
      )}
      {preview}
    </AppTabShell>
  );
};
