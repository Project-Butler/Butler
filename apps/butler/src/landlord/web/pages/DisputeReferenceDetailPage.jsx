import { useEffect } from 'react';
import { useOutletContext, useParams } from 'react-router-dom';
import { Bot, ChevronRight, ExternalLink, FileText } from 'lucide-react';
import { Badge, Button, PageSkeleton } from '@butler/ui';
import { AppCard, AppRow } from '../components/DisputeReference/AppCard';
import { AskAiCard } from '../components/DisputeReference/AskAiCard';
import { LegalNotice } from '../components/DisputeReference/LegalNotice';
import { DisputeHeader } from '../components/DisputeReference/DisputeHeader';
import { cardClass, useIsDisputeApp } from '../components/DisputeReference/disputeSurface';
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

// 앱은 다른 분쟁 앱 화면과 같은 카드(AppCard, 머리 18/700), 웹은 회색 카드 + 작은 제목.
const Section = ({ title, children }) => {
  const isApp = useIsDisputeApp();
  const body = <div className="whitespace-pre-wrap text-body text-ink">{children}</div>;
  if (isApp) return <AppCard title={title}>{<div className="pb-1">{body}</div>}</AppCard>;
  return (
    <section className={`p-4 lg:p-5 ${cardClass(isApp)}`}>
      <h3 className="text-label font-semibold text-ink">{title}</h3>
      <div className="mt-2">{body}</div>
    </section>
  );
};

// 사례 상세: 본문을 구간(상황·주장·쟁점·검토)별 카드로 나누고, 결과·출처·관련 자료를 이어 보여 준다.
export const DisputeReferenceDetailPage = () => {
  const { referenceId } = useParams();
  const { askAi, openReference, goBack, onUnauthorized, isApp } = useOutletContext();
  const detail = useGetDisputeReference(referenceId);
  const related = useGetDisputeRelatedReferences(referenceId);

  // 관련 자료를 눌러 다른 사례로 넘어가면 맨 위부터 보여 준다.
  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [referenceId]);

  useEffect(() => {
    if (isUnauthorizedError(detail.error)) onUnauthorized?.();
  }, [detail.error, onUnauthorized]);

  const reference = detail.data;

  return (
    <div className="flex flex-col gap-4">
      <DisputeHeader title="사례 상세" onBack={goBack} />

      {detail.isLoading && <PageSkeleton variant="detail" label="자료를 불러오는 중…" />}

      {detail.error && !isUnauthorizedError(detail.error) && (
        <p role="alert" className="rounded-card border border-crit bg-crit-soft px-4 py-3 text-body text-crit-ink">
          {toApiError(detail.error).message}
        </p>
      )}

      {reference && (
        <>
          {isApp ? (
            // 앱: 머리도 카드 한 장(유형 · 분류 → 제목 18/700 → 요약). 다른 분쟁 앱 화면과 같은 틀.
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
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-1.5">
                <Badge>{TYPE_LABELS[reference.type] ?? '참고자료'}</Badge>
                <Badge>{CATEGORY_LABELS[reference.category]}</Badge>
              </div>
              <h3 className="break-keep text-section font-semibold text-ink">{reference.title}</h3>
              {/* 법령 조문은 요약과 본문이 같은 경우가 있어서, 같으면 본문 카드만 보여 준다. */}
              {reference.summary.trim() !== reference.content.trim() && (
                <p className="whitespace-pre-line text-body text-ink-2">{breakNumberedItems(reference.summary)}</p>
              )}
            </div>
          )}

          {isApp ? (
            <ContentCard reference={reference} />
          ) : (
            <>
              {splitSections(reference.content, reference.type, { hasOutcome: Boolean(reference.outcome) }).map(({ title, body }, i) => (
                <Section key={`${title}-${i}`} title={title}>
                  {body}
                </Section>
              ))}
              {reference.outcome && <Section title={OUTCOME_TITLE[reference.type] ?? '결과'}>{reference.outcome}</Section>}
            </>
          )}

          {isApp ? (
            <AppCard title="출처">
              <dl className="space-y-1.5 pb-1 text-body">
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
            </AppCard>
          ) : (
            <section className={`p-4 lg:p-5 ${cardClass(isApp)}`}>
              <h3 className="text-label font-semibold text-ink">출처</h3>
              <dl className="mt-2 space-y-1.5 text-body">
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
          </section>
          )}

          {isApp && related.data?.length > 0 && (
            <AppCard
              title={
                <>
                  관련 자료 <span className="font-num tabular-nums">{related.data.length}</span>
                </>
              }
            >
              <ul>
                {related.data.map((item) => (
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

          {!isApp && related.data?.length > 0 && (
            <section className={`p-4 lg:p-5 ${cardClass(isApp)}`}>
              <h3 className="text-label font-semibold text-ink">
                관련 자료 <span className="font-num tabular-nums">{related.data.length}</span>
              </h3>
              <ul className="mt-2 divide-y divide-line">
                {related.data.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openReference(item.id)}
                      className="flex min-h-11 w-full items-center gap-3 py-3 text-left"
                    >
                      <FileText size={18} className="shrink-0 text-ink-3" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-body font-medium text-ink">{item.title}</span>
                        <span className="mt-0.5 block text-sub text-ink-2">
                          {TYPE_LABELS[item.type]} · {CATEGORY_LABELS[item.category]}
                        </span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-ink-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <LegalNotice />

          {/* 사례를 다 읽은 뒤 내 경우에 맞춰 묻는 AI 입구. 화면을 따라다니지 않게 맨 아래에 둔다. 문구는 하는 일이 달라 따로 두되 피그마 문구 앞에 "AI로"를 붙여 AI에게 묻는 버튼임을 드러내고, 버튼 모양은 다른 AI 입구(AskAiCard)와 같다 */}
          <div className="pt-2">
            {isApp ? (
              <AskAiCard label="AI로 내 상황에 적용해 보기" onClick={() => askAi(toApplyQuestion(reference))} />
            ) : (
              <Button size="lg" onClick={() => askAi(toApplyQuestion(reference))} className="w-full">
                <span className="inline-flex items-center justify-center gap-2">
                  <Bot size={18} />
                  AI로 내 상황에 적용해 보기
                </span>
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
