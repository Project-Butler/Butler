import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { COMMUNITY_PATH } from '../../routes';
import { BuildingSwitcher } from '../CommunityBuildingSwitcher/BuildingSwitcher';
import { NicknameButton } from '../CommunityNickname/NicknameButton';
import { useCommunitySurface } from './CommunitySurface';
import { PreviewNotice } from './PreviewNotice';
import { SectionTabs } from './SectionTabs';
import { VerificationBadge } from './VerificationBadge';

// 커뮤니티 PC 페이지 틀. LandlordLayout 안의 보통 PC 페이지라 상단 바(이동 경로 "커뮤니티") · 알림 종은 A팀 틀이 한다.
// 다른 웹 화면(내 부동산 · 계약 · 유지보수 · 하우스 로그)처럼 큰 제목 없이 첫 줄부터 내용이다:
//   첫 줄 = 왼쪽 건물 드롭다운(유지보수 · 하우스 로그의 "전체 호실" 자리) + 탭, 오른쪽 끝 닉네임 · 인증 상태. 줄 아래 line.
//   큰 제목(건물명 h1) · 주소 줄 · 탭 아래 범위 줄("○○ 기준")은 두지 않는다 — 상단 바와 겹쳐 여백만 만든다.
//   폭은 다른 웹 화면처럼 전체(w-full) — 1920 에서 오른쪽이 비지 않게.
//   제목은 화면 읽기 프로그램용으로만 남긴다(sr-only h1 — 분쟁 화면과 같다).
//
// frame: CommunityPage 가 만든 { building, buildings, onSelectBuilding, preview, verify, nickname }
//   nickname: 닉네임 대화상자(components/CommunityNickname/useNicknameGate) — 머리 오른쪽 닉네임 버튼이 열고, 대화상자는 이 틀이 그린다
//   preview.reason: 이 동네 미리보기 상태(utils/communityPreview.js) · verify: 권리자 인증 화면으로(갈 호실을 모르면 없음)
// section: 선택된 탭
// blockedReason: 응답이 알려 준 보는 사람 자격(writeBlockedReason). 응답 전이면 미리보기 상태로 대신한다.
// 인증 상태 배지는 미인증 · 인증 만료일 때만 — 인증을 마쳤으면 숨긴다. 미리보기 중이면 머리 아래 인증 안내 한 줄(PreviewNotice).
// onBack 이 있으면 하위 화면 — 머리 아래 작은 "← 목록으로"(분쟁 하위 화면의 "← 뒤로"와 같은 모양).
// 내용 조각(글 줄 · 투표 줄 · 차트 …)은 이 틀과 떼어 둔다 — 앱 화면이 같은 조각을 쓴다.
//
// 앱(임대인 앱, CommunitySurface isApp)에서는 탭 다섯 화면 · 글 상세 · 투표 상세를 앱 화면(app/)으로 바꿔 끼우고(CommunityPage pages),
// 이 틀은 웹 폼을 그대로 쓰는 하위 화면(글쓰기 · 글 수정 · 투표 만들기)에만 쓰인다 — 머리 · 탭 줄 · "← 목록으로" 없이
// (앱 뒤로 가기 바가 대신) 미리보기 안내 · 닉네임 대화상자만 PC 와 같은 규칙으로.
export const CommunityFrame = ({ frame, section, blockedReason = null, onBack, children }) => {
  const navigate = useNavigate();
  const { isApp } = useCommunitySurface();
  const { building, buildings, onSelectBuilding, preview, verify } = frame;
  const reason = blockedReason ?? preview?.reason ?? null;

  // 건물을 바꾸면 같은 탭에 머문다. 하위 화면(글쓰기 · 글 수정 · 투표 만들기)이었으면 그 탭 목록으로 간다.
  // 글 · 투표 상세(웹 오른쪽 패널)는 목록 화면이 닫는다(CommunityPage BoardRoute · PollsRoute).
  const selectBuilding = (complexId) => {
    onSelectBuilding(complexId);
    if (onBack) navigate(`${COMMUNITY_PATH}/${section}`);
  };

  if (isApp) {
    // 웹 폼 안의 버튼(분류 칩 · 취소 · 등록 · 선택지 추가)과 입력칸(TextField 의 input — 공용 부품이라 바깥에서)은
    // 휴대폰에서 누르기 좋게 높이 44px 이상 — 앱에서만(PC 는 아래 그대로)
    return (
      <div className="space-y-4 break-keep break-words [&_.rounded-input>input]:min-h-11 [&_button]:min-h-11">
        {reason && <PreviewNotice onVerify={verify} />}
        {children}
        {frame.nickname?.dialog}
      </div>
    );
  }

  return (
    <div data-testid="community-frame" className="w-full space-y-5 pb-10">
      {/* 머리 한 줄: 건물 드롭다운 · 탭 | 닉네임 · 인증 상태. 1280 에서도 한 줄에 들어간다(넘치면 줄을 바꾼다).
          sr-only 제목은 이 줄 안에 둔다 — 틀의 첫 자식이 되면 space-y 간격이 머리 줄을 다른 웹 화면보다 아래로 민다 */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line">
        <h1 className="sr-only">{building.name}</h1>
        <BuildingSwitcher buildings={buildings} activeComplexId={building.complexId} onChange={selectBuilding} />
        <SectionTabs activeSection={section} />
        <div className="ml-auto flex flex-none items-center gap-3 py-2">
          {/* 닉네임을 다 받기 전(받는 중 · 실패)에는 "닉네임 정하기"를 띄우지 않고 버튼 높이만 차지한다 */}
          {frame.nickname &&
            (frame.nickname.isKnown ? (
              <NicknameButton nickname={frame.nickname.nickname} onClick={() => frame.nickname.open()} />
            ) : (
              <span data-testid="nickname-placeholder" aria-hidden="true" className="block min-h-9" />
            ))}
          {reason && <VerificationBadge blockedReason={reason} />}
        </div>
      </div>

      {reason && <PreviewNotice onVerify={verify} />}

      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-9 items-center gap-1.5 text-label font-semibold text-ink-2 hover:text-ink"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          목록으로
        </button>
      )}
      {children}
      {frame.nickname?.dialog}
    </div>
  );
};
