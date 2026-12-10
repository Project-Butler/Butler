import { useState } from 'react';
import { MessageSquareText, Pencil } from 'lucide-react';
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

// 게시판 목록 화면(웹) — 왼쪽 표 · 오른쪽 글 상세 패널(하우스 로그 · 유지보수 요청과 같은 두 칸).
// 법정동 단위 — 다른 단지 글이 섞여 보이는 것이 의도다. 분류·내 글 필터는 주소의 쿼리(?category=&mine=true)에 두어
// 새로고침·뒤로가기에도 남는다. 목록은 "더 보기"로 이어 붙인다.
// 배치(다른 웹 목록과 같게): 첫 줄(두 칸 위 전체 폭) 분류 칩(공용 FilterChip, 넘치면 가로 스크롤) · 내 글 · 오른쪽 끝 [글쓰기]
// → 왼쪽 칸에 카드 없이 흰 바탕 위 표. 표 머리는 회색 띠 대신 유지보수 요청 목록과 같은 머리 줄: 왼쪽 "{법정동} 게시글 n건", 오른쪽은 칸 이름.
// 분류는 줄 안이라 칩 대신 글자(줄 안에는 색 칩을 두지 않는다). 줄 사이 line, hover surface-2, 고른 줄은 surface-2 면.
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
        <Button className={list.isSuccess && !canWrite ? '' : 'ml-auto'} onClick={openWrite} disabled={!list.isSuccess || !canWrite}>
          <Pencil size={16} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
          글쓰기
        </Button>
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-home">
        <div className="min-w-0">
          {list.isPending && <LoadingStatus />}
          {list.isError && <NoticeBox>{getErrorMessage(list.error)}</NoticeBox>}

          {list.isSuccess &&
            (posts.length === 0 ? (
              // 게시판 빈 상태
              <EmptyState icon={MessageSquareText} title="아직 글이 없습니다." description="첫 글을 남겨 보세요." />
            ) : (
              <div>
                <table className="w-full text-body">
                  <thead>
                    {/* 머리 줄(유지보수 요청 목록과 같은 모양): 왼쪽 범위 · 건수, 오른쪽은 줄과 같은 칸에 칸 이름.
                        글자는 틀 왼쪽 · 오른쪽 끝에 붙인다(첫 칸 pl-0, 끝 칸 pr-0). 선은 줄마다 위(border-t) — 머리 줄 아래 선은 첫 줄의 선 */}
                    <tr className="text-left">
                      <th colSpan={2} className="pb-2 pl-0 pr-4 pt-0 font-normal">
                        <span className="flex items-baseline gap-2">
                          <span className="text-section font-bold text-ink">{dongName} 게시글</span>
                          {total !== undefined && <span className="font-num text-body tabular-nums text-ink-3">{total}건</span>}
                        </span>
                      </th>
                      <th className="w-48 px-4 pb-2 pt-0 align-bottom text-label font-normal text-ink-3">작성자</th>
                      <th className="w-24 pb-2 pl-4 pr-0 pt-0 align-bottom text-label font-normal text-ink-3">작성일</th>
                    </tr>
                  </thead>
                  <tbody>
                    {posts.map((post) => (
                      <tr
                        key={post.id}
                        onClick={() => setSelectedId(post.id)}
                        aria-current={post.id === selectedId ? 'true' : undefined}
                        className={`cursor-pointer border-t border-line ${post.id === selectedId ? 'bg-surface-2' : 'hover:bg-surface-2'}`}
                      >
                        <td className="w-24 whitespace-nowrap py-3 pl-0 pr-4 text-label font-semibold text-ink-2">{getCategoryLabel(post.category)}</td>
                        <td className="px-4 py-3">
                          {/* 키보드로도 고를 수 있게 제목은 버튼. 행 클릭과 겹치지 않게 전파를 막는다 */}
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedId(post.id);
                            }}
                            className="text-left font-semibold text-ink"
                          >
                            {post.title}
                          </button>
                          {post.commentCount > 0 && (
                            <span className="ml-1.5 font-num text-chip font-semibold tabular-nums text-accent-strong" aria-label={`댓글 ${post.commentCount}개`}>
                              [{post.commentCount}]
                            </span>
                          )}
                        </td>
                        {/* "닉네임 (괄호 표기)" — 칸이 좁으면 괄호 부분만 말줄임(max-w-0 으로 칸 너비를 머리 줄에 맞춘다) */}
                        <td className="max-w-0 px-4 py-3">
                          <AuthorName nickname={post.authorNickname} label={post.authorLabel} />
                        </td>
                        <td className="py-3 pl-4 pr-0 font-num tabular-nums text-ink-3">{formatKstShortDate(post.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {/* 더 보기: 다른 웹 목록과 같은 끝 처리(위 선 + 16px, 44px 보조 버튼) */}
                {list.hasNextPage && (
                  <div className="border-t border-line pt-4 text-center">
                    <Button variant="secondary" size="h44" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                      더 보기
                    </Button>
                  </div>
                )}
              </div>
            ))}
        </div>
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
