import baseConfig from '@butler/config/eslint.config.js';

// import 경계
// - admin/·landlord/·tenant/ 는 서로 import할 수 없다. shared/ 와 packages/* 만 쓴다.
// - 역할 폴더는 앱 최상위 모듈(auth/·store/·surface/)도 import하지 않는다. 필요한 값은 props로 받는다.
// - axios는 어느 파일에서도 직접 import하지 않는다. API 호출 함수는 packages/api-client 에만 둔다.
// - 파일 업로드(#280): 업로드 API(postUploadSession·putUploadContent)는 shared/upload/uploadFile.js 에서만,
//   사진 줄이기 부품(imageShrink)은 shared/upload/prepareUpload.js 에서만 import한다(줄인 뒤 용량 검사를 빠뜨리지 않게).
// 정적 import·export from 은 no-restricted-imports, 동적 import()는 no-restricted-syntax 가 막는다(업로드 API 이름 금지는 정적 import만).
// 경계는 test/lint/boundaries.test.js 가 실제로 막히는지 확인한다.
const ROLES = ['admin', 'landlord', 'tenant'];
const APP_LEVEL = ['auth', 'store', 'surface'];

const AXIOS_PATH = {
  name: 'axios',
  message: 'axios는 직접 import하지 않는다. API 호출 함수는 packages/api-client 에 둔다.',
};
const UPLOAD_API_PATH = {
  name: '@butler/api-client',
  importNames: ['postUploadSession', 'putUploadContent'],
  message: '업로드는 shared/upload/uploadFile 을 쓴다(사진 줄이기·용량 검사는 prepareUpload 를 먼저 부른다).',
};
const IMAGE_SHRINK_PATTERN = {
  regex: '(^|/)imageShrink(\\.js)?$',
  message: '사진 줄이기는 shared/upload/prepareUpload 를 쓴다(줄인 뒤 용량 검사를 하려고).',
};

// import 문자열의 경로 조각이 폴더 이름과 정확히 같을 때만 걸린다(AuthBadge·useAdminLike 같은 이름은 통과).
const folderPattern = (folders) => `(^|/)(${folders.join('|')})(/|$)`;

// role: 역할 폴더 이름. shared/ 도 같은 모양으로 쓰되 막는 목록·문구만 다르게 넘긴다.
// files·uploadRules: 같은 규칙을 덮어쓰는 해제 블록(uploadFile.js·prepareUpload.js)에서 대상 파일과 업로드 금지만 바꿔 쓴다.
const boundaryConfig = (
  role,
  forbidden = [...ROLES.filter((other) => other !== role), ...APP_LEVEL],
  message = `${role}/ 는 다른 역할 폴더나 auth·store·surface 를 import할 수 없다. shared/ 와 packages/* 만 쓰고, 필요한 값은 props로 받는다.`,
  { files = [`src/${role}/**/*.{js,jsx}`], uploadPaths = [UPLOAD_API_PATH], uploadPatterns = [IMAGE_SHRINK_PATTERN] } = {},
) => {
  return {
    files,
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [AXIOS_PATH, ...uploadPaths], patterns: [{ regex: folderPattern(forbidden), message }, ...uploadPatterns] },
      ],
      // esquery 정규식 리터럴은 슬래시를 \/ 로 적어야 한다.
      'no-restricted-syntax': [
        'error',
        { selector: `ImportExpression[source.value=/${folderPattern(forbidden).replaceAll('/', '\\/')}/]`, message },
      ],
    },
  };
};

const SHARED_FORBIDDEN = [...ROLES, ...APP_LEVEL];
const SHARED_MESSAGE =
  'shared/ 는 여러 역할이 같이 쓴다. 역할 폴더(admin·landlord·tenant)나 auth·store·surface 를 import하지 않고, 필요한 값은 인자·props로 받는다.';

export default [
  ...baseConfig,
  // 앱 전체: axios·업로드 API·사진 줄이기 부품 직접 import 금지. 아래 역할 폴더 설정이 같은 규칙을 덮어쓰므로 거기에도 다시 넣는다.
  {
    files: ['src/**/*.{js,jsx}'],
    rules: { 'no-restricted-imports': ['error', { paths: [AXIOS_PATH, UPLOAD_API_PATH], patterns: [IMAGE_SHRINK_PATTERN] }] },
  },
  ...ROLES.map((role) => boundaryConfig(role)),
  // shared/ 는 여러 역할이 같이 쓰므로 역할 폴더와 auth·store·surface 를 import하지 않는다(axios·업로드 금지도 이 블록에 같이 들어 있다).
  boundaryConfig('shared', SHARED_FORBIDDEN, SHARED_MESSAGE),
  // 해제: 업로드 API는 uploadFile.js만, 사진 줄이기 부품은 prepareUpload.js만 쓴다. 나머지 금지는 그대로 다시 적는다.
  boundaryConfig('shared', SHARED_FORBIDDEN, SHARED_MESSAGE, { files: ['src/shared/upload/uploadFile.js'], uploadPaths: [] }),
  boundaryConfig('shared', SHARED_FORBIDDEN, SHARED_MESSAGE, { files: ['src/shared/upload/prepareUpload.js'], uploadPatterns: [] }),
];
