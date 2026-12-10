import { Button } from '@butler/ui';
import { House } from 'lucide-react';

// 앱 커뮤니티 조작 부품 — PC 부품(ChipGroup · FilterChip · SegmentedControl · MineToggle · 글쓰기 버튼 · 글자 버튼)과 같은 문구 · 같은 역할(role),
// 휴대폰에서 누르기 좋게 누르는 영역 44px(min-h-11) · 앱 글자 크기(text-m-*)만 다르다. 창 폭에 따라 바뀌는 클래스(sm:/lg:)는 쓰지 않는다.

// 앱 셸(공용 MobileShell main)의 좌우 여백 px-5(20)에 맞춘 값. 셸은 그대로 둔다.
// 셸 여백이 바뀌면 이 두 줄만 고친다: SHELL_PAD_X = 셸과 같은 안쪽 여백, SHELL_BLEED_X = 칩 줄처럼 화면 끝까지 닿는 줄(바깥으로 빼고 안쪽을 다시 채움)
export const SHELL_PAD_X = 'px-5';
export const SHELL_BLEED_X = '-mx-5 px-5';

// 앱 칩 한 개의 모양(공용 FilterChip 은 앱에서 보이는 높이가 44라 자체 칩, 모양만 같게):
// 테두리 없는 알약 13/500, 보이는 높이 32(안쪽 span) · 누르는 영역 44(바깥 button), 비선택은 회색 바탕 위 흰 알약 · 선택은 초록 면 + 흰 글자
export const appChipClass = (isActive) =>
  `flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-m-label font-medium transition-colors ${
    isActive ? 'bg-accent text-white' : 'bg-surface text-ink-2'
  }`;

// 하나만 고르는 칩 줄(게시판 분류 · 투표 범위 · 시세 면적대). 넘치면 줄을 바꾸지 않고 화면 끝까지 닿는 한 줄 가로 스크롤.
// ownedKeys: 칩 앞에 작은 집 아이콘(시세 "내 호실이 있는 면적대", PC 면적대 칩과 같은 표시 — 색은 글자 색을 따라 고른 칩 위에서는 흰색).
// 아이콘은 읽지 않고 화면 읽기용 글자 ", 내 호실"을 이름 뒤에 둔다
export const AppChipGroup = ({ label, options, value, onChange, ownedKeys }) => (
  <div role="radiogroup" aria-label={label} className={`flex gap-1.5 overflow-x-auto [scrollbar-width:none] ${SHELL_BLEED_X}`}>
    {options.map((option) => {
      const isActive = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={isActive}
          onClick={() => onChange(option.value)}
          className="flex min-h-11 flex-none items-center"
        >
          <span className={appChipClass(isActive)}>
            {ownedKeys?.has(option.value) && <House size={14} strokeWidth={2} className="flex-none" aria-hidden="true" />}
            {option.label}
            {ownedKeys?.has(option.value) && <span className="sr-only">, 내 호실</span>}
          </span>
        </button>
      );
    })}
  </div>
);

// 두세 칸 중 하나(시세 거래 유형 · 투표 진행중/마감) — 공용 SegmentedControl 과 같은 모양(선택 = 진한 ink 면 + 흰 글자), 칸 높이 44px · 폭 전체를 나눈다
export const AppSegment = ({ label, options, value, onChange }) => (
  <div role="radiogroup" aria-label={label} className="flex rounded-btn border border-dash bg-surface-2 p-1">
    {options.map((option) => {
      const isActive = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={isActive}
          onClick={() => onChange(option.value)}
          className={`flex min-h-11 flex-1 items-center justify-center rounded-input text-m-label transition-colors ${
            isActive ? 'bg-ink font-semibold text-surface' : 'font-medium text-ink-2'
          }`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

// 게시판 "내 글" 토글 — PC MineToggle 과 같은 이름 · 같은 모양(손잡이), 누르는 곳 44px.
// 손잡이 자리는 기본 눈금으로: 몸 32(w-8, 테두리 안 30) − 손잡이 14 − 여백 2 = 14(left-3.5)
export const AppMineToggle = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label="내 글 보기"
    onClick={() => onChange(!checked)}
    className="flex min-h-11 flex-none items-center gap-2 whitespace-nowrap px-1 text-m-label font-medium text-ink-2"
  >
    <span>내 글</span>
    <i aria-hidden="true" className={`relative block h-5 w-8 rounded-full border ${checked ? 'border-accent bg-accent' : 'border-dash bg-surface-2'}`}>
      <i className={`absolute top-0.5 block h-3.5 w-3.5 rounded-full border border-dash bg-surface transition-all ${checked ? 'left-3.5' : 'left-0.5'}`} />
    </i>
  </button>
);

// 하단 탭 위 오른쪽에 떠 있는 버튼([글쓰기] · [투표 만들기]). 문구 · 막힘 조건은 PC 와 같다.
// 목록 끝이 가리지 않게 화면 틀(CommunityAppFrame)이 아래를 비운다.
// bottom-[82px] · max-w-[430px] 은 공용 앱 셸 값에 묶여 있다(하단 탭 높이 위 16px · MobileShell 폭 430) — 셸이 바뀌면 같이 바꾼다
export const AppFloatingButton = ({ icon: Icon, label, onClick, disabled }) => (
  <div className={`pointer-events-none fixed inset-x-0 bottom-[82px] z-20 mx-auto flex w-full max-w-[430px] justify-end ${SHELL_PAD_X}`}>
    <Button size="h48" className="pointer-events-auto inline-flex items-center !rounded-full" onClick={onClick} disabled={disabled}>
      <Icon size={18} className="-ml-0.5 mr-1.5" aria-hidden="true" />
      {label}
    </Button>
  </div>
);

// 작은 글자 버튼(글 상세의 신고 · 수정 · 삭제, 댓글 삭제) — PC TextButton 과 같은 모양, 누르는 곳 44px
export const AppTextButton = ({ children, ...props }) => (
  <button
    type="button"
    className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 whitespace-nowrap px-1 text-m-label font-semibold text-ink-3 disabled:cursor-not-allowed disabled:opacity-50"
    {...props}
  >
    {children}
  </button>
);
