// 내 부동산의 현재/예전 소유 탭. 두 화면 같은 자리·같은 모양(docs/25 시안: 필터 칩 모양, design.md §7-8).
// active: 'OWNER' | 'FORMER_OWNER'. 개수를 모르면(불러오는 중) 숫자를 비운다.
const TABS = [
  { relation: 'OWNER', label: '현재 소유', key: 'buildingList' },
  { relation: 'FORMER_OWNER', label: '예전 소유', key: 'properties' },
];

export const OwnershipTabs = ({ active, counts = {}, onNavigate }) => (
  <div role="tablist" aria-label="소유 구분" className="flex gap-1.5">
    {TABS.map(({ relation, label, key }) => {
      const isSelected = relation === active;
      return (
        <button
          key={relation}
          type="button"
          role="tab"
          aria-selected={isSelected}
          onClick={() => !isSelected && onNavigate(key, relation === 'FORMER_OWNER' ? { relation } : {}, { replace: true })}
          className={`inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-label font-medium transition-colors ${
            isSelected ? 'bg-accent text-white' : 'bg-surface-2 text-ink-2 hover:text-ink'
          }`}
        >
          {label}
          {counts[relation] != null && <b className="font-num font-bold tabular-nums">{counts[relation]}</b>}
        </button>
      );
    })}
  </div>
);
