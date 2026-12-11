import { useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, ChevronUp, ExternalLink, FileCheck2, Scale } from 'lucide-react';
import { AppCard, AppRow, AppRowsSkeleton } from './AppCard';
import { useRememberedState } from './useDisputeScroll';
import { DOCUMENT_GUIDE, FIRST_STEP } from '../../utils/disputePortal';
import { CATEGORY_LABELS, TYPE_LABELS } from '../../utils/disputeReference';
import { StepNumber } from './StepNumber';
import { AskAiCard } from './AskAiCard';
import { HelpRouteCard, HelpRouteRow } from './HelpRouteCard';
import { REFERENCE_LIST_CLASS, ReferenceCard } from './ReferenceCard';
import { SelfCheckTools } from './SelfCheckTools';
import { useIsDisputeApp } from './disputeSurface';

// 상황 안내는 GOV.UK 'step by step'처럼 번호 단계로 보여 준다. 처음엔 단계 제목만 보이고, 펼치면 그 단계의 설명과
// 그 단계에서 쓰는 자료(확인할 것·내 경우·준비 자료·사례·판례)·서식·기관이 나온다. 1단계는 '지금 상황 확인'(checks·cases),
// 2~5단계는 guide.procedure(단계마다 parts·tools·help). 여섯 상황 모두 같은 구조(TOPIC_BRIEFINGS[].guide)를 쓴다.

const Part = ({ title, children }) => (
  <div className="flex flex-col gap-2">
    <h4 className="text-label font-semibold text-ink-2">{title}</h4>
    {children}
  </div>
);

// 법령 조문도 DB 종류는 GUIDELINE이라 sourceKey(law-…)로 '법령'이라고 따로 적는다.
const refTypeLabel = (reference) => (reference.sourceKey.startsWith('law-') ? '법령' : TYPE_LABELS[reference.type]);

// 문장 아래 [근거 보기]: 근거 조문·판례와 적용 조건을 펼치고, 그 문장의 근거 자료(refs)로 바로 간다.
// 화면 문장이 짧게 일반화되어 있어서, 왜 그렇게 썼는지와 언제 달라지는지를 바로 확인할 수 있게 한다.
// basisRefs: sourceKey → 자료(목록 항목). 아직 못 받았거나 없는 자료는 링크를 그리지 않는다.
// action: [근거 보기] 옆에 나란히 둘 버튼(웹 '내 경우에는'의 [비슷한 사례 보기]). 펼친 근거는 두 버튼 아래에 나온다.
const BasisToggle = ({ item, basisRefs, onOpenReference, action }) => {
  const isApp = useIsDisputeApp();
  const references = (item.refs ?? []).map((key) => basisRefs.get(key)).filter(Boolean);
  // 펼침은 기록 칸마다 기억한다 — 근거 자료를 보고 [뒤로] 돌아오면 펼친 그대로(useDisputeScroll).
  const [isOpen, setIsOpen] = useRememberedState(`basis:${item.key ?? item.label}`, false);
  const toggle = (
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={() => setIsOpen((open) => !open)}
      className="flex min-h-9 items-center gap-0.5 text-sub font-semibold text-ink-3 hover:text-ink"
    >
      근거 보기
      <ChevronDown size={14} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
    </button>
  );
  return (
    <div className="mt-2">
      {action ? (
        <div className="flex flex-wrap items-center gap-x-4">
          {toggle}
          {action}
        </div>
      ) : (
        toggle
      )}
      {isOpen && (
        <dl className={`mt-1 flex flex-col gap-1.5 rounded-input px-3 py-2.5 text-sub ${isApp ? 'bg-surface-2' : 'bg-surface'}`}>
          <div>
            <dt className="font-semibold text-ink-2">근거</dt>
            <dd className="break-keep text-ink">{item.basis}</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-2">적용 조건</dt>
            <dd className="break-keep text-ink">{item.condition}</dd>
          </div>
          {references.length > 0 && (
            <div>
              <dt className="font-semibold text-ink-2">근거 자료</dt>
              {references.map((reference) => (
                <dd key={reference.id}>
                  <button
                    type="button"
                    onClick={() => onOpenReference(reference.id)}
                    className="flex min-h-9 items-start gap-1 py-1.5 text-left font-semibold text-accent hover:text-accent-strong"
                  >
                    <span className="shrink-0 text-ink-3">{refTypeLabel(reference)}</span>
                    <span className="break-keep">{reference.title}</span>
                    <ChevronRight size={14} className="mt-0.5 shrink-0" />
                  </button>
                </dd>
              ))}
            </div>
          )}
        </dl>
      )}
    </div>
  );
};

// 단계 펼침 상태. 처음엔 모두 접어 둔다 — 다 펼치면 화면 4장 분량이라 단계가 몇 개인지도 첫 화면에 안 보인다.
// 접힌 단계 줄의 한 줄 설명(stepSub)으로 전체 흐름을 먼저 보고, 필요한 단계만 펼친다(앱 TopicGuideApp과 같은 방식).
const useOpenSteps = (count) => {
  const [openSteps, setOpenSteps] = useState(() => new Set());
  const isAllOpen = openSteps.size === count;
  const toggleStep = (index) =>
    setOpenSteps((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  const toggleAll = () => setOpenSteps(isAllOpen ? new Set() : new Set(Array.from({ length: count }, (_, i) => i)));
  return { openSteps, isAllOpen, toggleStep, toggleAll };
};

// 웹 1단계 카드 두 칸. 같은 줄 카드는 높이를 맞추고, 근거를 하나라도 펼치면 그 카드만 늘어나게 맞추지 않는다(items-start).
const CARD_GRID_CLASS = 'grid gap-3 sm:grid-cols-2 [&:has([aria-expanded=true])]:items-start';

// 1단계는 설명 대신 무엇이 들어 있는지(확인할 것 · 경우 수)를, 2단계부터는 그 단계 설명을 단계 줄에 한 줄로.
const stepSubOf = (guide, step, index) => (index === 0 ? `확인할 것 ${guide.checks.length} · 내 경우 ${guide.cases.length}` : step.detail);

// 웹 상황 안내: 단계를 번호·세로선으로 늘어놓고, 처음엔 접어 둔 채 단계 줄(제목 + 한 줄 설명)만 보여 준다.
// precedents: [{ reference, question }] — 자주 묻는 질문의 근거 판례와 그 질문(왜 관련 있는지)
export const TopicGuide = ({ guide, helpRoutes, cases, precedents, basisRefs, onOpenReference, onAsk }) => {
  const steps = [FIRST_STEP, ...guide.procedure];
  const { openSteps, isAllOpen, toggleStep, toggleAll } = useOpenSteps(steps.length);

  // '내 경우에는' 카드의 [비슷한 사례 보기]: 그 카드 refs 중 첫 조정 사례로 바로 간다.
  const similarCaseOf = (item) =>
    (item.refs ?? []).map((key) => basisRefs.get(key)).find((reference) => reference?.type === 'CASE');

  const renderPart = (part) => {
    switch (part) {
      case 'checks':
        return (
          <Part key={part} title="먼저 확인하세요">
            <ul className={CARD_GRID_CLASS}>
              {guide.checks.map((check) => (
                <li key={check.label} className="flex items-start gap-3 rounded-card bg-surface-2 px-5 pb-3 pt-5">
                  <CheckCircle2 size={20} className="shrink-0 text-accent" />
                  <div className="min-w-0">
                    <p className="text-body font-semibold text-ink">{check.label}</p>
                    <p className="mt-0.5 break-keep text-sub text-ink-2">{check.detail}</p>
                    <BasisToggle item={check} basisRefs={basisRefs} onOpenReference={onOpenReference} />
                  </div>
                </li>
              ))}
            </ul>
          </Part>
        );
      case 'cases':
        return (
          <Part key={part} title="내 경우에는">
            <ul className={CARD_GRID_CLASS}>
              {guide.cases.map((item) => (
                <li key={item.key} className="flex flex-col rounded-card bg-surface-2 px-5 pb-3 pt-5">
                  <p className="text-card font-semibold text-ink">{item.title}</p>
                  <p className="mt-2 break-keep text-body text-ink-2">{item.action}</p>
                  <BasisToggle
                    item={item}
                    basisRefs={basisRefs}
                    onOpenReference={onOpenReference}
                    action={
                      similarCaseOf(item) && (
                        <button
                          type="button"
                          onClick={() => onOpenReference(similarCaseOf(item).id)}
                          className="flex min-h-9 items-center gap-0.5 text-sub font-semibold text-accent hover:text-accent-strong"
                        >
                          비슷한 사례 보기
                          <ChevronRight size={14} />
                        </button>
                      )
                    }
                  />
                </li>
              ))}
            </ul>
          </Part>
        );
      case 'documents':
        return (
          <Part key={part} title="준비할 자료">
            <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2 rounded-card bg-surface-2 p-5">
              {guide.documents.map((document) => (
                <li key={document} className="flex items-center gap-2 text-body text-ink">
                  <FileCheck2 size={16} className="shrink-0 text-accent" />
                  {document}
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-1 text-sub">
              <p className="break-keep text-ink-2">{DOCUMENT_GUIDE.text}</p>
              <ul className="flex flex-wrap gap-x-4">
                {DOCUMENT_GUIDE.links.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-9 items-center gap-1 font-semibold text-accent hover:text-accent-strong"
                    >
                      {link.label}
                      <span className="font-normal text-ink-3">· {link.note}</span>
                      <ExternalLink size={14} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </Part>
        );
      case 'caseRefs':
        return cases.length > 0 ? (
          <Part key={part} title="비슷한 조정 사례">
            <ul className={REFERENCE_LIST_CLASS}>
              {cases.map((reference) => (
                <li key={reference.id}>
                  <ReferenceCard reference={reference} onOpen={onOpenReference} />
                </li>
              ))}
            </ul>
          </Part>
        ) : null;
      case 'precedents':
        return precedents.length > 0 ? (
          <Part key={part} title="관련 판례">
            <ul className="divide-y divide-line border-y border-line">
              {precedents.map(({ reference, question }) => (
                <li key={reference.id}>
                  <button
                    type="button"
                    onClick={() => onOpenReference(reference.id)}
                    className="flex min-h-11 w-full items-center gap-3 py-3 text-left transition-colors [@media(hover:hover)]:hover:bg-surface-2 px-2"
                  >
                    <Scale size={18} className="shrink-0 text-ink-3" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-body font-semibold text-ink">{reference.title}</span>
                      <span className="mt-0.5 block text-sub text-ink-2">이런 질문의 근거예요 · {question}</span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-slot" />
                  </button>
                </li>
              ))}
            </ul>
          </Part>
        ) : null;
      default:
        return null;
    }
  };

  return (
    <>
      <section className="flex flex-col gap-3" aria-label="해결 단계">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-section font-bold text-ink">해결 단계</h3>
          <button
            type="button"
            onClick={toggleAll}
            className="flex min-h-11 items-center gap-0.5 px-1 text-accent hover:text-accent-strong text-body font-bold"
          >
            {isAllOpen ? '모두 접기' : '모두 펼치기'}
          </button>
        </div>

        {/* 번호와 세로선으로 순서를 보여 준다. 마지막 단계 아래로는 선을 긋지 않는다. */}
        <ol className="flex flex-col">
          {steps.map((step, index) => {
            const isOpen = openSteps.has(index);
            const isLast = index === steps.length - 1;
            const stepTools = guide.tools.filter((tool) => step.tools?.includes(tool.key));
            const stepRoutes = helpRoutes.filter((route) => step.help?.includes(route.key));
            const panelId = `guide-step-${index + 1}`;
            return (
              <li key={step.title} className="relative flex gap-3 pb-2">
                {!isLast && <span aria-hidden className="absolute bottom-0 left-4 top-9 w-px bg-line" />}
                <span className="relative z-10 mt-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent font-num text-label font-semibold tabular-nums text-accent-strong bg-surface">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleStep(index)}
                    className="flex min-h-11 w-full items-center gap-2 py-1 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-keep text-card font-semibold text-ink">{step.title}</span>
                      <span className="mt-0.5 block break-keep text-body text-ink-2">{stepSubOf(guide, step, index)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5 text-sub font-semibold text-ink-3">
                      {isOpen ? '접기' : '펼치기'}
                      <ChevronDown size={14} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </span>
                  </button>
                  {isOpen && (
                    <div id={panelId} className="flex flex-col gap-4 pb-4 pt-1">
                      {/* 2단계부터는 설명이 이미 단계 줄에 있으므로 1단계(줄에는 개수만)만 설명을 다시 적는다. */}
                      {index === 0 && <p className="break-keep text-body text-ink-2">{step.detail}</p>}
                      {step.parts?.map(renderPart)}
                      {stepTools.length > 0 && (
                        <Part title="서식·도구">
                          <SelfCheckTools tools={stepTools} />
                        </Part>
                      )}
                      {stepRoutes.length > 0 && (
                        <Part title="도움받을 곳">
                          {/* 기관 카드는 나란히(글이 짧아 폭 전체면 오른쪽이 빈다). 세 곳이면 넓은 화면에서 세 칸. */}
                          <ul className={`grid gap-3 lg:grid-cols-2 ${stepRoutes.length === 3 ? 'xl:grid-cols-3' : ''}`}>
                            {stepRoutes.map((route) => (
                              <li key={route.key}>
                                <HelpRouteCard route={route} />
                              </li>
                            ))}
                          </ul>
                        </Part>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {onAsk && <AskAiCard onClick={onAsk} />}
    </>
  );
};

// 앱(C안) 상황 안내: '해결 단계' 카드 한 장에 단계 줄(번호 + 제목 + 한 줄 설명)만 접어 두고, 누르면 그 자리에서 펼친다.
// 처음부터 다 펼치면 화면 10장 분량이라 읽히지 않아서 기본은 모두 접는다(웹 TopicGuide도 접어 둔다).
// 펼친 단계 안은 쓰는 것(확인할 것 · 내 경우 · 준비 자료 · 사례 · 판례 · 서식 · 기관)마다 구역 — 위 선 + 소제목 15/700 + 줄.
const StepSection = ({ title, children }) => (
  <section aria-label={title} className="border-t border-line pt-3">
    <h3 className="pb-1 text-card-sm font-bold text-ink">{title}</h3>
    {children}
  </section>
);

export const TopicGuideApp = ({ guide, helpRoutes, cases, precedents, basisRefs, onOpenReference, isCasesLoading = false, isPrecedentsLoading = false }) => {
  const steps = [FIRST_STEP, ...guide.procedure];
  // 펼친 단계는 기록 칸마다 기억한다 — 사례·판례를 보고 [뒤로] 돌아오면 펼친 그대로(새로 들어오면 모두 접힘).
  const [openList, setOpenList] = useRememberedState('steps', []);
  const openSteps = new Set(openList);
  const isAllOpen = openSteps.size === steps.length;
  const toggleStep = (index) =>
    setOpenList((current) => (current.includes(index) ? current.filter((item) => item !== index) : [...current, index]));
  const toggleAll = () => setOpenList(isAllOpen ? [] : steps.map((_, i) => i));
  // 펼친 단계 맨 아래 [접기]: 긴 내용을 다 읽은 자리에서 바로 접고, 접힌 단계 줄이 화면 위로 오게 올린다(안 올리면 다음 단계 한참 아래에 남는다).
  const stepRefs = useRef([]);
  const collapseStep = (index) => {
    toggleStep(index);
    stepRefs.current[index]?.scrollIntoView?.({ block: 'start' });
  };
  const similarCaseOf = (item) =>
    (item.refs ?? []).map((key) => basisRefs.get(key)).find((reference) => reference?.type === 'CASE');
  // 1단계는 설명 대신 무엇이 들어 있는지(확인할 것 · 경우 수)를 보조 줄로.
  const stepSub = (step, index) => (index === 0 ? `확인할 것 ${guide.checks.length} · 내 경우 ${guide.cases.length}` : step.detail);

  const renderPart = (part) => {
    switch (part) {
      case 'checks':
        return (
          <StepSection key={part} title="먼저 확인하세요">
            <ul>
              {guide.checks.map((check) => (
                <li key={check.label} className="flex items-start gap-3 py-1.5">
                  <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-accent" />
                  <div className="min-w-0 flex-1">
                    <p className="text-card-sm font-medium text-ink">{check.label}</p>
                    <p className="break-keep text-m-label text-ink-3">{check.detail}</p>
                    <BasisToggle item={check} basisRefs={basisRefs} onOpenReference={onOpenReference} />
                  </div>
                </li>
              ))}
            </ul>
          </StepSection>
        );
      case 'cases':
        return (
          <StepSection key={part} title="내 경우에는">
            <ul>
              {guide.cases.map((item) => (
                <li key={item.key} className="py-1.5">
                  <p className="text-card-sm font-medium text-ink">{item.title}</p>
                  <p className="break-keep text-m-label text-ink-3">{item.action}</p>
                  <div className="flex flex-wrap items-center gap-x-4">
                    <BasisToggle item={item} basisRefs={basisRefs} onOpenReference={onOpenReference} />
                    {similarCaseOf(item) && (
                      <button
                        type="button"
                        onClick={() => onOpenReference(similarCaseOf(item).id)}
                        className="mt-2 flex min-h-9 items-center gap-0.5 text-sub font-semibold text-accent hover:text-accent-strong"
                      >
                        비슷한 사례 보기
                        <ChevronRight size={14} />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </StepSection>
        );
      case 'documents':
        return (
          <StepSection key={part} title="준비할 자료">
            <ul className="flex flex-col gap-1.5 py-1">
              {guide.documents.map((document) => (
                <li key={document} className="flex items-center gap-2 text-card-sm text-ink">
                  <FileCheck2 size={16} className="shrink-0 text-accent" />
                  {document}
                </li>
              ))}
            </ul>
            <p className="mt-2 break-keep text-m-label text-ink-3">{DOCUMENT_GUIDE.text}</p>
            <ul>
              {DOCUMENT_GUIDE.links.map((link) => (
                <li key={link.href}>
                  <AppRow href={link.href} title={link.label} sub={link.note} />
                </li>
              ))}
            </ul>
          </StepSection>
        );
      case 'caseRefs':
        if (isCasesLoading) {
          return (
            <StepSection key={part} title="비슷한 조정 사례">
              <AppRowsSkeleton rows={3} label="조정 사례를 불러오는 중…" />
            </StepSection>
          );
        }
        return cases.length > 0 ? (
          <StepSection key={part} title="비슷한 조정 사례">
            <ul>
              {cases.map((reference) => (
                <li key={reference.id}>
                  <AppRow
                    wrap
                    title={reference.title}
                    sub={[TYPE_LABELS[reference.type], CATEGORY_LABELS[reference.category]].filter(Boolean).join(' · ')}
                    onClick={() => onOpenReference(reference.id)}
                  />
                </li>
              ))}
            </ul>
          </StepSection>
        ) : null;
      case 'precedents':
        if (isPrecedentsLoading) {
          return (
            <StepSection key={part} title="관련 판례">
              <AppRowsSkeleton rows={2} label="관련 판례를 불러오는 중…" />
            </StepSection>
          );
        }
        return precedents.length > 0 ? (
          <StepSection key={part} title="관련 판례">
            <ul>
              {precedents.map(({ reference, question }) => (
                <li key={reference.id}>
                  <AppRow wrap title={reference.title} sub={`이런 질문의 근거예요 · ${question}`} onClick={() => onOpenReference(reference.id)} />
                </li>
              ))}
            </ul>
          </StepSection>
        ) : null;
      default:
        return null;
    }
  };

  return (
    <AppCard
      title="해결 단계"
      aside={
        <button type="button" onClick={toggleAll} className="flex min-h-11 shrink-0 items-center text-body text-ink-3">
          {isAllOpen ? '모두 접기' : '모두 펼치기'}
        </button>
      }
    >
      <ol>
        {steps.map((step, index) => {
          const isOpen = openSteps.has(index);
          const stepTools = guide.tools.filter((tool) => step.tools?.includes(tool.key));
          const stepRoutes = helpRoutes.filter((route) => step.help?.includes(route.key));
          const panelId = `guide-step-${index + 1}`;
          return (
            <li key={step.title} ref={(element) => {
                stepRefs.current[index] = element;
              }} className="scroll-mt-16">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleStep(index)}
                className="flex min-h-11 w-full items-center gap-3 py-1.5 text-left"
              >
                <StepNumber number={index + 1} />
                <span className="min-w-0 flex-1">
                  <span className="block text-card-sm font-semibold text-ink">{step.title}</span>
                  <span className="block break-keep text-m-label text-ink-3">{stepSub(step, index)}</span>
                </span>
                <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" className={`shrink-0 text-slot transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <div id={panelId} className="flex flex-col gap-3 pb-3 pt-2">
                  {step.parts?.map(renderPart)}
                  {stepTools.length > 0 && (
                    <StepSection title="서식·도구">
                      <SelfCheckTools tools={stepTools} bare />
                    </StepSection>
                  )}
                  {stepRoutes.length > 0 && (
                    <StepSection title="도움받을 곳">
                      <ul className="divide-y divide-line">
                        {stepRoutes.map((route) => (
                          <li key={route.key} className="py-3 first:pt-1 last:pb-0">
                            <HelpRouteRow route={route} detailed />
                          </li>
                        ))}
                      </ul>
                    </StepSection>
                  )}
                  <button
                    type="button"
                    onClick={() => collapseStep(index)}
                    className="flex min-h-11 items-center justify-center gap-0.5 rounded-btn bg-surface-2 text-body text-ink-2"
                  >
                    {step.title} 접기
                    <ChevronUp size={16} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </AppCard>
  );
};
