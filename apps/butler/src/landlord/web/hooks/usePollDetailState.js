import { useState } from 'react';
import { useDeleteCommunityPoll } from './useDeleteCommunityPoll';
import { useGetCommunityPoll } from './useGetCommunityPoll';
import { usePostCommunityVote } from './usePostCommunityVote';

// 투표 상세의 데이터 · 고르기 · 참여 · 지우기.
// 웹은 투표 목록 오른쪽 패널(components/CommunityPoll/PollInspector), 앱은 투표 상세 화면(app CommunityAppPollDetailPage)이 같이 쓴다 — 동작이 같게.
// 투표권 = 범위 안 인증 호실 수: 한 사람 한 번, 가진 표를 한 선택지에 모두. 마감 전에는 서버가 득표를 주지 않는다.
// onBack: 투표를 지운 뒤 부른다(웹은 패널을 닫고, 앱은 목록으로 돌아간다).
export const usePollDetailState = ({ pollId, onBack }) => {
  const poll = useGetCommunityPoll(pollId);
  const vote = usePostCommunityVote();
  const removePoll = useDeleteCommunityPoll();
  const [selected, setSelected] = useState(null);
  const data = poll.data;

  const submit = async () => {
    try {
      await vote.mutateAsync({ pollId, optionId: selected });
    } catch {
      // 오류는 vote.error 로 아래에 보여 준다(이미 참여 409, 마감 409, 자격 403 포함)
    }
  };

  // 등록자 본인이고 참여자가 0명일 때만 지울 수 있다(서버가 같은 규칙으로 막는다).
  // 묻지 않고 지운다 — 확인은 화면이 받는다(웹 패널은 패널 안 확인 줄, 앱은 아래 시트). 지우면 onBack
  const deletePollConfirmed = async () => {
    try {
      await removePoll.mutateAsync(pollId);
      onBack();
    } catch {
      // 오류는 removePoll.error 로 아래에 보여 준다(그사이 누가 참여했으면 409)
    }
  };

  const eligibilityTarget = data?.scope === 'COMPLEX' ? data.complexName : data?.region.dongName;
  const chosen = data?.hasVoted ? data.myOptionId : selected;
  return { poll, data, vote, removePoll, setSelected, selected, submit, deletePollConfirmed, eligibilityTarget, chosen };
};
