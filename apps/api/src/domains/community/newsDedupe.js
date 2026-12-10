// 뉴스 목록의 같은 기사 가리기 · 언론사 표기.
// 구글 뉴스 링크는 검색어 · 수집 회차마다 달라서 링크(url_hash)만으로는 같은 기사가 여러 줄 쌓인다.
// 보도자료 기사는 언론사만 다른 같은 제목으로도 들어온다. 그래서 제목을 다듬은 값이 같으면 같은 기사로 본다.

const QUOTES = /[‘’‚‛“”„‟'"`«»「」『』〈〉《》]/g;
const DOTS = /[·ㆍ・∙•]/g;
const ELLIPSIS = /…|\.{2,}/g;
const LEADING_TAG = /^\s*(?:\[[^\]]*\]|【[^】]*】)\s*/;
// 끝의 대괄호 꼬리("… [부동산 플러스]")와 잘려서 닫히지 않은 꼬리("… [부동")
const TRAILING_TAG = /\s*(?:\[[^\]]*\]|【[^】]*】|\[[^\]]*|【[^】]*)\s*$/;
// 끝의 짧은 " : ○○" 꼬리 — 블로그 판(" : 네이버 블로그", 언론사는 "Naver Blog" 라 이름으로 견줄 수 없다) · 섹션 이름(" : 부동산").
// 10자 이하이고 ":" 가 없는 마지막 조각만, 한 번만 뗀다. 제목 가운데 ":" 와 긴 꼬리는 제목의 일부라 그대로 둔다
const COLON_TAIL = /\s+:\s+[^:\s][^:]{0,9}$/;

// 언론사 이름을 모를 때 RSS 가 이름 대신 주소("https://www.thedailyeconomy.kr/")를 준다.
const ADDRESS = /^(?:https?:\/\/|www\.)/i;

export const isKnownPublisher = (publisher) => Boolean(publisher && publisher.trim() && !ADDRESS.test(publisher.trim()));

// 화면에 보일 언론사. 주소면 도메인만(https:// · www. · 경로 · 끝의 / 를 뗀다). DB 값은 그대로 둔다.
export const displayPublisher = (publisher) => {
  const text = publisher?.trim();
  if (!text) return null;
  if (!ADDRESS.test(text)) return text;
  return text.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0] || null;
};

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 같은 기사인지 견주는 제목 열쇠. 머리말 · 꼬리 대괄호, 따옴표 종류, 말줄임, 가운데 점 종류, 연속 공백,
// 끝의 " - 언론사" · " | 언론사"(그 기사의 언론사와 같을 때만), 끝의 짧은 " : ○○" 를 걷어내고 소문자로.
export const newsTitleKey = (title, publisher = null) => {
  let text = String(title ?? '').normalize('NFKC').trim();
  const names = [publisher?.trim(), displayPublisher(publisher)].filter(Boolean);
  for (const name of names) text = text.replace(new RegExp(`\\s+[-|–—]\\s+${escapeRegExp(name)}$`), '');
  text = text.replace(COLON_TAIL, '');
  for (let before = ''; before !== text; ) {
    before = text;
    text = text.replace(LEADING_TAG, '').replace(TRAILING_TAG, '');
  }
  return text.replace(QUOTES, '').replace(ELLIPSIS, ' ').replace(DOTS, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
};

// 최신순 목록에서 같은 제목을 하나만 남긴다. 자리는 그 제목이 처음 나온 자리, 남기는 줄은
// 언론사 이름을 아는 줄 → 그중 목록에서 먼저 나온 줄. 순서가 같은 목록이면 결과도 늘 같다(페이지를 나눠도 겹치지 않음).
export const dedupeNewsItems = (items) => {
  const groups = new Map();
  for (const item of items) {
    const key = newsTitleKey(item.title, item.publisher);
    const kept = groups.get(key);
    if (!kept) groups.set(key, item);
    else if (!isKnownPublisher(kept.publisher) && isKnownPublisher(item.publisher)) groups.set(key, item);
  }
  // Map 은 처음 넣은 순서를 지킨다 — 나중 줄로 바꿔 넣어도 자리는 처음 나온 제목의 자리
  return [...groups.values()];
};
