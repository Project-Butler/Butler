import { Fragment, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, FilterChip } from '@butler/ui';
import { FIELD_CLASS, SearchField } from '../components/SearchField/SearchField';
import { StatusMessage } from '../components/StatusMessage/StatusMessage';
import { FLAT_TBODY_CLASS, FLAT_TD_CLASS, flatThClass, TableSkeleton } from '../components/TableSkeleton/TableSkeleton';
import { AUDIT_ACTION_LABEL, AUDIT_RESOURCE_TYPE_LABEL } from '../constants/labels';
import { useGetAdminAuditLogList } from '../hooks/useGetAdminAuditLogList';
import { formatDateTime } from '../utils/formatDate';

const PAGE_SIZE = 30;
// 아래 표와 같은 열(불러오는 동안의 뼈대). 머리글을 바꾸면 여기도 같이 바꾼다. 대상 칸이 두 줄(종류 + ID)이라 행 높이는 31px.
const COLUMNS = [
  { label: '시각', width: 'w-28' },
  { label: '액션', width: 'w-20' },
  { label: '대상', width: 'w-16', lines: 2 },
  { label: '수행자', width: 'w-20' },
  { label: '요약', width: 'w-48' },
];
const FILTER_KEYS = ['action', 'resourceType', 'resourceId', 'actorId', 'from', 'to'];
const DAY_MS = 24 * 60 * 60 * 1000;

// 'YYYY-MM-DD'(KST 달력) → 그날 0시(KST)의 ISO 시각. to는 서버에서 "그 시각 미만"이라 다음 날 0시를 보낸다.
const toKstStartIso = (date, addDays = 0) => {
  if (!date) return undefined;
  const start = new Date(`${date}T00:00:00+09:00`);
  return Number.isNaN(start.getTime()) ? undefined : new Date(start.getTime() + addDays * DAY_MS).toISOString();
};

const shortId = (id) => (id ? `${id.slice(0, 8)}…` : '-');

const RESOURCE_TYPE_OPTIONS = [
  { value: '', label: '전체' },
  ...Object.entries(AUDIT_RESOURCE_TYPE_LABEL).map(([value, label]) => ({
    value,
    label,
  })),
];
// 요약 칸은 길어 줄을 바꿀 수 있다. 낱말 중간에서는 끊지 않는다.
const WRAP_TD_CLASS = `${FLAT_TD_CLASS.replace('whitespace-nowrap ', '')} break-keep`;

const JsonBlock = ({ label, value }) => (
  <div className="min-w-0 flex-1">
    <p className="text-chip font-medium text-ink-3">{label}</p>
    <pre className="mt-1 overflow-x-auto rounded-btn bg-surface-2 p-3 font-num text-chip text-ink-2">
      {value == null ? '-' : JSON.stringify(value, null, 2)}
    </pre>
  </div>
);

// 감사 로그(docs/34 #412, 인증 시도 #409와 같은 거르기). 최근 순 커서 방식이라 쪽 번호 대신 "더 보기"로 이어 읽는다.
// 거르기는 URL 쿼리에 둔다. 대상 종류 칩·액션·기간은 고르면 바로, 대상 ID·수행자 ID는 [찾기]·Enter로 함께 건다.
// 따로 된 초기화는 없다 — 칩은 '전체', 액션은 '전체', 기간은 날짜 칸을 비우고, ID는 칸 안 [×]로 각자 푼다.
// 다른 화면에서 ?resourceType=&resourceId= 로 들어오면 그 값이 칸에 채워진다. 감사 로그는 수정·삭제할 수 없다(api-contract.md 8장).
export const AuditLogPage = ({ onNavigate, onUnauthorized }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const applied = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) ?? '']));
  const [idInput, setIdInput] = useState({
    resourceId: applied.resourceId,
    actorId: applied.actorId,
  });
  const [expandedId, setExpandedId] = useState(null);

  const { data, error, isLoading, isLoadingMore, isPlaceholderData, loadMore, refetch } = useGetAdminAuditLogList(
    {
      action: applied.action || undefined,
      resourceType: applied.resourceType || undefined,
      resourceId: applied.resourceId || undefined,
      actorId: applied.actorId || undefined,
      from: toKstStartIso(applied.from),
      to: toKstStartIso(applied.to, 1),
      size: PAGE_SIZE,
    },
    { onUnauthorized },
  );

  // 바꾼 값만 URL에 반영하고 나머지 거르기는 둔다. 거르기가 바뀌면 펼친 줄을 접는다.
  const updateFilters = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      const trimmed = value?.trim();
      if (trimmed) next.set(key, trimmed);
      else next.delete(key);
    });
    setExpandedId(null);
    setSearchParams(next);
  };

  const handleIdSubmit = (event) => {
    event.preventDefault();
    updateFilters(idInput);
  };

  const clearId = (key) => () => {
    setIdInput((prev) => ({ ...prev, [key]: '' }));
    updateFilters({ [key]: '' });
  };

  const lastColumn = COLUMNS.length - 1;

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div role="group" aria-label="대상 종류" className="flex flex-wrap gap-2">
          {RESOURCE_TYPE_OPTIONS.map((option) => (
            <FilterChip
              key={option.value}
              selected={applied.resourceType === option.value}
              onClick={() => updateFilters({ resourceType: option.value })}
            >
              {option.label}
            </FilterChip>
          ))}
        </div>

        {/* 액션·기간과 ID 칸을 한 줄에 둔다. ID 칸은 오른쪽에 붙이고, 창이 좁으면 묶음째 다음 줄로 내려간다(#471).
            칩이 아홉 개라 칩 줄에는 함께 두지 않는다. */}
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${FIELD_CLASS} w-60 px-3`}>
            <span className="sr-only">액션</span>
            <select
              value={applied.action}
              onChange={(event) => updateFilters({ action: event.target.value })}
              className="h-full w-full bg-transparent outline-none"
            >
              <option value="">액션 · 전체</option>
              {Object.entries(AUDIT_ACTION_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className={`${FIELD_CLASS} w-44 px-3`}>
            <span className="sr-only">시작일</span>
            <input
              type="date"
              value={applied.from}
              max={applied.to || undefined}
              onChange={(event) => updateFilters({ from: event.target.value })}
              className="h-full w-full bg-transparent font-num outline-none"
            />
          </label>
          <span aria-hidden="true" className="text-ink-3">
            ~
          </span>
          <label className={`${FIELD_CLASS} w-44 px-3`}>
            <span className="sr-only">종료일</span>
            <input
              type="date"
              value={applied.to}
              min={applied.from || undefined}
              onChange={(event) => updateFilters({ to: event.target.value })}
              className="h-full w-full bg-transparent font-num outline-none"
            />
          </label>

          <form onSubmit={handleIdSubmit} role="search" className="ml-auto flex flex-wrap items-center gap-2">
            <SearchField
              label="대상 ID"
              placeholder="대상 ID (UUID)"
              value={idInput.resourceId}
              onChange={(value) => setIdInput((prev) => ({ ...prev, resourceId: value }))}
              onClear={clearId('resourceId')}
              mono
            />
            <SearchField
              label="수행자 ID"
              placeholder="수행자 ID (UUID)"
              value={idInput.actorId}
              onChange={(value) => setIdInput((prev) => ({ ...prev, actorId: value }))}
              onClear={clearId('actorId')}
              mono
            />
            <Button type="submit" variant="secondary">
              찾기
            </Button>
          </form>
        </div>
      </div>

      <div>
        {error && (
          <StatusMessage tone="error" onRetry={refetch}>
            {error.message}
          </StatusMessage>
        )}
        {isLoading && !data && <TableSkeleton flat columns={COLUMNS} rows={PAGE_SIZE} rowHeight={31} />}
        {data && data.items.length === 0 && <StatusMessage>조건에 맞는 기록이 없습니다.</StatusMessage>}
        {data && data.items.length > 0 && (
          <div className={`w-full overflow-x-auto [contain:inline-size] ${isPlaceholderData ? 'opacity-60' : ''}`}>
            <table className="w-full border-separate border-spacing-0 text-body">
              <thead>
                <tr className="text-left">
                  {COLUMNS.map((column, index) => (
                    <th key={column.label} className={flatThClass(index, lastColumn, column.align)}>
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={FLAT_TBODY_CLASS}>
                {data.items.map((log) => {
                  const isExpanded = expandedId === log.id;
                  const toggle = () => setExpandedId(isExpanded ? null : log.id);
                  return (
                    <Fragment key={log.id}>
                      <tr
                        tabIndex={0}
                        aria-expanded={isExpanded}
                        onClick={toggle}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') toggle();
                        }}
                        className="cursor-pointer hover:bg-surface-2 focus:bg-surface-2 focus:outline-none"
                      >
                        <td className={`${FLAT_TD_CLASS} font-num text-ink-3`}>{formatDateTime(log.createdAt)}</td>
                        <td className={`${FLAT_TD_CLASS} font-semibold text-ink`}>{AUDIT_ACTION_LABEL[log.action] ?? log.action}</td>
                        <td className={`${FLAT_TD_CLASS} text-ink-2`}>
                          {AUDIT_RESOURCE_TYPE_LABEL[log.resourceType] ?? log.resourceType}
                          <span className="block font-num text-chip text-ink-3">{shortId(log.resourceId)}</span>
                        </td>
                        <td className={`${FLAT_TD_CLASS} font-num text-ink-2`}>{log.actorType === 'SYSTEM' ? '시스템' : shortId(log.actorId)}</td>
                        <td className={`${WRAP_TD_CLASS} text-ink-2`}>{log.summary ?? '-'}</td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-surface">
                          <td colSpan={5} className="space-y-3 border-t border-line px-4 py-4">
                            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 font-num text-chip text-ink-2">
                              <div>
                                <dt className="inline text-ink-3">대상 ID </dt>
                                <dd className="inline break-all">{log.resourceId ?? '-'}</dd>
                              </div>
                              <div>
                                <dt className="inline text-ink-3">수행자 ID </dt>
                                <dd className="inline break-all">{log.actorId ?? '-'}</dd>
                              </div>
                              <div>
                                <dt className="inline text-ink-3">요청 ID </dt>
                                <dd className="inline break-all">{log.requestId ?? '-'}</dd>
                              </div>
                              <div>
                                <dt className="inline text-ink-3">IP </dt>
                                <dd className="inline">{log.ip ?? '-'}</dd>
                              </div>
                            </dl>
                            <div className="flex gap-4">
                              <JsonBlock label="변경 전" value={log.before} />
                              <JsonBlock label="변경 후" value={log.after} />
                            </div>
                            {log.resourceType === 'CONTRACT' && log.resourceId && (
                              <div className="flex justify-end">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    onNavigate('contractDetail', {
                                      contractId: log.resourceId,
                                    })
                                  }
                                >
                                  계약 상세 보기
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-label text-ink-3">누가 언제 무엇을 바꿨는지의 기록입니다. 줄을 누르면 자세한 내용이 열립니다. 수정·삭제할 수 없습니다.</p>

      {data?.meta.hasNext && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={loadMore} disabled={isLoadingMore}>
            더 보기
          </Button>
        </div>
      )}
    </div>
  );
};
