import { ExternalLink, Phone } from 'lucide-react';
import { CONTACTS } from '../../utils/disputePortal';
import { ContactLine } from './ContactLine';

// '어디에 도움을 요청해야 하나요?' 기관 카드. 기관 이름보다 "이럴 때 여기로"를 먼저 보여 주고,
// 대상·신청·비용·기간을 표로 붙여 신청·안내로 바로 보낸다. 전화는 첫 화면 기관 카드와 같은 ContactLine.
// 웹 상황 안내 단계 안에서만 쓴다(앱은 아래 HelpRouteRow). 테두리 없는 회색 카드(design.md §6-2). 카드가 회색이라 특징 칩·지역 칩·보조 버튼은 흰 면으로 띄운다(칩은 기본 Badge처럼 ink-2 글자, 초록 칩은 쓰지 않음).
export const HelpRouteCard = ({ route }) => {
  return (
    <section className="flex h-full flex-col rounded-card p-5 bg-surface-2">
      <p className="break-keep text-card font-semibold text-ink">{route.when}</p>
      <p className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-body font-semibold text-accent-strong">→ {route.name}</span>
        <span className="rounded-full px-2.5 py-0.5 text-chip font-semibold bg-surface text-ink-2">{route.badge}</span>
        {route.region && (
          <span className="rounded-full px-2.5 py-0.5 text-chip font-semibold text-ink-2 bg-surface">{route.region}</span>
        )}
      </p>
      <ContactLine routeKey={route.key} className="mt-1" />
      <dl className="mt-4 flex flex-1 flex-col gap-1.5 border-t pt-3 text-body border-dash">
        {route.facts.map(([term, value]) => (
          <div key={term} className="flex gap-3">
            <dt className="w-16 shrink-0 text-ink-3">{term}</dt>
            <dd className="min-w-0 break-keep text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {route.source && (
        <a href={route.source.href} target="_blank" rel="noreferrer" className="mt-2 self-start text-sub text-ink-3 underline hover:text-ink">
          출처 · {route.source.label}
        </a>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {route.actions.map((action) => (
          <a
            key={action.label}
            href={action.href}
            target="_blank"
            rel="noreferrer"
            className={`flex min-h-11 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-btn px-4 text-label font-semibold transition-colors ${
              action.primary
                ? 'bg-accent text-white [@media(hover:hover)]:hover:bg-accent-hover'
                :`border border-dash text-ink [@media(hover:hover)]:hover:bg-surface-2 bg-surface`
            }`}
          >
            {action.label}
            <ExternalLink size={14} />
          </a>
        ))}
      </div>
    </section>
  );
};

// 앱(AppCard 안) 기관 한 줄. 첫 화면·상황 안내가 같이 쓴다.
// 왼쪽: 기관 이름 15/600 + 성격 칩 / 언제(13 ink-3, 지역 한정이면 덧붙임). 오른쪽: 동그란 전화 버튼 + 주 행동 알약 버튼.
// (글자 링크를 줄 오른쪽에 띄우면 어느 줄의 행동인지 애매하고, 전화 줄을 따로 두면 줄마다 높이가 달라져서 버튼으로 모았다.)
// detailed: 상황 안내 단계 안 — 같은 줄 아래에 전화·대상·신청·비용·기간, 나머지 행동과 출처를 더 보여 준다(웹 HelpRouteCard와 같은 정보).
export const HelpRouteRow = ({ route, detailed = false }) => {
  const action = route.actions.find((item) => item.primary) ?? route.actions[0];
  const contact = CONTACTS.find((item) => item.key === route.key);
  const facts = contact ? [['전화', [contact.value, contact.note].filter(Boolean).join(' · ')], ...route.facts] : route.facts;
  // 위아래 여백은 감싸는 줄(li)이 정한다(목록 첫·끝 줄은 카드 여백과 겹치지 않게 줄인다).
  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="text-card-sm font-semibold text-ink">{route.name}</span>
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-chip font-semibold text-accent-strong">{route.badge}</span>
          </p>
          <p className="mt-0.5 break-keep text-m-label text-ink-3">
            {route.when}
            {route.region && ` · ${route.region}`}
          </p>
        </div>
        {contact && (
          <a
            href={contact.href}
            aria-label={`${contact.name} ${contact.value} 전화 걸기`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2"
          >
            <Phone size={18} strokeWidth={1.8} />
          </a>
        )}
        <a
          href={action.href}
          target="_blank"
          rel="noreferrer"
          className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-accent-soft px-3 text-label font-semibold text-accent-strong"
        >
          {action.label}
          <ExternalLink size={14} />
        </a>
      </div>
      {detailed && (
        <>
          <dl className="mt-2 flex flex-col gap-1 rounded-input bg-surface-2 px-3 py-2.5 text-m-label">
            {facts.map(([term, value]) => (
              <div key={term} className="flex gap-3">
                <dt className="w-8 shrink-0 text-ink-3">{term}</dt>
                <dd className={`min-w-0 break-keep text-ink ${term === '전화' ? 'font-num tabular-nums' : ''}`}>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-1 flex flex-wrap items-center gap-x-4">
            {route.actions
              .filter((item) => item !== action)
              .map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-9 items-center gap-1 text-sub font-semibold text-accent hover:text-accent-strong"
                >
                  {item.label}
                  <ExternalLink size={12} />
                </a>
              ))}
            {route.source && (
              <a href={route.source.href} target="_blank" rel="noreferrer" className="flex min-h-9 items-center text-sub text-ink-3 underline hover:text-ink">
                출처 · {route.source.label}
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
};
