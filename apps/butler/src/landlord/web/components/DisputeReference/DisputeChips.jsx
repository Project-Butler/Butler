import { useIsDisputeApp } from './disputeSurface';

// 분쟁 화면의 알약 칩(자주 묻는 질문 · 자료 찾기 상황). 공용 FilterChip은 휴대폰에서 44px로 커져 화면마다 칩 크기가 달라져서 따로 둔다.
// 앱(C안)은 필터 칩 모양(.claude/design.md §5): 테두리 없는 알약, 보이는 높이 32 · 누르는 영역 44, 켜진 칩 초록 면 + 흰 글자, 꺼진 칩 흰색(카드 안이면 회색, inset).
// 웹은 지금 웹 모양 그대로(테두리 알약).
// 웹은 칩을 줄바꿈해 다 보이게(카카오 고객센터 추천 키워드처럼 넘기기 없이), 앱은 폭이 좁아 여러 줄이 되므로
// A팀 하우스 로그 유형 칩처럼 화면 끝까지 닿는 가로 스크롤 한 줄.
const APP_SCROLL_LINE = '-mx-5 flex w-[calc(100%+2.5rem)] gap-1.5 overflow-x-auto px-5 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

export const DisputeChip = ({ selected, onClick, inset = false, children }) => {
  const isApp = useIsDisputeApp();
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={
        isApp
          ? `relative min-h-8 whitespace-nowrap rounded-full px-3.5 text-label font-medium transition-colors before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] ${
              selected ? 'bg-accent text-white' : `${inset ? 'bg-surface-2' : 'bg-surface'} text-ink-2 hover:text-ink`
            }`
          : `min-h-9 whitespace-nowrap rounded-full border px-3 text-sub transition-colors ${
              selected ? 'border-accent bg-accent-soft font-semibold text-accent-strong' : 'border-dash bg-surface text-ink-2 [@media(hover:hover)]:hover:bg-surface-2 hover:text-ink'
            }`
      }
    >
      {children}
    </button>
  );
};

// 앱 카드(AppCard, 안쪽 16) 안의 칩 한 줄. 카드 끝까지 닿게 가로로 밀어 본다(칩은 inset).
export const CardChipLine = ({ ariaLabel, children }) => (
  <ul aria-label={ariaLabel} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    {children}
  </ul>
);

// 고르는 칩 한 줄(자료 찾기 상황).
export const ChipLine = ({ isApp, ariaLabel, children }) => (
  <div role="group" aria-label={ariaLabel} className={isApp ? APP_SCROLL_LINE : 'flex flex-wrap gap-2'}>
    {children}
  </div>
);

// '자주 묻는 질문' 라벨 + 칩 줄(첫 화면·상황 안내). 웹은 라벨 · 칩 · after(전체 보기 등)를 한 줄에 감고,
// 앱은 라벨 줄을 위에 따로 두고 after는 그 줄 오른쪽 끝(A팀 일정 목록 머리처럼).
export const QuestionChipRow = ({ isApp, after, children }) => {
  if (isApp) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-m-label font-semibold text-ink-3">자주 묻는 질문</span>
          {after}
        </div>
        <ul className={APP_SCROLL_LINE}>{children}</ul>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sub font-semibold text-ink-3">자주 묻는 질문</span>
      <ul className="contents">{children}</ul>
      {after}
    </div>
  );
};

// 앱 자료 찾기의 결과 종류 줄. 앱 밑줄 탭(app/components/UnderlineTabs — 부동산 상세·수리 목록·일정)과 같은 모양:
// 선택은 굵은 글씨 + 초록 밑줄, 나머지 ink-3. 바로 위 상황 칩(캡슐)과 모양을 달리해 "상황 고르기"와 "결과 종류 고르기"가 섞여 보이지 않게 한다.
// 탭 내용을 갈아 끼우는 탭이 아니라 결과를 거르는 고르기라 role="group" + aria-pressed(웹 SegmentedControl과 같은 약속). 칸이 넘치면 가로로 민다.
export const ResultTypeTabs = ({ ariaLabel, options, value, onChange }) => (
  <div role="group" aria-label={ariaLabel} className="flex overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    {options.map((option) => {
      const selected = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          aria-pressed={selected}
          onClick={() => onChange(option.value)}
          className={`-mb-px min-h-11 flex-1 shrink-0 whitespace-nowrap border-b-2 px-3 text-body transition-colors ${
            selected ? 'border-accent font-semibold text-ink' : 'border-transparent font-medium text-ink-3'
          }`}
        >
          {option.label}
          {option.count !== undefined && <span className="ml-1 font-num tabular-nums">{option.count}</span>}
        </button>
      );
    })}
  </div>
);
