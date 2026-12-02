import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useScrollToLatest } from '../../../src/shared/threads/useScrollToLatest';

// jsdom 은 높이를 계산하지 않아 페이지 높이를 정해 두고, 맨 아래(scrollTop = scrollHeight)로 내렸는지 본다.
const page = document.scrollingElement ?? document.documentElement;
const setPageHeight = (height) => Object.defineProperty(page, 'scrollHeight', { configurable: true, value: height });

describe('useScrollToLatest (앱 대화 최근 글 보이기)', () => {
  afterEach(() => {
    page.scrollTop = 0;
  });

  it('마지막 글이 있으면 페이지 맨 아래로 내린다', () => {
    setPageHeight(2400);
    renderHook(() => useScrollToLatest('m3'));
    expect(page.scrollTop).toBe(2400);
  });

  it('글이 없으면 움직이지 않는다', () => {
    setPageHeight(2400);
    renderHook(() => useScrollToLatest(null));
    expect(page.scrollTop).toBe(0);
  });

  it('마지막 글이 바뀔 때만 다시 내린다(이전 글을 위에 붙여도 마지막 글이 같으면 그대로)', () => {
    setPageHeight(2400);
    const { rerender } = renderHook(({ id }) => useScrollToLatest(id), { initialProps: { id: 'm3' } });
    page.scrollTop = 500;
    setPageHeight(3000);
    rerender({ id: 'm3' });
    expect(page.scrollTop).toBe(500);
    rerender({ id: 'm4' });
    expect(page.scrollTop).toBe(3000);
  });
});
