import { Bot } from 'lucide-react';

const EXAMPLE_QUESTIONS = [
  '계약이 끝났는데 세입자가 이사를 안 나가요.',
  '월세를 올리고 싶은데 얼마까지 올릴 수 있나요?',
  '세입자가 계약갱신을 요구하는데 실거주하려면 어떻게 하나요?',
  '퇴거할 때 벽지 훼손 비용을 보증금에서 빼도 되나요?',
];

// 앱 예시 질문: 휴대폰 한 줄에 들어가게 짧게 줄인다.
const APP_EXAMPLES = [
  '계약이 끝났는데 세입자가 이사를 안 나가요.',
  '월세를 얼마까지 올릴 수 있나요?',
  '계약갱신 요구를 받았는데 실거주하려면?',
  '벽지 훼손 비용을 보증금에서 빼도 되나요?',
];

// 앱(C안): 안내는 흰 카드 한 장(그림 + 제목 + 설명, '법률 자문이 아니에요' 포함), 그 아래 작은 "추천 질문" 한 줄 + 연한 말풍선(흰 면 · 테두리 없음 · 글 길이만큼).
// 예시는 "이거나 물어보라"처럼 세게 느껴지지 않게 카드 제목·아이콘·> 없이 연하게 둔다(누르면 그 질문을 보낸다).
// intro: 화면 설명 문구(웹은 화면 머리에 있어 앱만 쓴다).
const AppEmptyChat = ({ onPick, disabled, intro }) => (
  <div className="flex flex-col gap-3">
    <section aria-label="AI 상담 안내" className="flex flex-col items-center rounded-panel bg-surface px-4 py-5 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
        <Bot size={24} aria-hidden="true" />
      </span>
      <p className="mt-3 break-keep text-section font-bold text-ink">임대차 분쟁, 비슷한 사례부터 찾아볼게요</p>
      <p className="mt-1 break-keep text-m-label text-ink-2">{intro}</p>
    </section>
    <section aria-label="추천 질문" className="flex flex-col items-start gap-2 pt-1">
      <p className="px-1 text-m-label text-ink-3">추천 질문</p>
      {APP_EXAMPLES.map((question) => (
        <button
          key={question}
          type="button"
          disabled={disabled}
          onClick={() => onPick(question)}
          className="min-h-11 max-w-full break-keep rounded-panel bg-surface px-4 py-2.5 text-left text-body text-ink-2 transition-colors [@media(hover:hover)]:hover:text-ink disabled:text-ink-3"
        >
          {question}
        </button>
      ))}
    </section>
  </div>
);

// compact: 앱(휴대폰) 모양. 웹은 흰 바탕 위라 회색 칸 + 초록 아이콘(분쟁 화면 아이콘 칸과 같음), 제목 굵게.
export const EmptyChat = ({ onPick, disabled, compact = false, intro = '' }) => {
  if (compact) return <AppEmptyChat onPick={onPick} disabled={disabled} intro={intro} />;
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-btn bg-surface-2 text-accent">
        <Bot size={24} />
      </span>
      <p className="mt-4 text-section font-bold text-ink">임대차 분쟁, 비슷한 사례부터 찾아볼게요</p>
      <p className="mt-1 text-body text-ink-2">상황을 적어 주시면 조정사례·판례를 근거로 쟁점과 판단을 정리해 드려요.</p>

      <div className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-2">
        {EXAMPLE_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            disabled={disabled}
            onClick={() => onPick(question)}
            className="min-h-11 rounded-btn border border-dash bg-surface px-4 py-3 text-left text-body text-ink transition-colors [@media(hover:hover)]:hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-ink-3"
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  );
};
