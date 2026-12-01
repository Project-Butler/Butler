import { FONT_SIZE_OPTIONS } from '../../utils/displaySettings';
import themeDark from './assets/theme-dark.svg';
import themeLight from './assets/theme-light.svg';
import themeSystem from './assets/theme-system.svg';

// 설정 화면 그림 카드의 미리보기 그림(#324). 장식이라 스크린 리더는 읽지 않는다(이름은 버튼 글자로 읽는다).
// 웹 홈 축소판(사이드바 · 목록)으로 그린다. 높이는 100으로 두고, 폭은 칸 수에 맞춘다(2칸 246 · 3칸 160 · 4칸 117).
// 그래야 칸 수가 다른 두 카드가 한 줄에 놓여도 그림 높이가 비슷하다.
// 테마 그림은 지금 테마와 상관없이 라이트·다크로 보여야 해서 색을 SVG 파일에 고정했다(픽토그램처럼). 나머지는 지금 테마 색(토큰)을 따른다.
const THEME_SRC = { system: themeSystem, light: themeLight, dark: themeDark };
const HEIGHT = 100;

// 목록 줄: 그림 칸 · 제목 · 설명 · 오른쪽 날짜. compact(밀도)면 줄 간격을 좁히고 설명을 뺀다. 줄 사이 선은 첫 줄 위에는 긋지 않는다.
const ListRows = ({ x, width, height, compact }) => {
  const gap = compact ? 10 : 15;
  const box = compact ? 6 : 9;
  const count = Math.floor((height - 8 - (box + 3)) / gap) + 1;
  return Array.from({ length: count }, (_, index) => {
    const y = 8 + index * gap;
    return (
      <g key={y}>
        {index > 0 && <rect x={x} y={y} width={width} height="1" className="fill-line" />}
        <rect x={x} y={y + (compact ? 2 : 3)} width={box} height={box} rx="2" className="fill-dash" />
        <rect x={x + box + 4} y={y + (compact ? 3.5 : 4)} width={width * 0.45} height="3" rx="1.5" className="fill-slot" />
        {!compact && <rect x={x + box + 4} y={y + 8.5} width={width * 0.28} height="2" rx="1" className="fill-dash" />}
        {width > 60 && <rect x={x + width - 18} y={y + (compact ? 4 : 6)} width="18" height="2.5" rx="1.25" className="fill-dash" />}
      </g>
    );
  });
};

// 화면 축소판. sidebar: wide(펼침, 로고 + 메뉴 글자) · narrow(아이콘만). framed: 테두리를 둘러 기기 화면처럼(자동 접힘).
const ScreenArt = ({ width, height = HEIGHT, sidebar = 'wide', compact = false, framed = false }) => {
  const edge = sidebar === 'wide' ? 36 : 16;
  const listX = edge + 8;
  return (
    <>
      <rect width={width} height={height} rx={framed ? 4 : 0} className="fill-surface" />
      <rect x={edge} width="1" height={height} className="fill-line" />
      {sidebar === 'wide' ? (
        <>
          <rect x="8" y="8" width="8" height="8" rx="2" className="fill-accent" />
          <rect x="19" y="10" width="11" height="4" rx="2" className="fill-slot" />
          <rect x="5" y="22" width="27" height="9" rx="3" className="fill-surface-2" />
          <rect x="9" y="25" width="15" height="3" rx="1.5" className="fill-slot" />
          {[
            [37, 13],
            [46, 17],
            [55, 11],
            [64, 15],
          ]
            .filter(([y]) => y < height - 6)
            .map(([y, menuWidth]) => (
              <rect key={y} x="9" y={y} width={menuWidth} height="3" rx="1.5" className="fill-dash" />
            ))}
        </>
      ) : (
        <>
          <rect x="4" y="8" width="8" height="8" rx="2" className="fill-accent" />
          <rect x="2.5" y="21" width="11" height="11" rx="3" className="fill-surface-2" />
          <rect x="5.5" y="24" width="5" height="5" rx="1.5" className="fill-slot" />
          {[37, 47, 57, 67]
            .filter((y) => y < height - 6)
            .map((y) => (
              <rect key={y} x="5.5" y={y} width="5" height="5" rx="1.5" className="fill-dash" />
            ))}
        </>
      )}
      <ListRows x={listX} width={width - listX - 8} height={height} compact={compact} />
      {framed && <rect x="0.5" y="0.5" width={width - 1} height={height - 1} rx="4" className="fill-none stroke-dash" />}
    </>
  );
};

const Art = ({ width, children }) => (
  <svg viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden="true" className="block h-auto w-full">
    {children}
  </svg>
);

// 자동 접힘: 넓은 화면은 펼침, 좁은 화면은 아이콘만.
const SidebarAutoArt = () => (
  <Art width={160}>
    <rect width="160" height={HEIGHT} className="fill-surface" />
    <g transform="translate(6 14)">
      <ScreenArt width={92} height={72} framed />
    </g>
    <g transform="translate(108 24)">
      <ScreenArt width={46} height={62} sidebar="narrow" framed />
    </g>
  </Art>
);

// 글자 크기: '가'를 그 배율로 키우고 줄인다. 그림 안 크기라 지금 고른 글자 크기(--font-scale)와 상관없이 서로 비교된다.
const FontSizeArt = ({ value }) => {
  const { scale } = FONT_SIZE_OPTIONS.find((option) => option.value === value);
  return (
    <Art width={117}>
      <rect width="117" height={HEIGHT} className="fill-surface" />
      <text x="58.5" y="50" textAnchor="middle" dominantBaseline="central" fontSize={40 * scale} fontWeight="600" className="fill-ink">
        가
      </text>
    </Art>
  );
};

// setting: displaySettings 의 설정 이름(theme · density · sidebar · fontSize), value: 그 선택지 값
export const DisplayPreview = ({ setting, value }) => {
  if (setting === 'theme') return <img src={THEME_SRC[value]} alt="" aria-hidden="true" className="block h-auto w-full" />;
  if (setting === 'density') {
    return (
      <Art width={246}>
        <ScreenArt width={246} compact={value === 'compact'} />
      </Art>
    );
  }
  if (setting === 'sidebar') {
    if (value === 'auto') return <SidebarAutoArt />;
    return (
      <Art width={160}>
        <ScreenArt width={160} sidebar={value === 'collapsed' ? 'narrow' : 'wide'} />
      </Art>
    );
  }
  return <FontSizeArt value={value} />;
};
