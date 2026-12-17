// 세션 상태(zustand). 지금 로그인한 사용자와, 권리자 인증이 유효한 법정동 코드를 한 곳에 둔다.
// 서버 데이터는 tanstack query, 세션만 여기. 401 처리도 clearSession 하나로 모은다.
// 액션 참조는 상태가 바뀌어도 변하지 않는다. 데이터 훅이 onUnauthorized 를 useEffect 의존성에 넣기 때문에,
// clearSession 참조가 바뀌면 요청이 무한 반복된다.
import { create } from 'zustand';
import { getMe, postLogout } from '@butler/api-client';
import { queryClient } from '../queryClient';

// 이 탭에서 마지막으로 확인한 세션(#314). 새로고침 때 세션 확인(GET /auth/me)을 기다리지 않고 바로 그리는 데만 쓴다.
// sessionStorage 라 탭을 닫으면 사라진다. 휴대폰 번호는 화면을 그리는 데 필요 없어 남기지 않는다(확인이 끝나면 다시 채워진다).
// 실제 인증은 여전히 서버 쿠키다. 남긴 값은 화면 분기용 추측일 뿐이고, 확인 결과가 오면 그것으로 바꾼다.
export const SESSION_CACHE_KEY = 'butler.session';

const readCachedSession = () => {
  try {
    const cached = JSON.parse(sessionStorage.getItem(SESSION_CACHE_KEY));
    return cached?.user?.id && cached.user.role ? cached : null;
  } catch {
    return null; // 저장소를 못 쓰거나 값이 깨졌으면 확인을 기다리는 원래 흐름으로 간다
  }
};
const writeCachedSession = (user, verifiedLegalDongCodes) => {
  try {
    if (!user) {
      sessionStorage.removeItem(SESSION_CACHE_KEY);
      return;
    }
    const { phone: _phone, ...rest } = user;
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify({ user: rest, verifiedLegalDongCodes }));
  } catch {
    /* 저장소를 못 쓰면 새로고침 때 확인을 기다릴 뿐이다 */
  }
};

export const useSessionStore = create((set, get) => ({
  user: null,
  verifiedLegalDongCodes: [],
  // 처음 열 때 쿠키 세션(GET /auth/me)을 확인하는 동안 true. 이 동안은 로그인 화면도 보호 화면도 그리지 않는다.
  isRestoring: true,

  // 새로고침해도 로그인이 풀리지 않게 쿠키 세션으로 복원한다. 401 등 실패는 로그아웃 상태로 두고 화면 판단은 호출부 몫이다.
  // resumeSession 으로 먼저 그린 사람과 다른 사람이면 그 사람의 서버 데이터가 섞이지 않게 캐시를 비운다.
  restoreSession: async () => {
    try {
      const { user, verifiedLegalDongCodes } = await getMe();
      if (get().user && get().user.id !== user.id) queryClient.clear();
      set({ user, verifiedLegalDongCodes: verifiedLegalDongCodes ?? [], isRestoring: false });
    } catch {
      if (get().user) queryClient.clear();
      set({ user: null, verifiedLegalDongCodes: [], isRestoring: false });
    }
  },

  // 이 탭에서 마지막으로 확인한 세션이 있으면 그것으로 복원을 끝낸다(#314). restoreSession 은 그대로 뒤에서 확인한다.
  // 남긴 세션이 없으면 아무것도 바꾸지 않는다(확인을 기다린다).
  resumeSession: () => {
    if (!get().isRestoring) return;
    const cached = readCachedSession();
    if (cached) set({ user: cached.user, verifiedLegalDongCodes: cached.verifiedLegalDongCodes ?? [], isRestoring: false });
  },

  login: ({ user, verifiedLegalDongCodes }) => set({ user, verifiedLegalDongCodes: verifiedLegalDongCodes ?? [], isRestoring: false }),

  // 서버 로그아웃 → onLoggedOut → 세션 삭제 순서. 다음 로그인이 이전 사용자가 보던 경로로 돌아가지 않게
  // onLoggedOut 에서 /login 으로 먼저 이동한 뒤 세션을 지운다(세션을 먼저 지우면 보던 경로가 from 으로 남는다).
  logout: async (onLoggedOut) => {
    await postLogout();
    onLoggedOut?.();
    get().clearSession();
  },

  clearSession: () => {
    queryClient.clear();
    set({ user: null, verifiedLegalDongCodes: [], isRestoring: false });
  },

  // 인증 완료·만료가 바로 보이게 법정동 권한을 다시 읽는다. 실패해도 지금 화면을 막지 않는다.
  refreshMe: async () => {
    try {
      const { verifiedLegalDongCodes } = await getMe();
      // 읽는 사이 로그아웃됐으면 반영하지 않는다(user 가 없는데 코드만 남는 상태를 만들지 않는다).
      if (get().user) set({ verifiedLegalDongCodes: verifiedLegalDongCodes ?? [] });
    } catch {
      /* 현재 화면을 막지 않는다 */
    }
  },
}));

// 세션이 바뀔 때마다(로그인·확인·권한 다시 읽기·로그아웃) 이 탭의 기억도 맞춘다.
useSessionStore.subscribe((state, previous) => {
  if (state.user === previous.user && state.verifiedLegalDongCodes === previous.verifiedLegalDongCodes) return;
  writeCachedSession(state.user, state.verifiedLegalDongCodes);
});
