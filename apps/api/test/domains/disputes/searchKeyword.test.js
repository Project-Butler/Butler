import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanSearchKeyword, hasSearchableText, toSearchTerms, toTermVariants } from '../../../src/domains/disputes/service.js';

test('검색어 문장부호: 물음표·괄호·따옴표·마침표 등은 공백으로 바꾼다', () => {
  assert.equal(cleanSearchKeyword('보증금?'), '보증금');
  assert.equal(cleanSearchKeyword('보증금.'), '보증금');
  assert.equal(cleanSearchKeyword('(보증금)'), '보증금');
  assert.equal(cleanSearchKeyword('"보증금"'), '보증금');
  assert.equal(cleanSearchKeyword('보증금*'), '보증금');
  assert.equal(cleanSearchKeyword('「주택임대차보호법」'), '주택임대차보호법');
  assert.equal(cleanSearchKeyword('보증금을 안 돌려줘요!!'), '보증금을 안 돌려줘요');
  assert.equal(cleanSearchKeyword('누수, 곰팡이'), '누수 곰팡이');
  assert.equal(cleanSearchKeyword('보증금;DROP TABLE x'), '보증금 DROP TABLE x');
});

test('검색어 문장부호: 자료에서 뜻이 있는 부호는 남긴다', () => {
  assert.equal(cleanSearchKeyword('증액 5%'), '증액 5%');
  assert.equal(cleanSearchKeyword('2.5% 인상'), '2.5% 인상');
  assert.equal(cleanSearchKeyword('1,000만 원'), '1,000만 원');
  assert.equal(cleanSearchKeyword('도배·장판'), '도배·장판');
  assert.equal(cleanSearchKeyword('2020다226452'), '2020다226452');
  assert.equal(cleanSearchKeyword('제6조의3'), '제6조의3');
});

test('검색어 부호: _·\\·그림 문자·★도 뺀다(판례 원문의 파일 이름·금액 표기에만 있어서)', () => {
  assert.equal(cleanSearchKeyword('보증금😀'), '보증금');
  assert.equal(cleanSearchKeyword('👍🏻 보증금'), '보증금'); // 피부색 붙은 그림 문자
  assert.equal(cleanSearchKeyword('보증금❤️'), '보증금'); // 그림 문자 꼴 선택자
  assert.equal(cleanSearchKeyword('🇰🇷보증금'), '보증금'); // 국기
  assert.equal(cleanSearchKeyword('보증금★'), '보증금');
  assert.equal(cleanSearchKeyword('보증금_반환'), '보증금 반환');
  assert.equal(cleanSearchKeyword('\\400,000'), '400,000');
  assert.equal(cleanSearchKeyword('85㎡'), '85㎡'); // 단위 기호는 남긴다
});

test('검색어 부호: 웃음·울음 표시(ㅋㅋ·ㅎㅎ·ㅠㅠ·ㅜㅜ)는 빼고, 다른 낱자는 남긴다', () => {
  assert.equal(cleanSearchKeyword('보증금ㅠㅠ'), '보증금');
  assert.equal(cleanSearchKeyword('월세 ㅋㅋㅋ 연체ㅜㅜ'), '월세 연체');
  assert.equal(cleanSearchKeyword('김ㅁㅁ'), '김ㅁㅁ');
  assert.equal(cleanSearchKeyword('ㅠㅠ'), 'ㅠㅠ'); // 다 빠지면 원래 검색어 그대로
});

test('집을 비우다·원상복귀는 자료에 쓰인 말로도 찾는다', () => {
  for (const word of ['비워줘요', '비웠어요', '비우고']) assert.ok(toTermVariants(word).includes('명도'), word);
  assert.ok(toTermVariants('원상복귀').includes('원상회복'));
  assert.ok(toTermVariants('원상복귀비').includes('원상복구'));
});

test('검색어 부호: 부호만 있으면 원래 검색어 그대로 두고(전체 목록이 나오지 않게), 찾을 글자가 없다고 본다', () => {
  assert.equal(cleanSearchKeyword('???'), '???');
  assert.equal(cleanSearchKeyword('#$@!'), '#$@!');
  for (const keyword of ['???', '.', '%', '_', '\\', '*', "'", '😀', '#$@!']) {
    assert.equal(hasSearchableText(cleanSearchKeyword(keyword)), false, keyword);
  }
  for (const keyword of ['5%', '2.5', 'a', 'ㅋㅋㅋ', '보증금', '1']) {
    assert.equal(hasSearchableText(cleanSearchKeyword(keyword)), true, keyword);
  }
});

test('영문 약칭은 대소문자 없이 정식 이름으로도 찾는다', () => {
  for (const word of ['HUG', 'hug', 'Hug']) assert.ok(toTermVariants(word).includes('주택도시보증공사'), word);
  assert.ok(toTermVariants('LH').includes('한국토지주택공사'));
});

test('자료에 없는 새말은 자료에 쓰인 관련 말로 찾는다', () => {
  assert.ok(toTermVariants('깡통전세').includes('반환보증'));
  assert.ok(toTermVariants('깡통전세').includes('보증보험'));
  // 조사를 붙여도("깡통전세를") 같은 말로 찾는다
  assert.ok(toTermVariants('깡통전세를').includes('보증보험'));
});

test('붙임말 나눠 찾기: 전세사기는 보증금·사기 두 단어 모두(사기는 기망으로도)', () => {
  assert.deepEqual(toSearchTerms('전세사기'), ['보증금', '사기']);
  assert.deepEqual(toSearchTerms('전세사기 보증금'), ['보증금', '사기']);
  assert.ok(toTermVariants('사기').includes('기망'));
});
