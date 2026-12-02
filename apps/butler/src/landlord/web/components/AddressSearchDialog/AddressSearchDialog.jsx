import { useState } from 'react';
import { Building2, ChevronRight, Loader2, Search } from 'lucide-react';
import { Button, TextField } from '@butler/ui';
import { useGetComplexSearchList } from '../../hooks/useGetComplexSearchList';
import { usePostComplexResolve } from '../../hooks/usePostComplexResolve';
import { formatDetailBuildingRange } from '../../utils/detailBuildingNames';
import { NoticeBox } from '../NoticeBox/NoticeBox';

// 서버 검증(apps/api complexes controller)과 같은 범위
const MIN_QUERY_LENGTH = 2;
const SEARCH_SIZE = 20;

// 주소 검색 칸 + 결과 줄(docs/25 시안). 부동산 등록 팝업 안에서 화면을 바꿔 보여 준다(팝업을 겹치지 않음, D-04).
// juso 결과를 거르지 않고 그대로 보여 준다(상가 등 공동주택이 아닌 주소도). 검색은 엔터·[검색] 버튼 때만.
// 줄을 고르면 바로 resolve(검색 응답의 sourceKey 그대로)하고 onResolved(complex)를 부른다.
// 결과 줄: 건물 타일 · 이름 · 종류 글자(공동주택 아님 · 분양 형태) · 도로명 · 지번·우편번호·동 범위 · 꺾쇠. 칩 대신 회색 글자(design.md §7-4).
// mobile: 앱 주소 검색 시트(AddressSearchSheet)용 — 앱 글자 단계, 좁은 폭에 맞는 짧은 안내 글자, "줄을 누르면…" 안내는 뺀다.
// autoFocus: 처음 그릴 때 검색 칸에 포커스. 앱 시트는 올라오는 도중에 포커스를 주면 화면이 밀려 흔들려서 끄고, 다 올라온 뒤 시트가 준다.
export const AddressSearchPanel = ({ initialQuery = '', onResolved, onUnauthorized, mobile = false, autoFocus = true }) => {
  const hookOptions = { onUnauthorized };
  const search = useGetComplexSearchList(hookOptions);
  const resolve = usePostComplexResolve(hookOptions);
  const [query, setQuery] = useState(initialQuery);
  const [queryError, setQueryError] = useState('');
  const [resolvingKey, setResolvingKey] = useState(null);

  const handleSearch = async (event) => {
    event.preventDefault();
    const keyword = query.trim();
    if (keyword.length < MIN_QUERY_LENGTH) {
      setQueryError(`${MIN_QUERY_LENGTH}자 이상 입력해 주세요.`);
      return;
    }
    setQueryError('');
    resolve.reset();
    await search.searchComplexes({ query: keyword, size: SEARCH_SIZE });
  };

  const handleSelect = async (item) => {
    if (resolve.isLoading) return;
    setResolvingKey(item.sourceKey);
    const { data } = await resolve.resolveComplex({ sourceKey: item.sourceKey });
    setResolvingKey(null);
    if (data) onResolved(data);
  };

  const results = search.data;
  const lineSize = mobile ? 'text-m-sub' : 'text-label';

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={handleSearch} className="flex items-start gap-2">
        <TextField
          className="flex-1"
          mobile={mobile}
          aria-label="주소 검색어"
          placeholder={mobile ? '도로명, 건물명, 지번' : '도로명, 건물명, 지번으로 검색해 주세요'}
          autoFocus={autoFocus}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            if (queryError) setQueryError('');
          }}
          error={queryError}
          disabled={resolve.isLoading}
        />
        <Button type="submit" variant="secondary" size="h48" className="shrink-0" disabled={search.isLoading || resolve.isLoading}>
          <Search size={16} className="-ml-0.5 mr-1.5 inline-block" />
          {search.isLoading ? '검색 중' : '검색'}
        </Button>
      </form>

      {search.error && <NoticeBox>{search.error.message}</NoticeBox>}
      {resolve.error && <NoticeBox>{resolve.error.message}</NoticeBox>}

      {mobile && !results && <p className="text-m-sub text-ink-3">도로명, 건물명, 지번으로 검색해 주세요.</p>}

      {results && results.length === 0 && (
        <p className="rounded-input bg-surface-2 px-4 py-3 text-body text-ink-2">검색 결과가 없습니다. 도로명주소나 건물명을 다시 확인해 주세요.</p>
      )}

      {results?.length > 0 && (
        <div>
          <p className={`flex items-baseline gap-1.5 pb-1.5 font-semibold text-ink-2 ${mobile ? 'text-m-label' : 'text-label'}`}>
            검색 결과 <b className="font-num tabular-nums">{results.length}</b>
            {!mobile && <span className="ml-auto font-normal text-ink-3">줄을 누르면 골라서 폼으로 돌아가요</span>}
          </p>
          <ul>
            {results.map((item) => {
              const dongRange = formatDetailBuildingRange(item.detailBuildingNames);
              const tags = [!item.isApartment && '공동주택 아님', item.kapt?.saleType].filter(Boolean).join(' · ');
              const isResolving = resolvingKey === item.sourceKey;
              return (
                <li key={item.sourceKey} className="border-t border-line first:border-t-0">
                  <button
                    type="button"
                    onClick={() => handleSelect(item)}
                    disabled={resolve.isLoading}
                    className={`-mx-2 grid w-[calc(100%+1rem)] grid-cols-[40px_minmax(0,1fr)_18px] items-center gap-3 rounded-btn px-2 py-3 text-left transition-colors hover:bg-surface-2 disabled:cursor-not-allowed ${
                      isResolving ? 'bg-surface-2' : ''
                    }`}
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-btn bg-surface-2 text-ink-2">
                      <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate">
                        <span className="text-card-sm font-semibold text-ink">{item.name}</span>
                        {tags && <span className={`ml-2 text-ink-3 ${lineSize}`}>{tags}</span>}
                      </span>
                      {item.roadAddress && <span className={`block truncate text-ink-2 ${lineSize}`}>도로명 {item.roadAddress}</span>}
                      <span className={`block truncate font-num tabular-nums text-ink-3 ${lineSize}`}>
                        {[item.jibunAddress && `지번 ${item.jibunAddress}`, item.zipCode && `우편번호 ${item.zipCode}`, dongRange].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {isResolving ? (
                      <span role="status" aria-label="주소 정보를 불러오는 중">
                        <Loader2 size={18} className="animate-spin text-accent" aria-hidden="true" />
                      </span>
                    ) : (
                      <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
