import { Fragment } from 'react';
import { useCommunityDateText } from '../../hooks/useCommunityDateText';
import { COLLECT_FAILED_LAST_ATTEMPT_LABEL } from '../../utils/communityMarketCollecting';
import { InfoParts } from '../CommunityLayout/InfoParts';

// 문구 조각(utils/communityMarketCollecting collectedMonthsParts) — 숫자 조각만 숫자 글꼴로(design.md 숫자 글꼴). 앱 설명 줄도 쓴다
export const CollectedMonthsText = ({ parts }) =>
  parts.map((part, index) => <Fragment key={index}>{typeof part === 'number' ? <span className="font-num tabular-nums">{part}</span> : part}</Fragment>);

// 덩어리 하나 — inline-block 이라 좁은 칸(PC 브리핑 "최근 거래" 칸)에서 줄이 바뀌어도 덩어리 사이에서만 바뀐다("매일 새벽 이어 / 서 모아요" 처럼
// 낱말 안에서 끊기지 않게, #267 캡처). 덩어리가 칸보다 길면 그 안에서는 낱말 단위로(break-keep — 앱 커뮤니티와 같은 규칙)
const Piece = ({ children }) => <span className="inline-block break-keep">{children}</span>;

// 시세 "모으는 중" 안내의 설명 줄 — 시세 탭 · 브리핑(시세 칸 · 최근 거래 칸)이 같이 쓴다. notice 는 utils/communityMarketCollecting collectingNotice 의 결과.
// 일부 모음이면 "최근 13개월 중 8개월을 모았어요 · 매일 새벽 이어서 모아요"(숫자는 숫자 글꼴),
// 받기 실패면 "매일 새벽 다시 시도하고 있어요 · 마지막 시도 2026-11-25"(날짜는 숫자 글꼴, design.md 7절), 아직 시도 전이면 설명 그대로
export const CollectingDescription = ({ notice }) => {
  const dateText = useCommunityDateText();
  const pieces = [
    notice.progressParts && <CollectedMonthsText parts={notice.progressParts} />,
    notice.description,
    notice.lastAttemptDate && (
      <>
        {COLLECT_FAILED_LAST_ATTEMPT_LABEL} <span className="font-num tabular-nums">{dateText(notice.lastAttemptDate)}</span>
      </>
    ),
  ].filter(Boolean);
  if (pieces.length === 1) return pieces[0];
  // 웹은 조각 사이 가운데 점 대신 간격(#433), 앱은 " · " 그대로 — InfoParts
  return <InfoParts parts={pieces.map((piece, index) => <Piece key={index}>{piece}</Piece>)} className="justify-center" />;
};
