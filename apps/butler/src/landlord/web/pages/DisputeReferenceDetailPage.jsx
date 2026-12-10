import { useEffect } from 'react';
import { useOutletContext, useParams } from 'react-router-dom';
import { Bot, ChevronRight, ExternalLink } from 'lucide-react';
import { Badge, Button, Card, PageSkeleton, Skeleton, SkeletonLines, SkeletonStatus } from '@butler/ui';
import { AppCard, AppRow, AppRowsSkeleton } from '../components/DisputeReference/AppCard';
import { AskAiCard } from '../components/DisputeReference/AskAiCard';
import { LegalNotice } from '../components/DisputeReference/LegalNotice';
import { DisputeHeader } from '../components/DisputeReference/DisputeHeader';
import { useDisputeScroll } from '../components/DisputeReference/useDisputeScroll';
import { useGetDisputeReference } from '../hooks/useGetDisputeReference';
import { useGetDisputeRelatedReferences } from '../hooks/useGetDisputeRelatedReferences';
import {
  CATEGORY_LABELS,
  OUTCOME_TITLE,
  breakNumberedItems,
  splitSections,
  toApplyQuestion,
  TYPE_LABELS,
} from '../utils/disputeReference';
import { isUnauthorizedError, toApiError } from '../../../shared/apiError';

// 앱: 본문(상황 · 주장 · 쟁점 · 검토 · 결과)은 한 사례를 이어 읽는 글이라 카드 한 장에 얇은 선 + 소제목 15/700으로 나눈다
// (구역마다 카드를 따로 두면 화면이 잘게 끊겨 보인다). 구역이 하나뿐이면(가이드라인 등) 그 이름을 카드 제목으로 쓴다.
const ContentCard = ({ reference }) => {
  const sections = splitSections(reference.content, reference.type, { hasOutcome: Boolean(reference.outcome) });
  if (reference.outcome) sections.push({ title: OUTCOME_TITLE[reference.type] ?? '결과', body: reference.outcome });
  const single = sections.length === 1;
  return (
    <AppCard title={single ? sections[0].title : reference.type === 'CASE' ? '사례 내용' : '내용'}>
      <div className="pb-1">
        {sections.map(({ title, body }, i) => (
          <section key={`${title}-${i}`} aria-label={title} className={i > 0 ? 'mt-3 border-t border-line pt-3' : ''}>
            {!single && <h3 className="pb-1 text-card-sm font-bold text-ink">{title}</h3>}
            <div className="whitespace-pre-wrap text-body text-ink">{body}</div>
          </section>
        ))}
      </div>
    </AppCard>
  );
};

// 관련 자료 자리 잡기 행 수. 서버가 보통 3건을 준다(API RELATED_LIMIT).
const RELATED_PLACEHOLDER_ROWS = 3;

// 웹: 카드 없이 섹션 제목(18/700) + 본문, 구간 사이는 위쪽 1px line(design.md §6-2 W-상세)
const WebSection = ({ title, children }) => (
  <section className="border-t border-line pt-5">
    <h2 className="text-section font-bold text-ink">{title}</h2>
    <div className="mt-2 whitespace-pre-wrap text-body text-ink">{children}</div>
  </section>
);

// 출처 표(사건번호·관련 법령·자료·원문). 앱은 AppCard 안, 웹은 오른쪽 회색 카드 안.
const SourceFacts = ({ reference, className = '' }) => (
  <dl className={`space-y-1.5 text-body ${className}`}>
    {reference.caseNumber && (
      <div className="flex gap-3">
        <dt className="w-16 shrink-0 text-ink-3">사건번호</dt>
        <dd className="font-num tabular-nums text-ink">{reference.caseNumber}</dd>
      </div>
    )}
    {reference.relatedLaws.length > 0 && (
      <div className="flex gap-3">
        <dt className="w-16 shrink-0 text-ink-3">관련 법령</dt>
        <dd className="text-ink">{reference.relatedLaws.join(', ')}</dd>
      </div>
    )}
    <div className="flex gap-3">
      <dt className="w-16 shrink-0 text-ink-3">자료</dt>
      <dd className="text-ink">
        {reference.sourceTitle}
        {reference.sourcePage && <span className="font-num tabular-nums"> p.{reference.sourcePage}</span>}
      </dd>
    </div>
    {reference.sourceUrl && (
      <div className="flex gap-3">
        <dt className="w-16 shrink-0 text-ink-3">원문</dt>
        <dd>
          <a
            href={reference.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-accent underline hover:text-accent-strong"
          >
            원문 보기
            <ExternalLink size={14} aria-hidden="true" />
            <span className="sr-only">(새 탭)</span>
          </a>
        </dd>
      </div>
    )}
  </dl>
);

// 사례를 다 읽은 뒤 내 경우에 맞춰 묻는 AI 입구. 문구는 하는 일이 달라 따로 두되 피그마 문구 앞에 "AI로"를 붙여 AI에게 묻는 버튼임을 드러내고, 아이콘은 AskAiCard·챗봇과 같은 Bot
const ApplyButton = ({ onClick, size, className }) => (
  <Button size={size} onClick={onClick} className={className}>
    <span className="inline-flex items-center justify-center gap-2">
      <Bot size={18} />
      AI로 내 상황에 적용해 보기
    </span>
  </Button>
);

// 사례 상세: 본문을 구간(상황·주장·쟁점·검토)별로 나누고, 결과·출처·관련 자료를 이어 보여 준다.
// 웹은 W-상세 틀(design.md §6-2): 왼쪽은 카드 없는 본문, 오른쪽은 회색 카드(출처 + 다음 행동 'AI로 적용' · 관련 자료).
// 1280px 미만은 오른쪽 열을 본문 아래로 내린다(웹 홈과 같은 기준). 앱(C안, PR #327)은 머리·본문·출처·관련 자료를 AppCard로 쌓고 맨 아래에 AI 버튼.
export const DisputeReferenceDetailPage = () => {
  const { referenceId } = useParams();
  const { askAi, openReference, goBack, onUnauthorized, isApp } = useOutletContext();
  const detail = useGetDisputeReference(referenceId);
  const related = useGetDisputeRelatedReferences(referenceId);

  // 관련 자료를 눌러 다른 사례로 넘어가면 맨 위부터 보여 준다. 앱은 아래 useDisputeScroll이 맡는다([뒤로] 오면 본문이 그려진 뒤 보던 자리).
  useEffect(() => {
    if (!isApp) window.scrollTo?.(0, 0);
  }, [referenceId, isApp]);
  useDisputeScroll({ ready: Boolean(detail.data) });

  useEffect(() => {
    if (isUnauthorizedError(detail.error)) onUnauthorized?.();
  }, [detail.error, onUnauthorized]);

  const reference = detail.data;
  const sections = reference ? splitSections(reference.content, reference.type, { hasOutcome: Boolean(reference.outcome) }) : [];
  const relatedItems = related.data ?? [];
  const applyToMe = () => askAi(toApplyQuestion(reference));

  return (
    <div className="flex flex-col gap-4">
      <DisputeHeader title="사례 상세" onBack={goBack} />

      {/* 앱은 실제 모양(요약 카드 → 사례 내용 카드)대로 뼈대를 둔다. 공용 detail 뼈대는 테두리 카드 + 2열 칸이라 앱 C안 카드와 달라 보인다. */}
      {detail.isLoading &&
        (isApp ? (
          <SkeletonStatus label="자료를 불러오는 중…" className="flex flex-col gap-4">
            <AppCard>
              <div aria-hidden="true" className="flex flex-col gap-2 py-1">
                <Skeleton className="h-3.5 w-1/3" />
                <Skeleton className="h-5 w-4/5" />
                <Skeleton className="h-5 w-1/2" />
                <SkeletonLines lines={3} className="pt-2" />
              </div>
            </AppCard>
            <AppCard>
              <div aria-hidden="true" className="flex flex-col gap-3 py-1">
                <Skeleton className="h-5 w-1/4" />
                <SkeletonLines lines={6} />
              </div>
            </AppCard>
          </SkeletonStatus>
        ) : (
          <PageSkeleton variant="detail" label="자료를 불러오는 중…" />
        ))}

      {detail.error && !isUnauthorizedError(detail.error) && (
        <p role="alert" className="rounded-card border border-crit bg-crit-soft px-4 py-3 text-body text-crit-ink">
          {toApiError(detail.error).message}
        </p>
      )}

      {reference && isApp && (
        <>
          {/* 앱: 머리도 카드 한 장(유형 · 분류 → 제목 18/700 → 요약). 다른 분쟁 앱 화면과 같은 틀. */}
          <AppCard
            ariaLabel="자료 요약"
            title={
              <span className="flex flex-col">
                <span className="text-m-label font-normal text-ink-3">
                  {TYPE_LABELS[reference.type] ?? '참고자료'} · {CATEGORY_LABELS[reference.category]}
                </span>
                <span className="mt-0.5 break-keep">{reference.title}</span>
              </span>
            }
          >
            {/* 법령 조문은 요약과 본문이 같은 경우가 있어서, 같으면 본문 카드만 보여 준다. */}
            {reference.summary.trim() !== reference.content.trim() && (
              <p className="whitespace-pre-line pb-1 text-body text-ink-2">{breakNumberedItems(reference.summary)}</p>
            )}
          </AppCard>

          <ContentCard reference={reference} />

          <AppCard title="출처">
            <SourceFacts reference={reference} className="pb-1" />
          </AppCard>

          {related.isLoading && (
            <AppCard title="관련 자료">
              <AppRowsSkeleton rows={RELATED_PLACEHOLDER_ROWS} label="관련 자료를 불러오는 중…" />
            </AppCard>
          )}

          {relatedItems.length > 0 && (
            <AppCard
              title={
                <>
                  관련 자료 <span className="font-num tabular-nums">{relatedItems.length}</span>
                </>
              }
            >
              <ul>
                {relatedItems.map((item) => (
                  <li key={item.id}>
                    <AppRow
                      wrap
                      title={item.title}
                      sub={`${TYPE_LABELS[item.type]} · ${CATEGORY_LABELS[item.category]}`}
                      onClick={() => openReference(item.id)}
                    />
                  </li>
                ))}
              </ul>
            </AppCard>
          )}

          <LegalNotice />

          {/* 화면을 따라다니지 않게 맨 아래에 둔다. 버튼 모양은 다른 AI 입구(AskAiCard)와 같다. */}
          <div className="pt-2">
            <AskAiCard label="AI로 내 상황에 적용해 보기" onClick={applyToMe} />
          </div>
        </>
      )}

      {reference && !isApp && (
        <>
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-home xl:gap-x-7">
            <article className="flex min-w-0 flex-col gap-5">
              <header className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-1.5">
                  <Badge>{TYPE_LABELS[reference.type] ?? '참고자료'}</Badge>
                  <Badge>{CATEGORY_LABELS[reference.category]}</Badge>
                </div>
                <h2 className="break-keep text-h1 font-bold text-ink">{reference.title}</h2>
                {/* 법령 조문은 요약과 본문이 같은 경우가 있어서, 같으면 본문만 보여 준다. */}
                {reference.summary.trim() !== reference.content.trim() && (
                  <p className="whitespace-pre-line text-body text-ink-2">{breakNumberedItems(reference.summary)}</p>
                )}
              </header>

              {sections.map(({ title, body }, i) => (
                <WebSection key={`${title}-${i}`} title={title}>
                  {body}
                </WebSection>
              ))}

              {reference.outcome && <WebSection title={OUTCOME_TITLE[reference.type] ?? '결과'}>{reference.outcome}</WebSection>}
            </article>

            <aside className="flex flex-col gap-4">
              <Card tone="panel">
                <h2 className="text-section font-bold text-ink">출처</h2>
                <SourceFacts reference={reference} className="mt-3" />
                <ApplyButton onClick={applyToMe} className="mt-5 min-h-11 w-full" />
              </Card>

              {/* 관련 자료는 본문보다 늦게 온다(배포 약 1초). 기다리는 동안 같은 카드 · 제목 · 행 높이로 자리를 잡아 두어,
                  도착할 때 카드가 갑자기 붙지 않고 회색 줄이 글로 바뀌기만 하게 한다. */}
              {related.isLoading && (
                <Card tone="panel">
                  <h2 className="text-section font-bold text-ink">관련 자료</h2>
                  <SkeletonStatus label="관련 자료를 불러오는 중…" className="mt-2">
                    <ul aria-hidden="true">
                      {Array.from({ length: RELATED_PLACEHOLDER_ROWS }, (_, i) => (
                        // 오른쪽 열이 좁아 관련 자료 제목은 대개 두 줄로 넘어간다(배포 4건 중 3건). 그래서 제목 두 줄 행
                        // (제목 14/1.5 두 줄 42 + 0.5 + 분류 13/1.4 = 약 62px, 위아래 py-3)에 높이를 맞춘다: 16+6+16 + 12 + 12.
                        <li key={i} className="flex min-h-11 flex-col justify-center gap-3 border-t border-dash py-3 first:border-t-0">
                          <div className="flex flex-col gap-1.5">
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-3/5" />
                          </div>
                          <Skeleton className="h-3 w-2/5" />
                        </li>
                      ))}
                    </ul>
                  </SkeletonStatus>
                </Card>
              )}

              {relatedItems.length > 0 && (
                <Card tone="panel">
                  <h2 className="flex items-baseline gap-2 text-section font-bold text-ink">
                    관련 자료 <span className="font-num text-body font-normal tabular-nums text-ink-3">{relatedItems.length}</span>
                  </h2>
                  <ul className="mt-2">
                    {relatedItems.map((item) => (
                      <li key={item.id} className="border-t border-dash first:border-t-0">
                        <button
                          type="button"
                          onClick={() => openReference(item.id)}
                          className="group flex min-h-11 w-full items-center gap-3 py-3 text-left"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block break-keep text-body font-semibold text-ink transition-colors group-hover:text-accent">{item.title}</span>
                            <span className="mt-0.5 block text-label text-ink-3">
                              {TYPE_LABELS[item.type]} · {CATEGORY_LABELS[item.category]}
                            </span>
                          </span>
                          <ChevronRight size={16} strokeWidth={1.8} className="shrink-0 text-slot transition-colors group-hover:text-accent" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </aside>
          </div>

          <LegalNotice />
        </>
      )}
    </div>
  );
};
