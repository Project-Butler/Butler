import { UserRound } from 'lucide-react';

// 버튼 글자 — 앱 머리(app CommunityAppHeader)가 쓴다(앱은 그대로 둔다)
export const nicknameButtonText = (nickname) => (nickname ? `닉네임 · ${nickname}` : '닉네임 정하기');

// 웹 머리 줄 오른쪽 끝의 작은 글자 버튼: 사람 아이콘 + 내 닉네임, 없으면 "닉네임 정하기".
// "닉네임 · {닉네임}" 처럼 가운데 점으로 잇지 않는다(12/8 "AI 특유의 점") — 무엇인지는 아이콘과 읽기 이름으로.
export const NicknameButton = ({ nickname, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={nickname ? `닉네임 ${nickname} 바꾸기` : '닉네임 정하기'}
    className="flex min-h-9 items-center gap-1.5 whitespace-nowrap text-label font-medium text-ink-2 hover:text-ink"
  >
    <UserRound size={16} aria-hidden="true" className="text-ink-3" />
    {nickname || '닉네임 정하기'}
  </button>
);
