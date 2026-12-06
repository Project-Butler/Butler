import { useOutletContext } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

// 분쟁 화면의 제목 줄.
// 앱의 하위 화면(onBack 이 있는 화면)은 제목·뒤로가 상단 바(BackTopBar)에 있고, 설명 줄도 두지 않는다
// (A팀 앱의 둘러보는 화면처럼 상단 바 아래 바로 본문 — 검색창·분쟁 유형이 할 일을 보여 준다).
// 앱의 첫 화면(onBack 이 없는 화면)은 하단 탭 '분쟁 센터'의 첫 화면이라 홈형 상단 바를 쓰므로,
// 다른 탭 첫 화면(홈·내 자산)처럼 본문 맨 위에 제목만 둔다.
//
// 웹은 상단 바의 이동 경로("임대차 분쟁 > 자료 찾기")가 이미 화면 이름을 보여 주므로 같은 이름을 큰 제목으로 다시 쓰지 않는다
// (계약·유지보수 요청·하우스 로그는 제목 없이 바로 내용, 호실 상세는 호실 이름, 커뮤니티 하위 화면은 작은 "← 목록으로").
// 제목은 화면 읽기 프로그램용으로만 남기고(sr-only h1), 하위 화면은 작은 [← 뒤로] 링크를 둔다.
// 상황 안내처럼 이동 경로에 없는 정보(주제 이름)가 제목이면 showTitle 로 보이게 둔다.
export const DisputeHeader = ({ title, description, onBack, showTitle = false }) => {
  const { isApp } = useOutletContext();
  if (isApp) return onBack ? null : <h1 className="text-page-sm font-bold text-ink">{title}</h1>;

  const heading = showTitle ? (
    <h1 className="break-keep text-h1 font-semibold text-ink">{title}</h1>
  ) : (
    <h1 className="sr-only">{title}</h1>
  );
  if (!onBack && !description) return heading;

  return (
    <div className="flex flex-col items-start gap-1">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 -mt-2 inline-flex min-h-11 items-center gap-1.5 px-1 text-label font-semibold text-ink-2 hover:text-ink"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          뒤로
        </button>
      )}
      {heading}
      {description && <p className="text-body text-ink-2">{description}</p>}
    </div>
  );
};
