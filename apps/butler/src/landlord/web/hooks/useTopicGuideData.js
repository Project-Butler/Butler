import { useEffect } from 'react';
import { isUnauthorizedError } from '../../../shared/apiError';
import { TOPIC_BRIEFINGS } from '../utils/disputePortal';
import { findTopic } from '../utils/disputeReference';
import { useGetDisputeFaqList } from './useGetDisputeFaqList';
import { useGetDisputeReferenceList } from './useGetDisputeReferenceList';

// 실제 조정 사례는 요약과 함께 3건만 보여 주고, 나머지는 자료 찾기로 잇는다.
const CASE_COUNT = 3;

// 상황 안내(웹 한 화면 · 앱 단계 화면)가 같이 쓰는 데이터: 그 상황의 조정 사례 3건, 안내 문장마다 붙인 근거 자료, 자주 묻는 질문의 근거 판례.
export const useTopicGuideData = (topicKey, { onUnauthorized } = {}) => {
  const topic = findTopic(topicKey);
  const briefing = TOPIC_BRIEFINGS[topicKey];
  const category = topic?.categories.join(',');
  const faqs = useGetDisputeFaqList({ category });
  const cases = useGetDisputeReferenceList({ type: 'CASE', category, size: CASE_COUNT });

  // 상황 안내 문장마다 붙인 근거 자료(refs)를 한 번에 받아 sourceKey로 찾는다.
  const refKeys = [...new Set([...(briefing?.guide.checks ?? []), ...(briefing?.guide.cases ?? [])].flatMap((item) => item.refs ?? []))];
  const basisRefList = useGetDisputeReferenceList({ sourceKeys: refKeys.join(','), size: refKeys.length }, { enabled: refKeys.length > 0 });
  const basisRefs = new Map((basisRefList.data?.data ?? []).map((reference) => [reference.sourceKey, reference]));

  useEffect(() => {
    if (isUnauthorizedError(faqs.error) || isUnauthorizedError(cases.error)) onUnauthorized?.();
  }, [faqs.error, cases.error, onUnauthorized]);

  // 자주 묻는 질문의 근거 판례를 모아, 판례마다 어떤 질문의 근거인지(왜 관련 있는지)를 붙인다.
  const precedents = [];
  for (const faq of faqs.data ?? []) {
    for (const reference of faq.references) {
      if (reference.type === 'PRECEDENT' && !precedents.some((item) => item.reference.id === reference.id)) {
        precedents.push({ reference, question: faq.question });
      }
    }
  }

  // 앱 단계 안 사례·판례 칸은 기다리는 동안 뼈대를 둔다(목록이 비면 칸을 안 그려서, 늦게 오면 칸이 툭 생긴다).
  return {
    topic,
    briefing,
    cases: cases.data?.data ?? [],
    basisRefs,
    precedents,
    isCasesLoading: cases.isLoading,
    isPrecedentsLoading: faqs.isLoading,
  };
};
