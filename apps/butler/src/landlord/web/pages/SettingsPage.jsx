import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Button, Card } from '@butler/ui';
import { DisplayPreview } from '../components/DisplayPreview/DisplayPreview';
import { PageHeader } from '../components/PageHeader/PageHeader';
import { useDisplaySettings } from '../hooks/useDisplaySettings';
import { DENSITY_OPTIONS, FONT_SIZE_OPTIONS, SIDEBAR_OPTIONS, THEME_OPTIONS } from '../utils/displaySettings';

// 카드 순서. 넓은 화면에서는 2열(테마·밀도 / 사이드바·글자 크기)로 놓인다.
const SETTINGS = [
  { key: 'theme', title: '테마', description: '시스템은 기기의 라이트·다크 설정을 따라가요.', options: THEME_OPTIONS },
  { key: 'density', title: '밀도', description: '컴팩트는 여백을 줄여 한 화면에 더 많이 보여 줘요.', options: DENSITY_OPTIONS },
  { key: 'sidebar', title: '사이드바', description: '자동 접힘은 화면이 좁을 때만 아이콘만 보여 줘요.', options: SIDEBAR_OPTIONS },
  { key: 'fontSize', title: '글자 크기', description: '화면 전체의 글자를 키우거나 줄여요. 간격은 그대로예요.', options: FONT_SIZE_OPTIONS },
];

const GRID_COLS = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' };

// 저장하지 않은 변경 표시: 주황 점 + 글자(design.md §7-4 상태 표시)
const DirtyMark = () => (
  <span className="inline-flex items-center gap-2">
    <i aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-warn" />
    저장하지 않은 변경이 있어요
  </span>
);

// [저장] 왼쪽 저장 상태 문구. 한 줄로만 쓰고, 보이지 않는 가장 긴 문구로 늘 자리를 잡아 둔다.
// 문구가 생겨도 제목·버튼이 밀리지 않고, 글자 크기(글자만 커짐)·밀도(rem 이 작아짐)를 바꿔도 칸이 글자와 같이 늘어 꺾이지 않는다.
const SaveStatus = ({ isDirty, isSaved }) => (
  <div className="grid justify-items-end whitespace-nowrap text-label">
    <span aria-hidden="true" className="invisible col-start-1 row-start-1">
      <DirtyMark />
    </span>
    <p role="status" className="col-start-1 row-start-1">
      {isDirty && (
        <span className="text-ink-2">
          <DirtyMark />
        </span>
      )}
      {!isDirty && isSaved && <span className="text-ok-ink">저장했어요</span>}
    </p>
  </div>
);

// 그림 카드 선택: 미리보기 그림 + 이름. 선택지 수만큼 한 줄을 나눈다.
// 고른 칸은 초록 테두리 + 체크로 표시한다(초록 면은 홈 배너 하나만, design.md §2). 안 고른 칸은 테두리 없이 흰 면만.
// 한 열(1280 미만)에서는 카드가 넓어 그림이 너무 커지므로 줄 폭을 576으로 묶는다(2열에서는 카드 폭이 그보다 좁다).
const PreviewChoices = ({ setting, title, options, value, onChange }) => (
  <div role="group" aria-label={title} className={`mt-4 grid max-w-xl gap-3 xl:max-w-none ${GRID_COLS[options.length]}`}>
    {options.map((option) => {
      const isSelected = option.value === value;
      return (
        <button key={option.value} type="button" aria-pressed={isSelected} onClick={() => onChange(option.value)} className="group min-w-0 rounded-btn">
          <span
            className={`relative block overflow-hidden rounded-btn border-2 bg-surface transition-colors ${
              isSelected ? 'border-accent' : 'border-transparent group-hover:border-dash'
            }`}
          >
            <DisplayPreview setting={setting} value={option.value} />
            {isSelected && (
              <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
                <Check size={13} strokeWidth={3} aria-hidden="true" />
              </span>
            )}
          </span>
          <span className={`mt-2 block truncate text-center text-body ${isSelected ? 'font-semibold text-ink' : 'font-medium text-ink-2 group-hover:text-ink'}`}>
            {option.label}
          </span>
        </button>
      );
    })}
  </div>
);

// 웹 화면 환경 설정(#176, 디자인 #324). 서비스 동작이 아니라 이 기기에서 화면을 어떻게 보여 줄지만 정한다(기기별 저장).
// 고르면 바로 화면에 적용되지만 [저장]을 눌러야 남는다. 저장하지 않고 이 화면을 떠나면 저장된 값으로 돌아간다. 메뉴 구성은 바꿀 수 없다.
// 홈 오른쪽 카드와 같은 회색 카드 2×2 격자(1280 미만은 한 열). 카드에 아이콘 칸은 두지 않는다(홈 섹션 제목처럼 글자만).
export const SettingsPage = () => {
  const { settings, isDirty, preview, save, discard, reset } = useDisplaySettings();
  const [isSaved, setIsSaved] = useState(false);

  // 저장하지 않고 떠나면(다른 메뉴로 이동) 미리 적용하던 값을 버린다.
  useEffect(() => discard, [discard]);

  const handlePreview = (patch) => {
    setIsSaved(false);
    preview(patch);
  };

  // 기본값도 미리 적용만 한다. 저장해야 남는다.
  const handleReset = () => {
    setIsSaved(false);
    reset();
  };

  const handleSave = () => {
    save();
    setIsSaved(true);
  };

  // 2열(1280 이상)은 카드가 한 화면보다 작아 남는 높이가 아래에 몰린다. 본문 높이를 채우고 남는 높이를 위 · 두 줄 사이 · 아래에 고르게 나눈다.
  return (
    <div className="flex min-h-full flex-col gap-6">
      <PageHeader
        title="설정"
        description="이 기기의 화면만 바꿔요. 저장하지 않고 나가면 이전 설정으로 돌아가요."
        actions={
          <>
            <SaveStatus isDirty={isDirty} isSaved={isSaved} />
            <Button variant="secondary" onClick={handleReset}>
              기본값으로
            </Button>
            <Button variant="primary" onClick={handleSave} disabled={!isDirty}>
              저장
            </Button>
          </>
        }
      />

      <div className="grid flex-1 grid-cols-1 gap-5 xl:grid-cols-2 xl:content-evenly">
        {SETTINGS.map(({ key, title, description, options }) => (
          <Card key={key} tone="panel">
            <h2 className="text-section font-bold text-ink">{title}</h2>
            <p className="mt-0.5 text-body text-ink-3">{description}</p>
            <PreviewChoices
              setting={key}
              title={title}
              options={options}
              value={settings[key]}
              onChange={(value) => handlePreview({ [key]: value })}
            />
          </Card>
        ))}
      </div>
    </div>
  );
};
