import { useEffect, useState } from 'react';
import { Button } from '@butler/ui';
import { PREVIEW_NOTICE_TEXT } from '../../../web/components/CommunityLayout/PreviewNotice';
import { NoticeBox } from '../../../web/components/NoticeBox/NoticeBox';
import { BuildingSummary, SectionChips } from './CommunityAppHeader';

// 앱 커뮤니티 화면 · 시트는 한글을 낱말 단위로 줄 바꿈한다(break-keep — "아파/트" 처럼 낱말 안에서 끊지 않게).
// 한 낱말이 한 줄보다 길 때만 낱말 안에서 끊는다(break-words). PC 는 그대로.
// 바탕은 회색(ground), 내용은 모두 흰 카드(design.md §6-4 "앱 바탕은 항상 ground, 그 위 내용은 항상 흰 카드") — 바탕 위에는 칩 줄 · 안내 상자만.

// 상단 바(공용 TopBar) 높이 — 칩 줄이 그 밑에 붙게(기본 56px = TopBar min-h-14). 글자 배율 등으로 달라질 수 있어 잰다
const useTopBarHeight = () => {
  const [height, setHeight] = useState(56);
  useEffect(() => {
    const header = document.querySelector('[data-shell="landlord-app"] > header');
    if (!header) return undefined;
    const update = () => setHeight(Math.round(header.getBoundingClientRect().height));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  return height;
};

// 미리보기(미인증 · 만료) 안내 — PC 와 같은 문구, 버튼은 아래 폭 전체 · 44px(남색 — 인증 안내에만)
const AppPreviewNotice = ({ onVerify }) => (
  <NoticeBox tone="seal">
    <p className="break-keep text-m-label">{PREVIEW_NOTICE_TEXT}</p>
    <Button variant="verify" size="h44" className="mt-2.5 w-full" onClick={onVerify} disabled={!onVerify}>
      권리자 인증하기
    </Button>
  </NoticeBox>
);

// 탭 첫 화면(브리핑 · 뉴스 · 시세 · 게시판 · 투표)의 틀(A-탭 첫 화면). 받는 것은 PC CommunityFrame 과 같다(frame · section · scopeText · blockedReason).
// 흰 요약 카드(단지 이름 ▾ · 인증 칩 · 지역 · 닉네임 · 범위 한 줄) → 칩 줄(sticky) → 미리보기 안내 → 내용 → 닉네임 시트.
// 상단 바는 다른 탭과 같은 로고(앱 틀 CommunityAppLayout) — 12/1 결정 D6 전에는 단지 이름을 상단 바에 그렸다(portal).
// hasFloatingAction: 떠 있는 [글쓰기] · [투표 만들기]가 있는 목록 — 마지막 줄이 버튼에 가리지 않게 아래를 더 비운다
export const CommunityAppFrame = ({ frame, section, scopeText, blockedReason = null, hasFloatingAction = false, children }) => {
  const topBarHeight = useTopBarHeight();
  const reason = blockedReason ?? frame.preview?.reason ?? null;

  return (
    <div className={`space-y-3 break-keep break-words ${hasFloatingAction ? 'pb-16' : ''}`}>
      <BuildingSummary frame={frame} reason={reason} scopeText={scopeText} />
      <SectionChips activeSection={section} top={topBarHeight} />
      {reason && <AppPreviewNotice onVerify={frame.verify} />}
      {children}
      {frame.nickname?.dialog}
    </div>
  );
};

// 하위 화면(글 상세 · 투표 상세)의 틀(A-상세) — 머리 · 칩 줄 없이(앱 뒤로 가기 바가 대신) 미리보기 안내 · 내용(주제별 흰 카드) · 닉네임 시트
export const CommunityAppSubFrame = ({ frame, blockedReason = null, children }) => {
  const reason = blockedReason ?? frame.preview?.reason ?? null;
  return (
    <div className="space-y-3 break-keep break-words">
      {reason && <AppPreviewNotice onVerify={frame.verify} />}
      {children}
      {frame.nickname?.dialog}
    </div>
  );
};
