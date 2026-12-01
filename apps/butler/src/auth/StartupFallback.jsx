import { useEffect, useState } from 'react';
import { Skeleton, SkeletonLines, SkeletonStatus } from '@butler/ui';

// 이 시간 안에 끝나는 기다림(보통의 새로고침)에는 배경만 깐다.
export const SHELL_DELAY_MS = 800;

// 페이지를 연 시각. 앱 진입 모듈이 불러올 때 함께 정해진다.
const openedAt = Date.now();

// 세션 확인·화면 내려받기를 기다리는 동안의 전체 화면(#314).
//  - 처음에는 글자·그림 없이 배경만 깐다. 새 페이지가 무언가 그리기 전까지 브라우저는 새로고침 전 화면을 그대로 붙잡고 있어서
//    (paint holding) 사용자에게는 깜빡임만 보인다. 안내 문구를 그리면 그 문구가 첫 화면이 된다.
//  - 페이지를 연 지 SHELL_DELAY_MS 가 지나도 기다리는 중이면(느린 회선, 로그인 뒤 화면 내려받기) 멈춘 것처럼 보이지 않게
//    화면 틀 뼈대를 그린다. 스크린 리더에는 "불러오는 중입니다" 한 줄만 읽힌다.
// shape: 'web'(사이드바 셸) | 'app'(상단 바 + 하단 탭 셸) | null(로그인 화면 등 셸이 없는 화면).
export const StartupFallback = ({ shape }) => {
  const [showShell, setShowShell] = useState(() => Date.now() - openedAt >= SHELL_DELAY_MS);

  useEffect(() => {
    if (showShell) return undefined;
    const timer = setTimeout(() => setShowShell(true), Math.max(0, SHELL_DELAY_MS - (Date.now() - openedAt)));
    return () => clearTimeout(timer);
  }, [showShell]);

  // 웹 셸은 흰 바탕(surface), 앱 셸·로그인 화면은 회색 바탕(ground)이다. 화면이 바뀔 때 바탕색이 튀지 않게 맞춘다.
  const background = shape === 'web' ? 'bg-surface' : 'bg-ground';
  if (!showShell) return <div aria-hidden="true" className={`min-h-screen ${background}`} />;

  if (shape === 'web') {
    return (
      <SkeletonStatus className={`flex min-h-screen ${background}`} data-shape="web">
        <div aria-hidden="true" className="sticky top-0 flex h-screen w-64 shrink-0 flex-col gap-3 border-r border-line px-4 pt-7">
          <Skeleton className="mb-4 h-8 w-32" />
          {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-9 w-full" />)}
        </div>
        <div className="flex flex-1 flex-col">
          <div aria-hidden="true" className="flex h-16 items-center px-8">
            <Skeleton className="h-4 w-40" />
          </div>
          <div aria-hidden="true" className="grid grid-cols-2 gap-4 px-8 py-6 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-28" />)}
          </div>
        </div>
      </SkeletonStatus>
    );
  }

  if (shape === 'app') {
    return (
      <SkeletonStatus className={`mx-auto flex min-h-screen w-full max-w-[430px] flex-col ${background} md:border-x md:border-line`} data-shape="app">
        <div aria-hidden="true" className="flex h-14 items-center bg-surface px-5">
          <Skeleton className="h-5 w-28" />
        </div>
        <div aria-hidden="true" className="flex flex-1 flex-col gap-3 px-5 pb-6 pt-4">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-20 w-full" />)}
        </div>
        <div aria-hidden="true" className="h-16 border-t border-line bg-surface" />
      </SkeletonStatus>
    );
  }

  return (
    <SkeletonStatus className={`flex min-h-screen items-center justify-center ${background}`} data-shape="plain">
      <SkeletonLines lines={3} className="w-full max-w-sm px-6" />
    </SkeletonStatus>
  );
};
