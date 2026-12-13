// @vitest-environment node
// 디자인 토큰이 기준 값과 맞는지.
//   색: #311 디자인 개편 가이드(docs/design/design.md §3 라이트, §9 다크 제안값, 2026-11-30). 앱 C안 · 웹 B안 시안에서 뽑은 값이다.
//   글자 크기: Figma Foundations 스냅샷 (fileKey ttUBxWD5lrOZJlHXZbxM6D › 01 Foundations, node 2:164, 2026-11-06 확인). 개편에서 크기는 바꾸지 않았다.
import { readFileSync } from 'node:fs';
import tailwindConfig from '@butler/config/tailwind.config.js';
import { describe, expect, it } from 'vitest';

// 색은 CSS 변수(rgb 채널)로 두고(#176 다크 모드), 라이트 값은 index.css 의 :root, 다크 값은 :root[data-theme='dark'] 에 있다.
// tailwind 설정은 그 변수를 가리키므로, 값은 CSS 에서 읽어 hex 로 바꿔 기준 값과 비교한다.
const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
const readVars = (selector) => {
  const block = css.split(selector)[1]?.split('}')[0] ?? '';
  return Object.fromEntries(
    [...block.matchAll(/--color-([\w-]+):\s*(\d+) (\d+) (\d+);/g)].map(([, name, r, g, b]) => [name, [r, g, b].map(Number)]),
  );
};
const toHex = (channels) => `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
const LIGHT_VARS = readVars(':root {');
const DARK_VARS = readVars(":root[data-theme='dark'] {");
const varName = (path) => path.filter((key) => key !== 'DEFAULT').join('-');
const scaled = (px) => `calc(${px}px * var(--font-scale, 1))`;

// #311 라이트 색. 회색 계열을 초록빛에서 중립으로 바꾸고, warn 을 주황으로, 초록 면(hero)·로고 점(gold)을 추가했다.
// ink-3·warn-ink 는 시안 값(#727a86·#c46a12)이 작은 글자 대비 4.5:1 에 못 미쳐 조금 진하게 고른 값이다.
const DESIGN_COLORS = {
  accent: '#0e6b5c', accentStrong: '#0a5246', accentSoft: '#ddefea',
  seal: '#34479e', sealInk: '#2b3b85', sealSoft: '#e4e8f7', sealBox: '#f6f7fd',
  ink: '#1c2027', ink2: '#4a515c', ink3: '#656d78',
  ok: '#1e7f4e', okInk: '#17643d', okSoft: '#ddf1e5',
  warn: '#e8862e', warnInk: '#ad5710', warnSoft: '#fdf0e4',
  crit: '#b83a28', critInk: '#9c3020', critSoft: '#f8e0db', critBox: '#fdf3f1',
  ground: '#f1f2f4', surface: '#ffffff', surface2: '#f4f5f7', line: '#eceff1', dash: '#d7dbe0', slot: '#aab0b9',
  hero: '#0e6b5c', heroSub: '#bfe3d8', gold: '#ffd45c',
};
// #311 다크 제안값 중 바뀐 것. 나머지(accent·seal·ok·crit)는 이전 다크 값 그대로다.
const DESIGN_DARK = {
  ground: '#121417', surface: '#1a1d21', 'surface-2': '#22262b', line: '#2c3036', dash: '#3a3f46', slot: '#6a717b',
  ink: '#eceef1', 'ink-2': '#b4bac2', 'ink-3': '#8e959f',
  warn: '#f0a050', 'warn-ink': '#f4b36e', 'warn-soft': '#3a2a17',
  hero: '#105448', 'hero-sub': '#bfe3d8', gold: '#ffd45c',
};
// 색 이름 → tailwind theme.extend.colors 안의 경로
const COLOR_PATH = {
  accent: ['accent', 'DEFAULT'], accentStrong: ['accent', 'strong'], accentSoft: ['accent', 'soft'],
  seal: ['seal', 'DEFAULT'], sealInk: ['seal', 'ink'], sealSoft: ['seal', 'soft'], sealBox: ['seal', 'box'],
  ink: ['ink', 'DEFAULT'], ink2: ['ink', '2'], ink3: ['ink', '3'],
  ok: ['ok', 'DEFAULT'], okInk: ['ok', 'ink'], okSoft: ['ok', 'soft'],
  warn: ['warn', 'DEFAULT'], warnInk: ['warn', 'ink'], warnSoft: ['warn', 'soft'],
  crit: ['crit', 'DEFAULT'], critInk: ['crit', 'ink'], critSoft: ['crit', 'soft'], critBox: ['crit', 'box'],
  ground: ['ground'], surface: ['surface'], surface2: ['surface-2'], line: ['line'], dash: ['dash'], slot: ['slot'],
  hero: ['hero', 'DEFAULT'], heroSub: ['hero', 'sub'], gold: ['gold'],
};

// 글자 단계: [크기 px, 줄 높이, 자간 %]. 굵기는 클래스(font-medium·font-semibold…)로 따로 정한다.
const FIGMA_TEXT = {
  display: [32, 1.3, -2], page: [28, 1.3, -2], 'page-sm': [24, 1.3, -2], h1: [22, 1.5, 0], section: [18, 1.5, 0],
  card: [16, 1.5, 0], 'card-sm': [15, 1.5, 0], body: [14, 1.5, 0], 'body-m': [14, 1.5, 0], label: [13, 1.5, 0],
  sub: [12.5, 1.5, 0], chip: [12, 1.5, 0], eyebrow: [11.5, 1.5, 6], tab: [11, 1.5, 0], 'tab-on': [11, 1.5, 0],
  btn: [15, 1.5, 0], 'btn-sm': [14, 1.5, 0],
  'num/kpi': [28, 1.3, -1], 'num/lg': [20, 1.3, -1], 'num/body': [14, 1.3, 0], 'num/sub': [12.5, 1.3, 0], 'num/chip': [12, 1.3, 0],
};
// Figma 글자 이름 → tailwind fontSize 키. 크기가 같고 굵기·줄 높이만 다른 것은 같은 키를 쓴다.
const SIZE_KEY = {
  display: 'display', page: 'page', 'page-sm': 'page-sm', h1: 'h1', section: 'section', card: 'card', 'card-sm': 'card-sm',
  body: 'body', 'body-m': 'body', label: 'label', sub: 'sub', chip: 'chip', eyebrow: 'eyebrow', tab: 'tab', 'tab-on': 'tab',
  btn: 'btn', 'btn-sm': 'btn-sm', 'num/kpi': 'kpi', 'num/lg': 'num-lg', 'num/body': 'body', 'num/sub': 'sub', 'num/chip': 'chip',
};
// 이번에 Figma 에 맞춰 새로 넣은 글자 키: 줄 높이·자간까지 Figma 값을 따른다.
// #98: 기존 키(h1·card·label·sub·chip·kpi)는 줄 높이가 Figma 와 달라 웹 화면을 지키려고 덮어쓰지 않았다. 앱(모바일) 화면은 아래 새 키로 Figma 값을 그대로 쓴다.
//   m-* = 같은 크기에 줄 높이 1.5(Figma). num-* = 숫자 글꼴 단계(줄 높이 1.3).
const ADDED_SIZE_KEYS = {
  'card-sm': 'card-sm', tab: 'tab', btn: 'btn', 'btn-sm': 'btn-sm', 'num-lg': 'num/lg',
  'm-h1': 'h1', 'm-card': 'card', 'm-label': 'label', 'm-sub': 'sub', 'm-chip': 'chip',
  'num-kpi': 'num/kpi', 'num-body': 'num/body', 'num-sub': 'num/sub',
};

const extend = tailwindConfig.theme.extend;
const pick = (object, path) => path.reduce((value, key) => value?.[key], object);
// 크기는 scaled() 꼴(calc(Npx * var(--font-scale, 1)))이라 px 숫자만 꺼낸다.
const sizeOf = (key) => {
  const [size, options] = Array.isArray(extend.fontSize[key]) ? extend.fontSize[key] : [extend.fontSize[key], {}];
  return { size: Number.parseFloat(String(size).match(/calc\(([\d.]+)px/)?.[1]), lineHeight: Number.parseFloat(options?.lineHeight), letterSpacing: options?.letterSpacing };
};

describe('#311: 색 토큰이 디자인 개편 가이드와 같다', () => {
  it('색 이름마다 tailwind 경로 매핑이 있다 (새 색을 스냅샷에 넣고 매핑을 빼먹지 않게)', () => {
    expect(Object.keys(COLOR_PATH).sort()).toEqual(Object.keys(DESIGN_COLORS).sort());
  });

  it.each(Object.entries(DESIGN_COLORS))('%s = %s', (name, hex) => {
    const actual = pick(extend.colors, COLOR_PATH[name]);
    expect(actual, `theme.extend.colors.${COLOR_PATH[name].join('.')} 가 없다`).toBeDefined();
    const variable = varName(COLOR_PATH[name]);
    expect(actual, `${name} 은 CSS 변수를 가리킨다`).toBe(`rgb(var(--color-${variable}) / <alpha-value>)`);
    expect(toHex(LIGHT_VARS[variable] ?? []), `index.css :root --color-${variable}`).toBe(hex);
  });
});

describe('#176: 다크 모드 색', () => {
  it('다크도 라이트와 같은 색 이름을 빠짐없이 정의한다 (한쪽만 늘리고 잊지 않게)', () => {
    expect(Object.keys(DARK_VARS).sort()).toEqual(Object.keys(LIGHT_VARS).sort());
  });

  it('tailwind 색마다 라이트 변수가 있다', () => {
    const used = Object.values(COLOR_PATH).map(varName);
    // hover 는 시안에 없는 채운 버튼용 색이라 따로 확인한다.
    expect(Object.keys(LIGHT_VARS).sort()).toEqual([...used, 'accent-hover', 'seal-hover'].sort());
  });

  it.each(Object.entries(DESIGN_DARK))('#311 다크 %s = %s', (variable, hex) => {
    expect(toHex(DARK_VARS[variable] ?? []), `index.css 다크 --color-${variable}`).toBe(hex);
  });

  it('글자색(ink)은 다크에서 배경(surface)보다 밝다', () => {
    const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    expect(luminance(DARK_VARS.ink)).toBeGreaterThan(luminance(DARK_VARS.surface));
    expect(luminance(DARK_VARS.surface)).toBeGreaterThan(luminance(DARK_VARS.ground));
  });
});

describe('글자 크기 토큰이 Figma Foundations 와 같다', () => {
  it('Figma 글자 이름마다 tailwind 키 매핑이 있다', () => {
    expect(Object.keys(SIZE_KEY).sort()).toEqual(Object.keys(FIGMA_TEXT).sort());
  });

  it.each(Object.entries(FIGMA_TEXT))('%s: 크기가 같다', (name, [size]) => {
    const key = SIZE_KEY[name];
    expect(extend.fontSize[key], `theme.extend.fontSize['${key}'] 가 없다`).toBeDefined();
    expect(sizeOf(key).size).toBe(size);
  });

  it.each(Object.entries(ADDED_SIZE_KEYS))('새로 넣은 %s 는 줄 높이·자간도 Figma(%s)와 같다', (key, figmaName) => {
    const [, lineHeight, letterSpacingPercent] = FIGMA_TEXT[figmaName];
    const actual = sizeOf(key);
    expect(actual.lineHeight).toBe(lineHeight);
    if (letterSpacingPercent !== 0) expect(actual.letterSpacing).toBe(`${letterSpacingPercent / 100}em`);
  });
});

describe('#97: 이미 있던 글자 단계 값은 덮어쓰지 않는다', () => {
  it('기존 글자 단계의 크기(px)·줄 높이·자간이 그대로다. 크기는 글자 배율(--font-scale)을 곱한다 (Figma 와 줄 높이가 다른 곳도 일부러 두었다)', () => {
    const existing = {
      display: [32, '1.25', '-0.02em'], page: [28, '1.3', '-0.02em'], 'page-sm': [24, '1.3', '-0.02em'],
      h1: [22, '1.35'], section: [18, '1.4'], card: [16, '1.4'], body: [14, '1.5'], label: [13, '1.4'],
      sub: [12.5, '1.4'], chip: [12, '1.3'], eyebrow: [11.5, '1.3', '0.06em'], kpi: [28, '1.1', '-0.01em'],
    };
    for (const [key, [size, lineHeight, letterSpacing]] of Object.entries(existing)) {
      const [actualSize, options] = extend.fontSize[key];
      expect(actualSize, `${key} 크기`).toBe(scaled(size));
      expect(options.lineHeight, `${key} 줄 높이`).toBe(lineHeight);
      expect(options.letterSpacing, `${key} 자간`).toBe(letterSpacing);
    }
  });
});

describe('#311: 모서리 · 글꼴 · 새 글자 단계', () => {
  it('카드 모서리는 16(웹 카드), 초록 면·앱 카드는 panel 20. 버튼·입력·칩은 그대로다', () => {
    expect(extend.borderRadius).toMatchObject({ card: '16px', panel: '20px', btn: '12px', input: '10px', chip: '8px' });
  });

  it('본문·숫자 글꼴은 Pretendard 이고 IBM Plex 는 쓰지 않는다', () => {
    expect(extend.fontFamily.sans[0]).toBe('Pretendard');
    expect(extend.fontFamily.num[0]).toBe('Pretendard');
    expect(JSON.stringify(extend.fontFamily)).not.toContain('IBM Plex');
  });

  it('앱 하위 화면 제목 m-title 은 20 / 1.4, 초록 카드 제목 자간(tracking-hero)은 -0.035em', () => {
    expect(sizeOf('m-title')).toMatchObject({ size: 20, lineHeight: 1.4 });
    expect(extend.letterSpacing.hero).toBe('-0.035em');
  });
});

// #469 인증 화면 개편: 로고 글자는 앱 전체가 Gloock, 본문 SUIT·소제목 고운바탕은 인증 화면에만 쓴다.
describe('#469: 로고·인증 화면 글꼴', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

  it('로고 글자(font-logo)는 Gloock 이고 자간은 -0.01em 이다. Plus Jakarta Sans 는 쓰지 않는다', () => {
    expect(extend.fontFamily.logo[0]).toBe('Gloock');
    expect(extend.letterSpacing.logo).toBe('-0.01em');
    expect(JSON.stringify(extend.fontFamily)).not.toContain('Plus Jakarta');
  });

  it('인증 화면 본문(font-auth)은 SUIT, 소제목(font-tagline)은 고운바탕이다', () => {
    // SUIT 가변 글꼴 CSS 가 정하는 이름은 'SUIT Variable' 이다(jsDelivr sun-typeface/SUIT@2.0.5).
    expect(extend.fontFamily.auth[0]).toBe('SUIT Variable');
    expect(extend.fontFamily.tagline[0]).toBe('Gowun Batang');
  });

  it('index.html 이 Gloock·고운바탕·SUIT 를 불러오고 Plus Jakarta Sans 는 부르지 않는다', () => {
    expect(html).toContain('family=Gloock');
    expect(html).toContain('family=Gowun+Batang');
    expect(html).toContain('https://cdn.jsdelivr.net/gh/sun-typeface/SUIT@2.0.5/fonts/variable/woff2/SUIT-Variable.css');
    expect(html).not.toContain('Plus+Jakarta+Sans');
  });
});
