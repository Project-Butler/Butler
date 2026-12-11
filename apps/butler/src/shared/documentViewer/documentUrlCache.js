// 썸네일과 미리보기 팝업이 같이 쓰는 파일 주소 모음(#465). 화면 메모리에만 두고 저장소에 남기지 않는다(새로 고침하면 사라진다).
// 같은 주소를 쓰면 브라우저가 썸네일로 이미 받은 사진을 팝업에서 다시 받지 않는다.
// 감사 대상 파일은 팝업이 이 모음을 쓰지 않고 열 때마다 새 주소를 받는다(documentFiles.isAuditedDocument).
const remembered = new Map();

export const rememberDocumentUrl = (id, url) => {
  if (id && url) remembered.set(id, { url, fetchedAt: Date.now() });
};

// freshMs 안에 받은 주소만 돌려준다(없거나 오래됐으면 null).
export const recallDocumentUrl = (id, freshMs) => {
  const entry = remembered.get(id);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt >= freshMs) {
    remembered.delete(id);
    return null;
  }
  return entry;
};

export const forgetDocumentUrl = (id) => {
  remembered.delete(id);
};

// 테스트용: 모음을 비운다.
export const clearDocumentUrls = () => {
  remembered.clear();
};
