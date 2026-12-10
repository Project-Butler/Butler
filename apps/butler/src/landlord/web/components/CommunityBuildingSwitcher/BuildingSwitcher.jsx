import { useEffect, useRef, useState } from 'react';
import { Building2, ChevronDown } from 'lucide-react';
import { splitRegionName } from '../../utils/communityFormat';
import { VerificationBadge } from '../CommunityLayout/VerificationBadge';

// 건물 드롭다운 — 커뮤니티 머리 줄 맨 왼쪽(유지보수 · 하우스 로그의 "전체 호실" 드롭다운 자리, 12/10 #433).
// 버튼 글자는 지금 건물 이름 + 법정동(가운데 점 없이 간격으로 나눈다). 건물이 하나면 버튼 대신 같은 글자만.
// 펼친 목록 생김새는 @butler/ui PropertySwitcher 를 그대로 따르고 "전체 보기" 칸만 없다(커뮤니티는 건물 하나를 골라야 열린다). 각 줄은 건물 선택 화면 카드의 정보를 한 줄로 — 임대인 인원 수는 여기에만(머리말 등 다른 곳에는 두지 않는다).
// 미인증 · 만료 건물 줄에는 머리와 같은 배지('미인증' · '인증 만료').
// buildings: GET /community/my-buildings 응답
// 줄 하나는 BuildingSwitcherRow — 앱의 건물 바꾸기 시트(CommunityAppHeader)도 같은 줄을 쓴다(문구가 PC 와 같게).
// role: 드롭다운은 'menuitemradio', 시트는 'radio' · onPick: 줄을 누를 때(지금 건물이어도 부른다 — 닫기는 부르는 쪽)
// stacked: 좁은 화면(앱 시트) — 호실 · 지역 · 인원 줄을 이름 아래로 내려 자르지 않는다(문구는 같다). 들여쓰기 pl-6 = 아이콘 16 + 간격 8
// 고른 줄은 회색 면 + 진한 글자(공용 PropertySwitcher 와 같다 — design.md §7-9 "초록 면 · 초록 글자 쓰지 않는다")
export const BuildingSwitcherRow = ({ building, isActive, role = 'menuitemradio', stacked = false, onPick }) => (
  <button
    type="button"
    role={role}
    aria-checked={isActive}
    onClick={onPick}
    className={`flex w-full items-center gap-2 px-3 text-left text-body ${stacked ? 'flex-wrap gap-y-0.5 rounded-btn py-3' : 'py-2'} ${
      isActive ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:bg-surface-2'
    }`}
  >
    <Building2 size={16} className="flex-none" aria-hidden="true" />
    <span className={`flex-none text-ink ${isActive ? 'font-semibold' : 'font-medium'}`}>{building.name}</span>
    {building.verificationStatus && building.verificationStatus !== 'VERIFIED' && (
      <span className="flex-none">
        <VerificationBadge blockedReason={building.verificationStatus} />
      </span>
    )}
    {stacked ? (
      // 앱 시트 — 지금 문구 그대로(앱 화면은 이번에 바꾸지 않는다, #433)
      <span className="min-w-0 basis-full pl-6 text-sub text-ink-3">
        <span className="font-num tabular-nums">{building.unitCount}</span>호실 보유 · {building.regionName} · 임대인{' '}
        <span className="font-num tabular-nums">{building.memberCount}</span>명
      </span>
    ) : (
      // 웹 드롭다운 — 호실 · 지역 · 인원은 서로 다른 정보라 가운데 점 대신 간격으로 나눈다(12/8 "AI 특유의 점")
      <span className="flex min-w-0 flex-1 gap-x-3 overflow-hidden whitespace-nowrap text-sub text-ink-3">
        <span className="flex-none">
          <span className="font-num tabular-nums">{building.unitCount}</span>호실 보유
        </span>
        <span className="min-w-0 truncate">{building.regionName}</span>
        <span className="flex-none">
          임대인 <span className="font-num tabular-nums">{building.memberCount}</span>명
        </span>
      </span>
    )}
  </button>
);

export const BuildingSwitcher = ({ buildings, activeComplexId, onChange }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const active = buildings.find((building) => building.complexId === activeComplexId) ?? buildings[0];
  const label = (
    <>
      <Building2 size={16} className="flex-none text-ink-3" aria-hidden="true" />
      {/* 긴 단지 이름은 말줄임 — 머리 한 줄(탭 · 닉네임)이 밀리지 않게 */}
      <span className="max-w-56 truncate font-semibold text-ink">{active.name}</span>
      <span className="flex-none text-label text-ink-3">{splitRegionName(active.regionName).dong}</span>
    </>
  );

  if (buildings.length < 2) return <div className="flex flex-none items-center gap-2 py-2 text-body">{label}</div>;

  return (
    <div ref={rootRef} className="relative flex-none py-2">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`건물 바꾸기, 지금 ${active.name}`}
        onClick={() => setOpen((value) => !value)}
        className="flex h-10 items-center gap-2 rounded-input border border-dash bg-surface px-3 text-body transition-colors hover:border-accent/40"
      >
        {label}
        <ChevronDown size={14} aria-hidden="true" className={`flex-none text-ink-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="보유 건물"
          className="absolute left-0 top-full z-10 mt-1.5 w-screen max-w-lg overflow-hidden rounded-btn border border-dash bg-surface py-1"
        >
          {buildings.map((building) => {
            const isActive = building.complexId === activeComplexId;
            return (
              <BuildingSwitcherRow
                key={building.complexId}
                building={building}
                isActive={isActive}
                onPick={() => {
                  setOpen(false);
                  if (!isActive) onChange(building.complexId);
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
