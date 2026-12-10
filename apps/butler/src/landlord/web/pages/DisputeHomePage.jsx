import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ChevronRight, ExternalLink } from 'lucide-react';
import { AskAiCard } from '../components/DisputeReference/AskAiCard';
import { ContactLine } from '../components/DisputeReference/ContactLine';
import { LegalNotice } from '../components/DisputeReference/LegalNotice';
import { AppCard, CardAside } from '../components/DisputeReference/AppCard';
import { CardChipLine, DisputeChip, QuestionChipRow } from '../components/DisputeReference/DisputeChips';
import { HelpRouteRow } from '../components/DisputeReference/HelpRouteCard';
import { DisputeHeader } from '../components/DisputeReference/DisputeHeader';
import { useDisputeScroll } from '../components/DisputeReference/useDisputeScroll';
import { SearchBox } from '../components/DisputeReference/SearchBox';
import { SourceFooter } from '../components/DisputeReference/SourceFooter';
import { TopicTile } from '../components/DisputeReference/TopicTile';
import { DISPUTE_TOPICS } from '../utils/disputeReference';
import { HELP_ROUTES, POPULAR_QUESTIONS } from '../utils/disputePortal';

// 웹 섹션 제목 18/700(design.md §3-1). 앱은 아래 isApp 분기에서 AppCard 제목을 쓴다.
const SectionTitle = ({ children }) => <h3 className="text-section font-bold text-ink">{children}</h3>;

// 임대차 분쟁 센터 첫 화면은 '브리핑'이다. 고르기만 하고 긴 내용은 누르면 넘어가는 화면(상황 안내·자료 찾기)에 둔다.
// 검색 + 자주 묻는 질문 → 분쟁 유형(조정위원회 조정 대상 순서, 이름은 쉬운 말) → 도움받을 곳(연락처 포함) → 자료 출처.
// AI 입구는 웹만 맨 아래(도움받을 곳 다음)에 둔다 — 위에서부터 다 훑어본 뒤에 닿는 자리라 '찾다가 없을 때'(DisputePage 참고)와 같다.
// 앱 첫 화면(위 isApp 분기, C안)에는 두지 않는다. 레퍼런스: 정부24·찾기쉬운 생활법령정보 메인.
export const DisputeHomePage = () => {
  const { onNavigate, askAi, isApp } = useOutletContext();
  const [keyword, setKeyword] = useState('');
  // 들어올 때 맨 위, [뒤로] 돌아오면 보던 자리(분쟁 화면 공통 규칙).
  const scrollAnchor = useDisputeScroll();

  const search = (q) => onNavigate('disputeSearch', { q });
  const openTopic = (topicKey) => onNavigate('disputeTopic', { topicKey });
  const openQuestion = (example) => onNavigate('disputeTopic', { topicKey: example.topicKey, faq: example.faq });

  // 앱(C안): 모든 덩어리를 흰 카드 한 장(AppCard) + 카드 안 줄로. 맨 위 카드는 이 화면의 주 행동(검색)과 자주 묻는 질문 칩.
  // 자료 수 같은 숫자는 두지 않는다 — 임대인에게 필요한 건 내 상황의 답이지 자료가 몇 건인지가 아니다.
  if (isApp) {
    return (
      <div ref={scrollAnchor} className="flex flex-col gap-3">
        <DisputeHeader title="임대차 분쟁 센터" />
        <AppCard title="자료 찾기" aside={<CardAside onClick={() => onNavigate('disputeSearch')}>전체 보기</CardAside>}>
          <div className="flex flex-col gap-2 pb-1">
            {/* 카드 안이라 칸이 좁아 예시는 뺀다(긴 안내 문구가 잘려 보이지 않게). */}
            <SearchBox
              value={keyword}
              onChange={setKeyword}
              onSubmit={(trimmed) => trimmed && search(trimmed)}
              onClear={() => setKeyword('')}
              placeholder="상황이나 궁금한 점을 입력하세요"
            />
            <CardChipLine ariaLabel="자주 묻는 질문">
              {POPULAR_QUESTIONS.map((example) => (
                <li key={example.label}>
                  <DisputeChip inset onClick={() => openQuestion(example)}>
                    {example.label}
                  </DisputeChip>
                </li>
              ))}
            </CardChipLine>
          </div>
        </AppCard>

        <AppCard title="분쟁 유형">
          <ul>
            {DISPUTE_TOPICS.map((topic) => (
              <li key={topic.key}>
                <TopicTile topic={topic} onClick={() => openTopic(topic.key)} />
              </li>
            ))}
          </ul>
        </AppCard>

        {/* 기관 상세(대상·비용·기간)는 상황 안내의 '분쟁조정'·'법원' 단계에 있고, 여기서는 언제 어디로 가는지만 보여 준다. */}
        <AppCard title="도움받을 곳">
          <ul className="divide-y divide-line">
            {HELP_ROUTES.map((route) => (
              <li key={route.key} className="py-3 first:pt-1 last:pb-1">
                <HelpRouteRow route={route} />
              </li>
            ))}
          </ul>
        </AppCard>

        <SourceFooter />

        <LegalNotice />
      </div>
    );
  }

  return (
    <div ref={scrollAnchor} className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <DisputeHeader title="임대차 분쟁 센터" description="분쟁이 생겼을 때 무엇부터 확인하고 어디에 도움을 받을지 안내해요." />
        <SearchBox
          value={keyword}
          onChange={setKeyword}
          onSubmit={(trimmed) => trimmed && search(trimmed)}
          onClear={() => setKeyword('')}
        />
        <QuestionChipRow>
          {POPULAR_QUESTIONS.map((example) => (
            <li key={example.label}>
              <DisputeChip onClick={() => onNavigate('disputeTopic', { topicKey: example.topicKey, faq: example.faq })}>{example.label}</DisputeChip>
            </li>
          ))}
        </QuestionChipRow>
      </header>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <SectionTitle>분쟁 유형</SectionTitle>
          {/* 전체 목록으로 바로 가는 길. 칩 줄 끝에 두면 1440 폭에서 이것만 다음 줄로 밀려 제목 줄에 둔다(-my: 누르는 높이 36이 줄을 키우지 않게). 종류별 건수는 쓸모가 적어 보여 주지 않는다. */}
          <button
            type="button"
            onClick={() => onNavigate('disputeSearch')}
            className="-my-1.5 flex min-h-9 shrink-0 items-center gap-0.5 px-1 text-body font-bold text-accent hover:text-accent-strong"
          >
            사례·판례 전체 보기
            <ChevronRight size={16} />
          </button>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DISPUTE_TOPICS.map((topic) => (
            <li key={topic.key}>
              <TopicTile topic={topic} onClick={() => openTopic(topic.key)} />
            </li>
          ))}
        </ul>
      </section>

      {/* 웹은 흰 바탕 위 테두리 없는 회색 카드(design.md §6-2 W-콘텐츠), 앱은 기존 흰 카드. 회색 카드 안의 지역 칩은 흰 면으로 띄운다. */}
      {/* 기관 상세(대상·비용·기간)는 상황 안내의 '분쟁조정'·'법원' 단계에 있고, 여기서는 언제 어디로 가는지만 보여 준다. */}
      <section className="flex flex-col gap-3">
        <SectionTitle>어디에 도움을 요청할까요?</SectionTitle>
        {/* PC(lg)는 기관마다 카드 3칸(언제 → 기관 → 아래 주 버튼), 좁은 화면은 한 줄씩 세로로 쌓고 버튼은 오른쪽에 둔다. */}
        <ul className="grid gap-3 lg:grid-cols-3">
          {HELP_ROUTES.map((route) => {
            const action = route.actions.find((item) => item.primary) ?? route.actions[0];
            return (
              <li
                key={route.key}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card bg-surface-2 px-5 py-4 lg:flex-col lg:flex-nowrap lg:items-stretch lg:px-6 lg:py-5"
              >
                <span className="min-w-0 flex-1">
                  {/* 좁은 화면은 오른쪽 버튼 때문에 제목 칸이 좁아 마지막 한 단어만 넘어가므로 두 줄을 고르게(text-balance). */}
                  <span className="block break-keep text-balance text-body font-semibold text-ink lg:text-card">{route.when}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-sub text-accent-strong">
                    → {route.name}
                    <span className="rounded-full px-2.5 py-0.5 text-chip font-semibold bg-surface text-ink-2">{route.badge}</span>
                  </span>
                  {/* 연락처는 따로 모으지 않고 그 기관 카드 안에(Citizens Advice처럼 상황별 안내 아래 그 번호). */}
                  {/* 지역 칩은 전화 줄에 둔다(기관 이름 줄에 두면 줄이 넘쳐 카드 세 개가 다 길어진다). */}
                  <span className="mt-1 flex flex-wrap items-center gap-x-2">
                    <ContactLine routeKey={route.key} />
                    {route.region && (
                      <span className="rounded-full px-2.5 py-0.5 text-chip font-semibold text-ink-2 bg-surface">{route.region}</span>
                    )}
                  </span>
                </span>
                <a
                  href={action.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 items-center justify-center gap-1 text-label font-semibold text-accent hover:text-accent-strong lg:rounded-btn lg:bg-accent lg:text-white lg:hover:bg-accent-hover lg:hover:text-white"
                >
                  {action.label}
                  <ExternalLink size={14} />
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      <AskAiCard title="상황을 직접 물어보고 싶으신가요?" onClick={() => askAi()} />

      <SourceFooter />

      <LegalNotice />
    </div>
  );
};
