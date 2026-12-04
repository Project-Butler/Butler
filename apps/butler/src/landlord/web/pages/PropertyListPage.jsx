import { useEffect, useState } from 'react';
import { Archive, ChevronRight } from 'lucide-react';
import { BuildingArt, Button, PageSkeleton } from '@butler/ui';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { OwnershipTabs } from '../components/OwnershipTabs/OwnershipTabs';
import { useGetPropertyList } from '../hooks/useGetPropertyList';
import { formatUnitSpec } from '../utils/format';
import { getUnitTypeLabel } from '../utils/unitListing';
import { RegisterButton } from './BuildingListPage';

const PAGE_SIZE = 20;
const FORMER_COLUMNS = 'grid-cols-[40px_minmax(0,1fr)_200px_120px_16px]';

// 예전 소유 호실 줄(docs/25 시안: 표 → 현재 소유와 같은 줄 모양, 읽기 전용 · 버튼 없음). 줄을 누르면 그때의 호실 상세(읽기 전용).
const FormerOwnerList = ({ onNavigate, onUnauthorized, onTotal }) => {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetPropertyList({ relation: 'FORMER_OWNER', page, size: PAGE_SIZE }, { onUnauthorized });
  const items = data?.items ?? [];
  useEffect(() => {
    if (data) onTotal(data.meta.total);
  }, [data, onTotal]);

  if (error && !data) return <NoticeBox>{error.message}</NoticeBox>;
  if (isLoading && !data) return <PageSkeleton variant="list" />;
  if (items.length === 0) return <EmptyState icon={Archive} title="예전에 소유했던 부동산이 없습니다" description="소유를 끝낸 호실은 여기에 모여요." />;

  // 단지 건물 그림 색: 이 목록에서 단지가 처음 나온 순서
  const complexIndex = new Map();
  items.forEach((property) => {
    if (!complexIndex.has(property.complex.id)) complexIndex.set(property.complex.id, complexIndex.size);
  });

  return (
    <section aria-label="예전 소유 호실" className="former-page__list">
      <div className={`grid ${FORMER_COLUMNS} gap-4 pb-2 text-label text-ink-3`} aria-hidden="true">
        <span />
        <span>호실</span>
        <span>방 구성 · 면적 · 층</span>
        <span>상태</span>
      </div>
      <ul>
        {items.map((property) => {
          const spec = [getUnitTypeLabel(property.myListing?.unitType), formatUnitSpec(property)].filter(Boolean).join(' · ');
          const open = () => onNavigate('propertyDetail', { propertyId: property.id });
          return (
            <li key={property.id} className="border-t border-line first:border-t-0">
              <div
                role="link"
                tabIndex={0}
                aria-label={`${property.displayName} 호실 상세`}
                onClick={open}
                onKeyDown={(event) => event.key === 'Enter' && open()}
                className={`-mx-2 grid cursor-pointer ${FORMER_COLUMNS} items-center gap-4 rounded-btn px-2 py-3 outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-btn bg-surface-2">
                  <BuildingArt index={complexIndex.get(property.complex.id)} size={28} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-card-sm font-semibold text-ink">{property.displayName}</span>
                  {property.complex.roadAddress && <span className="block truncate text-label text-ink-3">{property.complex.roadAddress}</span>}
                </span>
                <span className="truncate font-num text-label tabular-nums text-ink-2">{spec || '-'}</span>
                <span className="inline-flex items-center gap-1.5 text-label font-semibold text-ink-3">
                  <i aria-hidden="true" className="h-2 w-2 rounded-full bg-slot" />
                  소유 종료
                </span>
                <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
              </div>
            </li>
          );
        })}
      </ul>
      {error && <NoticeBox className="mt-3">{error.message}</NoticeBox>}
      {data.meta.hasNext && (
        <div className="border-t border-line pt-4 text-center">
          <Button variant="secondary" size="h44" disabled={isLoading} onClick={() => (error ? refetch() : setPage((prev) => prev + 1))}>
            {error ? '다시 시도' : '더 보기'}
          </Button>
        </div>
      )}
    </section>
  );
};

// 호실 목록(/properties). 현재 소유(OWNER)는 내 부동산 화면으로 보내고, 예전 소유(FORMER_OWNER)는 줄 목록으로 보여 준다.
// 두 화면 같은 모양: 위 줄 오른쪽 [부동산 등록] → 소유 칩(OwnershipTabs) → 목록.
export const PropertyListPage = ({ relation, onNavigate, onUnauthorized }) => {
  const currentCount = useGetPropertyList({ relation: 'OWNER', size: 1 }, { onUnauthorized });
  const [formerTotal, setFormerTotal] = useState(null);

  useEffect(() => {
    if (relation !== 'FORMER_OWNER') onNavigate('buildingList', {}, { replace: true });
  }, [relation, onNavigate]);
  if (relation !== 'FORMER_OWNER') return null;

  return (
    <div className="former-page w-full space-y-5 pb-10">
      <div className="flex justify-end">
        <RegisterButton onClick={() => onNavigate('propertyRegister')} />
      </div>
      <div className="flex items-center gap-3">
        <OwnershipTabs active="FORMER_OWNER" counts={{ OWNER: currentCount.data?.meta.total, FORMER_OWNER: formerTotal }} onNavigate={onNavigate} />
        <p className="ml-auto text-label text-ink-3">소유가 끝난 호실이에요. 그때 남긴 계약·하우스 로그를 볼 수 있어요.</p>
      </div>
      <FormerOwnerList onNavigate={onNavigate} onUnauthorized={onUnauthorized} onTotal={setFormerTotal} />
    </div>
  );
};
