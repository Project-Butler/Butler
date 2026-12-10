import { Fragment } from 'react';
import { useCommunitySurface } from './CommunitySurface';

// 서로 다른 정보 조각(출처와 기준일, 날짜와 면적과 층 …)을 한 줄에 둘 때.
//   웹: 가운데 점(·) 없이 간격으로 나눈다(12/8 병훈님 "AI 특유의 점", #433). 같은 종류를 늘어놓는 곳은 이 조각 대신 쉼표.
//   앱: 지금 화면 그대로 " · " 로 잇는다(앱 화면은 이번에 바꾸지 않는다).
// parts: 조각 목록(비어 있는 값은 뺀다) · className: 웹 바깥 span 에 더할 것
export const InfoParts = ({ parts, className = '' }) => {
  const { isApp } = useCommunitySurface();
  const items = parts.filter((part) => part !== null && part !== undefined && part !== false && part !== '');
  if (isApp) return items.map((part, index) => <Fragment key={index}>{index > 0 && ' · '}{part}</Fragment>);
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2.5 ${className}`}>
      {/* 조각 사이 빈칸 글자 — 화면 간격은 gap 이 만들고, 복사 · 읽기 프로그램에서는 낱말이 붙지 않게 */}
      {items.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && ' '}
          <span>{part}</span>
        </Fragment>
      ))}
    </span>
  );
};
