import { useGetCommunityPostList } from '../../hooks/useGetCommunityPostList';
import { getCategoryLabel } from '../../utils/communityBoardLabels';
import { formatKstShortDateText } from '../../utils/communityFormat';
import { BRIEFING_ERROR_TEXT, BriefingLoading, BriefingNote } from './BriefingNote';
import { BriefingSection } from './BriefingSection';

export const BRIEFING_POST_SIZE = 5;
export const BRIEFING_POSTS_EMPTY_TEXT = '아직 올라온 글이 없습니다';

// 데이터 — 앱 브리핑 카드도 같은 것을 쓴다
export const useBriefingPosts = ({ building }) => {
  const list = useGetCommunityPostList({ legalDongCode: building.legalDongCode, size: BRIEFING_POST_SIZE });
  return { list, posts: list.data?.pages[0]?.data ?? [] };
};

// 브리핑 — 최근 게시글: 게시판 목록 API 를 5건만. 분류 · 제목(한 줄) · 댓글 수 · 날짜.
// 줄을 누르면 글 상세 — 미인증이면 서버가 본문을 주지 않아 잠금 화면이 된다.
export const BriefingPosts = ({ building, dongName, onOpen, onMore, className = '' }) => {
  const { list, posts } = useBriefingPosts({ building });

  let body;
  if (list.isPending) body = <BriefingLoading />;
  else if (list.isError) body = <BriefingNote tone="error">{BRIEFING_ERROR_TEXT}</BriefingNote>;
  else if (posts.length === 0) body = <BriefingNote>{BRIEFING_POSTS_EMPTY_TEXT}</BriefingNote>;
  else {
    body = (
      <ul>
        {posts.map((post) => (
          <li key={post.id} className="border-t border-line">
            {/* 회색 카드 안 줄이라 hover 는 흰 면. 분류는 칩 대신 글자 — 회색 칩(surface-2)은 회색 카드 위에서 묻히고, 목록 줄이라 칩을 두지 않는다 */}
            <button
              type="button"
              onClick={() => onOpen(post.id)}
              className="flex w-full items-center gap-2.5 px-6 py-3 text-left hover:bg-surface"
            >
              <span className="flex-none whitespace-nowrap text-label font-semibold text-ink-2">{getCategoryLabel(post.category)}</span>
              <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">{post.title}</span>
              {post.commentCount > 0 && (
                <span className="flex-none font-num text-chip font-semibold tabular-nums text-accent-strong" aria-label={`댓글 ${post.commentCount}개`}>
                  [{post.commentCount}]
                </span>
              )}
              <span className="flex-none font-num text-sub tabular-nums text-ink-3">{formatKstShortDateText(post.createdAt)}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <BriefingSection title="최근 게시글" scope={dongName} onMore={onMore} className={className}>
      {body}
    </BriefingSection>
  );
};
