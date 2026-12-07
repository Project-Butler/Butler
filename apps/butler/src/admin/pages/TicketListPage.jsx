import { useSearchParams } from 'react-router-dom';
import { FilterChip, Pagination, Skeleton } from '@butler/ui';
import { StatusMessage } from '../components/StatusMessage/StatusMessage';
import { FLAT_TBODY_CLASS, FLAT_TD_CLASS, flatThClass, TableSkeleton } from '../components/TableSkeleton/TableSkeleton';
import { ROLE_LABEL } from '../constants/labels';
import { useGetAdminTicketList } from '../hooks/useGetAdminTicketList';
import { formatDateTime } from '../utils/formatDate';
import { getRoomLabel } from '../../shared/room';
import { TicketStatusText } from '../../shared/TicketStatusText';
import { getTicketCategoryLabel, getTicketStatusLabel, TICKET_CATEGORY_OPTIONS } from '../../shared/ticketLabels';

const PAGE_SIZE = 20;
// 아래 표와 같은 열(불러오는 동안의 뼈대). 머리글을 바꾸면 여기도 같이 바꾼다. 분류·위치, 요청자 칸이 두 줄이라 행 높이는 37px.
const COLUMNS = [
  { label: '호실', width: 'w-28' },
  { label: '제목', width: 'w-44' },
  { label: '분류 · 위치', width: 'w-14', lines: 2 },
  { label: '요청자', width: 'w-16', lines: 2 },
  { label: '상태', width: 'w-12' },
  { label: '접수', width: 'w-28' },
];
const STATUS_OPTIONS = [
  { value: '', label: '전체' },
  ...['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELED'].map((value) => ({ value, label: getTicketStatusLabel(value, 'ADMIN') })),
];
const CATEGORY_OPTIONS = [{ value: '', label: '전체' }, ...TICKET_CATEGORY_OPTIONS];

// 유지보수(수리·점검 요청) 목록. 읽기 전용 — 처리(상태·처리 메모·비용)는 그 호실의 활성 소유자만 한다(계약 5장).
// 상태·분류 필터와 쪽 번호는 URL 쿼리에 둔다(대시보드의 '요청 접수'가 ?status=OPEN으로 들어온다).
export const TicketListPage = ({ onNavigate, onUnauthorized }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? '';
  const category = searchParams.get('category') ?? '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const { data, error, isLoading, refetch } = useGetAdminTicketList({ status, category, page, size: PAGE_SIZE }, { onUnauthorized });

  // 필터를 바꾸면 쪽 번호는 처음으로 돌린다.
  const updateParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries({ page: undefined, ...changes }).forEach(([key, value]) => {
      if (value) next.set(key, String(value));
      else next.delete(key);
    });
    setSearchParams(next);
  };

  const totalPages = data ? Math.ceil(data.meta.total / data.meta.size) : 0;

  const lastColumn = COLUMNS.length - 1;

  return (
    <div className="space-y-4">
      {/* 거르기는 종류마다 한 줄(docs/33 #409 B안, 임대인 유지보수 요청 #388과 같은 모양). 총 건수는 첫 줄 오른쪽. */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="처리 상태" className="flex flex-wrap items-center gap-2">
            {STATUS_OPTIONS.map((option) => (
              <FilterChip key={option.value} selected={status === option.value} onClick={() => updateParams({ status: option.value })}>
                {option.label}
              </FilterChip>
            ))}
          </div>
          <span className="ml-auto font-num text-body text-ink-3">
            {data ? `총 ${data.meta.total.toLocaleString('ko-KR')}건` : isLoading && <Skeleton className="h-4 w-16" />}
          </span>
        </div>
        <div role="group" aria-label="분류" className="flex flex-wrap items-center gap-2">
          {CATEGORY_OPTIONS.map((option) => (
            <FilterChip key={option.value} selected={category === option.value} onClick={() => updateParams({ category: option.value })}>
              {option.label}
            </FilterChip>
          ))}
        </div>
      </div>

      <div>
        {error && (
          <StatusMessage tone="error" onRetry={refetch}>
            {error.message}
          </StatusMessage>
        )}
        {isLoading && !data && <TableSkeleton flat columns={COLUMNS} rows={PAGE_SIZE} rowHeight={37} />}
        {data && data.items.length === 0 && <StatusMessage>조건에 맞는 요청이 없습니다.</StatusMessage>}
        {data && data.items.length > 0 && (
          <table className="w-full border-separate border-spacing-0 text-body">
            <thead>
              <tr className="text-left">
                {COLUMNS.map((column, index) => (
                  <th key={column.label} className={flatThClass(index, lastColumn)}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={FLAT_TBODY_CLASS}>
              {data.items.map((ticket) => (
                <tr key={ticket.id} className="hover:bg-surface-2">
                  <td className={`${FLAT_TD_CLASS} text-ink-2`}>{ticket.property?.displayName ?? '-'}</td>
                  <td className={FLAT_TD_CLASS}>
                    <button
                      type="button"
                      onClick={() => onNavigate('ticketDetail', { ticketId: ticket.id })}
                      className="block max-w-xs truncate text-left font-semibold text-ink hover:underline"
                    >
                      {ticket.title}
                    </button>
                  </td>
                  <td className={FLAT_TD_CLASS}>
                    <span className="block text-ink">{getTicketCategoryLabel(ticket.category)}</span>
                    <span className="block text-chip text-ink-3">{getRoomLabel(ticket.room) ?? '-'}</span>
                  </td>
                  <td className={FLAT_TD_CLASS}>
                    <span className="block text-ink">{ticket.requester?.name ?? '-'}</span>
                    {ticket.requester?.role && (
                      <span className="block text-chip text-ink-3">{ROLE_LABEL[ticket.requester.role] ?? ticket.requester.role}</span>
                    )}
                  </td>
                  <td className={FLAT_TD_CLASS}>
                    <TicketStatusText status={ticket.status} role="ADMIN" />
                  </td>
                  <td className={`${FLAT_TD_CLASS} font-num text-ink-3`}>{formatDateTime(ticket.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="text-label text-ink-3">임차인·임대인이 올린 수리·점검 요청을 봅니다. 처리는 그 호실의 임대인이 합니다.</p>

      <Pagination page={page} totalPages={totalPages} onChange={(next) => updateParams({ page: next })} />
    </div>
  );
};
