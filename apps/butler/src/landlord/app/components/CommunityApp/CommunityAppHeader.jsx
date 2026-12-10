import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, X } from 'lucide-react';
import { Skeleton } from '@butler/ui';
import { BuildingSwitcherRow } from '../../../web/components/CommunityBuildingSwitcher/BuildingSwitcher';
import { CommunityDialogFrame, useCommunityDialogSheet } from '../../../web/components/CommunityLayout/CommunityDialogFrame';
import { COMMUNITY_SECTIONS } from '../../../web/components/CommunityLayout/SectionTabs';
import { VerificationBadge } from '../../../web/components/CommunityLayout/VerificationBadge';
import { nicknameButtonText } from '../../../web/components/CommunityNickname/NicknameButton';
import { COMMUNITY_PATH } from '../../../web/routes';
import { appChipClass, SHELL_BLEED_X } from './AppControls';
import { DotLine } from './AppListRows';

// 앱 커뮤니티 탭 첫 화면의 머리 — PC 머리(PageHeader + 탭 줄)와 같은 정보를 휴대폰 배치로:
//   상단 바: 다른 탭 첫 화면과 같은 로고 · 아이콘 · 아바타(앱 틀 CommunityAppLayout — 공용 TopBar 그대로)
//   흰 요약 카드(BuildingSummary): 단지 이름 ▾(BuildingTitle — 누르면 건물 바꾸기 시트) · 인증 칩 · 지역 · 닉네임(HeaderInfoLine) · 범위 한 줄
//   그 아래 칩 줄(SectionChips): PC 탭 줄과 같은 목록 · 이름 · 주소, 화면을 내려도 상단 바 밑에 붙어 있다(sticky)
// 건물이 하나면 ▾ 없이 이름만(PC 도 그때는 [건물 바꾸기]가 없다).

// 요약 카드의 "단지 이름 ▾"(18/700). 이름이 길면 두 줄까지(자르지 않고 줄을 바꾼다 — 세 줄이 넘는 이름만 말줄임)
export const BuildingTitle = ({ building, buildings, onSelectBuilding }) => {
  const [isOpen, setIsOpen] = useState(false);
  const canSwitch = buildings.length > 1;
  const name = <span className="line-clamp-2 break-keep break-words text-section font-bold text-ink">{building.name}</span>;
  return (
    <h1 className="min-w-0">
      {canSwitch ? (
        <button type="button" aria-haspopup="dialog" onClick={() => setIsOpen(true)} className="flex min-h-11 max-w-full items-center gap-1 text-left">
          {name}
          <ChevronDown size={20} className="flex-none text-ink-3" aria-hidden="true" />
          <span className="sr-only">건물 바꾸기</span>
        </button>
      ) : (
        name
      )}
      {isOpen && (
        <BuildingSwitchSheet
          buildings={buildings}
          activeComplexId={building.complexId}
          onClose={() => setIsOpen(false)}
          onPick={(complexId) => {
            setIsOpen(false);
            if (complexId !== building.complexId) onSelectBuilding(complexId);
          }}
        />
      )}
    </h1>
  );
};

// 요약 카드 안 한 줄: 인증 칩 · 지역 · 닉네임 버튼(누르면 닉네임 시트). 좁으면 줄을 바꾼다(자르지 않음). 닉네임 버튼은 누르는 곳 44px
// 닉네임을 다 받기 전에는 "닉네임 정하기" 대신 버튼 글자만 한 뼈대를 둔다 — 좁은 화면에서 줄이 바뀌는 자리를 미리 잡아, 받은 뒤 줄 수 · 높이가 바뀌지 않게.
// 뼈대 칸도 버튼과 같은 높이(44px), 받지 못하면 뼈대도 뺀다
export const HeaderInfoLine = ({ building, reason, nickname }) => (
  <div data-testid="app-header-info-line" className="flex min-h-11 items-center">
    <DotLine className="text-m-label text-ink-3">
      <span className="inline-flex items-center">
        <VerificationBadge blockedReason={reason} />
      </span>
      <span>{building.regionName}</span>
      {nickname?.isKnown ? (
        <button type="button" onClick={() => nickname.open()} className="min-h-11 whitespace-nowrap text-left text-m-label font-semibold text-ink-2">
          {nicknameButtonText(nickname.nickname)}
        </button>
      ) : nickname && !nickname.isFailed ? (
        <span className="flex min-h-11 items-center">
          <Skeleton className="h-4 w-32" />
        </span>
      ) : null}
    </DotLine>
  </div>
);

// 흰 요약 카드(탭 첫 화면 맨 위 — 초록 면이 아니다). 단지 이름 ▾ · 정보 한 줄 · 범위 한 줄(scopeText — 목록 화면만, 선 아래).
// 브리핑 칸 목록(region)에 섞이지 않게 section 이 아니라 div
export const BuildingSummary = ({ frame, reason, scopeText }) => (
  <div className="rounded-panel bg-surface px-4 py-3">
    <BuildingTitle building={frame.building} buildings={frame.buildings} onSelectBuilding={frame.onSelectBuilding} />
    <HeaderInfoLine building={frame.building} reason={reason} nickname={frame.nickname} />
    {scopeText && <p className="mt-1 break-words border-t border-line pt-2 text-m-label text-ink-3">{scopeText}</p>}
  </div>
);

// 칩 줄 — 탭 대신(칩 모양: 보이는 32 · 누르는 44, 선택 초록 면). top: 상단 바 높이(px, 앱 틀이 잰다) — 그 밑에 붙어 있게.
// 칩 다섯 개가 360px 폭에도 한 줄에 들어간다(넘치면 가로로 밀어 본다 — 칩 줄 안에서만). 화면 끝까지 닿는 회색 띠(SHELL_BLEED_X)
export const SectionChips = ({ activeSection, top }) => {
  const navigate = useNavigate();
  return (
    <nav aria-label="커뮤니티 메뉴" style={{ top }} className={`sticky z-10 flex gap-1.5 overflow-x-auto bg-ground [scrollbar-width:none] ${SHELL_BLEED_X}`}>
      {COMMUNITY_SECTIONS.map((section) => {
        const isActive = section.key === activeSection;
        return (
          <button
            key={section.key}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => navigate(`${COMMUNITY_PATH}/${section.key}`)}
            className="flex min-h-11 flex-none items-center"
          >
            <span className={appChipClass(isActive)}>{section.label}</span>
          </button>
        );
      })}
    </nav>
  );
};

// 건물 바꾸기 시트. 제목은 PC 버튼 이름 "건물 바꾸기", 줄은 PC 드롭다운과 같은 줄(BuildingSwitcherRow — 이름 · 배지 · 호실 · 지역 · 인원).
// Esc 로 닫고, 열리면 지금 건물 줄로 포커스(닫으면 열기 전 자리로).
// X · Esc · 바깥 · 건물을 고른 뒤 모두 시트가 내려간 다음에 닫힌다(다른 앱 시트와 같다) — 고른 건물로 바꾸는 것도 내려간 뒤에
const BuildingSwitchSheet = ({ buildings, activeComplexId, onPick, onClose }) => {
  const dialogRef = useRef(null);
  const sheet = useCommunityDialogSheet();
  const close = useCallback(() => sheet.close(onClose), [sheet, onClose]);

  useEffect(() => {
    const opener = document.activeElement;
    (dialogRef.current?.querySelector('[aria-checked="true"]') ?? dialogRef.current?.querySelector('button'))?.focus();
    return () => opener?.focus?.();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [close]);

  return (
    <CommunityDialogFrame dialogRef={dialogRef} labelledBy="community-building-switch-title" onClose={onClose} sheet={sheet}>
      <div className="flex items-center justify-between gap-4">
        <h2 id="community-building-switch-title" className="text-section font-bold text-ink">
          건물 바꾸기
        </h2>
        <button
          type="button"
          aria-label="닫기"
          onClick={close}
          className="-mr-3 flex h-11 w-11 items-center justify-center rounded-input text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div role="radiogroup" aria-label="보유 건물" className="-mx-3 flex flex-col gap-1">
        {buildings.map((item) => (
          <BuildingSwitcherRow
            key={item.complexId}
            building={item}
            isActive={item.complexId === activeComplexId}
            role="radio"
            stacked
            onPick={() => sheet.close(() => onPick(item.complexId))}
          />
        ))}
      </div>
    </CommunityDialogFrame>
  );
};
