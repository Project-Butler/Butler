import { useSyncExternalStore } from 'react';

// 지금 글자 배율(<html> 의 --font-scale, 임대인 웹 설정 "글자 크기"). 값이 없으면(앱 화면 · 설정 전) 1.
// 글자 크기는 CSS 가 이 값을 곱해 키우지만, 그림(svg) 안의 글자 자리 · 여백처럼 숫자로 잡은 값은 따라 커지지 않는다 — 그런 값에 곱한다.
// 설정이 바뀌면 <html> style 이 바뀌므로 그것을 지켜본다.
const readScale = () => {
  const value = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--font-scale'));
  return Number.isFinite(value) && value > 0 ? value : 1;
};

const subscribe = (listener) => {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  return () => observer.disconnect();
};

export const useFontScale = () => useSyncExternalStore(subscribe, readScale, () => 1);
