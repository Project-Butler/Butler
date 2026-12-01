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

// 웹 상황 아이콘(유형 카드)
const WebTopicIcon = ({ topicKey }) => {
  const Icon = TOPIC_ICONS[topicKey] ?? BookOpen;
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-input bg-accent-soft text-accent-strong">
      <Icon size={20} />
    </span>
  );
};

// 첫 화면 분쟁 유형 카드. 쉬운 이름과 대표 질문만 두고, 누르면 상황 안내로 간다.
const WebTopicTile = ({ topic, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex h-full min-h-11 w-full items-center gap-3 rounded-card border border-line bg-surface p-4 text-left transition-colors [@media(hover:hover)]:hover:bg-surface-2"
  >
    <WebTopicIcon topicKey={topic.key} />
    <span className="min-w-0 flex-1">
      <span className="block break-keep text-card font-semibold text-ink">{topic.label}</span>
      <span className="mt-0.5 block break-keep text-sub text-ink-2">{topic.hint}</span>
    </span>
    <ChevronRight size={16} className="shrink-0 text-ink-3" />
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

// 첫 화면 분쟁 유형. 앱(C안)은 흰 카드 하나 안의 목록 줄(앱 홈 수리·점검 줄과 같은 모양), 웹은 지금 카드 그대로.
export const TopicTile = ({ topic, onClick }) => {
  const isApp = useIsDisputeApp();
  if (!isApp) return <WebTopicTile topic={topic} onClick={onClick} />;
  return <AppRow icon={<TopicIcon topicKey={topic.key} />} title={topic.label} sub={topic.hint} onClick={onClick} />;
};
