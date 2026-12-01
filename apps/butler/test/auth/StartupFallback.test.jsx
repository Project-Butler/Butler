// 세션 확인·화면 내려받기를 기다리는 동안의 전체 화면(#314).
// 실패 조건: 처음부터 글자(안내 문구)가 그려짐 · 오래 기다려도 아무것도 안 보임 · 화면 틀이 surface 와 다름.
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let mod;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  mod = await import('../../src/auth/StartupFallback'); // 페이지를 연 시각 = 모듈을 불러온 시각
});
afterEach(() => vi.useRealTimers());

describe('StartupFallback', () => {
  it('처음에는 글자 없이 배경만 깐다 (브라우저가 새로고침 전 화면을 붙잡고 있게)', () => {
    const { container } = render(<mod.StartupFallback shape="web" />);
    expect(container.textContent).toBe('');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('페이지를 연 뒤 SHELL_DELAY_MS 가 지나도 기다리는 중이면 화면 틀 뼈대를 그린다', () => {
    render(<mod.StartupFallback shape="web" />);
    act(() => { vi.advanceTimersByTime(mod.SHELL_DELAY_MS - 1); });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('불러오는 중입니다')).toHaveClass('sr-only'); // 스크린 리더에만 읽힌다
  });

  it('페이지를 연 지 오래됐으면(로그인 뒤 화면 내려받기 등) 바로 뼈대를 그린다', () => {
    vi.advanceTimersByTime(mod.SHELL_DELAY_MS);
    render(<mod.StartupFallback shape="web" />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it.each([
    ['web', 'web'],
    ['app', 'app'],
    [null, 'plain'],
  ])('shape=%s 이면 %s 뼈대', (shape, expected) => {
    vi.advanceTimersByTime(mod.SHELL_DELAY_MS);
    render(<mod.StartupFallback shape={shape} />);
    expect(screen.getByRole('status')).toHaveAttribute('data-shape', expected);
  });
});
