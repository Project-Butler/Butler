import { ChevronDown, ChevronRight } from 'lucide-react';
import { TYPE_LABELS } from '../../utils/disputeReference';
import { useRememberedState } from './useDisputeScroll';

// 자주 묻는 질문 아코디언. 첫 질문은 펼쳐 둔다. 답 아래 근거 자료를 누르면 사례 상세로 간다.
// 근거 자료 아래 '출처'에 자료를 낸 곳(사례집·국가법령정보센터 등)을 적는다(네이버 민원정보의 '제공' 줄처럼).
// 질문이 늦게 도착해도 첫 질문이 펼쳐지도록, 아직 아무것도 누르지 않은 상태(FIRST)를 따로 둔다.
// 펼친 질문은 기록 칸마다 기억해서(근거 자료를 보고 [뒤로] 돌아오면 그대로) 저장할 수 있는 글자로 둔다.
const FIRST = '__first__';

// 근거 자료의 출처 이름(같은 책은 한 번만)
const sourcesOf = (faq) => [...new Set(faq.references.map((reference) => reference.sourceTitle).filter(Boolean))];

// 웹: 카드 없이 흰 바탕 위 목록 줄(design.md §6-2 W-목록) — 줄 사이와 위아래 끝에 1px line.
// 앱(bare): 앱 카드(AppCard) 안에 놓이는 줄 — 카드 면·좌우 여백 없이. 앱은 늘 카드 안에 둔다.
const STYLE = {
  web: {
    list: 'divide-y divide-line border-y border-line',
    row: 'flex min-h-11 w-full items-start gap-3 px-2 py-4 text-left transition-colors [@media(hover:hover)]:hover:bg-surface-2',
    q: 'w-4 shrink-0 font-num text-card font-bold text-accent',
    question: 'min-w-0 flex-1 break-keep text-card-sm font-semibold text-ink',
    panel: 'pb-5 pl-9 pr-2',
    // 넓은 화면에서 한 줄이 너무 길어 읽기 힘들지 않게 글 폭만 줄인다(근거 자료 줄은 목록 폭 그대로).
    answer: 'max-w-3xl text-body text-ink-2',
    // 목록 끝 꺾쇠는 slot(design.md §7-3)
    chevron: 'shrink-0 text-slot',
  },
  bare: {
    list: '',
    row: 'flex min-h-11 w-full items-start gap-3 py-2 text-left',
    q: 'font-num text-card font-semibold text-accent',
    question: 'min-w-0 flex-1 break-keep text-body font-semibold text-ink',
    panel: 'pb-3 pl-7',
    answer: 'text-body text-ink-2',
    chevron: 'shrink-0 text-ink-3',
  },
};

export const FaqList = ({ faqs, onOpenReference, bare = false }) => {
  const [openKey, setOpenKey] = useRememberedState('faq', FIRST);
  const box = bare ? STYLE.bare : STYLE.web;

  return (
    <ul className={box.list}>
      {faqs.map((faq, index) => {
        const isOpen = openKey === FIRST ? index === 0 : faq.key === openKey;
        const panelId = `faq-${faq.key}`;
        return (
          <li key={faq.key}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setOpenKey(isOpen ? null : faq.key)}
              className={box.row}
            >
              <span className={box.q}>Q</span>
              <span className={box.question}>{faq.question}</span>
              <ChevronDown
                size={18}
                className={`mt-0.5 shrink-0 text-ink-3 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {isOpen && (
              <div id={panelId} className={box.panel}>
                <p className={box.answer}>{faq.answer}</p>
                {faq.references.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {faq.references.map((reference) => (
                      <li key={reference.id}>
                        <button
                          type="button"
                          onClick={() => onOpenReference(reference.id)}
                          className={`flex min-h-9 w-full items-center gap-2 rounded-input px-3 py-2 text-left transition-colors [@media(hover:hover)]:hover:bg-accent-soft bg-surface-2`}
                        >
                          <span className="shrink-0 text-chip font-semibold text-ink-3">
                            {TYPE_LABELS[reference.type] ?? '자료'}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sub text-ink">{reference.title}</span>
                          <ChevronRight size={16} className={box.chevron} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {sourcesOf(faq).length > 0 && (
                  <p className="mt-2 break-keep text-sub text-ink-3">출처 · {sourcesOf(faq).join(' · ')}</p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
};
