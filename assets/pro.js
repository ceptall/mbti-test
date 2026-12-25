/* =========================================================
   MBTI 심화 리포트 — 유료(PRO) 레이어
   · 무료 결과 아래 잠금 카드 + 블러 미리보기
   · 잠금 해제 시 유형 × 응답 비율(E/I·S/N·T/F·J/P) 기반 심화 리포트
     - 연애·결혼 심층 (궁합 TOP 3 / 주의 TOP 3 / 갈등 패턴과 화해법)
     - 소비·재테크 딥다이브 (충동소비 트리거 / 저축·투자 스타일)
     - 커리어·협업 (강점 포지션 / 번아웃 신호와 회복법)
     - 나만의 주간 실행 팁
   · PayPal Checkout (JavaScript SDK) $2.99 · 결제 즉시 24시간 이용권
   ========================================================= */
(function (window, document) {
  "use strict";

  const tr = (x) => (window.I18N ? window.I18N.t(x) : x);
  const trf = (x, v) => (window.I18N ? window.I18N.f(x, v) : x);
  const LC = (v) => (window.I18N ? window.I18N.L(v) : v);
  const koMode = () => !window.I18N || window.I18N.lang() === "ko";

  const CONFIG = Object.assign(
    {
      // PayPal Live — Client ID는 공개 값입니다. Secret key는 절대 프론트엔드에 넣지 않습니다.
      clientId: "",
      currency: "USD",
      intent: "capture",
      amount: "2.99",
      priceText: "$2.99",
      // 기간제 이용권 — 결제 완료 시점부터 24시간 (accessDays: 1일) · 이 앱의 심화 리포트만 열림
      accessDays: 1,
      accessHours: 24,
      priceNote: "24시간 이용권 · MBTI 심화 리포트",
      productName: "MBTI 심화 리포트",
      // PayPal 결제창에 표시되는 상품 설명
      itemDesc: "ceptall MBTI Deep Insight Report",
      sdkUrl: "",
      appId: "mbti",
      // 이 앱 전용 이용권 저장 키 (앱끼리 서로 열어 주지 않는다)
      storageKey: "ceptall_pro_purchase_mbti_v1",
      // 예전 '30일 올패스' 공용 기록 — 이미 결제한 이용자 호환용으로 계속 인정
      legacyStorageKey: "ceptall_pro_purchase_v1",
      previewParam: "preview",
      previewValue: "pro",
      dodo: { enabled: false, default: false, payParam: "pay", appCode: "", checkoutUrl: "", verifyUrl: "" },
      payapp: { enabled: false, default: false, payParam: "pay", appId: "", krw: 0, krwText: "", createUrl: "", verifyUrl: "", healthUrl: "", jsUrl: "https://lite.payapp.kr/public/api/v2/payapp-lite.js" }
    },
    window.PAYPAL_CONFIG || {}
  );
  CONFIG.dodo = Object.assign(
    { enabled: false, default: false, payParam: "pay", appCode: "", checkoutUrl: "", verifyUrl: "" },
    CONFIG.dodo || {}
  );
  CONFIG.payapp = Object.assign(
    { enabled: false, default: false, payParam: "pay", appId: "", krw: 0, krwText: "", createUrl: "", verifyUrl: "", healthUrl: "", jsUrl: "https://lite.payapp.kr/public/api/v2/payapp-lite.js" },
    CONFIG.payapp || {}
  );


  const state = {
    preview: false,
    purch: null,
    expired: false,
    type: null,
    ratios: null,
    busy: false
  };

  /* ---------- ceptall 분석: 앱 전환 이벤트(부모 창 트래커로 전달) ---------- */
  const CA_SLUG = "mbti-test";
  function caTrack(kind, label) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: "ceptall-track",
          target_type: kind,
          target: CA_SLUG,
          label: String(label || "").slice(0, 80)
        }, "https://ceptall.co.kr");
      }
    } catch (e) {}
  }

  /* ---------- 유틸 ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round = (v) => Math.round(v);
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function hasBatchim(word) {
    const w = String(word || "").trim();
    if (!w) return false;
    const c = w.charCodeAt(w.length - 1);
    if (c < 0xac00 || c > 0xd7a3) return false;
    return (c - 0xac00) % 28 !== 0;
  }
  function ro(word) { return word + (hasBatchim(word) ? "으로" : "로"); }
  function eun(word) { return word + (hasBatchim(word) ? "은" : "는"); }

  function sync() {
    // iframe 임베드 시 부모 페이지 높이 동기화 (이중 스크롤 방지)
    if (typeof window.ceptallSyncHeight === "function") {
      requestAnimationFrame(function () {
        try { window.ceptallSyncHeight(); } catch (e) {}
      });
    }
  }
  function toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(el._pt);
    el._pt = setTimeout(() => el.classList.remove("on"), 2400);
  }
  function TYPES() { return window.TYPES || {}; }
  function DEEP() { return window.MBTI_DEEP || {}; }

  /* ---------- 결제 기록 · 24시간 이용권 (PayPal) ----------
     · PayPal 주문이 COMPLETED 로 끝나면 바로 이 브라우저에 기록한다.
       { provider:"paypal", orderId, captureId, payerId, status:"COMPLETED",
         amount, currency, product, at, expiresAt }
     · 만료일(expiresAt)은 결제 시각 + accessDays(30)일.
  ------------------------------------------------ */
  function readPurchaseKey(key) {
    if (!key) return null;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || !d.orderId) return null;
      return d;
    } catch (e) {
      return null;
    }
  }
  /* 이 앱 전용 기록을 먼저 보고, 없으면 예전 '30일 올패스' 공용 기록(legacyStorageKey)을 인정한다.
     (공용 기록으로 이미 결제했던 이용자가 잠기지 않도록 — 새 결제는 앱 전용 키에만 저장된다) */
  function loadPurchase() {
    const own = readPurchaseKey(CONFIG.storageKey);
    const legacy = (CONFIG.legacyStorageKey && CONFIG.legacyStorageKey !== CONFIG.storageKey) ? readPurchaseKey(CONFIG.legacyStorageKey) : null;
    if (own && recordValid(own)) return own;
    if (legacy && recordValid(legacy)) return legacy;
    return own || legacy;
  }
  function savePurchase(rec) {
    state.purch = rec;
    state.expired = false;
    try { localStorage.setItem(CONFIG.storageKey, JSON.stringify(rec)); } catch (e) {}
    bridgeMirrorPresent();
  }
  function clearPurchase() {
    state.purch = null;
    try { localStorage.removeItem(CONFIG.storageKey); } catch (e) {}
    bridgeMirrorClear(CONFIG.storageKey);
  }
  // 기간제 이용권 — 저장된 만료 시각이 없으면 결제 시각 + accessDays일
  function recordExpiry(rec) {
    if (!rec) return null;
    if (rec.expiresAt) {
      const t = Date.parse(rec.expiresAt);
      if (!isNaN(t)) return t;
    }
    const at = Date.parse(rec.at || "");
    const days = Number(CONFIG.accessDays);
    if (!isNaN(at) && days > 0) return at + days * 86400000;
    return null;
  }
  function recordValid(rec) {
    if (!rec || !rec.orderId) return false;
    if (rec.status && rec.status !== "COMPLETED") return false;
    const t = recordExpiry(rec);
    return t === null || t > Date.now();
  }
  function expirePurchase() {
    state.purch = null;
    state.expired = true;
    try { localStorage.removeItem(CONFIG.storageKey); } catch (e) {}
    bridgeMirrorClear(CONFIG.storageKey);
  }
  function fmtDay(iso) {
    const t = Date.parse(iso || "");
    if (isNaN(t)) return "";
    const d = new Date(t);
    return d.getFullYear() + "." + ("0" + (d.getMonth() + 1)).slice(-2) + "." + ("0" + d.getDate()).slice(-2);
  }
  function isUnlocked() {
    return !!(state.preview || recordValid(state.purch));
  }

  /* ---------- 부모 도메인(ceptall.co.kr) 이용권 미러 ----------
     iOS Safari ITP 로 이 iframe(제3자)의 localStorage 가 비워지는 것에 대비해,
     24시간 이용권(주문) 기록을 부모 페이지(1차 도메인) localStorage 에도 함께 저장하고 부팅 시 되돌려받는다. */
  var PARENT_SYNC_ORIGIN = "https://ceptall.co.kr";
  var bridgeApplying = false;
  function bridgeOn() { return !!(window.parent && window.parent !== window); }
  function bridgePost(msg) { if (!bridgeOn()) return; try { window.parent.postMessage(msg, PARENT_SYNC_ORIGIN); } catch (e) {} }
  function bridgeKeyList() {
    var out = [CONFIG.storageKey];
    if (typeof legacyKeys === "function") { legacyKeys().forEach(function (k) { if (k) out.push(k); }); }
    else if (CONFIG.legacyStorageKey) { out.push(CONFIG.legacyStorageKey); }
    return out.filter(function (k, i, a) { return k && a.indexOf(k) === i; });
  }
  /* 저장소에 실제로 있는 값만 부모에 밀어 둔다 (빈 이프레임이 부모 미러를 지우지 않도록) */
  function bridgeMirrorPresent() {
    if (bridgeApplying) return;
    try {
      var app = String(CONFIG.appId || "");
      bridgeKeyList().forEach(function (k) {
        var v = null;
        try { v = localStorage.getItem(k); } catch (e) { v = null; }
        if (v !== null && v !== "") bridgePost({ type: "lab-sync-storage", app: app, key: k, value: v });
      });
    } catch (e) {}
  }
  /* 해제·만료처럼 이 앱 전용 기록을 지웠을 때는 부모 미러에서도 지운다 */
  function bridgeMirrorClear(key) {
    if (bridgeApplying) return;
    try { bridgePost({ type: "lab-sync-storage", app: String(CONFIG.appId || ""), key: String(key || CONFIG.storageKey), value: null }); } catch (e) {}
  }
  function bridgeRequest() {
    try { bridgePost({ type: "lab-req-storage", app: String(CONFIG.appId || ""), keys: bridgeKeyList() }); } catch (e) {}
  }
  function bridgePickIncoming(cur, incoming) {
    /* 로컬에 이미 기록이 있으면 로컬 우선. 로컬이 없거나 만료·손상이면 부모 기록을 쓴다. */
    if (!incoming || !incoming.orderId) return false;
    if (!cur || !cur.orderId) return true;
    var curValid = recordValid(cur);
    var newValid = recordValid(incoming);
    if (curValid && !newValid) return false;
    if (!curValid && newValid) return true;
    return (recordExpiry(incoming) || 0) > (recordExpiry(cur) || 0);
  }
  function bridgeApply(data) {
    if (!data || typeof data !== "object") return;
    var changed = false;
    var keys = bridgeKeyList();
    bridgeApplying = true;
    try {
      Object.keys(data).forEach(function (k) {
        if (keys.indexOf(k) < 0) return;
        var v = data[k];
        if (typeof v !== "string" || !v) return;
        var incoming = null;
        try { incoming = JSON.parse(v); } catch (e) { incoming = null; }
        if (!incoming || !incoming.orderId) return;
        var curRaw = null;
        try { curRaw = localStorage.getItem(k); } catch (e) { curRaw = null; }
        if (curRaw === v) return;
        var cur = null;
        try { cur = curRaw ? JSON.parse(curRaw) : null; } catch (e) { cur = null; }
        if (!bridgePickIncoming(cur, incoming)) return;
        try { localStorage.setItem(k, v); changed = true; } catch (e) {}
      });
    } finally { bridgeApplying = false; }
    if (!changed) return;
    var had = isUnlocked();
    state.purch = loadPurchase();
    if (state.purch) {
      var exp = recordExpiry(state.purch);
      if (exp !== null && exp <= Date.now()) { state.purch = null; state.expired = true; }
    }
    if (state.type || state.id || state.tarot || state.saju) rerender();
    if (!had && isUnlocked()) { try { toast(pt("opened")); } catch (e) {} }
  }
  window.addEventListener("message", function (e) {
    if (e.origin !== PARENT_SYNC_ORIGIN) return;
    var d = e.data;
    if (!d || typeof d !== "object" || d.type !== "lab-storage") return;
    if (String(d.app) !== String(CONFIG.appId || "")) return;
    bridgeApply(d.data);
  });

  /* =========================================================
     축 · 유형 해석 테이블
     ========================================================= */
  const AXES_SRC = [
    { key: "EI", a: "E", b: "I", an: "외향", bn: "내향", label: "에너지 방향", mid: "사람에 따라 두 방식을 오가요. 컨디션이 나쁜 날은 혼자 있는 쪽으로 기울어요." },
    { key: "SN", a: "S", b: "N", an: "감각", bn: "직관", label: "정보 수집", mid: "사실과 가능성을 같이 봐요. 설명할 때 사례와 전망을 함께 말하면 힘이 생겨요." },
    { key: "TF", a: "T", b: "F", an: "사고", bn: "감정", label: "판단 기준", mid: "논리와 마음을 함께 저울질해요. 어려운 결정일수록 한 번 더 물어보세요." },
    { key: "JP", a: "J", b: "P", an: "계획", bn: "즉흥", label: "생활 양식", mid: "계획과 즉흥을 섞어 써요. 큰 일정만 정하고 작은 건 열어두면 잘 맞아요." }
  ];

  // 궁합 계산 문구 — 같은 축 / 다른 축이 관계에서 하는 일
  const PAIR_SRC = {
    EI: {
      same: "E/I가 같아 말의 속도와 사람을 대하는 방식이 비슷하고",
      diff: "E/I가 갈려 한 사람이 채우는 에너지를 다른 사람이 비워주고",
      sameRisk: "둘 다 말하는 쪽이라 서로의 이야기를 끝까지 듣는 연습이 필요해요.",
      diffRisk: "약속 다음 날의 '혼자 있는 시간'을 미리 정해두지 않으면 서운함이 생겨요."
    },
    SN: {
      same: "S/N이 같아 세상을 보는 결이 비슷하고",
      diff: "S/N이 갈려 한 사람이 놓친 걸 다른 사람이 잡아주고",
      sameRisk: "새로운 시도가 잘 안 생기니 한 달에 한 번은 낯선 걸 해보세요.",
      diffRisk: "같은 말을 서로 다르게 이해해요. 결론을 '이번 주에 뭘 할지'로 닫으면 줄어들어요."
    },
    TF: {
      same: "T/F가 같아 판단의 결이 같고",
      diff: "T/F가 갈려 결정이 논리나 감정 한쪽으로 쏠리지 않고",
      sameRisk: "서운함이 해결되지 않은 채 쌓이기 쉬워요. 한 번은 감정부터 물어보세요.",
      diffRisk: "해결책과 공감 사이에서 자주 엇갈려요. '해결책 줄까, 들어줄까' 한마디면 대부분 풀려요."
    },
    JP: {
      same: "J/P가 같아 생활 리듬이 맞고",
      diff: "J/P가 갈려 계획과 즉흥이 서로의 빈 시간을 메워주고",
      sameRisk: "계획이 틀어지면 둘 다 예민해져요. 여유 시간을 꼭 넣으세요.",
      diffRisk: "정하는 사람과 미루는 사람이 고정되면 불만이 쌓여요. 역할을 번갈아 맡으세요."
    }
  };

  // 갈등 장면과 화해법 (축이 갈릴 때 가장 자주 나오는 장면)
  const CONFLICT_SRC = {
    EI: {
      scene:
        "약속이 끝난 뒤 '오늘은 집에 가고 싶어'가 '너랑 있기 싫어'로 들려요. 한 사람은 사람을 만나 풀고, 다른 사람은 혼자 있어야 풀리니까요. 이때 상대가 붙잡으면 둘 다 지쳐요.",
      fix: "다음 약속을 잡을 때 '이번 주는 혼자 충전하는 날 하루 필요해'를 미리 말해두기."
    },
    SN: {
      scene:
        "당신이 '이거 좋을 것 같아'라고 하면 상대는 '그래서 얼마야?'부터 물어요. 한 사람은 가능성을, 다른 사람은 조건을 먼저 보니까요. 같은 말을 하면서 서로 다른 부분을 듣고 있어요.",
      fix: "아이디어는 한 번에 하나만, 예산과 날짜를 붙여서 꺼내기."
    },
    TF: {
      scene:
        "힘들다는 말에 '그럼 이렇게 해보면 되지'가 나가면 상대는 위로를 못 받았다고 느껴요. 해결이 먼저인 사람과 공감이 먼저인 사람의 차이인데, 두 사람 다 틀리지 않았어요.",
      fix: "고치기 전에 '많이 속상했겠다' 한 문장 먼저. 그다음에 해결책."
    },
    JP: {
      scene:
        "출발 30분 전에 짐을 싸는 사람과 전날 밤에 다 싸는 사람이 만나면 기다리는 쪽이 먼저 지쳐요. 미루는 쪽은 '충분했다'고 생각하고, 챙기는 쪽은 '또 나만'이라고 느껴요.",
      fix: "여행 전날 밤 9시를 '같이 체크하는 시간'으로 고정하기."
    }
  };

  // 응답 비율 해석 (경계선 / 강한 편향)
  const LETTER_SRC = {
    E: {
      core: "사람과 말로 에너지를 채우는 쪽",
      strong: "E가 강한 편이에요. 혼자 있는 시간이 길어지면 답답해지고, 사람을 만나면 말이 먼저 나와요. 상대에게는 '지금은 좀 조용히 할게'를 말로 알려주는 게 필요해요.",
      border: "E가 경계선이에요. 사람을 만나면 충전되지만 하루 이틀이면 방전되는 양방향형이에요. 약속을 몰아넣지 말고 사이사이 빈 날을 두세요."
    },
    I: {
      core: "혼자만의 시간으로 에너지를 채우는 쪽",
      strong: "I가 강한 편이에요. 연락이 조금 끊겨도 관계가 멀어졌다고 생각하지 않아요. 반대로 상대는 멀어졌다고 느낄 수 있어서, 이유를 붙여 알려주는 습관이 필요해요.",
      border: "I가 경계선이에요. 좋아하는 사람과는 오래 이야기하지만 끝나면 혼자 있어야 해요. '다음 날은 혼자'를 미리 알려두면 서운함이 줄어요."
    },
    S: {
      core: "지금 보이는 사실과 경험을 믿는 쪽",
      strong: "S가 강한 편이에요. 말이 구체적이고 현실적이에요. 다만 '왜?'를 먼저 묻는 사람에게는 답답하게 보일 수 있어요.",
      border: "S가 경계선이에요. 경험과 가능성을 같이 봐요. 설명할 때 사실 다음에 '그래서 이렇게 될 것 같아'를 붙이면 설득력이 올라가요."
    },
    N: {
      core: "가능성과 이면의 의미를 먼저 보는 쪽",
      strong: "N이 강한 편이에요. 아이디어가 빠르고 연결이 잘 돼요. 다만 구체적인 숫자와 일정을 붙이지 않으면 말이 공중에 떠요.",
      border: "N이 경계선이에요. 직관과 현실을 같이 봐요. 결정할 때 '지금 할 수 있는 한 가지'로 좁히면 실행이 빨라져요."
    },
    T: {
      core: "논리와 효율로 판단하는 쪽",
      strong: "T가 강한 편이에요. 문제를 정확히 짚어요. 다만 그 정확함이 상대에게는 차갑게 들리니, 결론 전에 한 문장을 더 붙이세요.",
      border: "T가 경계선이에요. 논리와 마음 사이를 오가요. 결정이 어려울 때 '누가 상처받는가'를 기준으로 삼으면 빨라져요."
    },
    F: {
      core: "사람의 마음과 관계로 판단하는 쪽",
      strong: "F가 강한 편이에요. 분위기를 잘 읽어요. 다만 상대의 기분을 너무 떠안아서 내 감정을 나중에 알게 되는 일이 많아요.",
      border: "F가 경계선이에요. 공감과 효율을 같이 봐요. '지금은 위로가 필요해'를 말해두면 판단이 편해져요."
    },
    J: {
      core: "미리 정해야 편한 쪽",
      strong: "J가 강한 편이에요. 계획이 있으면 마음이 놓여요. 다만 계획이 틀어지는 걸 견디기 어려우니 여유 시간을 일부러 넣어두세요.",
      border: "J가 경계선이에요. 정하는 걸 좋아하지만 융통성도 있어요. 큰 일정만 정하고 작은 건 열어두면 훨씬 편해요."
    },
    P: {
      core: "열어둬야 편한 쪽",
      strong: "P가 강한 편이에요. 즉흥적으로 잘 대응해요. 다만 미루는 습관이 기회를 놓치게 하니, 마감만 먼저 달력에 박아두세요.",
      border: "P가 경계선이에요. 계획과 즉흥 사이예요. '언제까지'만 정하고 방법은 자유롭게 두면 잘 돼요."
    }
  };

  // 요일별 실행 (J/P·E/I·S/N·T/F 로 갈리는 문장)
  const WEEKDAY_SRC = {
    mon: {
      label: "월",
      J: "이번 주 약속과 마감을 달력에 먼저 박기",
      P: "이번 주에 꼭 끝낼 일 하나만 정하기"
    },
    tue: {
      label: "화",
      E: "오래 연락 안 한 사람 한 명에게 먼저 연락하기",
      I: "미뤄둔 답장 하나를 짧게 정리하기"
    },
    wed: {
      label: "수",
      S: "고정 지출 3개를 열어 실제 금액 확인하기",
      N: "미뤄둔 아이디어 하나를 한 문장으로 적기"
    },
    thu: {
      label: "목",
      T: "고치고 싶은 것을 사실만으로 한 번 말해보기",
      F: "고마웠던 일 하나를 이유까지 붙여 전하기"
    }
  };

  /* =========================================================
     궁합 계산
     ========================================================= */
  function scorePair(base, other) {
    const t = TYPES()[other];
    const tb = TYPES()[base];
    if (!t) return null;
    const at = (code, i) => code.charAt(i);
    const same = (i) => at(base, i) === at(other, i);

    let s = 40;
    s += same(1) ? 20 : -12; // S/N
    s += same(3) ? 12 : -6; // J/P
    s += same(0) ? 3 : 7; // E/I
    s += same(2) ? 3 : 7; // T/F
    // 무료 결과에서 손수 고른 궁합·주의 궁합을 존중해서 가산·감산
    if (((t.best) || []).indexOf(base) >= 0) s += 12;
    if (((tb && tb.best) || []).indexOf(other) >= 0) s += 8;
    if (((t.worst) || []).indexOf(base) >= 0) s -= 14;
    if (((tb && tb.worst) || []).indexOf(other) >= 0) s -= 10;

    // 이유에 쓸 축 2개 고르기 (같은 점과 다른 것을 하나씩)
    const order = { SN: 0, TF: 1, JP: 2, EI: 3 };
    const sameAxes = AXES.filter((a, i) => same(i)).sort((x, y) => order[x.key] - order[y.key]);
    const diffAxes = AXES.filter((a, i) => !same(i)).sort((x, y) => order[x.key] - order[y.key]);
    const picks = [];
    if (sameAxes[0]) picks.push({ ax: sameAxes[0], same: true });
    if (diffAxes[0]) picks.push({ ax: diffAxes[0], same: false });

    const loveT = (t.love && t.love.t) || "";
    const why = picks
      .map((p) => (p.same ? PAIR[p.ax.key].same : PAIR[p.ax.key].diff))
      .join(" ") + tr(" 잘 맞아요.") +
      (loveT
        ? (koMode()
          ? " " + other + "는 " + loveT + (hasBatchim(loveT) ? "이에요." : "예요.")
          : trf(" {code}는 {text}이에요.", { code: other, text: loveT }))
        : "");
    return {
      code: other, score: clamp(s, 25, 97), why: why, nick: t.nick,
      diffKeys: diffAxes.map((a) => a.key),
      sameKey: sameAxes[0] ? sameAxes[0].key : ""
    };
  }

  function compatLists(base) {
    const all = Object.keys(TYPES()).filter((c) => c !== base);
    const rows = all.map((c) => scorePair(base, c)).filter(Boolean);
    rows.sort((x, y) => y.score - x.score || (x.code < y.code ? -1 : 1));
    const top = rows.slice(0, 3);
    const warn = rows.slice(-3).reverse();
    return { top: top, warn: warn, rows: rows };
  }

  /* =========================================================
     유형 × 응답 비율 → 리포트 데이터
     ========================================================= */
  function demoRatios(code) {
    const out = [];
    AXES.forEach(function (ax, i) {
      const win = code[i];
      const pct = 64 + ((code.charCodeAt(i) * 7 + i * 13) % 19);
      const a = win === ax.a ? pct : 100 - pct;
      const b = 100 - a;
      out.push({ ax: { a: ax.a, b: ax.b, an: ax.an, bn: ax.bn }, a: a, b: b, win: win, pct: pct, demo: true });
    });
    return out;
  }

  function pctOf(ratios, key) {
    if (!ratios) return null;
    for (let i = 0; i < ratios.length; i++) {
      const r = ratios[i];
      if (r.ax.a + r.ax.b === key || r.ax.a === key[0]) return r.pct;
    }
    return null;
  }

  // 특정 글자(E/S/T/J …)가 차지하는 비율
  function shareOf(ratios, letter) {
    if (!ratios) return null;
    for (let i = 0; i < ratios.length; i++) {
      const r = ratios[i];
      if (r.ax.a === letter) return r.win === r.ax.a ? r.pct : 100 - r.pct;
      if (r.ax.b === letter) return r.win === r.ax.b ? r.pct : 100 - r.pct;
    }
    return null;
  }

  function indices(deep, ratios) {
    const d = deep.idx || { exp: 50, rec: 50, plan: 50, burn: 50 };
    const E = shareOf(ratios, "E"), S = shareOf(ratios, "S"), T = shareOf(ratios, "T"), J = shareOf(ratios, "J");
    if (E == null) return { exp: d.exp, rec: d.rec, plan: d.plan, burn: d.burn };
    const F = 100 - T, N = 100 - S;
    return {
      exp: clamp(round(d.exp + (E - 50) * 0.24 + (F - 50) * 0.16), 8, 98),
      rec: clamp(round(d.rec + (F - 50) * 0.1 + (J - 50) * 0.08 + 3), 8, 98),
      plan: clamp(round(d.plan + (J - 50) * 0.45), 8, 98),
      burn: clamp(round(d.burn + (50 - E) * 0.14 + (N - 50) * 0.12), 8, 98)
    };
  }

  const METER_SRC = [
    { k: "exp", label: "관계 표현력", tone: "good", hi: "표현이 빠른 편", mid: "표현은 상황따라", lo: "마음에 오래 담아두는 편" },
    { k: "rec", label: "갈등 회복력", tone: "good", hi: "다툰 뒤 빨리 돌아오는 편", mid: "회복에 하루쯤 필요", lo: "한 번 상하면 오래 가는 편" },
    { k: "plan", label: "소비 계획성", tone: "good", hi: "계획대로 쓰는 편", mid: "반은 계획, 반은 기분", lo: "그때그때 쓰는 편" },
    { k: "burn", label: "번아웃 위험", tone: "warn", hi: "지금 신호가 큰 편", mid: "중간 정도", lo: "아직 여유 있음" }
  ];

  // 언어가 바뀌면 해석 테이블도 다시 번역한다
  var AXES = LC(AXES_SRC), PAIR = LC(PAIR_SRC), CONFLICT = LC(CONFLICT_SRC),
    LETTER = LC(LETTER_SRC), WEEKDAY = LC(WEEKDAY_SRC), METER = LC(METER_SRC);
  function relocalize() {
    AXES = LC(AXES_SRC); PAIR = LC(PAIR_SRC); CONFLICT = LC(CONFLICT_SRC);
    LETTER = LC(LETTER_SRC); WEEKDAY = LC(WEEKDAY_SRC); METER = LC(METER_SRC);
  }

  function meterVerdict(m, v) {
    if (v >= 68) return m.hi;
    if (v >= 42) return m.mid;
    return m.lo;
  }

  function metersHTML(idx) {
    return '<div class="pro-meters">' + METER.map(function (m) {
      const v = idx[m.k];
      return '<div class="pro-meter ' + (m.tone === "warn" ? "is-warn" : "") + '">' +
        '<div class="pm-top"><span>' + m.label + '</span><b>' + v + '</b></div>' +
        '<div class="bar"><i data-w="' + v + '" style="width:0"></i></div>' +
        '<em>' + meterVerdict(m, v) + '</em></div>';
    }).join("") + "</div>";
  }

  /* =========================================================
     리포트 HTML
     ========================================================= */
  function secTitle(no, text, sub) {
    return '<div class="pro-sec-title"><b>' + no + '</b><span>' + text + (sub ? '<i>' + sub + '</i>' : '') + '</span></div>';
  }

  function summaryHTML(code, deep, ratios, idx) {
    const t = TYPES()[code];
    const ratioLine = ratios
      ? ratios.map((r) => r.ax.an + " " + (r.win === r.ax.a ? r.pct : 100 - r.pct) + "% · " + r.ax.bn + " " + (r.win === r.ax.b ? r.pct : 100 - r.pct) + "%").join(" / ")
      : tr("응답 기록 없이 유형으로만 만든 리포트");
    return secTitle("01", tr("한 장 요약"), tr("지금 상태")) +
      '<div class="pro-card">' +
      '<div class="pro-sumbox"><b class="pro-code">' + code + '</b>' +
      '<div><b>' + esc(t.nick) + '</b><span>' + esc(ratioLine) + '</span></div></div>' +
      '<p>' + esc(deep.tag) + '</p>' +
      metersHTML(idx) +
      (!ratios ? '<div class="pro-tip" style="margin-top:12px"><span class="ti">ℹ️</span><span>' + tr("응답 기록 없이 유형만으로 만든 리포트예요. 12문항을 다시 풀면 <b>비율 기반 해석</b>까지 함께 나와요.") + '</span></div>' : "") +
      "</div>";
  }

  function faceOf(code) {
    const t = TYPES()[code];
    if (!t || !window.Illust) return "";
    try {
      return window.Illust.charArt(Object.assign({ crop: true }, t.art));
    } catch (e) {
      return "";
    }
  }

  // 카드마다 다른 축을 짚어 주려고 순위로 축을 돌려 쓴다
  function pickAxis(r, rank) {
    const diffs = (r.diffKeys && r.diffKeys.length) ? r.diffKeys : null;
    if (diffs) return { key: diffs[(rank - 1) % diffs.length], diff: true };
    return { key: r.sameKey || "TF", diff: false };
  }

  function compatRow(r, rank, isWarn, tip) {
    const t = TYPES()[r.code];
    const pick = pickAxis(r, rank);
    const p = PAIR[pick.key] || PAIR.TF;
    const c = CONFLICT[pick.key] || CONFLICT.TF;
    return '<div class="pc-row' + (isWarn ? " is-warn" : "") + '">' +
      '<div class="pc-top"><span class="pc-rank">' + rank + '</span>' +
      '<span class="pc-face">' + faceOf(r.code) + '</span>' +
      '<b>' + r.code + '</b>' +
      '<span class="pc-nick">' + esc(t ? t.nick : "") + '</span><span class="pc-score">' + r.score + '</span></div>' +
      '<div class="pc-bar"><i style="width:' + r.score + '%"></i></div>' +
      (t && t.line ? '<p class="pc-meta">“' + esc(t.line) + '”</p>' : "") +
      (isWarn
        ? '<p class="pc-bad">' + esc(pick.diff ? p.diffRisk : p.sameRisk) + '</p>' +
          '<p class="pc-fix">' + tr("이렇게 하면 덜 부딪혀요") + ' — ' + esc(c.fix) + '</p>'
        : '<p>' + esc(r.why) + '</p>' +
          '<p class="pc-risk">' + esc(pick.diff ? p.diffRisk : p.sameRisk) + '</p>' +
          (tip ? '<p class="pc-tip"><b>💬 ' + tr("실제 소통 팁") + '</b>' + esc(tip) + '</p>' : '')) +
      "</div>";
  }

  function loveHTML(code, deep, ratios) {
    const lv = deep.love || {};
    // 가장 강하게 기운 축을 갈등 장면으로 쓴다 (그 쪽에서 부딪히기 쉬움)
    let gap = null;
    let gapPct = -1;
    AXES.forEach(function (ax) {
      const p = pctOf(ratios, ax.key);
      if (p != null && p > gapPct) { gapPct = p; gap = ax.key; }
    });
    const cf = CONFLICT[gap || "TF"];

    return secTitle("02", tr("연애 · 결혼 심층"), tr("심리와 갈등")) +
      '<div class="pro-card"><h4><span class="ico">💗</span>' + tr("연애 심리 깊이 보기") + '</h4>' +
      (lv.psych ? '<p>' + esc(lv.psych) + '</p>' : '') +
      '<div class="pro-tip" style="margin-top:11px"><span class="ti">🔍</span><span><b>' + tr("내 연애의 반복 패턴") + '</b><br>' + esc(lv.pattern) + '</span></div>' +
      '<div class="pro-tip" style="margin-top:7px"><span class="ti">💡</span><span><b>' + tr("상대가 서운해하는 지점") + '</b><br>' + esc(lv.blind) + '</span></div>' +
      (lv.conflict ? '<div class="pro-tip" style="margin-top:7px"><span class="ti">🌩</span><span><b>' + tr("갈등 패턴과 화해법") + '</b><br>' + esc(lv.conflict) + '</span></div>' : '') +
      "</div>" +

      '<div class="pro-card"><h4><span class="ico">⚡</span>' + tr("이 순간에 갈등이 터져요") + '</h4>' +
      '<ul class="pro-trig">' + (lv.triggers || []).map((x, i) => '<li><span class="tri-no">' + (i + 1) + '</span><span>' + esc(x) + '</span></li>').join("") + '</ul>' +
      '<p style="margin-top:12px">' + esc(cf.scene) + '</p>' +
      "</div>" +

      '<div class="pro-card"><h4><span class="ico">🛠</span>' + tr("화해 3단계") + '</h4>' +
      '<ul class="pro-steps">' + (lv.repair || []).map((x) => '<li>' + esc(x) + '</li>').join("") + '</ul>' +
      '<div class="pro-tip"><span class="ti">🛠</span><span><b>' + tr("화해 문장") + '</b><br>' + esc(lv.reconcile) + '</span></div>' +
      '<div class="pro-tip" style="margin-top:7px"><span class="ti">✅</span><span><b>' + tr("다음에 이렇게") + '</b><br>' + esc(cf.fix) + '</span></div>' +
      "</div>" +

      '<div class="pro-card"><h4><span class="ico">🏠</span>' + tr("같이 살게 된다면") + '</h4>' +
      '<p>' + esc(lv.marriage) + '</p></div>';
  }

  function compatHTML(code, deep) {
    const lists = compatLists(code);
    const tips = deep.pairTips || {};
    return secTitle("03", tr("잘 맞는 유형 TOP 3"), tr("궁합과 소통")) +
      '<div class="pro-card"><p class="pro-lead">' + tr("응답 비율과 유형 조합으로 계산한 순서예요. 궁합 지수가 높을수록 부딪힘이 적고, 낮을수록 배울 게 많아요.") + '</p>' +
      '<div class="pro-compat">' + lists.top.map((r, i) => compatRow(r, i + 1, false, tips[r.code] || "")).join("") + "</div>" +
      "</div>" +

      '<div class="pro-card"><h4><span class="ico">⚠️</span>' + tr("주의할 유형 TOP 3") + '</h4>' +
      '<p class="pro-lead">' + tr("나쁜 궁합이 아니라, 설명 없이 지나가면 서로 상처가 되는 조합이에요. 아래 문장만 기억하면 훨씬 편해져요.") + '</p>' +
      '<div class="pro-compat">' + lists.warn.map((r, i) => compatRow(r, i + 1, true, "")).join("") + "</div>" +
      "</div>";
  }

  function moneyHTML(deep) {
    const m = deep.money || {};
    return secTitle("04", tr("소비 · 재테크 딥다이브"), tr("새는 곳 찾기")) +
      '<div class="pro-card"><h4><span class="ico">🎯</span>' + tr("충동소비 트리거") + '</h4>' +
      '<ul class="pro-trig">' + (m.trigger || []).map((x, i) =>
        '<li><span class="tri-no">' + (i + 1) + '</span><span>' + esc(x) + '</span></li>').join("") + "</ul>" +
      '<p style="margin-top:12px">' + esc(m.style) + '</p></div>' +

      '<div class="pro-card"><h4><span class="ico">🪤</span>' + tr("지출 함정 TOP 3") + '</h4>' +
      '<ul class="pro-trig">' + (m.traps || []).map((x, i) =>
        '<li><span class="tri-no">' + (i + 1) + '</span><span>' + esc(x) + '</span></li>').join("") + "</ul></div>" +

      '<div class="pro-card"><h4><span class="ico">🧾</span>' + tr("돈이 새는 지점") + '</h4>' +
      '<p>' + esc(m.leak) + '</p>' +
      '<div class="pro-tip" style="margin-top:11px"><span class="ti">📌</span><span><b>' + tr("이번 달 규칙") + '</b><br>' + esc(m.rule) + '</span></div></div>' +

      '<div class="pro-card"><h4><span class="ico">🏦</span>' + tr("나에게 맞는 저축 · 투자") + '</h4>' +
      '<div class="pro-cell"><b>' + tr("저축") + '</b><p>' + esc(m.save) + '</p></div>' +
      '<div class="pro-cell"><b>' + tr("투자") + '</b><p>' + esc(m.invest) + '</p></div>' +
      '<p class="pro-fine" style="margin-top:10px">' + tr("※ 투자 정보는 일반적인 성향 안내이며, 종목 추천이나 수익 보장이 아니에요.") + '</p></div>' +

      '<div class="pro-card"><h4><span class="ico">🧺</span>' + tr("매달 지키는 재테크 습관") + '</h4>' +
      '<div class="pro-fix">' + (m.habits || []).map((x) =>
        '<div><span class="ti">✓</span><span>' + esc(x) + '</span></div>').join("") + '</div></div>';
  }

  function workHTML(deep) {
    const w = deep.work || {};
    return secTitle("05", tr("커리어 · 협업"), tr("강점과 소진")) +
      '<div class="pro-card"><h4><span class="ico">🧭</span>' + tr("강점 포지션") + '</h4>' +
      '<p>' + esc(w.position) + '</p>' +
      '<p style="margin-top:9px">' + esc(w.role) + '</p></div>' +

      '<div class="pro-card"><h4><span class="ico">🧩</span>' + tr("일하는 방식") + '</h4>' +
      '<p>' + esc(w.style || "") + '</p>' +
      '<div class="pro-tip" style="margin-top:11px"><span class="ti">🤝</span><span><b>' + tr("협업 처방전") + '</b></span></div>' +
      '<ul class="pro-trig" style="margin-top:7px">' + (w.collab || []).map((x, i) =>
        '<li><span class="tri-no">' + (i + 1) + '</span><span>' + esc(x) + '</span></li>').join("") + '</ul></div>' +

      '<div class="pro-card"><h4><span class="ico">🤝</span>' + tr("협업에서 부딪히는 지점") + '</h4>' +
      '<p>' + esc(w.friction) + '</p>' +
      '<div class="pro-tip" style="margin-top:11px"><span class="ti">🌱</span><span><b>' + tr("다음 단계") + '</b><br>' + esc(w.growth) + '</span></div></div>' +

      '<div class="pro-card"><h4><span class="ico">🔋</span>' + tr("번아웃 신호와 회복법") + '</h4>' +
      '<p class="pro-lead">' + tr("아래 신호가 2개 이상 보이면, 지금은 성과보다 회복이 먼저예요.") + '</p>' +
      '<ul class="pro-signal">' + (w.burnout || []).map((x) =>
        '<li><span>⚠️</span><span>' + esc(x) + '</span></li>').join("") + "</ul>" +
      '<div class="pro-fix">' + (w.recover || []).map((x) =>
        '<div><span class="ti">✓</span><span>' + esc(x) + '</span></div>').join("") + "</div></div>";
  }

  /* ---------- 오늘 · 이번 주 실천 체크리스트 ---------- */
  const CHECK_KEY = "ceptall_mbti_checklist_v1";
  function loadChecks() {
    try { return JSON.parse(localStorage.getItem(CHECK_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function saveCheck(id, on) {
    try {
      const d = loadChecks();
      if (on) d[id] = 1; else delete d[id];
      localStorage.setItem(CHECK_KEY, JSON.stringify(d));
    } catch (e) {}
  }
  function chkListHTML(code, kind, title, items) {
    const done = loadChecks();
    return '<div class="pro-chk-group"><b class="pcg-t">' + esc(title) + '</b>' +
      '<ul class="pro-chk">' + (items || []).map(function (x, i) {
        const id = code + ":" + kind + ":" + i;
        const on = !!done[id];
        return '<li><button type="button" class="pro-chk-item' + (on ? " is-done" : "") + '" data-pro-check="' + esc(id) + '" aria-pressed="' + (on ? "true" : "false") + '">' +
          '<span class="chk-box">' + (on ? "✓" : "") + '</span><span>' + esc(x) + '</span></button></li>';
      }).join("") + '</ul></div>';
  }

  function checklistHTML(code, deep) {
    const days = [
      { k: "mon", pick: code[3] },
      { k: "tue", pick: code[0] },
      { k: "wed", pick: code[1] },
      { k: "thu", pick: code[2] }
    ];
    const rows = days.map(function (d) {
      const w = WEEKDAY[d.k];
      return '<div class="pw-row"><span class="pw-day">' + w.label + '</span><span>' + esc(w[d.pick]) + '</span></div>';
    });
    rows.push('<div class="pw-row"><span class="pw-day">' + tr("금") + '</span><span>' + (koMode() ? esc(deep.money.trigger[0]) + tr(" 결제는 이번 주 한 번만") : trf("{t} — only one purchase this week", { t: esc(deep.money.trigger[0]) })) + '</span></div>');
    rows.push('<div class="pw-row"><span class="pw-day">' + tr("토") + '</span><span>' + tr("서운함을 참지 말고 한 번은 말로 꺼내기") + '</span></div>');
    rows.push('<div class="pw-row"><span class="pw-day">' + tr("일") + '</span><span>' + esc(deep.work.recover[0]) + '</span></div>');
    const ck = deep.checklist || {};

    return secTitle("06", tr("오늘 · 이번 주 실천 체크리스트"), tr("체크리스트")) +
      '<div class="pro-card">' +
      chkListHTML(code, "today", tr("오늘 바로"), ck.today) +
      chkListHTML(code, "week", tr("이번 주 안에"), ck.week) +
      '<p class="pro-fine" style="margin-top:9px">' + tr("체크한 항목은 이 브라우저에 저장돼요") + '</p></div>' +
      '<div class="pro-card"><h4><span class="ico">📅</span>' + tr("요일별 한 줄") + '</h4>' +
      '<div class="pro-week">' + rows.join("") + '</div></div>';
  }

  function axisHTML(ratios) {
    if (!ratios) return "";
    const rows = ratios.map(function (r) {
      const L = LETTER[r.win];
      const meta = AXES.filter((a) => a.a === r.ax.a)[0] || {};
      const note = r.pct >= 80 ? L.strong : r.pct <= 62 ? L.border : (koMode() ? L.core + "예요. " + (meta.mid || "") : trf("{core}. {mid}", { core: L.core, mid: meta.mid || "" }));
      const other = r.win === r.ax.a ? r.ax.b : r.ax.a;
      const otherPct = 100 - r.pct;
      return '<div class="pro-axis">' +
        '<div class="pa-top"><b>' + r.win + '</b><span>' + esc(r.win === r.ax.a ? r.ax.an : r.ax.bn) + ' ' + r.pct + '%</span><span class="pa-other">' + other + ' ' + otherPct + '%</span></div>' +
        '<div class="pa-bar"><i style="width:' + r.pct + '%"></i></div>' +
        '<p>' + esc(note) + '</p></div>';
    }).join("");
    return secTitle("07", tr("축 정밀 해석"), tr("응답 비율")) +
      '<div class="pro-card"><p class="pro-lead">' + tr("같은 유형이라도 비율이 다르면 사람이 달라요. 80% 이상은 강한 편향, 62% 이하는 경계선으로 읽었어요.") + '</p>' + rows + "</div>";
  }

  function reportHTML(code, ratios) {
    const t = TYPES()[code];
    const deep = DEEP()[code];
    if (!t || !deep) return '<div class="pro-card"><p>' + tr("리포트 데이터를 찾지 못했어요. 페이지를 새로고침해 주세요.") + '</p></div>';
    const idx = indices(deep, ratios);
    const devNote = ratios && ratios[0] && ratios[0].demo
      ? '<div class="pro-tip" style="margin-bottom:12px"><span class="ti">🧪</span><span>' + tr("미리보기용 예시 응답 비율로 만든 리포트예요. 실제 방문자에게는 본인 응답으로 계산됩니다.") + '</span></div>' 
      : "";
    return devNote +
      '<div class="pro-wrap">' +
      summaryHTML(code, deep, ratios, idx) +
      loveHTML(code, deep, ratios) +
      compatHTML(code, deep) +
      moneyHTML(deep) +
      workHTML(deep) +
      checklistHTML(code, deep) +
      axisHTML(ratios) +
      '<p class="pro-fine">' + tr("MBTI는 공식 심리검사가 아니라 재미로 보는 성격 유형이에요. 이 리포트는 응답과 유형을 바탕으로 만든 참고용 해석입니다.") + '</p>' +
      "</div>";
  }

  /* =========================================================
     잠금 카드 · 블러 미리보기 · 해제 배너
     ========================================================= */
  function truncate(str, n) {
    const s = String(str || "");
    return s.length > n ? s.slice(0, n).replace(/\s+$/, "") + "…" : s;
  }

  /* 블러 샘플 — 실제 리포트에서 뽑은 3줄 티저 */
  function teaserHTML(code) {
    const deep = DEEP()[code];
    if (!deep) return "";
    const rows = [
      ["💗", tr("연애의 반복 패턴"), truncate(deep.love.pattern, 58)],
      ["🏦", tr("저축 · 투자 스타일"), truncate(deep.money.save, 50)],
      ["🧭", tr("강점 포지션"), truncate(deep.work.position, 42)]
    ];
    return '<div class="pro-blur">' +
      '<div class="pro-blur-in">' +
      rows.map((r) => '<div class="pb-row"><span>' + r[0] + '</span><div><b>' + r[1] + '</b><p>' + esc(r[2]) + '</p></div></div>').join("") +
      "</div>" +
      '<span class="pro-blur-tag">🔒 ' + esc(pt("sampleTag")) + "</span></div>";
  }

  /* 앱 단독 24시간 이용권 배지 (다른 앱의 잠금은 열지 않는다) */
  function passStripHTML() {
    return '<div class="pass-strip">' +
      '<span class="pass-pill">✦ ' + esc(pt("passBadge", { n: CONFIG.accessDays })) + "</span>" +
      '<span class="pass-sub">' + esc(pt("passSub", { n: CONFIG.accessDays })) + "</span>" +
      "</div>";
  }

  /* ---------- 잠금 카드 · PayPal 결제 영역 ---------- */
  function payBoxHTML(scope) {
    const prov = payProvider();
    const titleKey = prov === "dodo" ? "payTitleD" : (prov === "payapp" ? "payTitleP" : "payTitle");
    const subKey = prov === "dodo" ? "paySubD" : (prov === "payapp" ? "paySubP" : "paySub");
    const fineKey = prov === "dodo" ? "dodoSecure" : (prov === "payapp" ? "payappSecure" : "secure");
    return '<div class="pp-box">' +
      '<div class="pp-head"><b>' + esc(pt(titleKey)) + "</b><span>" + esc(priceLabel()) + "</span></div>" +
      '<p class="pp-sub">' + esc(pt(subKey, { n: CONFIG.accessDays })) + "</p>" +
      '<p class="pp-keep">' + esc(pt("keepNote")) + "</p>" +
      '<div class="pp-host" id="pp-host-' + scope + '"><div class="pp-loading">' + esc(pt(prov === "payapp" ? "loadingP" : "loading")) + "</div></div>" +
      '<div class="pp-note" id="pp-note-' + scope + '" role="status" aria-live="polite"></div>' +
      '<p class="pp-fine">' + esc(pt(fineKey)) + "</p>" +
      "</div>";
  }

  function lockHTML() {
    const feats = [pt("feat1"), pt("feat2"), pt("feat3"), pt("feat4")];
    return '<div class="pro-lock">' +
      passStripHTML() +
      "<h3>" + esc(pt("lockHead")) + "</h3>" +
      (state.expired
        ? '<div class="pro-notice is-err" style="margin-bottom:12px"><span>⏳</span><span>' + esc(pt("expired", { n: CONFIG.accessDays })) + "</span></div>"
        : "") +
      '<p class="pass-line">' + pt("passLine", { n: CONFIG.accessDays }) + "</p>" +
      '<p class="lock-desc">' + tr("지금 본 무료 결과는 유형과 기본 성향까지예요. 심화 리포트는 <b>내 응답 비율(E/I·S/N·T/F·J/P)</b>까지 반영해서 연애·돈·일을 따로 더 깊게 봐요.") + "</p>" +
      teaserHTML(state.type) +
      '<p class="feats-head">' + esc(pt("featsHead")) + "</p>" +
      '<ul class="pro-feats">' + feats.map((f) => '<li><span class="tick">✦</span><span>' + f + "</span></li>").join("") + "</ul>" +
      '<div class="pro-price-row"><span class="pro-price">' + esc(priceLabel()) + "<small>" + esc(pt("priceSmall", { n: CONFIG.accessDays })) + "</small></span>" +
      '<span class="value-note">' + esc(pt("valueNote")) + "</span></div>" +
      payBoxHTML("main") +
      '<p class="pro-lockfoot">' + esc(pt(payProvider() === "dodo" ? "lockFootD" : (payProvider() === "payapp" ? "lockFootP" : "lockFoot"), { n: CONFIG.accessDays })) + "</p>" +
      "</div>";
  }

  function openBarHTML() {
    if (state.preview) {
      return '<div class="pro-openbar is-preview"><span class="dot-live"></span><span>' + tr("심화 미리보기 모드예요 — 실제 결제 없이 열린 화면") + '</span>' +
        '<button class="ob-btn" type="button" data-pro-act="preview-off">' + tr("끄기") + '</button></div>';
    }
    const rec = state.purch || {};
    const until = rec.expiresAt ? fmtDay(rec.expiresAt) : "";
    return '<div class="pro-openbar"><span class="dot-live"></span><span>' + esc(pt((state.purch && state.purch.provider === "dodo") ? "openBarD" : ((state.purch && state.purch.provider === "payapp") ? "openBarP" : "openBar"))) +
      (rec.orderId ? ' · <code class="pp-oid">' + esc(rec.orderId) + "</code>" : "") +
      (until ? " · " + esc(pt("untilLabel", { d: until })) : "") + "</span>" +
      (rec.orderId ? '<button class="ob-btn" type="button" data-pro-act="copy">' + esc(pt("copy")) + "</button>" : "") +
      "</div>";
  }

  /* =========================================================
     붙이기
     ========================================================= */
  function animateMeters(root) {
    requestAnimationFrame(function () {
      Array.prototype.forEach.call(root.querySelectorAll(".pro-meter .bar > i"), function (i) {
        i.style.width = (i.dataset.w || 0) + "%";
      });
      Array.prototype.forEach.call(root.querySelectorAll(".pro-axis .pa-bar > i"), function (i) {
        const w = i.style.width;
        i.style.width = "0%";
        requestAnimationFrame(function () { i.style.width = w; });
      });
    });
  }

  function bindPro(root) {
    Array.prototype.forEach.call(root.querySelectorAll("[data-pro-act]"), function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        const act = btn.getAttribute("data-pro-act");
        if (act === "copy") copyOrderId();
        else if (act === "preview-on") {
          state.preview = true;
          if (!state.ratios && state.type) state.ratios = demoRatios(state.type);
          rerender();
          toast(tr("심화 미리보기 모드로 열었어요 · 저장되지 않아요"));
        } else if (act === "preview-off") {
          state.preview = false;
          rerender();
        }
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-pro-check]"), function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        const id = btn.getAttribute("data-pro-check");
        const on = !btn.classList.contains("is-done");
        btn.classList.toggle("is-done", on);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
        const box = btn.querySelector(".chk-box");
        if (box) box.textContent = on ? "✓" : "";
        saveCheck(id, on);
      });
    });
  }

  function attachMBTI(code, ratios) {
    if (!code) return;
    state.type = code;
    state.ratios = ratios || null;
    const host = document.getElementById("mbti-pro");
    if (!host) return;

    const head = '<div class="pro-hd"><h2><span class="spark">✦</span>' + tr("MBTI 심화 리포트") + '<span class="pro-badge">PRO</span></h2>' +
      '<p class="pro-sub">' + tr("유형과 응답 비율을 함께 읽어요") + '</p></div>';
    host.innerHTML = head + (isUnlocked()
      ? openBarHTML() + reportHTML(code, state.ratios)
      : lockHTML());
    bindPro(host);
    if (!isUnlocked()) mountPay("main");
    animateMeters(host);
    sync();
  }

  function rerender() {
    if (state.type) attachMBTI(state.type, state.ratios);
  }

  /* =========================================================
     PayPal Checkout (JavaScript SDK · 클라이언트 온리)
     · Client ID는 공개 값이라 프론트엔드에 둔다. Secret key는 절대 넣지 않는다.
     · createOrder($2.99 USD) → actions.order.capture()
       → status === "COMPLETED" 이면 즉시 24시간 이용권을 열고 Order ID를 남긴다.
     · 취소·오류는 깨지지 않고 5개국어 안내 문구로 알려 준다.
     ========================================================= */

  /* 결제 UI 문구 — 언어별 */
  const PAY_TX = {
    ko: {
      payTitle: "PayPal로 결제하고 심화 리포트 바로 열기",
      paySub: "24시간 이용권 · 결제가 끝나면 이 브라우저에서 이 리포트가 열려요",
      loading: "PayPal 결제 버튼을 불러오는 중…",
      sdkFail: "PayPal 결제 버튼을 불러오지 못했어요. 네트워크를 확인한 뒤 새로고침해 주세요.",
      noRender: "이 브라우저에서는 PayPal 결제 버튼을 표시할 수 없어요. 다른 브라우저에서 열어 주세요.",
      capturing: "결제를 확인하는 중이에요…",
      opened: "결제가 완료됐어요 · 심화 리포트를 열었어요",
      notCompleted: "결제가 아직 완료되지 않았어요(상태 {status}). 주문 ID {id} — PayPal 활동 내역에서 확인해 주세요.",
      captureFail: "결제는 진행됐지만 확인에 실패했어요. PayPal 활동 내역의 주문 ID로 확인한 뒤 새로고침해 주세요.",
      cancel: "결제를 취소했어요. 필요할 때 다시 눌러 주세요.",
      error: "결제 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.",
      secure: "결제는 PayPal에서 안전하게 처리되고, 카드 정보는 이 사이트에 저장되지 않아요.",
      dodoBtn: "Dodo Payments로 결제",
      dodoPreparing: "결제 페이지를 여는 중이에요…",
      dodoFail: "결제 페이지를 열지 못했어요. 잠시 후 다시 시도해 주세요.",
      dodoVerifying: "결제를 확인하는 중이에요…",
      dodoVerifyFail: "결제 확인에 실패했어요. 잠시 후 새로고침해 주세요.",
      dodoNotPaid: "결제가 아직 완료되지 않았어요(상태 {status}).",
      dodoNewTab: "새 창에서 결제를 진행해 주세요. 결제가 끝나면 이 화면이 자동으로 열려요.",
      dodoSecure: "결제는 Dodo Payments에서 안전하게 처리되고, 카드 정보는 이 사이트에 저장되지 않아요.",
      payTitleD: "Dodo Payments로 결제하고 심화 리포트 바로 열기",
      paySubD: "24시간 이용권 · 카드·카카오페이·네이버페이·페이코로 결제하면 이 리포트가 바로 열려요",
      lockFootD: "Dodo Payments에서 카드·카카오페이·네이버페이·페이코로 1회 결제하면 24시간 동안 이 브라우저에서 MBTI 심화 리포트가 열려요. 주문 ID는 화면과 이 브라우저에 남아 결제 확인에 쓸 수 있어요.",
      openBarD: "심화 리포트 열림 · Dodo Payments 결제",
      lockFoot: "PayPal 계정이나 카드로 1회 결제하면 24시간 동안 이 브라우저에서 MBTI 심화 리포트가 열려요. 주문 ID는 화면과 이 브라우저에 남아 결제 확인에 쓸 수 있어요.",
      lockFootP: "페이앱에서 카드·계좌이체 등으로 1회 결제하면 24시간 동안 이 브라우저에서 MBTI 심화 리포트가 열려요. 주문 ID는 화면과 이 브라우저에 남아 결제 확인에 쓸 수 있어요.",
      expired: "이용 기간(24시간)이 끝나 잠금 상태로 돌아갔어요. 다시 결제하면 바로 열려요.",
      openBar: "심화 리포트 열림 · PayPal 결제",
      openBarP: "심화 리포트 열림 · 페이앱 결제",
      orderIdLabel: "주문 ID",
      untilLabel: "{d}까지",
      copy: "주문 ID 복사",
      copied: "주문 ID를 복사했어요",
      passBadge: "ceptall 24시간 심화 리포트",
      passSub: "24시간 · 이 앱 전용 이용권",
      passLine: "결제 1회로 <b>MBTI 심화 리포트</b>가 24시간 동안 열려요.",
      lockHead: "MBTI 심화 리포트 열기 — 24시간 이용권",
      appMbti: "MBTI 심화",
      appIdeal: "이상형 도감 심화",
      appTarot: "타로 & 사주 심화",
      sampleTag: "실제 리포트 샘플 · 결제하면 선명하게 열려요",
      featsHead: "결제 즉시 열리는 것",
      feat1: "<b>연애·결혼 심층</b> — 잘 맞는/주의할 유형 TOP 3, 갈등 패턴과 화해 문장",
      feat2: "<b>소비·재테크</b> — 충동소비 트리거, 새는 지점, 나에게 맞는 저축·투자",
      feat3: "<b>커리어·협업</b> — 강점 포지션, 부딪히는 지점, 번아웃 신호와 회복법",
      feat4: "<b>내 축 비율(E/I·S/N·T/F·J/P)</b> — 같은 유형과 나를 가르는 응답 비율 해석",
      priceSmall: "24시간 이용권",
      valueNote: "커피 한 잔보다 저렴한 24시간",
      loadingP: "페이앱 결제창을 준비하는 중…",
      payTitleP: "페이앱으로 결제하고 심화 리포트 바로 열기",
      paySubP: "24시간 이용권 · 결제가 끝나면 이 브라우저에서 이 리포트가 열려요",
      payappSecure: "결제는 페이앱(PayApp)에서 안전하게 처리되고, 카드 정보는 이 사이트에 저장되지 않아요.",
      payappBtn: "페이앱으로 결제 · {amount}",
      payappPreparing: "페이앱 결제창을 여는 중이에요…",
      payappStartFail: "페이앱 결제를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.",
      payappConfirming: "페이앱 결제 결과를 확인하고 있어요… 결제 창에서 결제를 마쳐 주세요.",
      payappPopupBlocked: "페이앱 결제 창을 열지 못했어요. 브라우저의 팝업 차단을 풀고 다시 시도해 주세요.",
      payappCancel: "페이앱 결제 창을 닫았어요. 결제를 마치지 않았다면 다시 시도할 수 있어요.",
      payappSlow: "결제 확인이 늦어지고 있어요. 결제를 마쳤다면 잠시 후 새로고침해 주세요.",
      payappVerifyFail: "결제 확인에 실패했어요. 잠시 후 새로고침해 주세요.",
      payappVerified: "결제가 확인됐어요 · 심화 리포트를 열었어요",
      payappPhoneLabel: "휴대폰 번호",
      payappPhonePh: "010-1234-5678",
      payappPhoneHint: "페이앱 결제창으로 바로 이동하는 데 쓰여요. 문자는 발송하지 않아요.",
      payappPhoneReq: "휴대폰 번호를 입력해 주세요. (예: 010-1234-5678)",
      payappPhoneBad: "휴대폰 번호를 다시 확인해 주세요. (예: 010-1234-5678)",
      payappReturnChecking: "페이앱 결제 결과를 확인하고 있어요… 잠시만 기다려 주세요.",
      payappPendingSlow: "아직 결제가 확인되지 않았어요. 결제를 마쳤다면 잠시 후 '다시 확인'을 눌러 주세요.",
      payappNotPaid: "결제가 완료되지 않았어요. 결제를 마쳤다면 '다시 확인'을 눌러 주세요.",
      payappRecheck: "다시 확인",
      keepNote: "결제한 브라우저에서 24시간 동안 유지됩니다"
    },
    en: {
      payTitle: "Pay with PayPal and unlock this deep report",
      paySub: "24-hour pass · this deep report opens in this browser once payment completes",
      loading: "Loading PayPal checkout…",
      sdkFail: "Couldn't load the PayPal checkout button. Check your connection and refresh the page.",
      noRender: "PayPal checkout can't be shown in this browser. Please open this page in another browser.",
      capturing: "Confirming your payment…",
      opened: "Payment complete · your deep report is open",
      notCompleted: "The payment isn't complete yet (status: {status}). Order ID {id} — you can check it in your PayPal activity.",
      captureFail: "The payment went through but confirmation failed. Check the order ID in your PayPal activity, then refresh the page.",
      cancel: "Payment cancelled. You can try again whenever you like.",
      error: "Something went wrong during checkout. Please try again in a moment.",
      secure: "Payment is processed securely by PayPal. Card details are never stored on this site.",
      dodoBtn: "Pay with Dodo Payments",
      dodoPreparing: "Opening the checkout page…",
      dodoFail: "Couldn't open the checkout page. Please try again shortly.",
      dodoVerifying: "Confirming your payment…",
      dodoVerifyFail: "Couldn't confirm the payment. Please refresh in a moment.",
      dodoNotPaid: "The payment isn't complete yet (status {status}).",
      dodoNewTab: "Please complete the payment in the new window. This screen unlocks automatically when it's done.",
      dodoSecure: "Payment is processed securely by Dodo Payments. Card details are never stored on this site.",
      payTitleD: "Pay with Dodo Payments and unlock this deep report",
      paySubD: "24-hour pass · pay by card, Kakao Pay, Naver Pay or PAYCO and this deep report unlocks right away",
      lockFootD: "A single payment with Dodo Payments (card, Kakao Pay, Naver Pay or PAYCO) opens the MBTI deep report in this browser for 24 hours. Your order ID stays on this screen and in this browser for payment support.",
      openBarD: "Deep report unlocked · Dodo Payments",
      lockFoot: "One payment with PayPal or a card opens the MBTI deep report in this browser for 24 hours. Your order ID stays on screen and in this browser so you can check the payment.",
      lockFootP: "One payment with PayApp (card, bank transfer and other PayApp methods) opens the MBTI deep report in this browser for 24 hours. Your order ID stays on screen and in this browser so you can check the payment.",
      expired: "Your 24-hour pass has ended and the report is locked again. Pay again to reopen it.",
      openBar: "Deep report open · paid with PayPal",
      openBarP: "Deep report open · paid with PayApp",
      orderIdLabel: "Order ID",
      untilLabel: "until {d}",
      copy: "Copy order ID",
      copied: "Order ID copied",
      passBadge: "ceptall 24-hour deep report",
      passSub: "24 hours · this app only",
      passLine: "One payment opens the <b>MBTI deep report</b> for 24 hours.",
      lockHead: "Unlock the MBTI deep report — 24-hour pass",
      appMbti: "MBTI deep",
      appIdeal: "Ideal Type deep",
      appTarot: "Tarot & Saju deep",
      sampleTag: "Sample lines from the real report · sharp once unlocked",
      featsHead: "Opens the moment you pay",
      feat1: "<b>Love & marriage</b> — top 3 best and trickiest matches, conflict patterns, repair lines",
      feat2: "<b>Money habits</b> — impulse-spending triggers, where it leaks, saving and investing that fits you",
      feat3: "<b>Career & teamwork</b> — your strong position, friction points, burnout signals and recovery",
      feat4: "<b>Your axis ratios (E/I · S/N · T/F · J/P)</b> — what separates you from others of the same type",
      priceSmall: "24-hour pass",
      valueNote: "Less than one coffee for 24 hours",
      loadingP: "Preparing the PayApp checkout…",
      payTitleP: "Pay with PayApp and unlock this deep report",
      paySubP: "24-hour pass · this deep report opens in this browser once payment completes",
      payappSecure: "Payment is processed securely by PayApp; card details are never stored on this site.",
      payappBtn: "Pay with PayApp · {amount}",
      payappPreparing: "Opening the PayApp checkout…",
      payappStartFail: "Couldn't start the PayApp checkout. Please try again shortly.",
      payappConfirming: "Confirming your PayApp payment… finish the payment in the PayApp window.",
      payappPopupBlocked: "Couldn't open the PayApp payment window. Allow pop-ups in your browser and try again.",
      payappCancel: "The PayApp payment window was closed. You can try again if you didn't finish paying.",
      payappSlow: "Payment confirmation is taking longer. If you finished paying, please refresh in a moment.",
      payappVerifyFail: "Couldn't confirm the payment. Please refresh in a moment.",
      payappVerified: "Payment confirmed · your deep report is open",
      payappPhoneLabel: "Mobile number",
      payappPhonePh: "010-1234-5678",
      payappPhoneHint: "Used to open the PayApp checkout directly. No SMS is sent.",
      payappPhoneReq: "Please enter your mobile number (e.g., 010-1234-5678).",
      payappPhoneBad: "Please check your mobile number (e.g., 010-1234-5678).",
      payappReturnChecking: "Checking your PayApp payment… please wait a moment.",
      payappPendingSlow: "Your payment isn't confirmed yet. If you finished paying, tap 'Check again' in a moment.",
      payappNotPaid: "The payment wasn't completed. If you finished paying, tap 'Check again'.",
      payappRecheck: "Check again",
      keepNote: "Stays active for 24 hours in the browser you paid with"
    },
    ja: {
      payTitle: "PayPalで支払って深掘りレポートをすぐ開く",
      paySub: "24時間利用券 · 決済が完了すると、このブラウザでこのレポートが開きます",
      loading: "PayPal決済ボタンを読み込んでいます…",
      sdkFail: "PayPal決済ボタンを読み込めませんでした。通信状況を確認して再読み込みしてください。",
      noRender: "このブラウザではPayPal決済ボタンを表示できません。別のブラウザで開いてください。",
      capturing: "決済を確認しています…",
      opened: "決済が完了しました · 深掘りレポートを開きました",
      notCompleted: "決済がまだ完了していません（状態: {status}）。注文ID {id} — PayPalのアクティビティで確認してください。",
      captureFail: "決済は行われましたが確認に失敗しました。PayPalのアクティビティで注文IDを確認し、再読み込みしてください。",
      cancel: "決済をキャンセルしました。必要なときにまた押してください。",
      error: "決済中に問題が発生しました。しばらくしてからもう一度お試しください。",
      secure: "決済はPayPalで安全に処理され、カード情報がこのサイトに保存されることはありません。",
      dodoBtn: "Dodo Paymentsで決済",
      dodoPreparing: "決済ページを開いています…",
      dodoFail: "決済ページを開けませんでした。しばらくしてからもう一度お試しください。",
      dodoVerifying: "お支払いを確認しています…",
      dodoVerifyFail: "お支払いを確認できませんでした。しばらくしてから再読み込みしてください。",
      dodoNotPaid: "お支払いがまだ完了していません（状態 {status}）。",
      dodoNewTab: "新しいウィンドウでお支払いを完了してください。完了するとこの画面が自動的に開きます。",
      dodoSecure: "決済はDodo Paymentsで安全に処理され、カード情報がこのサイトに保存されることはありません。",
      payTitleD: "Dodo Paymentsで決済して深掘りレポートをすぐに開く",
      paySubD: "24時間利用券 · カード・Kakao Pay・Naver Pay・PAYCOで決済するとこのレポートがすぐに開きます",
      lockFootD: "Dodo Paymentsでカード・Kakao Pay・Naver Pay・PAYCOを使って1回決済すると、24時間このブラウザでMBTI深掘りレポートが開きます。注文IDは画面とこのブラウザに残り、決済確認に使えます。",
      openBarD: "深読みレポート解放 · Dodo Payments決済",
      lockFoot: "PayPalアカウントまたはカードで1回支払うと、24時間このブラウザでMBTI深掘りレポートが開きます。注文IDは画面とこのブラウザに残るので、決済確認に使えます。",
      lockFootP: "PayAppでカード・銀行振込などを使って1回決済すると、24時間このブラウザでMBTI深掘りレポートが開きます。注文IDは画面とこのブラウザに残るので、決済確認に使えます。",
      expired: "利用期間（24時間）が終わり、再びロックされました。もう一度支払うとすぐに開きます。",
      openBar: "深掘りレポート表示中 · PayPal決済",
      openBarP: "深掘りレポート表示中 · PayApp決済",
      orderIdLabel: "注文ID",
      untilLabel: "{d}まで",
      copy: "注文IDをコピー",
      copied: "注文IDをコピーしました",
      passBadge: "ceptall 24時間 深掘りレポート",
      passSub: "24時間 · このアプリ専用",
      passLine: "1回の決済で<b>MBTI深掘りレポート</b>が24時間開きます。",
      lockHead: "MBTI深掘りレポートを開く — 24時間利用券",
      appMbti: "MBTI深掘り",
      appIdeal: "理想のタイプ深掘り",
      appTarot: "タロット＆四柱深掘り",
      sampleTag: "実際のレポートのサンプル · 決済すると鮮明に開きます",
      featsHead: "決済するとすぐに開く内容",
      feat1: "<b>恋愛・結婚の深掘り</b> — 相性の良い/注意すべきタイプTOP3、衝突パターンと仲直りの一言",
      feat2: "<b>お金の使い方</b> — 衝動買いの引き金、漏れやすい所、あなたに合う貯蓄・投資",
      feat3: "<b>キャリア・協働</b> — 強みのポジション、ぶつかる点、バーンアウトのサインと回復法",
      feat4: "<b>軸の比率（E/I・S/N・T/F・J/P）</b> — 同じタイプとの違いを分ける回答比率の解釈",
      priceSmall: "24時間利用券",
      valueNote: "コーヒー1杯より安い24時間",
      loadingP: "PayAppの決済画面を準備しています…",
      payTitleP: "PayAppで支払って深掘りレポートをすぐ開く",
      paySubP: "24時間利用券 · 決済が完了すると、このブラウザでこのレポートが開きます",
      payappSecure: "決済はPayAppで安全に処理され、カード情報はこのサイトに保存されません。",
      payappBtn: "PayAppで決済 · {amount}",
      payappPreparing: "PayAppの決済画面を開いています…",
      payappStartFail: "PayAppの決済を開始できませんでした。しばらくしてからもう一度お試しください。",
      payappConfirming: "PayAppの決済結果を確認しています… 決済ウィンドウでお支払いを完了してください。",
      payappPopupBlocked: "PayAppの決済ウィンドウを開けませんでした。ブラウザのポップアップブロックを解除してからもう一度お試しください。",
      payappCancel: "PayAppの決済ウィンドウを閉じました。お支払いが完了していない場合はもう一度お試しいただけます。",
      payappSlow: "決済の確認に時間がかかっています。お支払いを済ませた場合は、しばらくしてから再読み込みしてください。",
      payappVerifyFail: "決済を確認できませんでした。しばらくしてから再読み込みしてください。",
      payappVerified: "お支払いを確認しました · 深掘りレポートを開きました",
      payappPhoneLabel: "携帯電話番号",
      payappPhonePh: "010-1234-5678",
      payappPhoneHint: "PayAppの決済画面へ直接移動するために使います。SMSは送信しません。",
      payappPhoneReq: "携帯電話番号を入力してください（例：010-1234-5678）。",
      payappPhoneBad: "携帯電話番号をもう一度確認してください（例：010-1234-5678）。",
      payappReturnChecking: "PayAppの決済結果を確認しています… 少しお待ちください。",
      payappPendingSlow: "まだ決済が確認できません。お支払いを済ませた場合は、少ししてから「再確認」を押してください。",
      payappNotPaid: "決済が完了していません。お支払いを済ませた場合は「再確認」を押してください。",
      payappRecheck: "再確認",
      keepNote: "決済したブラウザで24時間有効です"
    },
    es: {
      payTitle: "Paga con PayPal y abre este informe profundo",
      paySub: "Pase de 24 horas · este informe se abre en este navegador en cuanto se completa el pago",
      loading: "Cargando el botón de pago de PayPal…",
      sdkFail: "No se pudo cargar el botón de pago de PayPal. Revisa tu conexión y vuelve a cargar la página.",
      noRender: "PayPal no se puede mostrar en este navegador. Abre esta página en otro navegador.",
      capturing: "Confirmando el pago…",
      opened: "Pago completado · tu informe profundo está abierto",
      notCompleted: "El pago aún no está completo (estado: {status}). ID de pedido {id}: puedes comprobarlo en tu actividad de PayPal.",
      captureFail: "El pago se realizó pero la confirmación falló. Revisa el ID de pedido en tu actividad de PayPal y vuelve a cargar la página.",
      cancel: "Pago cancelado. Puedes intentarlo de nuevo cuando quieras.",
      error: "Hubo un problema durante el pago. Inténtalo de nuevo en un momento.",
      secure: "PayPal procesa el pago de forma segura. Los datos de tu tarjeta no se guardan en este sitio.",
      dodoBtn: "Pagar con Dodo Payments",
      dodoPreparing: "Abriendo la página de pago…",
      dodoFail: "No se pudo abrir la página de pago. Inténtalo de nuevo en un momento.",
      dodoVerifying: "Confirmando tu pago…",
      dodoVerifyFail: "No se pudo confirmar el pago. Recarga en un momento.",
      dodoNotPaid: "El pago aún no se ha completado (estado {status}).",
      dodoNewTab: "Completa el pago en la nueva ventana. Esta pantalla se abrirá automáticamente al terminar.",
      dodoSecure: "Dodo Payments procesa el pago de forma segura. Los datos de tu tarjeta no se guardan en este sitio.",
      payTitleD: "Paga con Dodo Payments y abre este informe profundo al instante",
      paySubD: "Pase de 24 horas · paga con tarjeta, Kakao Pay, Naver Pay o PAYCO y este informe profundo se abre al momento",
      lockFootD: "Un solo pago con Dodo Payments (tarjeta, Kakao Pay, Naver Pay o PAYCO) abre el informe profundo de MBTI en este navegador durante 24 horas. El ID de pedido queda en esta pantalla y en este navegador para consultas de pago.",
      openBarD: "Informe profundo abierto · Dodo Payments",
      lockFoot: "Con un solo pago por PayPal o tarjeta se abre en este navegador el informe profundo de MBTI durante 24 horas. El ID de pedido queda en pantalla y en este navegador para que puedas comprobar el pago.",
      lockFootP: "Con un solo pago por PayApp (tarjeta, transferencia y otros métodos de PayApp) se abre en este navegador el informe profundo de MBTI durante 24 horas. El ID de pedido queda en pantalla y en este navegador para que puedas comprobar el pago.",
      expired: "Tu pase de 24 horas ha terminado y el informe está bloqueado otra vez. Paga de nuevo para reabrirlo.",
      openBar: "Informe profundo abierto · pagado con PayPal",
      openBarP: "Informe profundo abierto · pagado con PayApp",
      orderIdLabel: "ID de pedido",
      untilLabel: "hasta {d}",
      copy: "Copiar ID de pedido",
      copied: "ID de pedido copiado",
      passBadge: "Informe profundo de 24 horas · ceptall",
      passSub: "24 horas · solo esta app",
      passLine: "Un solo pago abre el <b>informe profundo de MBTI</b> durante 24 horas.",
      lockHead: "Abre el informe profundo de MBTI — pase de 24 horas",
      appMbti: "MBTI profundo",
      appIdeal: "Tipo ideal profundo",
      appTarot: "Tarot y Saju profundo",
      sampleTag: "Muestra del informe real · se ve nítido al desbloquear",
      featsHead: "Se abre en cuanto pagas",
      feat1: "<b>Amor y matrimonio</b> — las 3 mejores y las 3 más difíciles parejas, patrones de conflicto y frases para reconciliar",
      feat2: "<b>Dinero</b> — qué dispara tus compras impulsivas, dónde se te escapa y qué ahorro e inversión te encajan",
      feat3: "<b>Carrera y equipo</b> — tu posición fuerte, los puntos de choque, señales de desgaste y cómo recuperarte",
      feat4: "<b>Tus proporciones de eje (E/I · S/N · T/F · J/P)</b> — qué te separa de otros de tu mismo tipo",
      priceSmall: "Pase de 24 horas",
      valueNote: "Menos que un café por un día",
      loadingP: "Preparando el pago con PayApp…",
      payTitleP: "Paga con PayApp y abre este informe profundo",
      paySubP: "Pase de 24 horas · este informe se abre en este navegador al completarse el pago",
      payappSecure: "PayApp procesa el pago de forma segura. Los datos de tu tarjeta no se guardan en este sitio.",
      payappBtn: "Pagar con PayApp · {amount}",
      payappPreparing: "Abriendo el pago de PayApp…",
      payappStartFail: "No se pudo iniciar el pago con PayApp. Inténtalo de nuevo en un momento.",
      payappConfirming: "Confirmando tu pago de PayApp… completa el pago en la ventana de PayApp.",
      payappPopupBlocked: "No se pudo abrir la ventana de pago de PayApp. Permite las ventanas emergentes en tu navegador e inténtalo de nuevo.",
      payappCancel: "Se cerró la ventana de pago de PayApp. Si no completaste el pago, puedes intentarlo de nuevo.",
      payappSlow: "La confirmación del pago está tardando. Si ya pagaste, recarga en un momento.",
      payappVerifyFail: "No se pudo confirmar el pago. Recarga en un momento.",
      payappVerified: "Pago confirmado · tu informe profundo está abierto",
      payappPhoneLabel: "Número de móvil",
      payappPhonePh: "010-1234-5678",
      payappPhoneHint: "Se usa para abrir directamente el pago de PayApp. No se envía ningún SMS.",
      payappPhoneReq: "Introduce tu número de móvil (ej.: 010-1234-5678).",
      payappPhoneBad: "Revisa tu número de móvil (ej.: 010-1234-5678).",
      payappReturnChecking: "Confirmando tu pago de PayApp… espera un momento.",
      payappPendingSlow: "Tu pago aún no está confirmado. Si ya pagaste, pulsa «Comprobar de nuevo» en un momento.",
      payappNotPaid: "El pago no se completó. Si ya pagaste, pulsa «Comprobar de nuevo».",
      payappRecheck: "Comprobar de nuevo",
      keepNote: "Válido durante 24 horas en el navegador donde realizaste el pago"
    },
    zh: {
      payTitle: "用 PayPal 付款，立即打开这份深度报告",
      paySub: "24 小时访问券 · 付款完成后，这份报告将在此浏览器中打开",
      loading: "正在加载 PayPal 付款按钮…",
      sdkFail: "无法加载 PayPal 付款按钮。请检查网络后刷新页面。",
      noRender: "此浏览器无法显示 PayPal 付款按钮。请换一个浏览器打开。",
      capturing: "正在确认付款…",
      opened: "付款完成 · 深度报告已打开",
      notCompleted: "付款尚未完成（状态：{status}）。订单号 {id} — 可在 PayPal 交易记录中查看。",
      captureFail: "款项已支付，但确认失败。请在 PayPal 交易记录中核对订单号后刷新页面。",
      cancel: "已取消付款。需要时随时可以再试。",
      error: "付款过程中出现问题。请稍后再试。",
      secure: "付款由 PayPal 安全处理，银行卡信息不会保存在本站。",
      dodoBtn: "使用 Dodo Payments 付款",
      dodoPreparing: "正在打开付款页面…",
      dodoFail: "无法打开付款页面，请稍后再试。",
      dodoVerifying: "正在确认付款…",
      dodoVerifyFail: "无法确认付款，请稍后刷新页面。",
      dodoNotPaid: "付款尚未完成（状态 {status}）。",
      dodoNewTab: "请在新窗口中完成付款，完成后此页面会自动解锁。",
      dodoSecure: "付款由 Dodo Payments 安全处理，银行卡信息不会保存在本站。",
      payTitleD: "使用 Dodo Payments 付款，立即解锁这份深度报告",
      paySubD: "24 小时访问券 · 使用银行卡、Kakao Pay、Naver Pay 或 PAYCO 付款后，这份报告立即解锁",
      lockFootD: "在 Dodo Payments 使用银行卡、Kakao Pay、Naver Pay 或 PAYCO 付款一次，即可在此浏览器中解锁 MBTI 深度报告 24 小时。订单 ID 会保留在页面和此浏览器中，用于付款确认。",
      openBarD: "深度报告已解锁 · Dodo Payments 付款",
      lockFoot: "用 PayPal 账户或银行卡付款一次，24 小时内 MBTI 深度报告 将在此浏览器中打开。订单号会显示在页面上并保存在此浏览器中，便于核对付款。",
      lockFootP: "用 PayApp（银行卡、银行转账等 PayApp 付款方式）付款一次，24 小时内 MBTI 深度报告 将在此浏览器中打开。订单号会显示在页面上并保存在此浏览器中，便于核对付款。",
      expired: "24 小时访问期已结束，报告重新上锁。再次付款即可打开。",
      openBar: "深度报告已打开 · PayPal 付款",
      openBarP: "深度报告已打开 · PayApp 付款",
      orderIdLabel: "订单号",
      untilLabel: "至 {d}",
      copy: "复制订单号",
      copied: "订单号已复制",
      passBadge: "ceptall 24 小时深度报告",
      passSub: "24 小时 · 仅限本应用",
      passLine: "一次付款即可在 24 小时内打开<b>MBTI 深度报告</b>。",
      lockHead: "解锁 MBTI 深度报告 — 24 小时访问券",
      appMbti: "MBTI 深读",
      appIdeal: "理想型图鉴深读",
      appTarot: "塔罗 · 四柱深读",
      sampleTag: "真实报告样本 · 解锁后清晰显示",
      featsHead: "付款后立即打开",
      feat1: "<b>恋爱·婚姻深读</b> — 最合拍/需留意的类型 TOP 3、冲突模式与和解话术",
      feat2: "<b>消费理财</b> — 冲动消费的触发点、漏财之处、适合你的储蓄与投资",
      feat3: "<b>职业·协作</b> — 你的优势位置、摩擦点、倦怠信号与恢复法",
      feat4: "<b>你的轴比例（E/I · S/N · T/F · J/P）</b> — 同类型之间差异的解读",
      priceSmall: "24 小时访问券",
      valueNote: "24 小时不到一杯咖啡的价格",
      loadingP: "正在准备 PayApp 付款…",
      payTitleP: "用 PayApp 付款，立即打开这份深度报告",
      paySubP: "24 小时访问券 · 付款完成后，这份报告将在此浏览器中打开",
      payappSecure: "付款由 PayApp 安全处理，银行卡信息不会保存在本站。",
      payappBtn: "使用 PayApp 付款 · {amount}",
      payappPreparing: "正在打开 PayApp 付款页面…",
      payappStartFail: "无法开始 PayApp 付款，请稍后再试。",
      payappConfirming: "正在确认 PayApp 付款结果… 请在付款窗口中完成付款。",
      payappPopupBlocked: "无法打开 PayApp 付款窗口。请在浏览器中允许弹出窗口后重试。",
      payappCancel: "已关闭 PayApp 付款窗口。如果尚未完成付款，可以再试一次。",
      payappSlow: "付款确认延迟。如已完成付款，请稍后刷新页面。",
      payappVerifyFail: "无法确认付款，请稍后刷新页面。",
      payappVerified: "付款已确认 · 深度报告已打开",
      payappPhoneLabel: "手机号码",
      payappPhonePh: "010-1234-5678",
      payappPhoneHint: "仅用于直接打开 PayApp 付款页面，不会发送短信。",
      payappPhoneReq: "请输入手机号码（例：010-1234-5678）。",
      payappPhoneBad: "请再次确认手机号码（例：010-1234-5678）。",
      payappReturnChecking: "正在确认 PayApp 付款结果… 请稍候。",
      payappPendingSlow: "付款尚未确认。如已完成付款，请稍后点击“再次确认”。",
      payappNotPaid: "付款未完成。如已完成付款，请点击“再次确认”。",
      payappRecheck: "再次确认",
      keepNote: "在付款的浏览器中保留 24 小时"
    }
  };

  function payLang() {
    const I = window.I18N;
    let l = "ko";
    try {
      l = (I && typeof I.lang === "function") ? I.lang() : (I && I.lang) || "ko";
    } catch (e) {}
    l = String(l || "ko").slice(0, 2).toLowerCase();
    return PAY_TX[l] ? l : "en";
  }
  function pt(key, vars) {
    const pack = PAY_TX[payLang()] || PAY_TX.en;
    const s = pack[key] != null ? pack[key] : (PAY_TX.ko[key] != null ? PAY_TX.ko[key] : key);
    return String(s).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && vars[k] != null ? vars[k] : m;
    });
  }


  /* =========================================================
     Dodo Payments (Checkout Session · n8n 경유)
     · ?pay=dodo  → 이 브라우저는 Dodo 결제 (?pay=paypal 로 되돌림)
     · CONFIG.dodo.default = true → 모든 방문자 Dodo (라이브 전환 1줄)
     · API 키·상품 ID 는 n8n 에만 있고 프론트엔드에는 없다.
     ========================================================= */
  const DODO_FLAG_KEY = "ceptall_pay_provider_v1";
  const DODO_PENDING_KEY = "ceptall_dodo_pending_v1";
  let dodoBusy = false;

  function dodoActive() {
    const D = CONFIG.dodo || {};
    let p = "";
    try { p = String(new URLSearchParams(location.search).get(D.payParam || "pay") || "").toLowerCase(); } catch (e) {}
    if (p === "dodo" && D.enabled) { try { localStorage.setItem(DODO_FLAG_KEY, "dodo"); } catch (e) {} return true; }
    if (p === "paypal" || p === "payapp") { try { localStorage.removeItem(DODO_FLAG_KEY); } catch (e) {} return false; }
    if (D.enabled && D.default) return true;
    try { return !!(D.enabled && localStorage.getItem(DODO_FLAG_KEY) === "dodo"); } catch (e) { return false; }
  }

  /* =========================================================
     PayApp (국내 원화 결제 · WordPress lab-payapp REST 경유)
     · 한국어(ko) 방문자 → 페이앱(원화) · 해외(en·ja·es·zh) → PayPal (USD)
     · ?pay=payapp / ?pay=paypal 로 이 브라우저에서만 수동 전환(테스트)
     · ?pay=dodo 는 기존 Dodo Payments 테스트 분기
     · 금액·결제 확인·피드백 웹훅은 ceptall.co.kr 의 lab-payapp REST 가 담당하고
       PayApp 키는 WordPress 옵션에만 있다. 이 파일에는 공개 URL·금액만 둔다.
     ========================================================= */
  const PAYAPP_FLAG_KEY = "ceptall_payapp_" + (CONFIG.appId || "app");
  const PAYAPP_PENDING_KEY = "ceptall_payapp_pending_" + (CONFIG.appId || "app");
  const PAYAPP_PHONE_KEY = "ceptall_payapp_phone_v1";
  let payappBusy = false;
  let payappBtnEl = null;
  let payappScope = "";
  let payappReturnWatch = false;
  const payappCompleted = {};

  function payappConf() { return CONFIG.payapp || {}; }
  function krwText(n) { return Number(n || 0).toLocaleString("ko-KR") + "원"; }

  function payappActive() {
    const P = payappConf();
    if (!P.enabled) return false;
    const payParam = P.payParam || "pay";
    try {
      const v = String(new URLSearchParams(location.search).get(payParam) || "").toLowerCase();
      if (v === "payapp") {
        try { sessionStorage.setItem(PAYAPP_FLAG_KEY, "payapp"); localStorage.removeItem(DODO_FLAG_KEY); } catch (e) {}
        return true;
      }
      if (v === "paypal" || v === "dodo") {
        try { sessionStorage.removeItem(PAYAPP_FLAG_KEY); } catch (e) {}
        return false;
      }
      if (sessionStorage.getItem(PAYAPP_FLAG_KEY) === "payapp") return true;
    } catch (e) {}
    return !!(P.default && payLang() === "ko");
  }
  /* 지금 이 방문자가 쓸 결제 수단: dodo(테스트 플래그) > payapp(한국어 방문자) > paypal(그 외) */
  function payProvider() {
    if (dodoActive()) return "dodo";
    if (payappActive()) return "payapp";
    return "paypal";
  }
  function priceLabel() {
    if (payProvider() === "payapp") {
      const P = payappConf();
      return P.krwText || krwText(P.krw);
    }
    return CONFIG.priceText;
  }

  /* PayApp 결제창 바로 열기(redirectpay=1)는 recvphone이 있어야 동작한다(PayApp 문서).
     문자는 보내지 않으므로(smsuse=n) 구매자 휴대폰 번호를 한 번 받아 기억해 둔다. */
  function payappPhoneDigits(raw) {
    let d = String(raw || "").replace(/[^0-9]/g, "");
    if (d.indexOf("82") === 0 && d.length >= 12 && d.length <= 13) d = "0" + d.slice(2);
    return d;
  }
  function payappPhoneValid(d) { return /^01[016789][0-9]{7,8}$/.test(String(d || "")); }
  function payappPhoneSaved() {
    try { return payappPhoneDigits(localStorage.getItem(PAYAPP_PHONE_KEY) || ""); } catch (e) { return ""; }
  }
  function payappPhoneSave(d) { try { localStorage.setItem(PAYAPP_PHONE_KEY, d); } catch (e) {} }

  function loadPayAppJs() {
    return new Promise(function (resolve, reject) {
      if (window.PayApp) return resolve();
      const s = document.createElement("script");
      s.src = payappConf().jsUrl || "https://lite.payapp.kr/public/api/v2/payapp-lite.js";
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("payapp js")); };
      document.head.appendChild(s);
    });
  }

  function readPayappPending() {
    try {
      const p = JSON.parse(sessionStorage.getItem(PAYAPP_PENDING_KEY) || "null");
      return p && p.orderId ? p : null;
    } catch (e) { return null; }
  }
  function clearPayappPending() { try { sessionStorage.removeItem(PAYAPP_PENDING_KEY); } catch (e) {} }
  function cleanPayAppQuery() {
    try {
      const u = new URL(location.href);
      ["payapp_order", "payapp_token"].forEach(function (k) { u.searchParams.delete(k); });
      const qs = u.searchParams.toString();
      history.replaceState(null, "", u.pathname + (qs ? "?" + qs : "") + (u.hash || ""));
    } catch (e) {}
  }
  function payappButtonState(busy) {
    if (!payappBtnEl) return;
    payappBtnEl.disabled = !!busy;
    payappBtnEl.classList.toggle("is-busy", !!busy);
  }

  /* PayApp 결제 확인 폴링 — 결제는 PayAppWindow 팝업에서 진행되고,
     WordPress 피드백 웹훅이 주문을 paid 로 바꾸면 이 창에서 바로 잠금을 푼다. */
  function watchPayAppOrder(orderId, token, opts) {
    opts = opts || {};
    let tries = 0;
    const max = opts.max || 100;
    let closedSeen = 0;
    const returnMode = !!opts.returnMode; // 결제창에서 돌아온 직후의 확인 — '확인 중' 안내 + 시간이 지나면 '다시 확인' 버튼
    if (returnMode) {
      payappReturnWatch = true;
      if (payappScope) payNote(payappScope, "", pt("payappReturnChecking"));
    }
    function stop() {
      payappBusy = false;
      payappReturnWatch = false;
      payappButtonState(false);
      if (opts.onStop) { try { opts.onStop(); } catch (e) {} }
    }
    function recheck() {
      watchPayAppOrder(orderId, token, { max: 20, returnMode: true, fromQuery: true });
    }
    function failNote() {
      if (!opts.fromQuery) clearPayappPending();
      if (opts.quiet) return;
      const sc = opts.scope || payappScope;
      if (sc) payNote(sc, "err", pt("payappPendingSlow"), { label: pt("payappRecheck"), fn: recheck });
    }
    function check() {
      tries++;
      fetch(payappConf().verifyUrl + "?orderId=" + encodeURIComponent(orderId) + "&token=" + encodeURIComponent(token))
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.paid) {
            completePayAppOrder(d, orderId);
            if (opts.win) {
              try {
                if (!opts.win.closed) {
                  /* 결제창이 이미 이 앱(복귀 페이지)으로 돌아왔으면 창을 닫지 않는다 — 사용자가 결과를 보고 있는 창 */
                  let own = false;
                  try { own = !!(opts.win.location && opts.win.location.origin === location.origin); } catch (e) { own = false; }
                  if (!own) opts.win.close();
                }
              } catch (e) {}
            }
            stop();
            return;
          }
          const st = String((d && d.status) || "").toLowerCase();
          if (/(cancel|fail|expire|refund)/.test(st)) {
            clearPayappPending(); stop();
            const sc = opts.scope || payappScope;
            if (returnMode) {
              if (sc && !opts.quiet) payNote(sc, "err", pt("payappNotPaid"), { label: pt("payappRecheck"), fn: recheck });
            } else if (sc && !opts.quiet) payNote(sc, "", pt("payappCancel"));
            return;
          }
          if (opts.win) {
            let closed = false;
            try { closed = !!opts.win.closed; } catch (e) {}
            if (closed) {
              closedSeen++;
              if (closedSeen >= 2) {
                stop();
                const sc = opts.scope || payappScope;
                if (!returnMode && sc && !opts.quiet) payNote(sc, "", pt("payappCancel"));
                return;
              }
            } else closedSeen = 0;
          }
          if (tries < max) { setTimeout(check, 3000); return; }
          stop();
          if (returnMode) { failNote(); return; }
          if (opts.quiet) { clearPayappPending(); const sc = opts.scope || payappScope; if (sc) payNote(sc, "", ""); }
          else { const sc = opts.scope || payappScope; if (sc) payNote(sc, "err", pt("payappSlow")); }
        })
        .catch(function () {
          if (tries < max) { setTimeout(check, 3000); return; }
          stop();
          if (returnMode) { failNote(); return; }
          if (opts.quiet) { const sc = opts.scope || payappScope; if (sc) payNote(sc, "", ""); }
          else { const sc = opts.scope || payappScope; if (sc) payNote(sc, "err", pt("payappVerifyFail")); }
        });
    }
    check();
  }

  function completePayAppOrder(d, payappOrderId) {
    const key = String(payappOrderId || (d && d.mulNo) || "");
    if (key && payappCompleted[key]) return null;
    if (key) payappCompleted[key] = 1;
    clearPayappPending();
    cleanPayAppQuery();
    const at = new Date();
    const rec = {
      provider: "payapp",
      orderId: String(CONFIG.appId || "LAB").toUpperCase() + "-" + at.getTime().toString(36).toUpperCase(),
      captureId: (d && d.mulNo) || payappOrderId || "",
      status: "COMPLETED",
      amount: Number((d && d.amountKrw) || payappConf().krw || 0),
      amountKrw: Number((d && d.amountKrw) || payappConf().krw || 0),
      amountUsd: String(CONFIG.amount),
      currency: "KRW",
      product: CONFIG.productName,
      at: at.toISOString(),
      expiresAt: new Date(at.getTime() + Number(CONFIG.accessDays) * 86400000).toISOString()
    };
    savePurchase(rec);
    caTrack("app_pay_click", "completed");
    rerender();
    toast(pt("payappVerified"));
    return rec;
  }

  function mountPayApp(scope) {
    payappScope = scope;
    const host = document.getElementById("pp-host-" + scope);
    if (!host) return;
    if (ppInst[scope]) { try { ppInst[scope].close(); } catch (e) {} delete ppInst[scope]; }
    host.innerHTML = "";
    const phoneWrap = document.createElement("label");
    phoneWrap.className = "payapp-phone";
    phoneWrap.setAttribute("for", "payapp-phone");
    phoneWrap.innerHTML =
      '<span class="payapp-phone-label">' + esc(pt("payappPhoneLabel")) + "</span>" +
      '<input class="payapp-phone-input" type="tel" id="payapp-phone" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="' + esc(pt("payappPhonePh")) + '" />' +
      '<span class="payapp-phone-hint">' + esc(pt("payappPhoneHint")) + "</span>";
    host.appendChild(phoneWrap);
    const phoneInput = phoneWrap.querySelector("input");
    const savedPhone = payappPhoneSaved();
    if (savedPhone) phoneInput.value = savedPhone;
    phoneInput.addEventListener("input", function () { payNote(scope, "", ""); });

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dodo-pay";
    btn.innerHTML = '<span aria-hidden="true">💳</span><span>' + esc(pt("payappBtn", { amount: priceLabel() })) + "</span>";
    payappBtnEl = btn;
    btn.addEventListener("click", function () {
      if (payappBusy) return;
      const phone = payappPhoneDigits(phoneInput.value);
      if (!payappPhoneValid(phone)) {
        payNote(scope, "err", pt(phone ? "payappPhoneBad" : "payappPhoneReq"));
        try { phoneInput.focus(); } catch (e) {}
        return;
      }
      payappPhoneSave(phone);
      payappBusy = true;
      payappButtonState(true);
      payNote(scope, "", pt("payappPreparing"));
      caTrack("app_pay_click", "click");
      /* 복귀 URL 은 이 앱 화면 주소(location.href) — ?type= 등 결과 파라미터를 그대로 유지한다.
         (부모 셸 주소는 결과 파라미터가 없어 돌아왔을 때 결과 화면을 복원할 수 없다) */
      const retUrl = location.href;
      fetch(payappConf().createUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app: payappConf().appId || CONFIG.appId, returnUrl: retUrl })
      }).then(function (r) {
        return r.text().then(function (txt) {
          let j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch (e) { j = {}; }
          return { ok: r.ok, d: j };
        });
      }).then(function (res) {
        const d = res.d || {};
        if (!res.ok || !d.orderId) throw new Error(d.message || "payapp create failed");
        try { sessionStorage.setItem(PAYAPP_PENDING_KEY, JSON.stringify({ orderId: d.orderId, token: d.token, at: Date.now() })); } catch (e) {}
        return loadPayAppJs().then(function () {
          PayApp.setParam("userid", d.userid);
          PayApp.setParam("shopname", d.shopname || "ceptall");
          PayApp.setParam("goodname", d.goodname || CONFIG.productName);
          PayApp.setParam("price", String(d.amountKrw));
          PayApp.setParam("feedbackurl", d.feedbackurl);
          PayApp.setParam("returnurl", d.returnurl);
          PayApp.setParam("var1", d.orderId);
          PayApp.setParam("var2", d.token);
          /* redirectpay=1 + recvphone + shopname/goodname/price 가 있으면 lite.payapp.kr/pay 가
             결제요청 메시지 화면 대신 결제창으로 바로 보낸다. openpaytype 은 비워 둔다. */
          PayApp.setParam("recvphone", phone);
          PayApp.setParam("redirectpay", "1");
          PayApp.setParam("smsuse", "n");
          PayApp.setParam("checkretry", "y");
          PayApp.setParam("skip_cstpage", "y");
          let win = null;
          const origOpen = window.open;
          try {
            window.open = function () {
              const w = origOpen.apply(window, arguments);
              if (!win && w) win = w;
              return w;
            };
            PayApp.payrequest();
          } finally {
            try { window.open = origOpen; } catch (e) {}
          }
          if (!win) {
            clearPayappPending();
            payappBusy = false; payappButtonState(false);
            payNote(scope, "err", pt("payappPopupBlocked"));
            return;
          }
          payNote(scope, "", pt("payappConfirming"));
          watchPayAppOrder(d.orderId, d.token, { win: win, max: 100, scope: scope });
        });
      }).catch(function () {
        payappBusy = false; payappButtonState(false);
        clearPayappPending();
        payNote(scope, "err", pt("payappStartFail"));
      });
    });
    host.appendChild(btn);
    if (payappReturnWatch) payNote(scope, "", pt("payappReturnChecking"));
    else payNote(scope, "", "");
    sync();
  }

  /* PayApp 결제창에서 돌아왔을 때 — 쿼리 파라미터가 함께 전달된 경우 (또는 이 탭에 남은 주문으로 재확인) */
  function handlePayAppReturn() {
    if (!payappConf().enabled) return;
    let q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    const order = q.get("payapp_order") || "";
    const token = q.get("payapp_token") || "";
    const pending = readPayappPending();
    if (order && token) {
      watchPayAppOrder(order, token, { max: 20, returnMode: true, fromQuery: true });
      return;
    }
    if (pending && pending.orderId && pending.token && Date.now() - Number(pending.at || 0) < 2 * 3600 * 1000) {
      watchPayAppOrder(pending.orderId, pending.token, { max: 20, returnMode: true });
      return;
    }
    if (pending) clearPayappPending();
  }

  function mountPay(scope) {
    const prov = payProvider();
    if (prov === "dodo") mountDodo(scope);
    else if (prov === "payapp") mountPayApp(scope);
    else mountPayPal(scope);
  }

  function dodoReturnUrl() {
    let u = location.origin + location.pathname + "?pay=dodo";
    if (state.type) u += "&type=" + encodeURIComponent(state.type);
    const lg = payLang();
    if (lg && lg !== "ko") u += "&lang=" + encodeURIComponent(lg);
    return u;
  }

  function saveDodoPending() {
    try {
      sessionStorage.setItem(DODO_PENDING_KEY, JSON.stringify({ app: CONFIG.dodo.appCode || "", type: state.type || "", ratios: state.ratios || null,  at: Date.now() }));
    } catch (e) {}
  }

  function cleanDodoQuery() {
    try {
      const u = new URL(location.href);
      ["payment_id", "subscription_id", "status", "license_key", "email"].forEach(function (k) { u.searchParams.delete(k); });
      const qs = u.searchParams.toString();
      history.replaceState(null, "", u.pathname + (qs ? "?" + qs : "") + (u.hash || ""));
    } catch (e) {}
  }

  function dodoVerify(pid) {
    const base = (CONFIG.dodo.verifyUrl || "").trim();
    if (!base) return Promise.resolve({});
    const url = base + (base.indexOf("?") >= 0 ? "&" : "?") +
      "payment_id=" + encodeURIComponent(pid) + "&app=" + encodeURIComponent(CONFIG.dodo.appCode || "");
    return fetch(url, { method: "GET" }).then(function (r) { return r.json(); }).catch(function () { return {}; });
  }

  function restoreAfterDodo() {
    let p = null;
    try { p = JSON.parse(sessionStorage.getItem(DODO_PENDING_KEY) || "null"); sessionStorage.removeItem(DODO_PENDING_KEY); } catch (e) {}
    if (p && p.app === "mbti" && p.type && window.MBTILab && typeof window.MBTILab.demo === "function") {
      window.MBTILab.demo(p.type, p.ratios || null);
    }
  }

  function handleDodoReturn() {
    let q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    const pid = q.get("payment_id") || "";
    if (!pid) return;
    const st = String(q.get("status") || "").toLowerCase();
    cleanDodoQuery();
    if (st && st !== "succeeded" && st !== "active") {
      toast(pt("dodoNotPaid", { status: st || "-" }));
      return;
    }
    toast(pt("dodoVerifying"));
    dodoVerify(pid).then(function (d) {
      if (!d || d.paid !== true) {
        toast(pt("dodoVerifyFail"));
        return;
      }
      const at = d.created_at ? new Date(d.created_at) : new Date();
      const base = isNaN(at.getTime()) ? new Date() : at;
      const rec = {
        provider: "dodo",
        orderId: pid,
        status: "COMPLETED",
        amount: String(CONFIG.amount),
        currency: CONFIG.currency || "USD",
        product: CONFIG.productName,
        method: d.method || "",
        at: base.toISOString(),
        expiresAt: new Date(base.getTime() + Number(CONFIG.accessDays) * 86400000).toISOString()
      };
      savePurchase(rec);
      caTrack("app_pay_click", "completed");
      restoreAfterDodo();
      rerender();
      toast(pt("opened"));
    });
  }

  function mountDodo(scope) {
    const host = document.getElementById("pp-host-" + scope);
    if (!host) return;
    if (ppInst[scope]) { try { ppInst[scope].close(); } catch (e) {} delete ppInst[scope]; }
    if (!CONFIG.dodo || !CONFIG.dodo.checkoutUrl) { payNote(scope, "err", pt("dodoFail")); return; }
    host.innerHTML = "";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dodo-pay";
    btn.innerHTML = '<span aria-hidden="true">💳</span><span>' + esc(pt("dodoBtn")) + "</span>";
    btn.addEventListener("click", function () {
      if (dodoBusy) return;
      dodoBusy = true;
      btn.disabled = true;
      btn.classList.add("is-busy");
      payNote(scope, "", pt("dodoPreparing"));
      caTrack("app_pay_click", "click");
      saveDodoPending();
      const ko = /^ko/i.test(String(navigator.language || ""));
      const body = { product: "allpass", app: CONFIG.dodo.appCode || "", returnUrl: dodoReturnUrl(), country: ko ? "KR" : "" };
      fetch(CONFIG.dodo.checkoutUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }).then(function (r) {
        return r.json().then(function (j) { return { ok: r.ok, d: j || {} }; });
      }).then(function (res) {
        dodoBusy = false; btn.disabled = false; btn.classList.remove("is-busy");
        const url = res.d && (res.d.checkout_url || res.d.checkoutUrl || "");
        if (!res.ok || !url) { payNote(scope, "err", pt("dodoFail")); return; }
        let w = null;
        try { w = window.open(url, "_blank"); } catch (e) { w = null; }
        if (w) { payNote(scope, "", pt("dodoNewTab")); return; }
        payNote(scope, "", pt("dodoPreparing"));
        try { (window.top || window).location.href = url; } catch (e) { location.href = url; }
      }).catch(function () {
        dodoBusy = false; btn.disabled = false; btn.classList.remove("is-busy");
        payNote(scope, "err", pt("dodoFail"));
      });
    });
    host.appendChild(btn);
    payNote(scope, "", "");
    sync();
  }

  function bindStorageSync() {
    if (bindStorageSync._bound) return;
    bindStorageSync._bound = true;
    window.addEventListener("storage", function (e) {
      if (!e || (e.key !== CONFIG.storageKey && e.key !== CONFIG.legacyStorageKey)) return;
      const had = isUnlocked();
      state.purch = loadPurchase();
      if (state.purch) {
        const exp = recordExpiry(state.purch);
        if (exp !== null && exp <= Date.now()) { state.purch = null; state.expired = true; }
      }
      if (!had && isUnlocked()) {
        if (state.type) rerender();
        toast(pt("opened"));
      } else {
        if (state.type) rerender();
      }
    });
  }

  /* ---------- SDK 로드 ---------- */
  let ppSdk = null;
  function paySdkUrl() {
    if (CONFIG.sdkUrl) return CONFIG.sdkUrl;
    return "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(CONFIG.clientId) +
      "&currency=" + encodeURIComponent(CONFIG.currency || "USD") +
      "&intent=" + encodeURIComponent(CONFIG.intent || "capture");
  }
  function loadPayPal() {
    if (window.paypal && window.paypal.Buttons) return Promise.resolve(window.paypal);
    if (ppSdk) return ppSdk;
    ppSdk = new Promise(function (resolve, reject) {
      const s = document.createElement("script");
      s.src = paySdkUrl();
      s.async = true;
      s.onload = function () {
        if (window.paypal && window.paypal.Buttons) resolve(window.paypal);
        else reject(new Error("paypal-unavailable"));
      };
      s.onerror = function () { reject(new Error("paypal-sdk-error")); };
      (document.head || document.documentElement).appendChild(s);
    });
    ppSdk.catch(function () { ppSdk = null; });
    return ppSdk;
  }

  /* ---------- 안내 문구 ---------- */
  function payNote(scope, tone, msg, action) {
    const box = document.getElementById("pp-note-" + scope);
    if (!box) return;
    if (!msg) {
      box.className = "pp-note";
      box.innerHTML = "";
      return;
    }
    box.className = "pp-note is-on" + (tone === "err" ? " is-err" : tone === "ok" ? " is-ok" : "");
    box.innerHTML = '<span aria-hidden="true">' + (tone === "err" ? "⚠️" : tone === "ok" ? "✅" : "ℹ️") + "</span><span>" + esc(msg) + "</span>" +
      (action && action.label ? '<button type="button" class="pp-act">' + esc(action.label) + "</button>" : "");
    if (action && typeof action.fn === "function") {
      const b = box.querySelector(".pp-act");
      if (b) b.addEventListener("click", function (e) { e.preventDefault(); action.fn(); });
    }
    sync();
  }

  function captureIdOf(details) {
    try {
      const pu = details.purchase_units && details.purchase_units[0];
      const cap = pu && pu.payments && pu.payments.captures && pu.payments.captures[0];
      return (cap && cap.id) || "";
    } catch (e) {
      return "";
    }
  }

  /* ---------- 버튼 렌더 + 결제 처리 ---------- */
  const ppInst = {};
  function mountPayPal(scope) {
    const host = document.getElementById("pp-host-" + scope);
    if (!host) return;
    // 언어 전환 등으로 잠금 카드를 다시 그릴 때 이전 PayPal 인스턴스를 먼저 정리한다
    if (ppInst[scope]) {
      try { ppInst[scope].close(); } catch (e) {}
      delete ppInst[scope];
    }
    host.innerHTML = '<div class="pp-loading">' + esc(pt("loading")) + "</div>";

    loadPayPal().then(function (paypal) {
      const live = document.getElementById("pp-host-" + scope);
      if (!live) return; // 화면이 다시 그려졌으면 그쪽에서 새로 붙인다
      live.innerHTML = "";

      let btn;
      try {
        btn = paypal.Buttons({
          style: { layout: "vertical", shape: "pill", color: "gold", label: "paypal", height: 48, tagline: false },
          createOrder: function (data, actions) {
            payNote(scope, "", "");
            caTrack("app_pay_click", "click");
            return actions.order.create({
              intent: "CAPTURE",
              application_context: {
                brand_name: "ceptall",
                shipping_preference: "NO_SHIPPING",
                user_action: "PAY_NOW"
              },
              purchase_units: [{
                description: CONFIG.itemDesc,
                amount: { currency_code: CONFIG.currency, value: CONFIG.amount }
              }]
            });
          },
          onApprove: function (data, actions) {
            payNote(scope, "", pt("capturing"));
            return actions.order.capture().then(function (details) {
              const st = (details && details.status) || "";
              if (st !== "COMPLETED") {
                payNote(scope, "err", pt("notCompleted", {
                  status: st || "-",
                  id: (details && details.id) || data.orderID || "-"
                }));
                return;
              }
              const at = new Date();
              const rec = {
                provider: "paypal",
                orderId: details.id || data.orderID || "",
                captureId: captureIdOf(details),
                payerId: (details.payer && details.payer.payer_id) || "",
                status: "COMPLETED",
                amount: CONFIG.amount,
                currency: CONFIG.currency,
                product: CONFIG.productName,
                at: at.toISOString(),
                expiresAt: new Date(at.getTime() + Number(CONFIG.accessDays) * 86400000).toISOString()
              };
              savePurchase(rec);
              caTrack("app_pay_click", "completed");
              rerender();
              toast(pt("opened"));
            }).catch(function () {
              payNote(scope, "err", pt("captureFail"));
            });
          },
          onCancel: function () {
            payNote(scope, "", pt("cancel"));
          },
          onError: function () {
            payNote(scope, "err", pt("error"));
          }
        });
      } catch (e) {
        payNote(scope, "err", pt("noRender"));
        return;
      }

      if (btn && typeof btn.isEligible === "function") {
        let ok = true;
        try { ok = btn.isEligible(); } catch (e) { ok = false; }
        if (!ok) {
          payNote(scope, "err", pt("noRender"));
          return;
        }
      }
      ppInst[scope] = btn;
      const p = btn.render(live);
      if (p && typeof p.then === "function") {
        p.then(function () {
          payNote(scope, "", "");
        }, function () {
          // 버튼이 실제로 그려졌으면 안내문을 띄우지 않는다
          if (!live.querySelector("iframe")) payNote(scope, "err", pt("sdkFail"));
        });
      }
    }).catch(function () {
      const live = document.getElementById("pp-host-" + scope);
      if (live) live.innerHTML = '<div class="pp-note is-on is-err"><span aria-hidden="true">⚠️</span><span>' + esc(pt("sdkFail")) + "</span></div>";
    });
  }

  function copyOrderId() {
    const id = (state.purch && state.purch.orderId) || "";
    if (!id) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(id).then(function () { toast(pt("copied")); }, function () { toast(id); });
        return;
      }
    } catch (e) {}
    toast(id);
  }

  /* =========================================================
     부트
     ========================================================= */
  function previewFromUrl() {
    return false;
  }

  function init() {
    handleDodoReturn();
    handlePayAppReturn();
    bindStorageSync();
    relocalize();
    if (window.I18N) {
      window.I18N.onChange(function () {
        relocalize();
        if (state.type) rerender();
      });
    }
    state.preview = state.preview || previewFromUrl();
    state.purch = loadPurchase();

    // 기간제 검증 — 저장된 만료 시각이 지났으면 잠금 화면으로 되돌린다
    if (state.purch) {
      const exp = recordExpiry(state.purch);
      if (exp !== null && exp <= Date.now()) expirePurchase();
    }
    /* 지금 저장소에 남아 있는 이용권 기록을 부모 미러에도 밀어 둔다 (이 업데이트 전 결제분 포함) */
    bridgeMirrorPresent();

    // 결과 화면이 이미 그려진 뒤에 저장된 이용권을 읽은 경우 — 잠금→열림(또는 만료 안내)으로 다시 그린다
    if ((isUnlocked() || state.expired) && state.type) rerender();

    if (state.preview) document.documentElement.setAttribute("data-pro-preview", "1");

    // ?preview=pro — 유형이 없으면 예시 유형으로 리포트를 바로 보여준다 (운영자 검수용)
    if (state.preview) {
      if (state.type) {
        if (!state.ratios) state.ratios = demoRatios(state.type);
        rerender();
      } else if (window.MBTILab && typeof window.MBTILab.demo === "function") {
        window.MBTILab.demo("ENFP", demoRatios("ENFP"));
      }
    }
  }

  /* 공개 API */
  window.ProMBTI = {
    attach: attachMBTI,
    isUnlocked: isUnlocked,
    config: CONFIG,
    report: reportHTML
  };
  // 무료 결과(app.js)는 window.Pro.attachMBTI 로 호출한다
  window.Pro = window.Pro || {};
  window.Pro.attachMBTI = attachMBTI;
  window.Pro.isUnlocked = isUnlocked;
  window.Pro.config = CONFIG;

  // 스크립트 실행 시점에 미리보기 상태를 잡아둔다 (app.js 가 먼저 그리는 경우 대비)
  state.preview = previewFromUrl();

  function bootPro() {
    if (window.I18N && window.I18N.ready) window.I18N.ready.then(init);
    else init();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootPro);
  } else {
    bootPro();
  }
  /* 부모 도메인 미러 요청 — 부팅 직후와, 부모 리스너가 늦게 붙었을 때를 위해 몇 번 더 보낸다 */
  bridgeRequest();
  window.addEventListener("load", function () { bridgeRequest(); setTimeout(bridgeRequest, 700); });
  setTimeout(bridgeRequest, 400);
})(window, document);
