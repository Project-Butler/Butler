import { useState } from 'react';
import { MessageSquareText, Pencil, SearchX } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { COMMUNITY_PATH } from '../routes';
import { Button } from '@butler/ui';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetCommunityPostList } from '../hooks/useGetCommunityPostList';
import { getErrorMessage } from '../utils/getErrorMessage';
import { getBlockedMessage, getCategoryLabel, POST_CATEGORIES } from '../utils/communityBoardLabels';
import { FilterChips } from '../components/CommunityBoard/FilterChips';
import { MineToggle } from '../components/CommunityBoard/MineToggle';
import { PostInspector } from '../components/CommunityBoard/PostInspector';
import { PostWriteModal } from '../components/CommunityBoard/PostWriteModal';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { EmptyState } from '../components/CommunityLayout/EmptyState';
import { LoadingStatus } from '../components/CommunityLayout/LoadingStatus';
import { AuthorName } from '../components/CommunityNickname/AuthorName';
import { formatKstShortDate, splitRegionName } from '../utils/communityFormat';

// "전체"는 분류를 보내지 않는다(서버가 category 없이도 받는다).
const CATEGORY_ALL = 'ALL';
export const CATEGORY_FILTERS = [{ value: CATEGORY_ALL, label: '전체' }, ...POST_CATEGORIES];

// 게시판 목록의 데이터 · 필터 · 이동(열기 · 글쓰기). 앱 게시판(app CommunityAppBoardPage)도 같은 것을 쓴다 — 동작이 PC 와 같게.
// openPost · openWrite 는 글 상세 · 글쓰기 주소로 이동한다(앱 — 목록 → 상세 · 쓰기가 화면 이동).
// 웹은 줄을 누르면 오른쪽 패널만 바꾸고, 글쓰기는 목록 위 팝업이다(CommunityPostListPage).
export const usePostListState = ({ frame, building }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const category = POST_CATEGORIES.some((item) => item.value === searchParams.get('category'))
    ? searchParams.get('category')
    : CATEGORY_ALL;
  const mine = searchParams.get('mine') === 'true';
  const list = useGetCommunityPostList({
    legalDongCode: building.legalDongCode,
    category: category === CATEGORY_ALL ? undefined : category,
    mine,
  });

  const firstMeta = list.data?.pages[0]?.meta;
  const canWrite = firstMeta?.canWrite ?? false;
  const blockedReason = firstMeta?.writeBlockedReason ?? null;
  const posts = list.data?.pages.flatMap((page) => page.data) ?? [];
  const dongName = firstMeta?.region.dongName ?? splitRegionName(building.regionName).dong;
  const total = firstMeta?.total;

  // 기본값(전체 · 내 글 꺼짐)은 주소에 쓰지 않는다.
  const setFilter = (next) => {
    const filter = { category, mine, ...next };
    const query = new URLSearchParams();
    if (filter.category !== CATEGORY_ALL) query.set('category', filter.category);
    if (filter.mine) query.set('mine', 'true');
    setSearchParams(query, { replace: true });
  };
  const openPost = (postId) => navigate(`${COMMUNITY_PATH}/posts/${postId}`);
  // 닉네임이 없으면 닉네임 대화상자를 먼저 — 저장하면 글쓰기로 간다
  const openWrite = () =>
    frame.nickname.ensure(() =>
      navigate(category === CATEGORY_ALL ? `${COMMUNITY_PATH}/posts/new` : `${COMMUNITY_PATH}/posts/new?category=${category}`),
    );
  return { category, mine, setFilter, list, posts, total, canWrite, blockedReason, dongName, openPost, openWrite };
};

// 칸 너비 — 머리 줄과 줄이 같은 값을 써서 칸 이름이 줄의 칸 위에 온다. 작성자 칸은 1280 에서 제목 칸을 넓히려고 좁힌다.
const AUTHOR_COLUMN = 'w-40 flex-none xl:w-48';
const DATE_COLUMN = 'w-16 flex-none';

// 글 한 줄(하우스 로그 · 유지보수 요청 줄과 같은 모양). 줄 선은 li 에, 칠 · 포커스는 안쪽 버튼에 둔다 —
// 버튼만 양옆으로 8px 넓혀(-mx-2 + 폭 1rem 더하기) 둥근 칠이 글자에 붙지 않게 하고, 줄 선은 틀 폭 그대로 둔다.
// w-[calc(100%+1rem)] 는 눈금에 없는 계산 폭이라 임의 값으로 둔다(하우스 로그 · 유지보수 요청 줄과 같은 값).
// 제목은 한 줄 말줄임, 댓글 수는 제목 옆에 붙어 줄을 바꾸지 않는다. showCategory: 분류를 하나 골랐으면 같은 글자가 반복되므로 숨긴다.
const PostRow = ({ post, showCategory, isSelected, onSelect }) => (
  <li className="border-t border-line">
    <button
      type="button"
      aria-current={isSelected ? 'true' : undefined}
      onClick={() => onSelect(post.id)}
      className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-btn px-2 py-3 text-left text-body outline-none transition-colors focus-visible:bg-surface-2 ${
        isSelected ? 'bg-surface-2' : 'hover:bg-surface-2'
      }`}
    >
      {showCategory && <span className="w-20 flex-none whitespace-nowrap text-label font-semibold text-ink-2">{getCategoryLabel(post.category)}</span>}
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="truncate font-semibold text-ink">{post.title}</span>
        {post.commentCount > 0 && (
          <span className="flex-none font-num text-chip font-semibold tabular-nums text-accent-strong" aria-label={`댓글 ${post.commentCount}개`}>
            [{post.commentCount}]
          </span>
        )}
      </span>
      {/* "닉네임 (괄호 표기)" — 칸이 좁으면 괄호 부분만 말줄임 */}
      <span className={`${AUTHOR_COLUMN} min-w-0`}>
        <AuthorName nickname={post.authorNickname} label={post.authorLabel} />
      </span>
      <span className={`${DATE_COLUMN} font-num tabular-nums text-ink-3`}>{formatKstShortDate(post.createdAt)}</span>
    </button>
  </li>
);

// 게시판 목록 화면(웹) — 왼쪽 목록 · 오른쪽 글 상세 패널(하우스 로그 · 유지보수 요청과 같은 두 칸).
// 법정동 단위 — 다른 단지 글이 섞여 보이는 것이 의도다. 분류·내 글 필터는 주소의 쿼리(?category=&mine=true)에 두어
// 새로고침·뒤로가기에도 남는다. 목록은 "더 보기"로 이어 붙인다.
// 배치(다른 웹 목록과 같게): 첫 줄(두 칸 위 전체 폭) 분류 칩(공용 FilterChip, 넘치면 가로 스크롤) · 내 글 · 오른쪽 끝 [글쓰기]
// → 왼쪽 칸에 카드 없이 흰 바탕 위 목록. 머리 줄은 유지보수 요청 목록과 같다: 왼쪽 "{법정동} 게시글 n건", 오른쪽은 칸 이름.
// 분류는 줄 안이라 칩 대신 글자(줄 안에는 색 칩을 두지 않는다). 줄 사이 line, hover · 포커스 · 고른 줄은 surface-2 둥근 칠(PostRow).
// 줄을 누르면 화면 안에서 오른쪽 패널만 바꾼다(주소는 그대로). 고른 글이 지금 필터에 없어도 패널은 그 글을 보여 준다.
// 글쓰기 · 글 수정은 목록 위 팝업(PostWriteModal) — 뒤 목록 · 패널은 그대로 보인다.
// selectedPostId: 주소의 글(/posts/:postId · /posts/:postId/edit) — 처음 열 글이고, 주소가 바뀌면 그 글로 맞춘다
//   (팝업 주소로 가거나 팝업을 닫고 돌아올 때는 지금 고른 글을 그대로 둔다 — 팝업 뒤 패널, 팝업을 닫은 뒤 패널이 그 글)
// modal: 열린 쓰기 팝업({ postId } 수정 · { defaultCategory } 글쓰기 · 없으면 null) · onOpenWrite: 글쓰기 팝업 열기
// onEditPost(postId): 수정 팝업 열기 · onCloseModal: 팝업 닫기 · onSaved(저장한 글): 등록 · 저장 뒤 · onPostDeleted: 글을 지운 뒤(패널은 이 화면이 닫는다)
export const CommunityPostListPage = ({
  frame,
  building,
  selectedPostId,
  modal = null,
  onOpenWrite,
  onEditPost,
  onCloseModal,
  onSaved,
  onPostDeleted,
}) => {
  const { category, mine, setFilter, list, posts, total, canWrite, blockedReason, dongName } = usePostListState({ frame, building });
  const isFiltered = category !== CATEGORY_ALL || mine;
  const [selectedId, setSelectedId] = useState(selectedPostId ?? null);
  // syncedId: 마지막으로 맞춘 상세 주소의 글. 팝업 주소(글쓰기 · 수정)는 맞추지 않고, 팝업을 닫고 같은 상세 주소로 돌아와도
  // 그 사이 목록에서 고른 글을 그대로 둔다. 다른 글 주소(등록 뒤 새 글 등)로 바뀔 때만 그 글로 맞춘다.
  const [entry, setEntry] = useState({ postId: selectedPostId, hasModal: Boolean(modal), syncedId: modal ? undefined : selectedPostId });
  if (entry.postId !== selectedPostId || entry.hasModal !== Boolean(modal)) {
    let { syncedId } = entry;
    if (!modal && selectedPostId && selectedPostId !== syncedId) {
      setSelectedId(selectedPostId);
      syncedId = selectedPostId;
    } else if (!modal && !selectedPostId && !entry.hasModal) {
      setSelectedId(null);
      syncedId = undefined;
    }
    setEntry({ postId: selectedPostId, hasModal: Boolean(modal), syncedId });
  }
  // 닉네임이 없으면 닉네임 대화상자를 먼저 — 저장하면 글쓰기 팝업이 열린다
  const openWrite = () => frame.nickname.ensure(onOpenWrite);

  return (
    <CommunityFrame frame={frame} section="board" blockedReason={blockedReason}>
      <div className="flex flex-wrap items-center gap-3">
        <FilterChips label="게시판 분류" options={CATEGORY_FILTERS} value={category} onChange={(value) => setFilter({ category: value })} />
        <MineToggle checked={mine} onChange={(value) => setFilter({ mine: value })} />
        {list.isSuccess && !canWrite && (
          <span className="ml-auto text-sub text-ink-3">{getBlockedMessage(blockedReason)}</span>
        )}
        <Button size="h44" className={list.isSuccess && !canWrite ? '' : 'ml-auto'} onClick={openWrite} disabled={!list.isSuccess || !canWrite}>
          <Pencil size={16} strokeWidth={2.2} className="-ml-0.5 mr-1 inline-block" aria-hidden="true" />
          글쓰기
        </Button>
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-home">
        <section aria-label="게시글 목록" className="min-w-0">
          {list.isPending && <LoadingStatus />}
          {list.isError && <NoticeBox>{getErrorMessage(list.error)}</NoticeBox>}

          {list.isSuccess && (
            <>
              {/* 머리 줄(유지보수 요청 · 하우스 로그 목록과 같은 모양): 왼쪽 "{법정동} 게시글 n건", 오른쪽은 줄과 같은 칸에 칸 이름.
                  0건이어도 남긴다. 머리 줄 아래 선은 첫 줄의 선 */}
              <div className="flex items-end gap-4 pb-2" data-testid="post-list-head">
                <div className="flex min-w-0 flex-1 items-baseline gap-2">
                  <h2 className="text-section font-bold text-ink">{dongName} 게시글</h2>
                  {total !== undefined && <span className="font-num text-body tabular-nums text-ink-3">{total}건</span>}
                </div>
                <span className={`${AUTHOR_COLUMN} text-label text-ink-3`}>작성자</span>
                <span className={`${DATE_COLUMN} text-label text-ink-3`}>작성일</span>
              </div>
              {posts.length === 0 ? (
                isFiltered ? (
                  <EmptyState icon={SearchX} title="조건에 맞는 글이 없어요" description="분류나 내 글 보기를 바꿔 보세요." />
                ) : (
                  <EmptyState icon={MessageSquareText} title="아직 글이 없어요" description="첫 글을 남겨 보세요." />
                )
              ) : (
                <>
                  <ul>
                    {posts.map((post) => (
                      <PostRow
                        key={post.id}
                        post={post}
                        showCategory={category === CATEGORY_ALL}
                        isSelected={post.id === selectedId}
                        onSelect={setSelectedId}
                      />
                    ))}
                  </ul>
                  {/* 더 보기: 다른 웹 목록과 같은 끝 처리(위 선 + 16px, 44px 보조 버튼) */}
                  {list.hasNextPage && (
                    <div className="border-t border-line pt-4 text-center">
                      <Button variant="secondary" size="h44" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                        더 보기
                      </Button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>
        <PostInspector
          postId={selectedId}
          frame={frame}
          building={building}
          onClose={() => setSelectedId(null)}
          onEdit={onEditPost}
          onDeleted={() => {
            setSelectedId(null);
            onPostDeleted?.();
          }}
        />
        {/* 팝업은 고정 위치라 두 칸 틀 안에 두어도 칸을 차지하지 않는다(화면 틀의 space-y 간격도 받지 않는다) */}
        {modal && (
          <PostWriteModal
            postId={modal.postId}
            defaultCategory={modal.defaultCategory}
            frame={frame}
            building={building}
            onClose={onCloseModal}
            onSaved={onSaved}
          />
        )}
      </div>
    </CommunityFrame>
  );
};
