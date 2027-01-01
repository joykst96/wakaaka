// 한국어 문구. 쓰는 법과 규칙은 DESIGN 10절 "화면 문구와 로케일".
// 문장은 통째로 둔다. 값이 들어가면 함수, 요소가 들어가면 rich. 같은 한국어라도 뜻이 다르면 나눈다.

import type { ReactNode } from "react";
import { koGuideSteps } from "./ko-guide.ts";
import { rich, type Slot } from "./rich.ts";

export const ko = {
  /** 여러 화면에서 같은 뜻으로 쓰는 것 */
  common: {
    appName: "와카아카",
    loading: "불러오는 중…",
    close: "닫기",
    cancel: "취소",
    save: "저장",
    unsaved: "저장 안 됨",
    none: "없음",
    nothingYet: "아직 없습니다",
    all: "전체",
    search: "검색",
    login: "로그인",
    signup: "가입",
    settings: "설정",
    explore: "둘러보기",
    favorites: "즐겨찾기",
    like: "좋아요",
    category: "분류",
    myWildcards: "내 와일드카드",
    newWildcard: "새 와일드카드",
    /** 이름을 아직 쓰지 않은, 지금 편집 중인 와일드카드 */
    thisWildcard: "이 와일드카드",
    missingWildcard: "없는 와일드카드",
    /** 동작: 남의 것을 내 것으로 복사 */
    import: "가져오기",
    /** 상태: 남의 것을 복사해 온 것 */
    imported: "가져옴",
    emptyResult: "(빈 결과)",
    clipboardBlocked: "클립보드에 쓸 수 없습니다(브라우저가 막음)",
    /** 미리보기 출처, 변환 경고의 자리 */
    itemOf: (name: string, item: string) => `${name} · 항목 ${item}`,
  },

  app: {
    menu: "메뉴",
    accountNav: "계정",
    notFound: "페이지를 찾을 수 없습니다.",
    tagCredit: (source: ReactNode, license: ReactNode) => rich`태그 이름은 Danbooru, 한국어 번역·설명·분류는 ${source} (${license}). 영어 설명은 이 한국어 설명을 기계 번역한 것`,
  },

  theme: {
    toLight: "라이트 모드로 바꾸기",
    toDark: "다크 모드로 바꾸기",
  },

  /** 언어 전환 버튼. 바꿀 언어로 적는다(지금 언어를 못 읽어도 찾을 수 있게) */
  locale: {
    button: "EN",
    title: "Switch to English",
    blocked: "브라우저가 저장을 막아 언어를 바꿀 수 없습니다",
  },

  toast: {
    region: "알림",
    close: "알림 닫기",
  },

  tabs: {
    label: "열린 와일드카드",
    close: (name: string) => `${name} 탭 닫기`,
    closeHint: "닫기 (가운데 클릭)",
    confirmClose: "저장하지 않은 변경이 있습니다. 내용은 이 브라우저에 임시 보관되어 다시 열면 복구할 수 있습니다. 탭을 닫을까요?",
  },

  /** 고정: 결과가 늘 같은 와일드카드 */
  fixed: {
    name: "고정",
    title: "고정: 결과가 늘 같습니다",
    only: "고정만",
    exclude: "고정 빼고",
  },

  /** 분류 ID(lib/categories.ts) → 이름 */
  categories: {
    1: "캐릭터·작품",
    2: "작가·화풍",
    3: "인물·관계",
    4: "신체·머리카락",
    5: "얼굴·표정",
    6: "의복·장신구",
    7: "행동·자세",
    8: "사물",
    9: "장소·배경",
    10: "구도·시점",
    11: "상황·주제",
    12: "프리셋·조합",
    13: "기타",
    14: "성인",
  },

  sidebar: {
    searchMine: "내 것 검색",
    hideImported: "가져온 것 숨기기",
    foldersHint: "폴더 만들기, 옮기기, 이름 바꾸기, 지우기",
    dropOut: "폴더 없음으로 꺼내기",
    noMatch: "맞는 것이 없습니다",
  },

  folders: {
    title: "폴더 정리",
    /** 어느 폴더에도 들지 않은 것 */
    none: "폴더 없음",
    needLogin: (link: Slot) => rich`${link("로그인")}하면 내 와일드카드를 폴더로 나눌 수 있습니다. 폴더는 나만 봅니다.`,
    notFound: (link: Slot) => rich`폴더를 찾을 수 없습니다. ${link("전체 보기")}`,
    intro: "폴더는 나만 봅니다. 둘러보기, 사용자 페이지, ComfyUI 노드에는 나오지 않습니다. 폴더를 바꿔도 새 버전이 생기지 않습니다.",
    hint: "폴더를 우클릭(터치는 길게 누르기, 키보드는 Shift+F10)하면 그 다음에 새 폴더를 만들거나 지울 수 있습니다. 와일드카드를 폴더 칩으로 끌어 옮길 수 있습니다.",
    listLabel: "폴더 목록",
    viewLabel: "보기",
    itemsLabel: "와일드카드",
    menuLabel: "폴더",
    name: "폴더 이름",
    newName: "새 폴더 이름",
    create: "만들기",
    newFolder: "새 폴더",
    rename: "이름 바꾸기",
    delete: "지우기",
    deleteTitle: "폴더 지우기",
    deleteIntro: (name: ReactNode) => rich`폴더 ${name}을(를) 지웁니다.`,
    deleteMoves: (n: number) => `안의 와일드카드 ${n}개는 "폴더 없음"으로 옮겨집니다. 와일드카드는 지우지 않습니다.`,
    deleteEmpty: "빈 폴더입니다.",
    noWildcards: "아직 와일드카드가 없습니다.",
    empty: "이 폴더는 비어 있습니다. 다른 보기에서 골라 옮겨 넣으세요.",
    selectAll: "모두 고르기",
    select: (name: string) => `${name} 고르기`,
    /** 뒤에 옮길 폴더 칸과 옮기기 버튼이 온다 */
    moveCount: (n: number) => `${n}개를`,
    moveTarget: "옮길 폴더",
    move: "옮기기",
    dragCount: (n: number) => `${n}개`,
    moveFailed: (reason: string) => `옮기지 못했습니다. ${reason}`,
    errors: {
      nameEmpty: "이름을 적어 주세요.",
      nameChars: "이름에 쓸 수 없는 글자가 있습니다.",
      nameLength: (max: number) => `이름은 ${max}자까지입니다.`,
      nameTaken: "같은 이름의 폴더가 있습니다.",
      nameRule: "폴더 이름은 앞뒤 공백 없이 1~64자이고 줄바꿈 같은 제어문자는 쓸 수 없습니다.",
      limit: "폴더는 100개까지 만들 수 있습니다.",
      gone: "폴더가 없습니다. 다른 곳에서 지웠을 수 있습니다.",
      wildcardGone: "지운 와일드카드가 섞여 있습니다. 목록을 새로 받았으니 다시 골라 주세요.",
    },
  },

  dialog: {
    closeHint: "닫기 (Esc)",
  },

  import: {
    intro: (name: ReactNode, owner: ReactNode) => rich`${name} ${owner}을(를) 지금 버전 그대로 의존성까지 내 와일드카드로 복사합니다. 원작자가 나중에 고쳐도 내 쪽은 바뀌지 않습니다.`,
    counting: "계산하는 중…",
    plan: (created: number, reused: number, strong: Slot) => rich`내 와일드카드 ${strong(`${created}개`)}로 복사됩니다${reused > 0 ? ` (이미 있는 복사본 ${reused}개는 다시 씀)` : ""}.`,
    running: "가져오는 중…",
    errors: {
      needLogin: "로그인해야 가져올 수 있습니다",
      own: "이미 내 와일드카드입니다",
      nameTaken: "이름이 겹쳐 가져오지 못했습니다",
    },
  },

  /** 이름 참조를 고르는 창 */
  pick: {
    title: (name: string) => `"${name}" 고르기`,
    help: "내 와일드카드에 이 이름이 없습니다. 쓸 것을 고르면 가져오기 확인으로 넘어갑니다.",
    searching: "찾는 중…",
    cancelSave: "저장 취소",
  },

  api: {
    network: "서버에 연결할 수 없습니다",
    rateLimit: "요청이 너무 잦습니다. 잠시 뒤에 다시 해 주세요.",
    rateLimitWait: (seconds: number) => `요청이 너무 잦습니다. ${seconds}초 뒤에 다시 해 주세요.`,
  },

  account: {
    username: "아이디",
    usernameRule: "영문·숫자·_·- 3~32자, 대소문자 구분 없이 하나",
    password: "비밀번호",
    passwordRule: "8자 이상",
    passwordAgain: "비밀번호 확인",
    passwordMismatch: "비밀번호 확인이 다릅니다.",
    noAccount: (link: Slot) => rich`계정이 없으면 ${link("가입")}`,
    noRecovery: (strong: Slot) =>
      rich`${strong("아이디·비밀번호 찾기 기능이 없습니다.")} 이메일을 받지 않으므로, 비밀번호를 잊으면 계정과 그 와일드카드를 되찾을 방법이 없습니다. 비밀번호를 따로 적어 두세요.`,
    agree: "찾기 기능이 없다는 것을 이해했습니다. 모든 와일드카드는 공개됩니다.",
    errors: {
      login: "아이디 또는 비밀번호가 틀렸습니다.",
      username: "아이디는 영문·숫자·_·- 3~32자입니다.",
      usernameTaken: "이미 쓰는 아이디입니다.",
      password: "비밀번호는 8~256자입니다.",
      passwordWrong: "현재 비밀번호가 틀렸습니다.",
    },
  },

  settings: {
    needLogin: (link: Slot) => rich`${link("로그인")}하세요.`,
    changePassword: "비밀번호 변경",
    currentPassword: "현재 비밀번호",
    newPassword: "새 비밀번호",
    newPasswordAgain: "새 비밀번호 확인",
    newPasswordMismatch: "새 비밀번호 확인이 다릅니다.",
    change: "바꾸기",
    changed: "비밀번호를 바꿨습니다. 다른 기기의 로그인은 모두 풀렸습니다.",
    logout: "로그아웃",
  },

  user: {
    title: (name: string) => `${name}의 와일드카드`,
    notFound: "없는 사용자입니다",
  },

  explore: {
    searchPlaceholder: "이름·설명 검색",
    sort: "정렬",
    popular: "인기순",
    recent: "최신순",
    noMatch: "맞는 와일드카드가 없습니다",
    more: "더 보기",
    importedFrom: (owner: string) => `가져옴(${owner})`,
  },

  /** 와일드카드 화면: 편집기와 읽기 전용 보기 */
  wildcard: {
    notFound: "와일드카드를 찾을 수 없습니다(지워졌거나 없는 ID)",
    needLoginToCreate: (link: Slot) => rich`와일드카드를 만들려면 ${link("로그인")}하세요.`,
    needLogin: "로그인해야 합니다.",
    unresolvedNames: (names: string) => `이름 참조 ${names}는 내 와일드카드에 없습니다. 저장할 때 고릅니다.`,
    textViewBlocked: "줄바꿈이 든 항목이 있어 텍스트 보기를 쓸 수 없습니다.",
    badWeights: (lines: string) => `가중치는 0~1,000,000입니다 (${lines}번째 줄)`,

    draftFound: (savedAt: string, newer: boolean) => `저장하지 않은 내용이 있습니다 (${savedAt}).${newer ? " 그 뒤 다른 곳에서 새 버전이 저장되었습니다." : ""}`,
    draftRestore: "복구",
    draftDiscard: "버리기",

    name: "이름",
    saved: "저장됨",
    saving: "저장 중…",
    delete: "삭제",
    description: "설명",
    descriptionNote: "선택 · 뽑기에 쓰이지 않음",
    descriptionPlaceholder: "둘러보기 카드에 보이는 소개 글 (글자 그대로 보입니다)",
    count: "개수",
    countMin: "최소 개수",
    countMax: "최대 개수",
    sep: "구분자",
    /** 보는 방식 */
    viewLabel: "보기",
    listView: "목록 보기",
    textView: "텍스트 보기",
    textViewHelp: (code: Slot) => rich`한 줄에 항목 하나. ${code("3* red hair")}는 가중치 3, ${code("*")}는 빈 항목. 돌아가면 줄을 비교해 항목 ID를 유지합니다.`,
    items: "항목",
    itemCount: (n: number) => `${n}개`,

    confirmDelete: (name: string) => `"${name}"을(를) 지울까요? 이 ID를 쓰는 노드도 더는 받지 못합니다.`,
    deleteInUse: (users: string) => `다른 와일드카드가 쓰고 있어 지울 수 없습니다: ${users}`,
    confirmDiscardNew: "작성 중인 새 와일드카드를 버리고 나갈까요? 임시 보관한 내용도 지웁니다.",

    saveCanceled: "저장을 취소했습니다.",
    saveUnchanged: "바뀐 내용이 없어 새 버전을 만들지 않았습니다.",
    saveDone: "저장했습니다.",
    saveWarned: (warnings: string) => `저장했지만 경고가 있습니다. ${warnings}`,
    warnings: {
      depth: (name: string, depth: number | undefined) => `${name}: 깊이 ${depth}(상한 16)라 전개가 항상 실패합니다`,
      bundleSize: (name: string) => `${name}: 묶음이 2MB를 넘습니다`,
      weightZero: (name: string) => `${name}: 후보 가중치 합이 0이 됩니다`,
    },
    errors: {
      syntax: (reason: string, item: string) => `문법 오류: ${reason} (항목 ${item})`,
      refNotMine: "내 와일드카드가 아닌 참조가 있습니다. 자동완성에서 골라 가져오세요.",
      cycle: (path: string) => `참조가 순환합니다: ${path}`,
      name: "이름: 1~64자, 앞뒤 공백 없이 써 주세요.",
      nameTaken: "같은 이름의 와일드카드가 이미 있습니다.",
      weightZero: "후보 가중치의 합이 0입니다.",
      schema: (issues: string) => `문서 형식 오류: ${issues}`,
      tooLarge: "문서가 256KB를 넘습니다.",
      loggedOut: "로그인이 풀렸습니다. 다시 로그인해 주세요(내용은 임시 보관되어 있습니다).",
    },

    copyIdHint: "ComfyUI 노드에 붙여 넣을 ID (누르면 복사)",
    copiedId: (id: string) => `ID ${id}를 복사했습니다`,

    oldVersion: (seq: number, latest: number) => `옛 버전 v${seq}을(를) 보고 있습니다(최신 v${latest}). 미리보기의 하위 와일드카드는 지금 최신 기준입니다.`,
    toLatest: "최신으로",
    importedFrom: (link: Slot) => rich`가져옴: ${link("원본")}`,
    favorited: "즐겨찾기됨",
    summary: (min: number, max: number, sep: ReactNode, items: number) => rich`개수 ${min}~${max} · 구분자 ${sep} · 항목 ${items}개`,
  },

  /** 목록 보기의 항목 행 */
  items: {
    label: (n: number) => `항목 ${n}`,
    drag: "끌어서 옮기기 (결과에는 영향 없음)",
    weight: "가중치",
    weightHint: "가중치 (비우면 1)",
    weightSpread: "펼친 항목은 각자의 가중치를 쓴다",
    weightComment: "주석 항목은 뽑히지 않아 가중치를 쓰지 않는다(맨 앞 #를 지우면 다시 쓴다)",
    weightRange: (max: number) => `0~${max} 정수`,
    spread: "펼치기",
    altWeights: "선택지 보기 가중치",
    delete: "항목 삭제",
    add: "항목",
    emptyItem: "(빈 항목)",
    emptyTitle: "아직 항목이 없습니다",
    emptyAction: "여기를 눌러 첫 항목을 입력하세요",
    emptyHint: "한 줄에 하나씩 씁니다. 여러 줄을 한꺼번에 붙여 넣으려면 텍스트 보기를 쓰세요.",
  },

  /** 선택지 보기 가중치 패널 */
  choices: {
    label: "선택지 가중치",
    none: "이 항목에는 고칠 수 있는 선택지가 없습니다(문법 오류가 있으면 먼저 고쳐 주세요).",
    weightRule: "가중치는 0~1,000,000 정수입니다(비우면 1)",
    allZero: "모든 보기를 0으로 하면 저장할 수 없습니다",
    choice: (n: number, depth: number) => `선택지 ${n}${depth > 1 ? ` (${depth}겹)` : ""}`,
    emptyAlt: "(빈 보기)",
    altWeight: (choice: number, alt: number) => `선택지 ${choice} 보기 ${alt} 가중치`,
    help: (code: Slot) => rich`비우면 1. 텍스트에는 ${code("3*보기")}로 들어갑니다.`,
  },

  /** 편집기 칸과 정적 칸: 진단, 자동완성, 호버 */
  editor: {
    label: "편집기",
    fix: "고치기",
    commentTitle: "주석: 결과에 나오지 않는다",
    altWeightTitle: "보기 가중치",
    foreign: {
      comfy: "ComfyUI 강조 (와카아카는 그대로 넘김)",
      lora: "LoRA 등 (와카아카는 그대로 넘김)",
      nai: "NAI 숫자 강조 (와카아카는 그대로 넘김)",
      break: "BREAK (와카아카는 그대로 넘김)",
    },
    /** 칩에 마우스를 올린 상자의 둘째 줄 */
    peekSub: (owner: string, original: string | null | undefined, version: number) => `${owner}${original ? ` · 원작자 ${original}` : ""} · v${version}`,
    examplesLoading: "예시 불러오는 중…",
    examplesNone: "예시 없음",
    tagKeywords: (words: string) => `키워드: ${words}`,
    tagUnderscore: "밑줄 표기입니다",
    tagParens: "괄호가 ComfyUI 가중치로 읽힙니다",
    tagFix: (reasons: string[], expected: string) => `${reasons.join(". ")}. 고치면: ${expected}`,
    oldLineWeight: "텍스트 보기 가중치는 이제 `3* `입니다. `3::`는 글자로 남습니다",
    impactWeight: (written: string) => `와카아카 보기 가중치는 ${written}처럼 씁니다(Impact Pack의 ::는 글자로 남습니다)`,
    spacedWeight: "가중치로 쓰려면 { 나 | 바로 뒤에 공백 없이 붙여 씁니다",
    refNotMine: "내 와일드카드가 아니거나 지워진 참조입니다",
    nameNotMine: (name: string) => `내 와일드카드에 "${name}"이 없습니다. 저장할 때 고릅니다`,
    /** 문법 오류 코드(SPEC 2절) → 설명 */
    syntax: {
      E_UNCLOSED_CHOICE: "닫히지 않은 {",
      E_UNMATCHED_CLOSE: "짝이 없는 }",
      E_UNCLOSED_REF: "닫히지 않은 ${",
      E_REF_EMPTY: "빈 참조",
      E_REF_INVALID: "참조에 쓸 수 없는 글자",
      E_REF_RESERVED: "예약된 문법(매개변수·변수·h:)",
      E_REF_NAME: "이름 참조",
      E_NESTING: "선택지가 64겹을 넘음",
      E_CHOICE_WEIGHT: "보기 가중치는 0~1,000,000 정수(예: 3*)이고, 모든 보기가 0이면 안 됨",
    },
  },

  preview: {
    title: "미리보기",
    randomSeed: "무작위 seed",
    badSeed: "seed는 0 이상 2^64 미만의 정수입니다",
    hoverHint: "결과에 마우스를 올리면 출처를 보여 줍니다",
    errorItem: (item: string) => `(항목 ${item})`,
    /** 전개 오류 코드(SPEC 5절) → 설명 */
    errors: {
      E_UNRESOLVED: "찾을 수 없는 참조가 있습니다",
      E_CYCLE: "참조가 순환합니다",
      E_DEPTH: "깊이 상한(16)을 넘습니다",
      E_BUDGET: "전개 상한(전개 10,000번, 항목·보기 500,000개, 1,000,000자)을 넘습니다",
      E_DOC: "문서 형식 오류",
    },
  },

  /** 오른쪽 패널의 나머지 */
  panels: {
    uses: "사용하는 것",
    usesNone: "다른 와일드카드를 쓰지 않습니다",
    missingRef: (id: string) => `없는 참조 ${id}`,
    seenAbove: "↑ 위에 있음",
    usedBy: "사용되는 곳",
    usedByNone: "이 와일드카드를 쓰는 곳이 없습니다",
    indirect: (depth: number) => `(건너서 ${depth}단계)`,
    versions: "버전 이력",
    latest: "(최신)",
  },

  export: {
    title: "내보내기",
    format: "내보낼 형식",
    copy: "복사",
    notReady: "아직 불러오는 중입니다",
    failed: (code: string) => `변환할 수 없습니다 (${code})`,
    copied: {
      impact: (chars: string) => `Impact Pack 프롬프트를 복사했습니다 (${chars}자)`,
      nai: (chars: string) => `NovelAI 프롬프트를 복사했습니다 (${chars}자)`,
      wakaaka: (chars: string) => `텍스트 보기를 복사했습니다 (${chars}자)`,
    },
    copiedWithWarnings: (copied: string, n: number) => `${copied}. 변환 경고 ${n}개는 내보내기 패널에 있습니다`,
    warningsLabel: "변환 경고",
    help: {
      impact: "Impact Pack 와일드카드 노드의 텍스트 칸에 붙여 넣습니다. 하위 와일드카드를 모두 펼친 한 줄이고, 뽑힐 확률은 같지만 seed가 같아도 결과는 다릅니다.",
      nai: "NovelAI 프롬프트 칸에 붙여 넣습니다. NovelAI의 ||a|b|| 문법에는 중첩과 가중치가 없어서 조합을 펼치고, 가중치만큼 같은 보기를 되풀이합니다.",
      wakaaka: "텍스트 보기 형식(한 줄에 항목 하나, 3* 가중치)입니다. 다른 와일드카드의 텍스트 보기에 붙여 넣을 수 있습니다. # 주석 줄은 빠집니다.",
    },
    /** 변환 경고 코드(core toNaiPrompt) → 설명 */
    naiWarnings: {
      W_PIPE: "NovelAI에는 글자 | 를 적을 수 없어 뽑기 구간 안에서는 그 태그를 뺐습니다(밖에서는 캐릭터 구분으로 읽힙니다)",
      W_BRACKET: "글자 { } [ ] 를 NovelAI가 강조·약화로 읽습니다",
      W_COMFY: "(tag:1.2), <lora:…> 같은 ComfyUI 표기는 NovelAI에 없습니다",
      W_NEWLINE: "줄바꿈을 공백으로 바꿨습니다",
      W_SEP: "구분자의 | 를 쉼표로 바꿨습니다",
      W_ORDER: "모두 뽑는 와일드카드라 순서를 항목 순서로 고정했습니다",
      W_COUNT: "여러 개 뽑기를 나란한 구간으로 바꿔 같은 것이 두 번 나올 수 있습니다",
      W_SAMPLED: "조합이 너무 많아 일부 조합만 무작위로 골라 넣었습니다",
      W_WEIGHT: "가중치 차이가 커서 비율을 어림했습니다",
      W_SIZE: "결과가 2,000자를 넘어 NovelAI의 토큰 한도에 걸릴 수 있습니다",
    },
    /** 변환 경고 코드(core toImpactPrompt) → 설명 */
    impactWarnings: {
      W_PIPE: "글자 | 가 있어 Impact Pack에서 보기가 나뉩니다",
      W_BRACE: "글자 { } 가 Impact Pack에서 \\{ \\} 로 남습니다",
      W_DOLLARS: "$$ 가 Impact Pack 개수 문법과 겹칩니다",
      W_WILDCARD_FILE: "__이름__ 모양을 Impact Pack이 와일드카드 파일로 읽습니다",
      W_NEWLINE: "줄바꿈을 공백으로 바꿨습니다",
      W_SEP: "구분자에 | $$ { } 가 있어 Impact Pack이 다르게 읽습니다",
      W_SIZE: "결과가 100KB를 넘습니다",
    },
  },

  guide: {
    title: "문법 가이드",
    stepsLabel: "단계",
    prev: "이전",
    next: (step: number, total: number) => `다음 (${step}/${total})`,
    spread: "(펼침)",
    count: (min: number, max: number) => `개수 ${min}~${max}`,
    outputsLabel: "결과 예",
    outputsTitle: "결과 예 (seed 0부터)",
    exampleError: (code: string) => `(오류 ${code})`,
    steps: koGuideSteps,
  },
};

/** 문구 파일의 모양. 다른 언어도 이 타입을 따른다 */
export type Messages = typeof ko;
