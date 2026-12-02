import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { BuildingArt, Button, PageSkeleton } from '@butler/ui';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useGetPropertyList } from '../../web/hooks/useGetPropertyList';
import { formatUnitSpec } from '../../web/utils/format';
import { getUnitTypeLabel } from '../../web/utils/unitListing';
import { AppTabShell } from '../components/AppTabShell/AppTabShell';
import { useGoBack, useGoTo } from '../utils/navigation';

const PAGE_SIZE = 20;

// 예전 소유 호실 한 줄(docs/28 시안 D): 건물 그림 · 이름 · "방 구성 · 면적 · 층 · ● 소유 종료" · 화살표. 읽기 전용.
const FormerRow = ({ property, index, onOpen }) => {
  const spec = [getUnitTypeLabel(property.myListing?.unitType), formatUnitSpec(property)].filter(Boolean).join(' · ');
  return (
    <li>
      <button type="button" onClick={onOpen} aria-label={`${property.displayName} 호실 상세`} className="flex w-full items-center gap-3 py-2.5 text-left">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-ground">
          <BuildingArt index={index} size={32} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-card-sm font-semibold text-ink">{property.displayName}</span>
          <span className="flex items-center gap-1.5 font-num text-m-label tabular-nums text-ink-3">
            {spec && <span className="truncate">{spec} ·</span>}
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <i aria-hidden="true" className="h-2 w-2 rounded-full bg-slot" />
              소유 종료
            </span>
          </span>
        </span>
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-slot" />
      </button>
    </li>
  );
};

// 임대인 앱 예전 소유 호실 목록(#378, docs/28 D). 웹 예전 소유 목록과 같은 API·같은 20건씩 더 보기. 줄을 누르면 그때의 호실 상세(읽기 전용).
export const FormerPropertyListPage = ({ onUnauthorized }) => {
  const goTo = useGoTo();
  const goBack = useGoBack('buildingList');
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetPropertyList({ relation: 'FORMER_OWNER', page, size: PAGE_SIZE }, { onUnauthorized });
  const items = data?.items ?? [];

  // 단지 건물 그림 색: 이 목록에서 단지가 처음 나온 순서
  const complexIndex = new Map();
  items.forEach((property) => {
    if (!complexIndex.has(property.complex.id)) complexIndex.set(property.complex.id, complexIndex.size);
  });

  return (
    <AppTabShell backBar={{ title: '예전 소유 호실', onBack: goBack }}>
      <div className="flex flex-col gap-3">
        <p className="mx-1 text-body text-ink-2">소유가 끝난 호실이에요. 그때 남긴 계약·하우스 로그를 볼 수 있어요.</p>

        {error && !data && <NoticeBox>{error.message}</NoticeBox>}
        {isLoading && !data && <PageSkeleton variant="list" rows={4} className="rounded-panel bg-surface px-4 py-3" />}

        {data && items.length === 0 && (
          <section aria-label="예전 소유 없음" className="flex flex-col items-center gap-1.5 rounded-panel bg-surface px-4 py-9 text-center">
            <p className="text-card font-semibold text-ink">예전에 소유했던 부동산이 없습니다</p>
            <p className="text-body text-ink-2">소유를 끝낸 호실은 여기에 모여요.</p>
          </section>
        )}

        {items.length > 0 && (
          <ul aria-label="예전 소유 호실" className="rounded-panel bg-surface px-4 py-1.5">
            {items.map((property) => (
              <FormerRow
                key={property.id}
                property={property}
                index={complexIndex.get(property.complex.id)}
                onOpen={() => goTo('propertyDetail', { propertyId: property.id })}
              />
            ))}
          </ul>
        )}

        {data && error && <NoticeBox>{error.message}</NoticeBox>}
        {data?.meta.hasNext && (
          // 다음 페이지 로드가 실패했으면 같은 페이지를 다시 불러온다.
          <Button variant="secondary" size="h44" disabled={isLoading} onClick={() => (error ? refetch() : setPage((prev) => prev + 1))}>
            {error ? '다시 시도' : '더 보기'}
          </Button>
        )}
      </div>
    </AppTabShell>
  );
};
