import { Building2 } from 'lucide-react';
import { Button } from '@butler/ui';
import { BuildingOption } from '../components/CommunityBuildingSelect/BuildingOption';
import { CommunityCard } from '../components/CommunityLayout/CommunityCard';
import { EmptyState } from '../components/CommunityLayout/EmptyState';
import { useCommunitySurface } from '../components/CommunityLayout/CommunitySurface';

// /community/buildings 건물 선택 화면. PC 에서는 머리의 "건물 바꾸기" 드롭다운이 대신하므로 두 경우에만 그린다.
// - 등록한 호실이 0개: 머리 · 탭 줄 없이 빈 상태 + [호실 등록하기](호실 등록 화면). 인증 전 건물도 커뮤니티에 들어오므로
//   "인증 건물 0개" 가 아니라 "등록 호실 0개" 가 기준이다. 남색은 권리자 인증에만 쓰므로 기본 버튼
// - 주소로 직접 들어온 경우: 건물 카드 2열(웹 회색 · 앱 흰 카드, 미인증 · 만료 건물에는 배지) + 아래 묶음 안내 한 줄. 고르면 /community
//   건물 그림(BuildingArt)은 넣지 않는다 — 이 목록 순서가 다른 화면의 단지 목록 순서와 달라 같은 단지의 색이 화면마다 어긋날 수 있다
export const CommunityBuildingSelectPage = ({ buildings, currentComplexId, onSelect, onRegister }) => {
  const { isApp } = useCommunitySurface();
  if (buildings.length === 0) {
    // 안내를 본문 세로 가운데에(#458). 웹에서만 늘린다(앱은 흰 카드 그대로).
    return (
      <div className={isApp ? 'w-full space-y-6 pb-10' : 'flex min-h-[calc(100vh-7rem)] w-full flex-col'}>
        <EmptyState className="flex-1 justify-center" icon={Building2} title="아직 등록한 호실이 없습니다" description="호실을 등록하면 그 동네 임대인 커뮤니티를 볼 수 있어요">
          <Button onClick={onRegister} disabled={!onRegister}>
            호실 등록하기
          </Button>
        </EmptyState>
      </div>
    );
  }

  const unitTotal = buildings.reduce((sum, building) => sum + building.unitCount, 0);
  return (
    <div className="w-full space-y-6 pb-10">
      {/* 상단 바가 "커뮤니티"라 큰 제목(PageHeader) 대신 섹션 제목 크기로 */}
      <h1 className="text-section font-bold text-ink">건물 선택</h1>
      <nav aria-label="보유 건물" className="grid gap-4 lg:grid-cols-2">
        {buildings.map((building) => (
          <CommunityCard key={building.complexId} className="overflow-hidden">
            <BuildingOption building={building} isSelected={building.complexId === currentComplexId} onSelect={onSelect} />
          </CommunityCard>
        ))}
      </nav>
      <p className="break-keep text-sub text-ink-3">
        호실 <span className="font-num font-medium tabular-nums">{unitTotal}</span>개가 건물{' '}
        <span className="font-num font-medium tabular-nums">{buildings.length}</span>개로 묶여 있습니다. 커뮤니티는 건물 단위로
        열립니다.
      </p>
    </div>
  );
};
