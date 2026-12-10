import { useEffect } from 'react';
import { useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@butler/ui';
import { AppCard } from '../components/DisputeReference/AppCard';
import { FaqList } from '../components/DisputeReference/FaqList';
import { LegalNotice } from '../components/DisputeReference/LegalNotice';
import { CardChipLine, DisputeChip, QuestionChipRow } from '../components/DisputeReference/DisputeChips';
import { AskAiCard } from '../components/DisputeReference/AskAiCard';
import { DisputeHeader } from '../components/DisputeReference/DisputeHeader';
import { useDisputeScroll } from '../components/DisputeReference/useDisputeScroll';
import { TopicGuide, TopicGuideApp } from '../components/DisputeReference/TopicGuide';
import { useGetDisputeFaqList } from '../hooks/useGetDisputeFaqList';
import { useTopicGuideData } from '../hooks/useTopicGuideData';
import { HELP_ROUTES, TOPIC_QUESTIONS } from '../utils/disputePortal';

// 앱은 첫 화면과 같이 상단 바보다 가벼운 묶음 라벨.
const SectionTitle = ({ isApp, children }) => (
  <h3 className={isApp ? 'text-m-label font-semibold text-ink-3' : 'text-section font-bold text-ink'}>{children}</h3>
);

// 상황 안내: 한 줄 정리와 자주 묻는 질문 칩, (칩을 눌렀으면) 고른 질문의 답을 먼저 보여 주고, 아래에 끝까지 보는 안내(TopicGuide)를 붙인다.
// 사용자가 사례집을 직접 뒤지지 않아도 되게 정리한 내용이 위에 온다.
export const DisputeTopicPage = () => {
  const { topicKey } = useParams();
  const { askAi, openReference, goBack, onNavigate, onUnauthorized, isApp } = useOutletContext();
  const { topic, briefing, cases: caseItems, basisRefs, precedents, isCasesLoading, isPrecedentsLoading } = useTopicGuideData(topicKey, { onUnauthorized });
  // 맨 위 질문 칩에서 고른 질문(?faq=key). 다른 상황 분류의 질문일 수도 있어서 전체 질문에서 찾는다.
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedFaqKey = searchParams.get('faq');
  // 고른 칩을 다시 누르면 풀린다. 같은 화면 안의 고르기라 기록을 쌓지 않는다(replace, 자료 찾기 칩과 같음).
  const toggleFaq = (faq) => setSearchParams(faq === selectedFaqKey ? {} : { faq }, { replace: true });
  const allFaqs = useGetDisputeFaqList({});
  const selectedFaq = selectedFaqKey ? allFaqs.data?.find((faq) => faq.key === selectedFaqKey) : undefined;
  useEffect(() => {
    if (!isApp) window.scrollTo?.(0, 0);
  }, [topicKey, isApp]);
  // 앱: 들어올 때 맨 위, 사례·판례를 보고 [뒤로] 돌아오면 보던 자리(펼친 단계도 TopicGuideApp이 기억한다).
  useDisputeScroll();

  if (!topic || !briefing) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <p className="text-card font-semibold text-ink">없는 상황이에요</p>
        <Button variant="secondary" onClick={() => onNavigate('disputes')} className="min-h-11">
          임대차 분쟁 센터로
        </Button>
      </div>
    );
  }

  const askAboutTopic = () => askAi(`${topic.label} 문제로 상담하고 싶어요.\n제 상황: `);
  // 앱(C안): 한 줄 정리 + 근거 + 자주 묻는 질문 칩을 흰 카드 한 장에, 고른 질문의 답은 그 아래 카드 한 장에.
  const appHeader = (
    <>
      <AppCard ariaLabel="한 줄 정리" title={<span className="block break-keep">{briefing.headline}</span>}>
        <p className="text-m-label text-ink-3">근거 · {briefing.laws.join(', ')}</p>
        {(TOPIC_QUESTIONS[topicKey] ?? []).length > 0 && (
          <div className="mt-3 border-t border-line pt-2">
            <CardChipLine ariaLabel="자주 묻는 질문">
              {TOPIC_QUESTIONS[topicKey].map((question) => (
                <li key={question.faq}>
                  <DisputeChip inset selected={question.faq === selectedFaqKey} onClick={() => toggleFaq(question.faq)}>
                    {question.label}
                  </DisputeChip>
                </li>
              ))}
            </CardChipLine>
          </div>
        )}
      </AppCard>
      {selectedFaq && (
        <AppCard title="고른 질문">
          <FaqList key={selectedFaq.key} faqs={[selectedFaq]} onOpenReference={openReference} bare />
        </AppCard>
      )}
    </>
  );

  const header = isApp ? (
    appHeader
  ) : (
    <div className="flex flex-col gap-3">
      <DisputeHeader title={topic.label} onBack={goBack} showTitle />
      <div className="rounded-card bg-accent-soft p-4 lg:p-5">
        <p className="break-keep text-card font-semibold text-accent-strong">{briefing.headline}</p>
        <p className="mt-2 text-sub text-ink-2">근거 · {briefing.laws.join(', ')}</p>
      </div>
      {/* 자주 묻는 질문 칩(첫 화면과 같은 칩 줄). 누르면 바로 아래 '고른 질문'에 답을 펼친다.
          상황 전체 목록이 아니라 사례가 많은 질문만 고른 것이라, 첫 화면과 같은 '자주 묻는 질문' 라벨을 보이게 둔다. */}
      <QuestionChipRow isApp={isApp}>
        {(TOPIC_QUESTIONS[topicKey] ?? []).map((question) => (
          <li key={question.faq}>
            <DisputeChip selected={question.faq === selectedFaqKey} onClick={() => toggleFaq(question.faq)}>
              {question.label}
            </DisputeChip>
          </li>
        ))}
      </QuestionChipRow>
      {selectedFaq && (
        <section className="mt-3 flex flex-col gap-3" aria-label="고른 질문">
          <SectionTitle isApp={isApp}>고른 질문</SectionTitle>
          <FaqList key={selectedFaq.key} faqs={[selectedFaq]} onOpenReference={openReference} />
        </section>
      )}
    </div>
  );

  // 앱(C안): 한 줄 정리 카드 → '해결 단계' 카드(기본은 모두 접힘, TopicGuideApp) → AI 입구.
  if (isApp) {
    return (
      <div className="flex flex-col gap-3">
        {header}
        <TopicGuideApp
          key={topicKey}
          guide={briefing.guide}
          helpRoutes={HELP_ROUTES}
          cases={caseItems}
          precedents={precedents}
          basisRefs={basisRefs}
          onOpenReference={openReference}
          isCasesLoading={isCasesLoading}
          isPrecedentsLoading={isPrecedentsLoading}
        />
        <LegalNotice />
        {/* 안내를 다 보고도 답이 없을 때의 AI 입구(사례 상세와 같이 맨 끝) */}
        <AskAiCard onClick={askAboutTopic} />
      </div>
    );
  }

  return (
    <div className={`flex flex-col ${isApp ? 'gap-3' : 'gap-6'}`}>
      {header}
      <TopicGuide
        key={topicKey}
        isApp={isApp}
        guide={briefing.guide}
        helpRoutes={HELP_ROUTES}
        cases={caseItems}
        precedents={precedents}
        basisRefs={basisRefs}
        onOpenReference={openReference}
        // 안내를 다 읽고도 답이 없을 때의 AI 입구(맨 끝)
        onAsk={askAboutTopic}
      />
      <LegalNotice />
    </div>
  );
};
