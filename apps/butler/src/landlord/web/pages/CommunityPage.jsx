import { useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@butler/ui';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetCommunityPost } from '../hooks/useGetCommunityPost';
import { useCommunityScrollReset } from '../hooks/useCommunityScrollReset';
import { useGetMyBuildings } from '../hooks/useGetMyBuildings';
import { getErrorMessage } from '../utils/getErrorMessage';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { CommunitySurfaceProvider, useCommunitySurface } from '../components/CommunityLayout/CommunitySurface';
import { LoadingStatus } from '../components/CommunityLayout/LoadingStatus';
import { useNicknameGate } from '../components/CommunityNickname/useNicknameGate';
import { loadCurrentComplexId, pickCurrentBuilding, saveCurrentComplexId } from '../utils/communityCurrentBuilding';
import { useCommunityGoBack as useGoBack } from '../utils/communityNavigation';
import { getRegionPreview } from '../utils/communityPreview';
import { COMMUNITY_PATH } from '../routes';
import { CommunityBriefingPage } from './CommunityBriefingPage';
import { CommunityPostListPage } from './CommunityPostListPage';
import { CommunityBuildingSelectPage } from './CommunityBuildingSelectPage';
import { CommunityMarketPage } from './CommunityMarketPage';
import { CommunityNewsPage } from './CommunityNewsPage';
import { CommunityPollListPage } from './CommunityPollListPage';
import { CommunityPollWritePage } from './CommunityPollWritePage';
import { CommunityPostWritePage } from './CommunityPostWritePage';

// 앱 주소는 /landlord/community/… 이고(COMMUNITY_PATH), LandlordWebRoutes 의 <Route path="/community/*"> 아래 중첩 경로다.
//   /community            → /community/briefing 으로 바꿔 끼운다(첫 화면 = 브리핑, 주소를 하나로)
//   /community/buildings  건물 선택(등록 호실 0개 빈 상태 · 주소로 직접 들어온 경우만)
//   /community/{briefing,news,market,board,polls}  탭 다섯 개(이 순서)
//   /community/posts/new · /community/posts/:postId · /community/posts/:postId/edit
//   /community/polls/new · /community/polls/:pollId
//   웹은 글 · 투표 · 쓰기 주소가 모두 목록 화면 그대로 — 글 · 투표는 오른쪽 상세 패널에, 쓰기는 목록 위 팝업으로 열린다.
//   앱은 상세 화면(pages 의 상세)과 전체 화면 쓰기 페이지로 바꿔 끼운다.
// 현재 건물은 경로에 넣지 않고 localStorage(utils/communityCurrentBuilding.js).
// 화면은 LandlordLayout 안의 PC 페이지다 — 머리 · 탭 줄은 CommunityFrame.
const DEFAULT_TAB_PATH = `${COMMUNITY_PATH}/briefing`;

// 하위 화면의 "뒤로"는 utils/communityNavigation useCommunityGoBack — 앱 뒤로 가기 바도 같은 규칙 · 같은 fallback 표를 쓴다.

// 앱 투표 상세. Page: 앱이 넘긴 화면(pages.pollDetail) — 데이터 · 동작은 웹 패널과 같은 훅(usePollDetailState)
const PollDetailRoute = ({ frame, Page }) => {
  const { pollId } = useParams();
  const goBack = useGoBack(`${COMMUNITY_PATH}/polls`);
  return <Page key={pollId} pollId={pollId} frame={frame} onBack={goBack} />;
};

// 앱 투표 만들기(전체 화면 쓰기 페이지). 웹은 투표 목록 위 팝업(PollsRoute).
const PollNewRoute = ({ building, frame }) => {
  const navigate = useNavigate();
  const goBack = useGoBack(`${COMMUNITY_PATH}/polls`);
  return (
    <CommunityPollWritePage
      frame={frame}
      building={building}
      onBack={goBack}
      // 새 투표는 상세로 바꿔 끼운다 — 뒤로가기가 빈 등록 화면이 아니라 목록으로 가게
      onSaved={(saved) => navigate(`${COMMUNITY_PATH}/polls/${saved.id}`, { replace: true })}
    />
  );
};

// 건물을 고르면 /community(브리핑)로 간다.
const BuildingSelectRoute = ({ buildings, current, onSelect, onRegister }) => {
  const navigate = useNavigate();
  return (
    <CommunityBuildingSelectPage
      buildings={buildings}
      currentComplexId={current?.complexId}
      onRegister={onRegister}
      onSelect={(complexId) => {
        onSelect(complexId);
        navigate(COMMUNITY_PATH);
      }}
    />
  );
};

// 앱 글 상세. Page: 앱이 넘긴 화면(pages.postDetail) — 데이터 · 동작은 웹 패널과 같은 훅(usePostDetailState)
const PostDetailRoute = ({ building, frame, Page }) => {
  const { postId } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack(`${COMMUNITY_PATH}/board`);
  return (
    <Page
      key={postId}
      postId={postId}
      frame={frame}
      building={building}
      onBack={goBack}
      onEdit={() => navigate(`${COMMUNITY_PATH}/posts/${postId}/edit`)}
    />
  );
};

// 웹 목록 화면에 넘길 frame — 목록 주소가 아닌 곳(글 · 투표 · 쓰기 주소)에서 건물을 바꾸면 목록 주소로 바꿔 끼운다
// (앞 동네 글 · 투표 주소가 남아 새로 고침 때 다시 열리지 않게). 열린 상세는 화면을 건물마다 새로 시작해(key) 닫는다.
const useListFrame = (frame, isListPath, listPath) => {
  const navigate = useNavigate();
  if (isListPath) return frame;
  return {
    ...frame,
    onSelectBuilding: (complexId) => {
      frame.onSelectBuilding(complexId);
      navigate(listPath, { replace: true });
    },
  };
};

// 웹 게시판: 목록(/board) · 글(/posts/:postId) · 글쓰기(/posts/new) · 글 수정(/posts/:postId/edit) 주소가 같은 화면 —
// 왼쪽 표 · 오른쪽 글 상세 패널, 쓰기는 그 위 팝업. 네 주소가 같은 route 요소라 오가도 화면을 다시 만들지 않는다.
// 글 · 수정 주소로 들어오면 그 글을 패널에 연 채로 시작한다. 쿼리(목록 필터 ?category= · ?mine=)는 주소를 옮겨도 그대로 둔다 —
// 글쓰기 주소의 ?category= 는 팝업의 처음 분류도 된다.
// modalMode: 'create' | 'edit' — 쓰기 주소일 때
// 팝업 열기는 쓰기 주소로 push(state fromPage), 닫기는 화면에서 열었으면 뒤로(history.back), 주소로 바로 들어왔으면
// 글쓰기 → 목록, 수정 → 그 글 주소로 바꿔 끼운다. 글쓰기를 저장하면 새 글 주소로 바꿔 끼워 패널에 연다(뒤로가기가 빈 팝업이 아니라 목록으로).
// 수정을 저장하면 화면에서 열었을 때는 뒤로(연 주소로 돌아가 패널은 그 글 그대로 — 같은 주소가 기록에 두 번 쌓이지 않게),
// 주소로 바로 들어왔을 때는 그 글 주소로 바꿔 끼운다. 패널 글은 저장 응답으로 상세 캐시가 바뀌어 새 내용이 된다.
const BoardRoute = ({ building, frame, modalMode }) => {
  const { postId } = useParams();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const listPath = `${COMMUNITY_PATH}/board${search}`;
  const postPath = (id) => `${COMMUNITY_PATH}/posts/${id}${search}`;
  const listFrame = useListFrame(frame, !postId && !modalMode, listPath);
  const category = new URLSearchParams(search).get('category') ?? undefined;
  const modal = modalMode === 'create' ? { defaultCategory: category } : modalMode === 'edit' ? { postId } : null;
  const closeModal = () => {
    if (state?.fromPage) navigate(-1);
    else navigate(modalMode === 'edit' ? postPath(postId) : listPath, { replace: true });
  };
  return (
    <CommunityPostListPage
      key={building.complexId}
      frame={listFrame}
      building={building}
      selectedPostId={postId}
      modal={modal}
      onOpenWrite={() => navigate(`${COMMUNITY_PATH}/posts/new${search}`, { state: { fromPage: true } })}
      onEditPost={(id) => navigate(`${COMMUNITY_PATH}/posts/${id}/edit${search}`, { state: { fromPage: true } })}
      onCloseModal={closeModal}
      onSaved={(saved) => {
        if (modalMode === 'edit' && state?.fromPage) navigate(-1);
        else navigate(postPath(saved.id), { replace: true });
      }}
      // 지운 글 주소에 남지 않게(새로 고침 때 지운 글을 다시 열지 않게) 목록 주소로 바꿔 끼운다
      onPostDeleted={postId ? () => navigate(listPath, { replace: true }) : undefined}
    />
  );
};

// 웹 투표: 목록(/polls) · 투표(/polls/:pollId) · 투표 만들기(/polls/new) 주소가 같은 화면 — 왼쪽 표 · 오른쪽 투표 상세 패널,
// 만들기는 그 위 팝업(게시판과 같은 규칙). 닫기는 화면에서 열었으면 뒤로, 주소로 바로 들어왔으면 목록으로 바꿔 끼운다.
// isCreating: 투표 만들기 주소일 때
const PollsRoute = ({ building, frame, isCreating = false }) => {
  const { pollId } = useParams();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const listPath = `${COMMUNITY_PATH}/polls${search}`;
  const listFrame = useListFrame(frame, !pollId && !isCreating, listPath);
  const closeCreate = () => {
    if (state?.fromPage) navigate(-1);
    else navigate(listPath, { replace: true });
  };
  return (
    <CommunityPollListPage
      key={building.complexId}
      frame={listFrame}
      building={building}
      selectedPollId={pollId}
      isCreateOpen={isCreating}
      onOpenCreate={() => navigate(`${COMMUNITY_PATH}/polls/new${search}`, { state: { fromPage: true } })}
      onCloseCreate={closeCreate}
      onSaved={(saved) => navigate(`${COMMUNITY_PATH}/polls/${saved.id}${search}`, { replace: true })}
      onPollDeleted={pollId ? () => navigate(listPath, { replace: true }) : undefined}
    />
  );
};

// 앱 글쓰기 · 글 수정 · 투표 만들기는 전체 화면 쓰기 페이지(PostNewRoute · PostEditRoute · PollNewRoute).
const PostNewRoute = ({ building, frame }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = useGoBack(`${COMMUNITY_PATH}/board`);
  const category = new URLSearchParams(location.search).get('category') ?? undefined;
  return (
    <CommunityPostWritePage
      frame={frame}
      building={building}
      defaultCategory={category}
      onBack={goBack}
      // 새 글은 상세로 바꿔 끼운다 — 뒤로가기가 빈 글쓰기 화면이 아니라 목록으로 가게
      onSaved={(saved) => navigate(`${COMMUNITY_PATH}/posts/${saved.id}`, { replace: true })}
    />
  );
};

// 수정은 상세 캐시(없으면 다시 불러온 것)로 글쓰기 화면을 채운다.
const PostEditRoute = ({ building, frame }) => {
  const { postId } = useParams();
  const post = useGetCommunityPost(postId);
  const goBack = useGoBack(`${COMMUNITY_PATH}/posts/${postId}`);
  if (!post.data) {
    return (
      <CommunityFrame frame={frame} section="board">
        {post.isError ? <NoticeBox>{getErrorMessage(post.error)}</NoticeBox> : <LoadingStatus />}
      </CommunityFrame>
    );
  }
  return <CommunityPostWritePage key={postId} frame={frame} building={building} post={post.data} onBack={goBack} onSaved={goBack} />;
};

// 화면 이름 → 웹 화면. 앱(app CommunityAppLayout)은 pages 로 같은 이름의 앱 화면을 넘겨 바꿔 끼운다(넘기지 않은 화면은 웹 그대로).
// 바꿔 끼운 화면도 같은 props(building · frame, 상세는 postId/pollId · onBack …)를 받아 같은 데이터 훅 · 동작을 쓴다.
// 글 상세 · 투표 상세(postDetail · pollDetail)는 앱만 넘긴다 — 웹은 목록 오른쪽 패널이 상세라 따로 된 화면이 없다(BoardRoute · PollsRoute).
const WEB_PAGES = {
  briefing: CommunityBriefingPage,
  news: CommunityNewsPage,
  market: CommunityMarketPage,
  board: CommunityPostListPage,
  polls: CommunityPollListPage,
};

const CommunityRoutes = ({ onNavigate, pages }) => {
  const Pages = { ...WEB_PAGES, ...pages };
  const { isApp } = useCommunitySurface();
  const { data: buildings, isPending, isError, error, refetch, isFetching } = useGetMyBuildings();
  const [storedComplexId, setStoredComplexId] = useState(loadCurrentComplexId);
  // 닉네임 대화상자 — 머리 버튼 · 글쓰기 · 투표 만들기 · 댓글 등록이 같이 쓴다(frame.nickname). 미리보기 표기는 지금 고른 건물 기준
  const nickname = useNicknameGate(buildings ? pickCurrentBuilding(buildings, storedComplexId)?.complexId : undefined);

  const current = buildings ? pickCurrentBuilding(buildings, storedComplexId) : null;
  // 이동 · 건물 변경 때 맨 위로(규칙은 훅에). anchor 는 웹 ReadyGate 의 숨은 칸 안인지 보는 표식.
  // 웹은 목록 · 상세 패널 · 쓰기가 한 묶음이라 그 안에서 주소만 옮길 때는 두고, 앱은 목록 → 상세가 화면 이동이라 올린다
  const anchorRef = useRef(null);
  useCommunityScrollReset({ anchorRef, buildingId: current?.complexId, keepListGroup: !isApp });
  const anchor = <span ref={anchorRef} hidden />;

  const selectBuilding = (complexId) => {
    saveCurrentComplexId(complexId);
    setStoredComplexId(complexId);
  };

  if (isPending || isError) {
    return (
      <div className="w-full space-y-6 pb-10">
        {anchor}
        {isPending ? (
          <LoadingStatus />
        ) : isApp ? (
          <NoticeBox>{getErrorMessage(error)}</NoticeBox>
        ) : (
          // 웹: 안내 옆 [다시 시도](다른 웹 목록의 "다시 시도"와 같은 보조 버튼) — 새로고침 없이 건물 목록만 다시 받는다
          <NoticeBox className="flex items-center justify-between gap-3">
            <span>{getErrorMessage(error)}</span>
            <Button variant="secondary" size="h44" className="flex-none" disabled={isFetching} onClick={() => refetch()}>
              다시 시도
            </Button>
          </NoticeBox>
        )}
      </div>
    );
  }

  // 커뮤니티 밖(A팀 화면)으로 나가는 곳만 onNavigate — 호실 등록 · 권리자 인증
  const register = onNavigate ? () => onNavigate('propertyRegister') : undefined;
  const selectProps = { buildings, current, onSelect: selectBuilding, onRegister: register };

  // 등록한 호실이 없으면(인증 전 건물도 목록에 들어온다) 어느 주소로 와도 건물 선택(빈 상태)을 보여 준다.
  if (!current) {
    return (
      <>
        {anchor}
        <BuildingSelectRoute {...selectProps} />
      </>
    );
  }

  // frame: 화면마다 CommunityFrame(머리 · 탭 줄)에 넘기는 것. preview: 이 동네 미리보기 상태, verify: 권리자 인증 화면으로
  const preview = getRegionPreview(buildings, current);
  const verify =
    onNavigate && preview.verifyPropertyId ? () => onNavigate('propertyVerify', { propertyId: preview.verifyPropertyId }) : undefined;
  const frame = { building: current, buildings, onSelectBuilding: selectBuilding, preview, verify, nickname };
  const props = { building: current, frame };
  return (
    <>
      {anchor}
      <Routes>
        <Route index element={<Navigate to={DEFAULT_TAB_PATH} replace />} />
        <Route path="buildings" element={<BuildingSelectRoute {...selectProps} />} />
        <Route path="briefing" element={<Pages.briefing {...props} />} />
        <Route path="market" element={<Pages.market {...props} />} />
        <Route path="news" element={<Pages.news {...props} />} />
        {isApp ? (
          <>
            <Route path="board" element={<Pages.board {...props} />} />
            <Route path="polls" element={<Pages.polls {...props} />} />
            <Route path="polls/:pollId" element={<PollDetailRoute {...props} Page={Pages.pollDetail} />} />
            <Route path="posts/:postId" element={<PostDetailRoute {...props} Page={Pages.postDetail} />} />
            <Route path="polls/new" element={<PollNewRoute {...props} />} />
            <Route path="posts/new" element={<PostNewRoute {...props} />} />
            <Route path="posts/:postId/edit" element={<PostEditRoute {...props} />} />
          </>
        ) : (
          <>
            <Route path="board" element={<BoardRoute {...props} />} />
            <Route path="posts/:postId" element={<BoardRoute {...props} />} />
            <Route path="polls" element={<PollsRoute {...props} />} />
            <Route path="polls/:pollId" element={<PollsRoute {...props} />} />
            <Route path="posts/new" element={<BoardRoute {...props} modalMode="create" />} />
            <Route path="posts/:postId/edit" element={<BoardRoute {...props} modalMode="edit" />} />
            <Route path="polls/new" element={<PollsRoute {...props} isCreating />} />
          </>
        )}

        <Route path="*" element={<Navigate to={DEFAULT_TAB_PATH} replace />} />
      </Routes>
    </>
  );
};

// 커뮤니티 안 이동은 react-router. App 이 넘기는 onNavigate 는 커뮤니티 밖(호실 등록 · 권리자 인증)으로 나갈 때만 쓴다.
// react-query 는 앱 공용 QueryClientProvider(main.jsx)를 쓴다.
// isApp: 임대인 앱(app CommunityAppLayout)이 그릴 때 — 틀 · 대화상자가 앱 배치(CommunitySurface), 글 · 투표 주소는 상세 화면(pages 의 상세).
// Sheet: 앱에서 대화상자 대신 쓰는 아래 시트. pages: 앱 화면으로 바꿔 끼울 화면(WEB_PAGES 와 같은 이름 + postDetail · pollDetail).
// 둘 다 앱 틀이 넘긴다 — web 은 app/ 를 import 하지 않는다. 웹(LandlordWebRoutes)은 아무것도 넘기지 않는다(지금 웹 그대로).
export const CommunityPage = ({ onNavigate, isApp = false, Sheet = null, useSheet = null, pages }) => (
  <CommunitySurfaceProvider isApp={isApp} Sheet={Sheet} useSheet={useSheet}>
    <CommunityRoutes onNavigate={onNavigate} pages={pages} />
  </CommunitySurfaceProvider>
);
