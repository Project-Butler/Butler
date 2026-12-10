import { useEffect, useRef, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { Button, Pagination, SegmentedControl, Skeleton, SkeletonStatus } from '@butler/ui';
import { AppCard, AppRow, AppRowsSkeleton, CardAside } from '../components/DisputeReference/AppCard';
import { AskAiCard } from '../components/DisputeReference/AskAiCard';
import { FaqList } from '../components/DisputeReference/FaqList';
import { LegalNotice } from '../components/DisputeReference/LegalNotice';
import { DisputeHeader } from '../components/DisputeReference/DisputeHeader';
import { useDisputeScroll } from '../components/DisputeReference/useDisputeScroll';
import { CardChipLine, ChipLine, DisputeChip, ResultTypeTabs } from '../components/DisputeReference/DisputeChips';
import { REFERENCE_LIST_CLASS, ReferenceCard } from '../components/DisputeReference/ReferenceCard';
import { SearchBox } from '../components/DisputeReference/SearchBox';
import { SourceFooter } from '../components/DisputeReference/SourceFooter';
import { useGetDisputeFaqList } from '../hooks/useGetDisputeFaqList';
import { useGetDisputeReferenceList } from '../hooks/useGetDisputeReferenceList';
import { CATEGORY_LABELS, DISPUTE_TOPICS, findTopic, REFERENCE_TYPES, TYPE_LABELS } from '../utils/disputeReference';
import { isUnauthorizedError, toApiError } from '../../../shared/apiError';

const PAGE_SIZE = 5;
// 전체 탭에서 자료 위에 먼저 보여 줄 질문 수. 나머지는 질문 탭에서 본다.
const FAQ_PREVIEW_COUNT = 3;
// 글자를 칠 때마다 요청하지 않도록 입력이 멈추고 이만큼 지나면 검색한다.
const SEARCH_DELAY_MS = 300;

const ALL_TAB = 'ALL';
const FAQ_TAB = 'FAQ';

// 제안한 검색어 뒤의 목적격 조사: 끝 글자에 받침이 있으면 "을", 없으면 "를"("보증금을", "전세 사기를").
// 끝이 한글이 아니면(숫자·영문) 읽는 법을 몰라 "을(를)".
const objectParticle = (text) => {
  const code = text.trim().codePointAt(text.trim().length - 1);
  if (code === undefined || code < 0xac00 || code > 0xd7a3) return '을(를)';
  return (code - 0xac00) % 28 === 0 ? '를' : '을';
};

// 제안 문구에 보일 말. 고친 검색어가 길면(긴 문장 질문) 문장 전체 대신 고친 말(조사를 뗀 word)만 보여 휴대폰에서도 한 줄에 들어가게 한다
// (360px 폭에서 "혹시 ○○을 찾으셨나요?"가 한 줄에 들어가는 길이가 열두 자 남짓). 누르면 고친 검색어 전체로 찾는다.
const SUGGESTION_MAX_LENGTH = 12;
const toSuggestionLabel = ({ query, corrections = [] }) =>
  query.length > SUGGESTION_MAX_LENGTH && corrections.length > 0
    ? corrections.map(({ word, to }) => word ?? to).join(', ')
    : query;
const REFERENCE_TYPE_VALUES =REFERENCE_TYPES.map(({ value }) => value);
// 결과 없음 상자. 웹은 흰 바탕 위 테두리 없는 회색 면(design.md §6-2), 앱은 C안 흰 카드(테두리 없음, 모서리 20).
// (일부 단어만 맞음 안내는 웹만 회색 면 상자, 앱은 카드 안 한 줄)
const EMPTY_BOX_CLASS = { app: 'rounded-panel bg-surface', web: 'rounded-card bg-surface-2' };

const sum = (values) => values.reduce((total, value) => total + value, 0);

// 웹: 다른 화면에서 검색어를 들고 들어오면 질문(약 0.3초)과 자료 목록(배포 1~3초)이 따로 온다. 기다리는 동안 각자 올 자리에
// 같은 모양의 뼈대를 두어, 도착할 때 묶음이 통째로 붙거나 아래 내용이 밀리지 않고 회색 줄이 글로 바뀌기만 하게 한다.
// 첫 질문은 펼쳐져 오므로(FaqList) 뼈대도 첫 줄은 답 · 근거 자료 두 칸 · 출처 한 줄까지 둔다(배포 첫 질문 약 230px).
// 앱도 질문 카드·사례·판례 카드 자리에 각각 둔다(한 덩어리 뼈대로 두면 질문이 뼈대 아래 붙었다가 목록이 올 때 위로 올라간다).
// 앱은 폭이 좁아 첫 질문이 두 줄, 답이 대개 예닐곱 줄로 넘어간다(배포 첫 질문 약 330px).
const FAQ_PLACEHOLDER_ROWS = 3;
const FAQ_ANSWER_LINES = 2;
const APP_FAQ_ANSWER_LINES = 6;
const APP_LINE_WIDTHS = ['w-full', 'w-11/12', 'w-full', 'w-4/5', 'w-11/12', 'w-3/5'];
const range = (length) => Array.from({ length }, (_, index) => index);

// 앱 질문 카드 뼈대: 카드 머리 '자주 묻는 질문' + 첫 질문은 펼친 모양(질문 두 줄 · 답 · 근거 자료 두 칸 · 출처).
const AppFaqPlaceholder = () => (
  <AppCard ariaLabel="자주 묻는 질문" title="자주 묻는 질문">
    <SkeletonStatus label="질문을 찾는 중…">
      <ul aria-hidden="true">
        {range(FAQ_PLACEHOLDER_ROWS).map((index) => (
          <li key={index}>
            <div className="flex min-h-11 flex-col justify-center gap-1.5 py-2">
              <Skeleton className={`h-5 ${index === 0 ? 'w-3/4' : 'w-2/3'}`} />
              {index === 0 && <Skeleton className="h-5 w-1/3" />}
            </div>
            {index === 0 && (
              <div className="pb-3 pl-7">
                <div className="flex flex-col gap-1.5">
                  {range(APP_FAQ_ANSWER_LINES).map((line) => (
                    <Skeleton key={line} className={`h-4 ${APP_LINE_WIDTHS[line]}`} />
                  ))}
                </div>
                <div className="mt-3 flex flex-col gap-1.5">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </div>
                <Skeleton className="mt-2 h-4 w-2/5" />
              </div>
            )}
          </li>
        ))}
      </ul>
    </SkeletonStatus>
  </AppCard>
);

// 앱 사례·판례 카드 뼈대: 카드 머리 + 한 쪽(PAGE_SIZE)만큼 줄(AppRow 높이에 맞춘 AppRowsSkeleton).
const AppReferencePlaceholder = () => (
  <AppCard ariaLabel="사례·판례·가이드라인" title="사례·판례">
    <AppRowsSkeleton rows={PAGE_SIZE} label="사례·판례를 찾는 중…" />
  </AppCard>
);

const FaqPlaceholder = ({ showTitle }) => (
  <section className="flex flex-col gap-2">
    {showTitle && (
      <div className="flex min-h-11 items-center">
        <h3 className="text-section font-bold text-ink">자주 묻는 질문</h3>
      </div>
    )}
    <SkeletonStatus label="질문을 찾는 중…">
      <ul aria-hidden="true" className="divide-y divide-line border-y border-line">
        {range(FAQ_PLACEHOLDER_ROWS).map((index) => (
          <li key={index}>
            <div className="flex min-h-11 items-center px-2 py-4">
              <Skeleton className={`h-5 ${index === 0 ? 'w-3/4' : 'w-2/3'}`} />
            </div>
            {index === 0 && (
              <div className="pb-5 pl-9 pr-2">
                <div className="flex flex-col gap-1.5">
                  {range(FAQ_ANSWER_LINES).map((line) => (
                    <Skeleton key={line} className={`h-4 ${line === FAQ_ANSWER_LINES - 1 ? 'w-3/5' : 'w-full'}`} />
                  ))}
                </div>
                <div className="mt-3 flex flex-col gap-1.5">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </div>
                <Skeleton className="mt-2 h-4 w-2/5" />
              </div>
            )}
          </li>
        ))}
      </ul>
    </SkeletonStatus>
  </section>
);

// 웹 자료 목록 뼈대. 한 쪽(PAGE_SIZE)만큼 줄을 둔다. 줄(ReferenceCard)은 유형·분류(오른쪽 끝 원문 보기) / 제목 / 요약에 맞춘다.
const ReferencePlaceholder = ({ showTitle }) => (
  <section className="flex flex-col gap-2">
    {showTitle && <h3 className="pt-4 text-section font-bold text-ink">사례·판례·가이드라인</h3>}
    <SkeletonStatus label="사례·판례를 찾는 중…">
      <ul aria-hidden="true" className={REFERENCE_LIST_CLASS}>
        {range(PAGE_SIZE).map((index) => (
          <li key={index} className="border-t border-line px-2 py-4">
            <Skeleton className="h-6 w-28" />
            <Skeleton className={`mt-2 h-5 ${index % 2 === 0 ? 'w-1/2' : 'w-2/5'}`} />
            <Skeleton className="mt-2 h-3.5 w-3/4" />
          </li>
        ))}
      </ul>
    </SkeletonStatus>
  </section>
);

// 자료 찾기: 검색창 하나와 상황 칩으로 자주 묻는 질문과 사례·판례·가이드라인을 함께 찾는다.
// 조건이 없으면 전체 자료를 보여 준다(상황 고르기는 첫 화면 몫이라 여기에는 타일을 두지 않는다).
// 조건(topic·q·tab)은 주소에 둬서 사례 상세에서 돌아와도 그대로 남는다.
export const DisputeSearchPage = () => {
  const { askAi, openReference, goBack, onUnauthorized, isApp } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const topic = findTopic(searchParams.get('topic'));
  const q = searchParams.get('q') ?? '';
  const tab = searchParams.get('tab') ?? ALL_TAB;
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [keyword, setKeyword] = useState(q);
  const resultsRef = useRef(null);

  // 칩·탭·검색어·쪽은 같은 화면 안의 필터라 기록을 쌓지 않고 주소만 바꾼다(replace).
  // 그래서 [뒤로]는 칩을 몇 번 눌렀든 이 화면에 오기 전으로 가고, 사례 상세에서 돌아오면 마지막 조건이 그대로 남는다.
  // 쪽(page)을 직접 바꾸지 않는 변경은 조건이 바뀐 것이라 1쪽으로 돌아간다.
  const updateParams = (changes) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (!('page' in changes)) next.delete('page');
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );

  // 새로 검색하면 고른 상황을 풀고 전체에서 찾는다(다른 내용을 찾으려고 칩을 직접 끌 필요가 없게).
  // 검색 뒤에 칩을 누르면 그 결과를 상황으로 좁힌다. 검색어를 지우기만 할 때는 상황을 그대로 둔다.
  const search = (trimmed) => updateParams(trimmed ? { q: trimmed, topic: null } : { q: null });

  // 입력이 바뀔 때만 타이머를 다시 건다. 주소(q)와 search는 렌더마다 바뀌어서 최신 값을 ref로 읽는다.
  const latestRef = useRef({ q, search });
  latestRef.current = { q, search };

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = keyword.trim();
      if (trimmed !== latestRef.current.q) latestRef.current.search(trimmed);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [keyword]);

  // 뒤로 가기 등으로 주소의 검색어가 바뀌면 입력창도 맞춘다.
  useEffect(() => {
    setKeyword((current) => (current.trim() === q ? current : q));
  }, [q]);

  const category = topic ? topic.categories.join(',') : undefined;
  const faqs = useGetDisputeFaqList({ category, q: q || undefined });
  const list = useGetDisputeReferenceList({
    type: REFERENCE_TYPE_VALUES.includes(tab) ? tab : undefined,
    category,
    q: q || undefined,
    page,
    size: PAGE_SIZE,
  });

  useEffect(() => {
    if (isUnauthorizedError(list.error) || isUnauthorizedError(faqs.error)) onUnauthorized?.();
  }, [list.error, faqs.error, onUnauthorized]);

  const faqItems = faqs.data ?? [];
  const references = list.data?.data ?? [];
  const meta = list.data?.meta;
  const countsByType = meta?.countsByType;
  const referenceTotal = countsByType ? sum(Object.values(countsByType)) : undefined;
  const isCounting = countsByType === undefined || faqs.data === undefined;
  // 들어올 때 맨 위, 사례 상세에서 [뒤로] 돌아오면 결과가 그려진 뒤 보던 자리(조건은 주소에 남아 있음).
  // 쪽을 넘길 때는 아래 changePage가 결과 머리로 올린다.
  const scrollAnchor = useDisputeScroll({ ready: !isCounting });
  // 검색어·칩을 바꾸면 새 결과가 올 때까지 이전 결과를 그대로 두는데(keepPreviousData), 질문과 자료는 따로 와서
  // 잠깐 한쪽만 새 숫자가 된다("질문 4"인데 탭은 이전 "전체 7,945"). 둘 다 올 때까지 탭·결과를 흐리게 해서 바뀌는 중임을 보인다.
  const isRefreshing = list.isPlaceholderData || faqs.isPlaceholderData;
  const refreshingClass = `transition-opacity ${isRefreshing ? 'opacity-50' : ''}`;

  const tabs = [
    { value: ALL_TAB, label: '전체', count: isCounting ? undefined : faqItems.length + referenceTotal },
    { value: FAQ_TAB, label: '질문', count: faqs.data?.length },
    ...REFERENCE_TYPES.map(({ value, label }) => ({ value, label, count: countsByType?.[value] })),
  ];

  // 질문은 전체 탭 1쪽에서만 몇 개 미리 보여 주고, 질문 탭에서 전부 보여 준다.
  const shownFaqs = tab === FAQ_TAB ? faqItems : tab === ALL_TAB && page === 1 ? faqItems.slice(0, FAQ_PREVIEW_COUNT) : [];
  const showReferences = tab !== FAQ_TAB;
  // 처음 받는 중일 때만 뼈대를 둔다. 같은 화면에서 조건을 바꿀 때는 이전 결과를 흐리게 둔다(isRefreshing).
  const isFaqLoading = faqs.isLoading && !faqs.error && (tab === FAQ_TAB || (tab === ALL_TAB && page === 1));
  const isListLoading = list.isLoading && !list.error && showReferences;
  const totalPages = meta ? Math.ceil(meta.total / PAGE_SIZE) : 0;
  const hasNoResult = !isCounting && faqItems.length + referenceTotal === 0;
  // 띄어 쓴 단어가 모두 들어간 자료가 없으면 서버가 일부 단어만 든 자료를 단어 많은 순으로 보내고 partialMatch로 알린다.
  const partialMatch = meta?.partialMatch;
  // 질문도 같은 규칙으로 완화한다(질문 목록은 배열이라 질문마다 같은 partialMatch가 붙어 온다).
  const faqPartialMatch = faqItems[0]?.partialMatch;
  // 오타로 보이는 단어가 있으면 서버가 고친 검색어를 제안한다(결과는 입력한 검색어 그대로). 누르면 그 말로 다시 찾는다.
  const suggestion = meta?.suggestion;
  const searchSuggestion = () => {
    setKeyword(suggestion.query);
    search(suggestion.query);
  };

  // 고른 칩을 다시 누르면 상황을 풀고 전체에서 본다.
  const selectTopic = (key) => updateParams({ topic: topic?.key === key ? null : key, tab: null });
  const changePage = (nextPage) => {
    updateParams({ page: nextPage > 1 ? String(nextPage) : null });
    resultsRef.current?.scrollIntoView?.({ block: 'start' });
  };


  const selectTab = (value) => updateParams({ tab: value === ALL_TAB ? null : value });
  const submitSearch = (trimmed) => trimmed !== q && search(trimmed);
  const clearSearch = () => {
    setKeyword('');
    updateParams({ q: null });
  };

  return (
    <div ref={scrollAnchor} className={`flex flex-col ${isApp ? 'gap-3' : 'gap-4'}`}>
      {/* 다른 메뉴 화면과 같은 제목 줄(웹 PageHeader · 앱 상단 바). [뒤로]는 앱 안에서 왔으면 이전 화면, 주소로 바로 들어왔으면 임대차 분쟁 센터로 간다. */}
      <DisputeHeader title="자료 찾기" onBack={goBack} />

      {isApp ? (
        // 앱: 검색과 상황 칩을 흰 카드 한 장에(첫 화면 요약 카드와 같은 틀).
        <AppCard ariaLabel="검색" className="flex flex-col gap-2">
          <SearchBox value={keyword} onChange={setKeyword} onSubmit={submitSearch} onClear={clearSearch} placeholder="상황이나 궁금한 점을 입력하세요" />
          <CardChipLine ariaLabel="상황">
            {DISPUTE_TOPICS.map((item) => (
              <li key={item.key}>
                <DisputeChip inset selected={topic?.key === item.key} onClick={() => selectTopic(item.key)}>
                  {item.label}
                </DisputeChip>
              </li>
            ))}
          </CardChipLine>
        </AppCard>
      ) : (
        <>
          <SearchBox value={keyword} onChange={setKeyword} onSubmit={submitSearch} onClear={clearSearch} />
          <ChipLine ariaLabel="상황">
            {DISPUTE_TOPICS.map((item) => (
              <DisputeChip key={item.key} selected={topic?.key === item.key} onClick={() => selectTopic(item.key)}>
                {item.label}
              </DisputeChip>
            ))}
          </ChipLine>
        </>
      )}

      {/* 쪽을 넘기면 이 탭 줄로 올라온다. 빈 칸을 따로 두면 flex 간격이 한 번 더 붙어서 탭에 직접 단다.
          앱은 위에 고정된 상단 바(h-14)가 있어 그만큼 더 띄운다(scroll-mt-16, AI 상담과 같음).
          결과 종류는 웹은 공용 SegmentedControl, 앱은 앱 밑줄 탭 모양(ResultTypeTabs). 바로 위 상황 칩(캡슐)과 같은 모양이면 둘이 헷갈려서 칩 줄을 쓰지 않는다. */}
      <div ref={resultsRef} aria-busy={isRefreshing} className={`${isApp ? 'scroll-mt-16' : 'scroll-mt-4'} ${refreshingClass}`}>
        {isApp ? (
          <ResultTypeTabs ariaLabel="결과 종류" value={tab} onChange={selectTab} options={tabs} />
        ) : (
          <SegmentedControl ariaLabel="결과 종류" value={tab} onChange={selectTab} options={tabs} />
        )}
      </div>

      {(list.error || faqs.error) && !isUnauthorizedError(list.error) && !isUnauthorizedError(faqs.error) && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-card border border-crit bg-crit-soft px-4 py-3">
          <p className="text-body text-crit-ink">{toApiError(list.error ?? faqs.error).message}</p>
          <Button
            variant="secondary"
            onClick={() => {
              list.refetch();
              faqs.refetch();
            }}
            className="min-h-11 shrink-0"
          >
            다시 시도
          </Button>
        </div>
      )}

      {suggestion && (
        <p className="text-body text-ink-2">
          혹시{' '}
          <button
            type="button"
            onClick={searchSuggestion}
            className="min-h-11 font-semibold text-accent underline hover:text-accent-strong"
          >
            {toSuggestionLabel(suggestion)}
          </button>
          {objectParticle(toSuggestionLabel(suggestion))} 찾으셨나요?
        </p>
      )}

      {/* 처음 결과가 오기 전. 질문·자료 목록이 따로 오므로 각자 올 자리에 같은 모양의 뼈대를 둔다(도착하면 줄이 글로 바뀜). */}
      {isFaqLoading && (isApp ? <AppFaqPlaceholder /> : <FaqPlaceholder showTitle={tab === ALL_TAB} />)}

      {hasNoResult && (
        <div className={`flex flex-col items-center px-5 py-8 text-center ${isApp ? EMPTY_BOX_CLASS.app : EMPTY_BOX_CLASS.web}`}>
          <p className="text-card font-semibold text-ink">맞는 질문이나 사례를 찾지 못했어요</p>
          <p className="mt-1 text-body text-ink-2">다른 단어로 찾아보거나, AI에게 상황을 물어보세요.</p>
        </div>
      )}

      {/* 앱(C안): 질문 묶음은 흰 카드 한 장(머리 '자주 묻는 질문 N' + 모두 보기) 안의 줄. */}
      {isApp && shownFaqs.length > 0 && (
        <div aria-busy={isRefreshing} className={refreshingClass}>
          <AppCard
            ariaLabel="자주 묻는 질문"
            title={
              <>
                자주 묻는 질문 <span className="font-num tabular-nums">{faqItems.length}</span>
              </>
            }
            aside={tab === ALL_TAB && faqItems.length > FAQ_PREVIEW_COUNT ? <CardAside onClick={() => updateParams({ tab: FAQ_TAB })}>모두 보기</CardAside> : null}
          >
            {faqPartialMatch && (
              <p role="status" className="pb-1 text-m-label text-ink-3">
                모든 단어가 들어간 질문이 없어서, 일부 단어만 들어간 질문을 보여 드려요.
              </p>
            )}
            <FaqList key={`${topic?.key}-${q}-${tab}`} faqs={shownFaqs} onOpenReference={openReference} bare />
          </AppCard>
        </div>
      )}

      {!isApp && shownFaqs.length > 0 && (
        <section aria-busy={isRefreshing} className={`flex flex-col gap-2 ${refreshingClass}`}>
          {tab === ALL_TAB && (
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-baseline gap-2 text-section font-bold text-ink">
                자주 묻는 질문 <span className="font-num tabular-nums text-body font-normal text-ink-3">{faqItems.length}</span>
              </h3>
              {faqItems.length > FAQ_PREVIEW_COUNT && (
                <button
                  type="button"
                  onClick={() => updateParams({ tab: FAQ_TAB })}
                  className="min-h-11 px-1 text-accent hover:text-accent-strong text-body font-bold"
                >
                  질문 모두 보기
                </button>
              )}
            </div>
          )}
          {faqPartialMatch && (
            <p role="status" className="rounded-card bg-surface-2 px-4 py-3 text-body text-ink-2">
              모든 단어가 들어간 질문이 없어서, 일부 단어만 들어간 질문을 보여 드려요. 단어가 많이 들어간 질문(
              {faqPartialMatch.termCount}개 중 최대 {faqPartialMatch.matchedTermCount}개)이 위에 있어요.
            </p>
          )}
          <FaqList key={`${topic?.key}-${q}-${tab}`} faqs={shownFaqs} onOpenReference={openReference} />
        </section>
      )}

      {tab === FAQ_TAB && !isCounting && faqItems.length === 0 && !hasNoResult && (
        <p className={`px-5 py-6 text-center text-body text-ink-2 ${isApp ? EMPTY_BOX_CLASS.app : EMPTY_BOX_CLASS.web}`}>
          맞는 질문이 없어요. 사례·판례 탭을 확인해 보세요.
        </p>
      )}

      {isListLoading && (isApp ? <AppReferencePlaceholder /> : <ReferencePlaceholder showTitle={tab === ALL_TAB} />)}

      {/* 앱(C안): 자료 묶음도 흰 카드 한 장 안의 줄(제목 / 유형 · 분류). 원문 링크는 사례 상세에 있다. */}
      {isApp && showReferences && references.length > 0 && (
        <div aria-busy={isRefreshing} className={`flex flex-col gap-2 ${refreshingClass}`}>
          <AppCard
            ariaLabel="사례·판례·가이드라인"
            title={
              <>
                사례·판례 <span className="font-num tabular-nums">{tab === ALL_TAB ? referenceTotal : meta?.total}</span>
              </>
            }
          >
            {partialMatch && (
              <p role="status" className="pb-1 text-m-label text-ink-3">
                모든 단어가 들어간 자료가 없어서, 일부 단어만 들어간 자료를 보여 드려요.
              </p>
            )}
            <ul>
              {references.map((reference) => (
                <li key={reference.id}>
                  <AppRow
                    wrap
                    title={reference.title}
                    sub={[TYPE_LABELS[reference.type] ?? '참고자료', CATEGORY_LABELS[reference.category]].filter(Boolean).join(' · ')}
                    onClick={() => openReference(reference.id)}
                  />
                </li>
              ))}
            </ul>
          </AppCard>
          {totalPages > 1 && (
            <div className="mt-1 flex flex-col items-center gap-1">
              <p className="font-num text-sub tabular-nums text-ink-3">
                총 {meta.total}건 중 {(page - 1) * PAGE_SIZE + 1}~{Math.min(page * PAGE_SIZE, meta.total)}
              </p>
              <Pagination page={page} totalPages={totalPages} onChange={changePage} ariaLabel="자료 쪽 이동" />
            </div>
          )}
        </div>
      )}

      {!isApp && showReferences && references.length > 0 && partialMatch && (
        <p role="status" className="rounded-card bg-surface-2 px-4 py-3 text-body text-ink-2">
          모든 단어가 들어간 자료가 없어서, 일부 단어만 들어간 자료를 보여 드려요. 단어가 많이 들어간 자료(
          {partialMatch.termCount}개 중 최대 {partialMatch.matchedTermCount}개)가 위에 있어요.
        </p>
      )}

      {!isApp && showReferences && references.length > 0 && (
        <section aria-busy={isRefreshing} className={`flex flex-col gap-2 ${refreshingClass}`}>
          {tab === ALL_TAB && (
            <h3 className="flex items-baseline gap-2 pt-4 text-section font-bold text-ink">
              사례·판례·가이드라인 <span className="font-num tabular-nums text-body font-normal text-ink-3">{referenceTotal}</span>
            </h3>
          )}
          <ul className={REFERENCE_LIST_CLASS}>
            {references.map((reference) => (
              <li key={reference.id}>
                <ReferenceCard reference={reference} onOpen={openReference} />
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <div className="mt-1 flex flex-col items-center gap-1">
              <p className="font-num text-sub tabular-nums text-ink-3">
                총 {meta.total}건 중 {(page - 1) * PAGE_SIZE + 1}~{Math.min(page * PAGE_SIZE, meta.total)}
              </p>
              <Pagination page={page} totalPages={totalPages} onChange={changePage} ariaLabel="자료 쪽 이동" />
            </div>
          )}
        </section>
      )}

      {isApp ? (
        // 앱: 법률 안내 → AI 입구(상황 안내·사례 상세와 같이 맨 끝). 자료 출처 목록은 첫 화면에만 둔다(답·사례마다 출처가 있다).
        <>
          <LegalNotice />
          <AskAiCard onClick={() => askAi(q)} />
        </>
      ) : (
        <>
          <AskAiCard onClick={() => askAi(q)} />

          <SourceFooter />

          <LegalNotice />
        </>
      )}
    </div>
  );
};
