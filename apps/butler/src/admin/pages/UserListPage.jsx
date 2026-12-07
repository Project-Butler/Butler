import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, FilterChip, Pagination, Skeleton } from '@butler/ui';
import { SearchField } from '../components/SearchField/SearchField';
import { StatusMessage } from '../components/StatusMessage/StatusMessage';
import { UserTable, UserTableSkeleton } from '../components/UserTable/UserTable';
import { ROLE_LABEL, USER_STATUS_LABEL } from '../constants/labels';
import { useGetAdminUserList } from '../hooks/useGetAdminUserList';

const PAGE_SIZE = 20;
const ROLE_OPTIONS = [
  { value: '', label: '전체' },
  ...['LANDLORD', 'TENANT', 'ADMIN'].map((value) => ({
    value,
    label: ROLE_LABEL[value],
  })),
];
const STATUS_OPTIONS = [
  { value: '', label: '전체' },
  ...['ACTIVE', 'SUSPENDED', 'WITHDRAWN'].map((value) => ({
    value,
    label: USER_STATUS_LABEL[value],
  })),
];

// 회원 목록(docs/34 #412). 검색어·필터·쪽 번호는 URL 쿼리에 둬서, 상세에 갔다가 뒤로 와도 그대로 남는다.
// 역할·상태 칩은 종류마다 한 줄, 고르면 바로 건다. 검색어는 [찾기]·Enter로 걸고 칸 안 [×]로 바로 푼다.
export const UserListPage = ({ onNavigate, onUnauthorized }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('query') ?? '';
  const role = searchParams.get('role') ?? '';
  const status = searchParams.get('status') ?? '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const [keyword, setKeyword] = useState(query);

  const { data, error, isLoading, isPlaceholderData, refetch } = useGetAdminUserList(
    {
      query: query || undefined,
      role: role || undefined,
      status: status || undefined,
      page,
      size: PAGE_SIZE,
    },
    { onUnauthorized },
  );

  // 필터가 바뀌면 1쪽으로 돌아간다. 빈 값은 URL에서 뺀다.
  const updateParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries({ page: undefined, ...changes }).forEach(([key, value]) => {
      if (value) next.set(key, String(value));
      else next.delete(key);
    });
    setSearchParams(next);
  };

  const handleSearch = (event) => {
    event.preventDefault();
    updateParams({ query: keyword.trim() });
  };

  const clearKeyword = () => {
    setKeyword('');
    updateParams({ query: '' });
  };

  const totalPages = data ? Math.ceil(data.meta.total / data.meta.size) : 0;

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="역할" className="flex flex-wrap gap-2">
            {ROLE_OPTIONS.map((option) => (
              <FilterChip key={option.value} selected={role === option.value} onClick={() => updateParams({ role: option.value })}>
                {option.label}
              </FilterChip>
            ))}
          </div>
          <span className="ml-auto">
            {data ? (
              <span className="font-num text-body text-ink-3">총 {data.meta.total.toLocaleString('ko-KR')}명</span>
            ) : (
              isLoading && <Skeleton className="h-4 w-16" />
            )}
          </span>
        </div>
        <div role="group" aria-label="상태" className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((option) => (
            <FilterChip key={option.value} selected={status === option.value} onClick={() => updateParams({ status: option.value })}>
              {option.label}
            </FilterChip>
          ))}
        </div>
        <form onSubmit={handleSearch} role="search" className="flex items-center gap-2">
          <SearchField
            label="이메일 또는 이름"
            placeholder="이메일 또는 이름"
            value={keyword}
            onChange={setKeyword}
            onClear={clearKeyword}
            maxLength={100}
            className="w-96"
          />
          <Button type="submit" variant="secondary">
            찾기
          </Button>
        </form>
      </div>

      <div>
        {error && (
          <StatusMessage tone="error" onRetry={refetch}>
            {error.message}
          </StatusMessage>
        )}
        {isLoading && !data && <UserTableSkeleton flat rows={PAGE_SIZE} />}
        {data && data.items.length === 0 && <StatusMessage>조건에 맞는 회원이 없습니다.</StatusMessage>}
        {data && data.items.length > 0 && (
          <div className={isPlaceholderData ? 'opacity-60' : undefined}>
            <UserTable flat users={data.items} onSelect={(user) => onNavigate('userDetail', { userId: user.id })} />
          </div>
        )}
      </div>

      <p className="text-label text-ink-3">회원을 누르면 상세에서 정지·해제할 수 있습니다.</p>

      <Pagination page={page} totalPages={totalPages} onChange={(next) => updateParams({ page: next })} />
    </div>
  );
};
