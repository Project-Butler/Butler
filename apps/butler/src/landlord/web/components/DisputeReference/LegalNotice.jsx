import { useIsDisputeApp } from './disputeSurface';

// 분쟁 해결사 모든 화면 아래에 두는 안내(design.md §7 "법률 관련 안내에는 '법률 자문 아님'").
// 앱(C안)은 회색 바탕 위 흰 카드(모서리 20), 웹은 지금 모양(회색 면) 그대로.
export const LegalNotice = () => (
  <p className={`px-4 py-3 text-sub text-ink-2 ${useIsDisputeApp() ? 'rounded-panel bg-surface' : 'rounded-card bg-surface-2'}`}>
    참고용 정보이며 법률 자문이 아닙니다. 실제 분쟁은 주택임대차분쟁조정위원회나 변호사와 상담하세요.
  </p>
);
