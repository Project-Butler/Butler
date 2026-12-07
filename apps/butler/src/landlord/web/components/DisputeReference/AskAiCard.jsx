import { Bot } from 'lucide-react';
import { Button } from '@butler/ui';
import { useIsDisputeApp } from './disputeSurface';

// "찾다가 없을 때"의 AI 입구. 자료 찾기 맨 끝·상황 안내 맨 끝이 같은 카드를 쓴다(문구·아이콘을 화면마다 따로 두지 않음).
// 아이콘은 챗봇 화면(EmptyChat)과 같은 Bot이라, 누르면 그 화면으로 간다는 걸 알 수 있다.
// 웹: 테두리 없는 회색 카드(design.md §6-2), 아이콘 칸은 그 위 흰 칸.
// 본문 폭 전체 카드라 버튼까지 폭 전체(§7-7)면 1,000px가 넘어서, 문구는 왼쪽·버튼은 오른쪽에 한 줄로 둔다. 좁은 화면(sm 미만)만 버튼을 아래 폭 전체로.
// title: 아직 아무것도 찾아보지 않은 첫 화면은 '답을 찾지 못하셨나요?'가 어색해서 바꿔 쓴다.
const AskAiWebCard = ({ onClick, title }) => (
  <section className="flex flex-col gap-4 rounded-card bg-surface-2 px-6 py-5 sm:flex-row sm:items-center">
    <div className="flex min-w-0 flex-1 items-center gap-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-surface text-accent">
        <Bot size={20} />
      </span>
      <div className="min-w-0">
        <p className="text-section font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-body text-ink-2">상황을 적어 주시면 조정사례·판례를 근거로 정리해 드려요.</p>
      </div>
    </div>
    <Button onClick={onClick} className="min-h-11 w-full shrink-0 px-8 sm:w-auto">
      AI에게 물어보기
    </Button>
  </section>
);

// 앱(C안): 카드 없이 폭 전체 주요 버튼(52) + Bot 하나로 — 상황 안내·자료 찾기·사례 상세가 같은 버튼. label은 하는 일이 다를 때만(사례 상세: 내 상황에 적용).
export const AskAiCard = ({ onClick, label = 'AI에게 물어보기', title = '답을 찾지 못하셨나요?' }) => {
  const isApp = useIsDisputeApp();
  if (!isApp) return <AskAiWebCard onClick={onClick} title={title} />;
  return (
    <Button size="h52" onClick={onClick} className="w-full">
      <span className="inline-flex items-center justify-center gap-2">
        <Bot size={18} />
        {label}
      </span>
    </Button>
  );
};
