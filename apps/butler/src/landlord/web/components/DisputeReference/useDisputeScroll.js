import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// 분쟁 화면 스크롤 규칙: 새로 들어오면(PUSH·REPLACE) 맨 위부터, [뒤로]·[앞으로](POP)로 돌아오면 떠날 때 보던 자리로.
// 위치는 기록 한 칸(location.key + 경로)마다 sessionStorage에 둔다. 저장소가 막혀 있으면 맨 위로만 간다.
// 경로도 붙이는 까닭: 새로 연 탭·새로고침의 첫 칸은 key가 늘 'default'라, 주소창에 다른 주소를 치면 칸이 겹친다.
const storageKey = (name, key) => `butler:dispute:${name}:${key}:${window.location.pathname}`;

const read = (name, key) => {
  try {
    const saved = sessionStorage.getItem(storageKey(name, key));
    return saved === null ? null : JSON.parse(saved);
  } catch {
    return null;
  }
};

const write = (name, key, value) => {
  try {
    sessionStorage.setItem(storageKey(name, key), JSON.stringify(value));
  } catch {
    // 저장소를 못 쓰면 기억하지 않는다(동작은 그대로).
  }
};

const RESTORE_LIMIT_MS = 1000;
const USER_SCROLL_EVENTS = ['wheel', 'touchstart', 'keydown'];

const isHidden = (anchor) => Boolean(anchor?.closest('[hidden]'));

// 웹은 다른 메뉴에서 넘어올 때 새 화면을 숨긴 칸에 미리 그린다(ReadyGate). 그때 바로 움직이면 아직 보이는 이전 화면이 먼저 튀어서,
// 숨은 칸 안이면 보일 때 움직인다. 반환값은 기다림을 그만두는 함수(기다리지 않으면 undefined).
const whenShown = (anchor, run) => {
  const hiddenSlot = anchor?.closest('[hidden]');
  if (!hiddenSlot) {
    run();
    return undefined;
  }
  const observer = new MutationObserver(() => {
    if (hiddenSlot.hidden) return;
    observer.disconnect();
    run();
  });
  observer.observe(hiddenSlot, { attributes: true, attributeFilter: ['hidden'] });
  return () => observer.disconnect();
};

// ready: 돌아왔을 때 자리를 되돌릴 만큼 내용이 그려졌는지(데이터를 받는 화면은 받은 뒤 true).
// 경로(pathname)가 바뀔 때만 움직인다 — 칩·검색어처럼 주소 뒤쪽(?q=…)만 바꾸는 것은 같은 화면이라 그대로 둔다.
// 돌려주는 ref는 화면 맨 바깥 요소에 단다(숨은 칸 안인지 보는 표식).
// 웹 ReadyGate는 이동 종류를 늘 POP으로 넘기지만, 새로 들어온 기록 칸엔 저장된 위치가 없어서 맨 위로 가는 것은 같다.
export const useDisputeScroll = ({ ready = true } = {}) => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const keyRef = useRef(location.key);
  keyRef.current = location.key;
  const pendingRef = useRef(null);
  const anchorRef = useRef(null);

  // 스크롤할 때마다 지금 기록 칸에 위치를 적어 둔다(떠나는 순간엔 새 화면이 그려지며 위치가 이미 바뀌어 있어서).
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      // 숨은 칸에서 준비 중일 때 움직이는 건 이전 화면이라 적지 않는다.
      if (isHidden(anchorRef.current)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => write('y', keyRef.current, window.scrollY));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  useEffect(() => {
    const saved = navigationType === 'POP' ? read('y', location.key) : null;
    if (typeof saved === 'number') {
      pendingRef.current = saved;
    } else {
      pendingRef.current = null;
      return whenShown(anchorRef.current, () => window.scrollTo?.(0, 0));
    }
    return undefined;
    // 경로가 바뀔 때만(위 설명). location.key·navigationType은 그 순간 값을 읽는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // 돌아온 직후엔 늦게 그려지는 덩어리(사례 상세의 관련 자료 등) 때문에 화면이 잠깐 짧아 그 자리까지 못 내려간다(맨 아래였으면 90px 위에서 멈춤).
  // 그래서 닿을 때까지 프레임마다 다시 맞춘다(최대 1초). 그 사이 사용자가 직접 움직이면 멈춘다.
  useEffect(() => {
    if (!ready || pendingRef.current === null) return undefined;
    const y = pendingRef.current;
    pendingRef.current = null;
    let startedAt = 0;
    let frame = 0;
    const stop = () => {
      cancelAnimationFrame(frame);
      USER_SCROLL_EVENTS.forEach((type) => window.removeEventListener(type, stop));
    };
    const tick = () => {
      window.scrollTo?.(0, y);
      if (Math.abs(window.scrollY - y) < 1 || performance.now() - startedAt > RESTORE_LIMIT_MS) {
        stop();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      startedAt = performance.now();
      USER_SCROLL_EVENTS.forEach((type) => window.addEventListener(type, stop, { passive: true }));
      tick();
    };
    const cancelWait = whenShown(anchorRef.current, start);
    return () => {
      cancelWait?.();
      stop();
    };
  }, [ready, location.pathname]);

  return anchorRef;
};

// 기록 칸마다 기억하는 화면 상태(예: 상황 안내에서 펼친 단계). [뒤로]로 돌아오면 떠날 때 값, 새로 들어오면 initial.
// 값은 JSON으로 저장되므로 배열·숫자·글자만 쓴다.
export const useRememberedState = (name, initial) => {
  const { key } = useLocation();
  const [value, setValue] = useState(() => read(name, key) ?? initial);
  useEffect(() => {
    write(name, key, value);
  }, [name, key, value]);
  return [value, setValue];
};
