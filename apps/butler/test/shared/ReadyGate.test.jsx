// 메뉴를 옮길 때 새 화면이 데이터까지 준비된 뒤 한 번에 바뀌는지.
// 실패 조건: 준비되기 전에 새 화면(로딩 표시 포함)이 보임 · 준비 중 옛 화면이 사라짐 · 같은 묶음 이동이 기다림 · 오래 걸려도 영영 안 바뀜.
import { useQuery } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ReadyGate, useShellHold } from '../../src/shared/ReadyGate/ReadyGate';

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const Page = ({ name, fetcher }) => {
  const query = useQuery({ queryKey: ['page', name], queryFn: fetcher });
  return <p>{query.data ? `${name} 준비됨` : `${name} 불러오는 중`}</p>;
};

const setup = (fetchers) => {
  let navigate;
  const Probe = () => {
    navigate = useNavigate();
    return null;
  };
  const Gated = () => {
    const location = useLocation();
    const group = location.pathname.startsWith('/logs') ? 'logs' : location.pathname;
    return (
      <ReadyGate location={location} group={group}>
        <Routes>
          <Route path="/home" element={<Page name="home" fetcher={fetchers.home} />} />
          <Route path="/contracts" element={<Page name="contracts" fetcher={fetchers.contracts} />} />
          <Route path="/logs" element={<Page name="logs" fetcher={fetchers.logs} />} />
          <Route path="/logs/new" element={<Page name="logs" fetcher={fetchers.logs} />} />
        </Routes>
      </ReadyGate>
    );
  };
  render(
    <MemoryRouter initialEntries={['/home']}>
      <Probe />
      <Gated />
    </MemoryRouter>,
  );
  return { go: (path) => act(() => navigate(path)) };
};

describe('ReadyGate', () => {
  it('새 화면이 준비될 때까지 옛 화면을 두고, 준비되면 로딩 표시 없이 한 번에 바꾼다', async () => {
    const slow = deferred();
    const { go } = setup({ home: () => Promise.resolve('h'), contracts: () => slow.promise });
    expect(await screen.findByText('home 준비됨')).toBeVisible();

    go('/contracts');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.getByText('home 준비됨')).toBeVisible();
    expect(screen.queryByText('contracts 불러오는 중')).not.toBeVisible(); // 준비 중 새 화면은 숨겨져 있다

    await act(async () => slow.resolve('c'));
    await waitFor(() => expect(screen.getByText('contracts 준비됨')).toBeVisible());
    expect(screen.queryByText('home 준비됨')).not.toBeInTheDocument();
    expect(screen.queryByText('contracts 불러오는 중')).not.toBeInTheDocument();
  });

  it('같은 묶음의 이동(팝업·패널)은 기다리지 않고 그 화면이 그대로 갱신된다', async () => {
    const fetchers = { home: () => Promise.resolve('h'), logs: vi.fn(() => Promise.resolve('l')) };
    const { go } = setup(fetchers);
    go('/logs');
    await waitFor(() => expect(screen.getByText('logs 준비됨')).toBeVisible());

    go('/logs/new');
    expect(screen.getByText('logs 준비됨')).toBeVisible();
    expect(fetchers.logs).toHaveBeenCalledTimes(1);
  });

  // 최대 대기는 1초다(임대인 웹·관리자 공통). 실패 조건: 1초가 되기 전에 바뀜 · 1초가 지나도 안 바뀜(예전 3초로 돌아감).
  it('1초가 지나도 준비되지 않으면 기다리다 그대로 바꾼다(그때는 화면의 로딩 표시가 보인다)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { go } = setup({ home: () => Promise.resolve('h'), contracts: () => new Promise(() => {}) });
      await screen.findByText('home 준비됨');
      go('/contracts');
      await act(async () => vi.advanceTimersByTime(900));
      expect(screen.getByText('home 준비됨')).toBeVisible(); // 1초 전에는 옛 화면
      expect(screen.queryByText('contracts 불러오는 중')).not.toBeVisible();

      await act(async () => vi.advanceTimersByTime(200)); // 합쳐서 1.1초
      await waitFor(() => expect(screen.getByText('contracts 불러오는 중')).toBeVisible());
      expect(screen.queryByText('home 준비됨')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

// 새로고침·처음 열기(#314). holdFirst 면 첫 화면도 데이터가 준비될 때까지 숨겨 둔다.
// 실패 조건: 준비 전에 첫 화면(로딩 표시 포함)이 보임 · 준비돼도 안 나타남 · 1초가 지나도 안 나타남 · 리다이렉트로 주소가 바뀌면 영영 안 나타남.
describe('ReadyGate holdFirst: 처음 열 때도 데이터가 준비된 뒤 한 번에 보인다', () => {
  const setupFirst = (fetcher, { initial = '/home', onFirstReveal } = {}) => {
    let navigate;
    const Probe = () => {
      navigate = useNavigate();
      return null;
    };
    const Gated = () => {
      const location = useLocation();
      return (
        <ReadyGate location={location} group={location.pathname} holdFirst onFirstReveal={onFirstReveal}>
          <Routes>
            <Route path="/" element={<p>루트</p>} />
            <Route path="/home" element={<Page name="home" fetcher={fetcher} />} />
            <Route path="/other" element={<Page name="other" fetcher={fetcher} />} />
          </Routes>
        </ReadyGate>
      );
    };
    render(
      <MemoryRouter initialEntries={[initial]}>
        <Probe />
        <Gated />
      </MemoryRouter>,
    );
    return { go: (path) => act(() => navigate(path)) };
  };

  it('데이터가 오기 전에는 로딩 표시도 보이지 않고, 오면 완성된 화면이 한 번에 보인다', async () => {
    const slow = deferred();
    setupFirst(() => slow.promise);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.queryByText('home 불러오는 중')).not.toBeVisible(); // 그려졌지만 숨겨져 있다
    expect(screen.queryByText('home 준비됨')).not.toBeInTheDocument();

    await act(async () => slow.resolve('h'));
    await waitFor(() => expect(screen.getByText('home 준비됨')).toBeVisible());
    expect(screen.queryByText('home 불러오는 중')).not.toBeInTheDocument();
  });

  it('1초가 지나도 준비되지 않으면 그대로 보여 준다 (그때는 화면의 뼈대가 보인다)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      setupFirst(() => new Promise(() => {}));
      await act(async () => vi.advanceTimersByTime(900));
      expect(screen.getByText('home 불러오는 중')).not.toBeVisible();
      await act(async () => vi.advanceTimersByTime(200));
      await waitFor(() => expect(screen.getByText('home 불러오는 중')).toBeVisible());
    } finally {
      vi.useRealTimers();
    }
  });

  it('기다리는 동안 주소가 바뀌어도(리다이렉트) 바뀐 주소의 화면이 나타난다', async () => {
    const slow = deferred();
    const { go } = setupFirst(() => slow.promise, { initial: '/' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    go('/home');
    await act(async () => slow.resolve('h'));
    await waitFor(() => expect(screen.getByText('home 준비됨')).toBeVisible());
    expect(screen.queryByText('루트')).not.toBeInTheDocument();
  });

  it('처음 나타나는 순간 onFirstReveal 을 한 번 부르고, 이후 메뉴 이동에서는 다시 부르지 않는다', async () => {
    const onFirstReveal = vi.fn();
    const slow = deferred();
    const { go } = setupFirst(() => slow.promise, { onFirstReveal });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(onFirstReveal).not.toHaveBeenCalled();
    await act(async () => slow.resolve('h'));
    await waitFor(() => expect(onFirstReveal).toHaveBeenCalledTimes(1));
    go('/other');
    await waitFor(() => expect(screen.getByText('other 준비됨')).toBeVisible());
    expect(onFirstReveal).toHaveBeenCalledTimes(1);
  });

  it('holdFirst 가 없으면 예전처럼 첫 화면이 바로 보인다', async () => {
    setup({ home: () => new Promise(() => {}) });
    expect(screen.getByText('home 불러오는 중')).toBeVisible();
  });
});

describe('useShellHold: 사이드바 같은 바깥 틀도 첫 화면과 함께 나타나게 한다', () => {
  it('처음에는 숨김, onFirstReveal 을 부르면 보임', () => {
    const { result } = renderHook(() => useShellHold());
    expect(result.current.holdProps.hidden).toBe(true);
    expect(result.current.holdProps.className).toBeUndefined();
    act(() => result.current.onFirstReveal());
    expect(result.current.holdProps.hidden).toBe(false);
    expect(result.current.holdProps.className).toBe('contents');
  });

  it('onFirstReveal 참조는 다시 그려도 같다 (ReadyGate 의 effect 가 반복되지 않게)', () => {
    const { result, rerender } = renderHook(() => useShellHold());
    const before = result.current.onFirstReveal;
    rerender();
    expect(result.current.onFirstReveal).toBe(before);
  });
});
