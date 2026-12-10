// 뉴스 같은 기사 가리기 · 언론사 표기 — DB 없이.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { dedupeNewsItems, displayPublisher, isKnownPublisher, newsTitleKey } from '../../../src/domains/community/newsDedupe.js';

describe('newsTitleKey — 같은 기사로 볼 제목 열쇠', () => {
  test('언론사만 다른 같은 제목은 같은 열쇠', () => {
    const title = '국토교통부, 연체 걱정 없이 세 놓으세요, 월세 부담 없는 집에서 사세요';
    assert.equal(newsTitleKey(title, '장애인문화복지신문'), newsTitleKey(title, '프레스뉴스'));
  });

  test('대괄호 머리말 · 꼬리, 따옴표 종류, 말줄임, 연속 공백, 대소문자 차이는 무시', () => {
    const base = newsTitleKey('국토부 "전세" 대책 발표…KB 시세 반영');
    assert.equal(newsTitleKey('[단독] 국토부 “전세” 대책 발표... KB 시세 반영'), base);
    assert.equal(newsTitleKey('【속보】  국토부 ‘전세’ 대책   발표 … kb 시세 반영 [부동산 플러스]'), base);
    // 잘려서 닫히지 않은 꼬리
    assert.equal(newsTitleKey('국토부 "전세" 대책 발표…KB 시세 반영 [부동'), base);
  });

  test('끝의 " - 언론사" · " | 언론사" 꼬리는 그 기사의 언론사와 같을 때만 뗀다', () => {
    assert.equal(newsTitleKey('전세 매물 늘어 - 부산일보', '부산일보'), newsTitleKey('전세 매물 늘어'));
    assert.equal(newsTitleKey('전세 매물 늘어 | thedailyeconomy.kr', 'https://www.thedailyeconomy.kr/'), newsTitleKey('전세 매물 늘어'));
    // 언론사와 다른 꼬리는 제목의 일부로 둔다
    assert.notEqual(newsTitleKey('강남 - 서초 전세 비교', '부산일보'), newsTitleKey('강남'));
  });

  test('끝의 짧은 " : ○○" 꼬리는 언론사와 상관없이 뗀다 — 블로그 판 · 섹션 이름', () => {
    const title = '서울 아파트값 하락 전환…강남 내리고 노원·금천 올랐다';
    // 블로그 판은 언론사가 "Naver Blog" 인데 꼬리는 "네이버 블로그"
    assert.equal(newsTitleKey(`${title} : 네이버 블로그`, 'Naver Blog'), newsTitleKey(title, '딜사이트'));
    assert.equal(newsTitleKey('LH, 2028년까지 서울 매입임대 2만528가구 공급 : 부동산', '재경일보'), newsTitleKey('LH, 2028년까지 서울 매입임대 2만528가구 공급', '한겨레'));
    // 대괄호 머리말과 같이 와도
    assert.equal(newsTitleKey('[2026 국감] 여야, 부동산 정책 공방 : 네이버 블로그', 'Naver Blog'), newsTitleKey('여야, 부동산 정책 공방', '블로그'));
  });

  test('제목 가운데 ":" · 긴 꼬리 · 마지막 한 조각 말고는 그대로 둔다', () => {
    // 가운데 ":" — 뒤 조각이 길면 제목의 일부
    const middle = '댓글 : 서울 아파트 3억 초반부터? 중계주공2단지 소액 경매 분석';
    assert.equal(newsTitleKey(middle), middle.toLowerCase());
    assert.notEqual(newsTitleKey('[실거래포커스] 잠실 : 트리마제 42평 월세 1500만원에 거래'), newsTitleKey('잠실'));
    // 띄어 쓰지 않은 ":" 는 꼬리가 아니다
    assert.notEqual(newsTitleKey('전세 매물 늘어:부동산'), newsTitleKey('전세 매물 늘어'));
    // 한 번만 뗀다 — "A : B : C" 는 " : C" 만
    assert.equal(newsTitleKey('전세 : 매물 : 부동산'), '전세 : 매물');
  });

  test('" - " · " | " 꼬리는 전과 같다 — 언론사와 다르면 짧아도 두고, 같으면 뗀다', () => {
    assert.notEqual(newsTitleKey('전세 매물 늘어 - 부동산', '재경일보'), newsTitleKey('전세 매물 늘어'));
    assert.notEqual(newsTitleKey('전세 매물 늘어 | 부동산', '재경일보'), newsTitleKey('전세 매물 늘어'));
    assert.equal(newsTitleKey('전세 매물 늘어 - 재경일보', '재경일보'), newsTitleKey('전세 매물 늘어'));
  });

  test('글자가 조금이라도 다르면 다른 기사(한계)', () => {
    assert.notEqual(newsTitleKey('전세 매물 증가'), newsTitleKey('전세 매물 급증'));
  });
});

describe('displayPublisher · isKnownPublisher — 언론사 표기', () => {
  test('주소면 https:// · www. · 경로 · 끝의 / 를 뗀 도메인', () => {
    assert.equal(displayPublisher('https://www.thedailyeconomy.kr/'), 'thedailyeconomy.kr');
    assert.equal(displayPublisher('http://ppss.kr/news?id=1'), 'ppss.kr');
    assert.equal(displayPublisher('www.example.co.kr/'), 'example.co.kr');
  });

  test('이름은 그대로, 없으면 null', () => {
    assert.equal(displayPublisher(' 부산일보 '), '부산일보');
    assert.equal(displayPublisher(null), null);
    assert.equal(displayPublisher('  '), null);
  });

  test('주소 · 빈 값은 모르는 언론사', () => {
    assert.equal(isKnownPublisher('부산일보'), true);
    assert.equal(isKnownPublisher('https://www.ppss.kr/'), false);
    assert.equal(isKnownPublisher(null), false);
  });
});

describe('dedupeNewsItems — 최신순 목록에서 같은 제목 하나만', () => {
  const row = (id, title, publisher) => ({ id, title, publisher });

  test('자리는 처음 나온 자리, 남기는 줄은 언론사를 아는 줄', () => {
    const items = [
      row('a1', '전세 안심신탁 모집', 'https://www.thedailyeconomy.kr/'),
      row('b1', '재산세 올라', '부산일보'),
      row('a2', '[단독] 전세 안심신탁 모집', '프레스뉴스'),
      row('a3', '전세 안심신탁 모집', '장애인문화복지신문'),
    ];
    assert.deepEqual(dedupeNewsItems(items).map((item) => item.id), ['a2', 'b1']);
  });

  test('모두 언론사를 알면 목록에서 먼저 나온 줄', () => {
    const items = [row('x1', '같은 제목', '갑일보'), row('x2', '같은 제목', '을일보')];
    assert.deepEqual(dedupeNewsItems(items).map((item) => item.id), ['x1']);
  });

  test('블로그 판과 언론사 판은 한 줄 — 둘 다 이름을 알면 목록에서 먼저 나온 줄', () => {
    const rows = [
      { id: 'blog', title: '서울 아파트값 하락 전환…강남 내리고 노원·금천 올랐다 : 네이버 블로그', publisher: 'Naver Blog' },
      { id: 'press', title: '서울 아파트값 하락 전환…강남 내리고 노원·금천 올랐다', publisher: '딜사이트' },
      { id: 'other', title: '노원 전세 9억원 돌파', publisher: '데일리팝' },
    ];
    assert.deepEqual(dedupeNewsItems(rows).map((row) => row.id), ['blog', 'other']);
  });

  test('페이지 경계 — 줄인 목록을 자르면 페이지마다 꽉 차고 다음 페이지에 같은 기사가 없다', () => {
    // 15줄 중 5줄이 앞 기사의 사본(다른 언론사) → 고유 10건
    const items = [];
    for (let n = 0; n < 10; n += 1) {
      items.push(row(`u${n}`, `기사 ${n}`, '갑일보'));
      if (n % 2 === 0) items.push(row(`d${n}`, `[단독] 기사 ${n}`, '을일보'));
    }
    const unique = dedupeNewsItems(items);
    assert.equal(unique.length, 10);
    const [page1, page2] = [unique.slice(0, 5), unique.slice(5, 10)];
    assert.equal(page1.length, 5);
    assert.equal(page2.length, 5);
    const keys = (page) => page.map((item) => newsTitleKey(item.title));
    assert.equal(keys(page1).filter((key) => keys(page2).includes(key)).length, 0);
  });
});
