import { BookOpen, ChevronRight, PaintRoller, RefreshCw, TrendingUp, Wallet, Wrench } from 'lucide-react';
import { AppRow } from './AppCard';
import topicDeposit from './assets/topic-deposit.svg';
import topicOther from './assets/topic-other.svg';
import topicRenewal from './assets/topic-renewal.svg';
import topicRent from './assets/topic-rent.svg';
import topicRepair from './assets/topic-repair.svg';
import topicRestore from './assets/topic-restore.svg';
import { useIsDisputeApp } from './disputeSurface';

const TOPIC_ICONS = {
  deposit: Wallet,
  restore: PaintRoller,
  repair: Wrench,
  renewal: RefreshCw,
  rent: TrendingUp,
  other: BookOpen,
};

// 웹 상황 아이콘(유형 카드). 회색 카드 위라 흰 칸 + 초록 아이콘.
const WebTopicIcon = ({ topicKey }) => {
  const Icon = TOPIC_ICONS[topicKey] ?? BookOpen;
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-input bg-surface text-accent">
      <Icon size={20} />
    </span>
  );
};

// 첫 화면 분쟁 유형 카드. 쉬운 이름과 대표 질문만 두고, 누르면 상황 안내로 간다.
// 웹: 흰 바탕 위 회색 카드(테두리 없음, design.md §6-2 W-콘텐츠). 마우스를 올리면 이름과 꺾쇠가 초록으로 바뀐다.
const WebTopicTile = ({ topic, onClick }) => (
  <button type="button" onClick={onClick} className="group flex h-full min-h-11 w-full items-center gap-4 rounded-card bg-surface-2 px-5 py-4 text-left">
    <WebTopicIcon topicKey={topic.key} />
    <span className="min-w-0 flex-1">
      <span className="block break-keep text-card-sm font-semibold text-ink transition-colors group-hover:text-accent">{topic.label}</span>
      <span className="mt-0.5 block break-keep text-label text-ink-3">{topic.hint}</span>
    </span>
    <ChevronRight size={16} strokeWidth={1.8} className="shrink-0 text-slot transition-colors group-hover:text-accent" />
  </button>
);

// 앱 분쟁 유형 그림. 수리 픽토그램(@butler/ui TicketPictogram)과 같은 형식(연한 바탕 44 · 모서리 13 · 채운 그림)이지만
// 색은 초록 한 톤만 쓴다 — 수리 종류 색(주황·파랑·보라·초록 체크)은 "내 집 기록"의 뜻이 정해져 있어 분쟁 자료에 빌려 쓰지 않는다.
// (팀 가이드 docs/design/design.md 자산 목록에는 아직 없다. 팀 확인 후 assets에 올린다.)
const TOPIC_PICTOS = {
  deposit: topicDeposit,
  restore: topicRestore,
  repair: topicRepair,
  renewal: topicRenewal,
  rent: topicRent,
  other: topicOther,
};

export const TopicIcon = ({ topicKey, size = 40 }) => (
  <img src={TOPIC_PICTOS[topicKey] ?? topicOther} alt="" aria-hidden="true" width={size} height={size} className="shrink-0" />
);

// 첫 화면 분쟁 유형. 앱(C안)은 흰 카드 하나 안의 목록 줄(앱 홈 수리·점검 줄과 같은 모양), 웹은 위 회색 카드.
export const TopicTile = ({ topic, onClick }) => {
  const isApp = useIsDisputeApp();
  if (!isApp) return <WebTopicTile topic={topic} onClick={onClick} />;
  return <AppRow icon={<TopicIcon topicKey={topic.key} />} title={topic.label} sub={topic.hint} onClick={onClick} />;
};
