import { useEffect } from 'react';

// 사진·영상 미리보기가 늦게 그려져 글 높이가 커질 수 있어, 새 글이 붙은 뒤 잠깐은 높이가 바뀌면 다시 맨 아래로 맞춘다.
const SETTLE_MS = 1500;

const scrollPageToEnd = () => {
  const page = document.scrollingElement ?? document.documentElement;
  page.scrollTop = page.scrollHeight;
};

// 앱 대화 화면(임차인·임대인)에서 가장 최근 글이 아래 고정 입력칸 바로 위에 보이게 페이지 맨 아래로 내린다.
// 마지막 글 요소를 화면 아래에 맞추면(scrollIntoView) 아래 고정 칸(sticky)이 그 글을 덮는다. 페이지 끝까지 내리면 입력칸이 제자리로 와서 가리지 않는다.
// 마지막 글이 바뀔 때만 움직인다(이전 메시지를 위에 붙일 때는 마지막 글이 그대로라 움직이지 않는다).
export const useScrollToLatest = (lastMessageId) => {
  useEffect(() => {
    if (!lastMessageId) return undefined;
    scrollPageToEnd();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(scrollPageToEnd);
    observer.observe(document.body);
    const timer = setTimeout(() => observer.disconnect(), SETTLE_MS);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [lastMessageId]);
};
