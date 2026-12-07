/* =========================================================
   MBTI 심화 리포트 — 유료(PRO) 레이어
   · 무료 결과 아래 잠금 카드 + 블러 미리보기
   · 잠금 해제 시 유형 × 응답 비율(E/I·S/N·T/F·J/P) 기반 심화 리포트
     - 연애·결혼 심층 (궁합 TOP 3 / 주의 TOP 3 / 갈등 패턴과 화해법)
     - 소비·재테크 딥다이브 (충동소비 트리거 / 저축·투자 스타일)
     - 커리어·협업 (강점 포지션 / 번아웃 신호와 회복법)
     - 나만의 주간 실행 팁
   · Polar Checkout Link + License Key API (타로·사주와 같은 구조)
   ========================================================= */
(function (window, document) {
  "use strict";

  const tr = (x) => (window.I18N ? window.I18N.t(x) : x);
  const trf = (x, v) => (window.I18N ? window.I18N.f(x, v) : x);
  const LC = (v) => (window.I18N ? window.I18N.L(v) : v);
  const koMode = () => !window.I18N || window.I18N.lang() === "ko";

  const CONFIG = Object.assign(
    {
      checkoutUrl: "",
      organizationId: "",
      benefitId: "",
      portalUrl: "",
      priceText: "$2.99",
      // 기간제 이용권 — 결제일(또는 Polar expires_at)부터 accessDays일
      accessDays: 30,
      priceNote: "30일 이용권 · MBTI·이상형 심화 리포트",
      productName: "MBTI 심화 리포트",
      storageKey: "ceptall_pro_purchase_v1",
      previewParam: "preview",
      previewValue: "pro",
      apiBase: "https://api.polar.sh"
    },
    window.POLAR_CONFIG || {}
  );

  const state = {
    preview: false,
    purch: null,
    expired: false,
    type: null,
    ratios: null,
    busy: false
  };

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

  /* ---------- 결제 기록 (Polar License Key) ---------- */
  function loadPurchase() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || !(d.licenseKey || d.code)) return null;
      return d;
    } catch (e) {
      return null;
    }
  }
  function savePurchase(rec) {
    state.purch = rec;
    state.expired = false;
    try { localStorage.setItem(CONFIG.storageKey, JSON.stringify(rec)); } catch (e) {}
  }
  // 기간제 이용권 — 만료 시각(없으면 확인 시점 + accessDays)이 지나면 잠근다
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
    if (!rec || !(rec.licenseKey || rec.code)) return false;
    if (rec.status && rec.status !== "granted") return false;
    const t = recordExpiry(rec);
    return t === null || t > Date.now();
  }
  function expirePurchase() {
    state.purch = null;
    state.expired = true;
    try { localStorage.removeItem(CONFIG.storageKey); } catch (e) {}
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
  function maskCode(c) {
    if (!c) return "";
    const s = String(c);
    if (s.length <= 12) return s;
    return s.slice(0, 6) + "…" + s.slice(-4);
  }

  /* ---------- Polar 이용권 코드 검증 ----------
     고객용 공개 엔드포인트만 사용한다 (인증 토큰 없음, 브라우저에서 호출 가능).
       POST {apiBase}/v1/customer-portal/license-keys/validate  200 = 유효 / 404 = 무효
       POST {apiBase}/v1/customer-portal/license-keys/activate  (기기 활성화 한도가 켜진 상품일 때)
     요청 본문: { key, organization_id, benefit_id? }
  ------------------------------------------------ */
  function polarReady() {
    return !!(CONFIG.organizationId && String(CONFIG.organizationId).trim());
  }
  function polarUrl(path) {
    const base = String(CONFIG.apiBase || "https://api.polar.sh").replace(/\/+$/, "");
    return base + "/v1/customer-portal/license-keys/" + path;
  }
  function polarBody(key) {
    const body = { key: key, organization_id: String(CONFIG.organizationId).trim() };
    if (CONFIG.benefitId) body.benefit_id = String(CONFIG.benefitId).trim();
    return body;
  }
  function deviceLabel() {
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    return "ceptall web · " + (/iPhone|iPad|Android/i.test(ua) ? "mobile" : "desktop");
  }

  async function polarCall(path, body) {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctl ? setTimeout(function () { ctl.abort(); }, 12000) : null;
    try {
      const res = await fetch(polarUrl(path), {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctl ? ctl.signal : undefined,
        cache: "no-store",
        credentials: "omit"
      });
      const data = await res.json().catch(function () { return null; });
      return { ok: res.ok, status: res.status, data: data || {} };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function acceptedRecord(key, activationId, data) {
    const d = data || {};
    const rec = {
      licenseKey: key,
      code: key,
      activationId: activationId || (d.activation && d.activation.id) || "",
      customerId: d.customer_id || "",
      status: d.status || "granted",
      expiresAt: d.expires_at || null,
      product: CONFIG.productName,
      at: new Date().toISOString()
    };
    // Polar가 만료 시각을 주지 않으면 확인 시점부터 accessDays일로 계산한다.
    if (!rec.expiresAt && Number(CONFIG.accessDays) > 0)
      rec.expiresAt = new Date(Date.parse(rec.at) + Number(CONFIG.accessDays) * 86400000).toISOString();
    rec.checkedAt = rec.at;
    return rec;
  }

  // 이용권 코드(License Key)를 Polar로 확인한다. validate → (404면) activate
  async function verifyLicense(rawKey) {
    const typed = String(rawKey || "").trim();
    if (!typed) return { ok: false, msg: tr("이용권 코드를 입력해 주세요.") };
    if (!polarReady())
      return {
        ok: false,
        msg: tr("Polar 연동 준비 중이에요. Organization ID가 연결되면 이용권 코드를 바로 확인할 수 있어요.")
      };

    // 코드는 대문자로 발급되므로, 소문자로 붙여넣은 경우 한 번 더 시도한다.
    const tries = [typed];
    const upper = typed.toUpperCase();
    if (upper !== typed) tries.push(upper);

    let notFound = false;
    let netError = false;
    let serverError = false;

    for (let i = 0; i < tries.length; i++) {
      let r;
      try {
        r = await polarCall("validate", polarBody(tries[i]));
      } catch (e) {
        netError = true;
        break;
      }
      if (r.ok) {
        const rec = acceptedRecord(tries[i], "", r.data);
        if (!recordValid(rec))
          return { ok: false, msg: tr("이용권 코드의 이용 기간이 끝났거나 사용이 중지됐어요. Polar 고객 포털에서 상태를 확인하거나 새 이용권을 구매해 주세요.") };
        return {
          ok: true,
          rec: rec,
          msg: tr("이용권 코드가 확인됐어요. 심화 리포트를 열었습니다.")
        };
      }
      if (r.status === 404) { notFound = true; continue; }
      if (r.status === 400)
        return { ok: false, msg: tr("이용권 코드의 사용 한도를 넘었어요. Polar 고객 포털에서 남은 사용량을 확인해 주세요.") };
      if (r.status === 422) {
        const bad = JSON.stringify((r.data && r.data.detail) || "");
        if (bad.indexOf("organization_id") >= 0)
          return { ok: false, msg: tr("Polar 설정(Organization ID)이 올바르지 않아요. 운영자가 assets/pro-config.js의 organizationId를 확인해야 합니다.") };
        return { ok: false, msg: tr("이용권 코드 형식이 맞지 않아요. 결제 메일의 코드를 그대로 복사해 붙여넣어 주세요.") };
      }
      if (r.status >= 500) { serverError = true; break; }
      notFound = true;
    }

    // 404는 '없는 코드'이거나 '기기 활성화가 먼저 필요함'일 수 있다.
    if (notFound && !netError && !serverError) {
      for (let i = 0; i < tries.length; i++) {
        let a;
        try {
          a = await polarCall("activate", Object.assign(polarBody(tries[i]), { label: deviceLabel() }));
        } catch (e) {
          netError = true;
          break;
        }
        if (a.ok) {
          const actId = (a.data && a.data.id) || "";
          const lk = (a.data && a.data.license_key) || a.data || {};
          const rec = acceptedRecord(tries[i], actId, lk);
          if (!recordValid(rec))
            return { ok: false, msg: tr("이용권 코드의 이용 기간이 끝났거나 사용이 중지됐어요. Polar 고객 포털에서 상태를 확인하거나 새 이용권을 구매해 주세요.") };
          return {
            ok: true,
            rec: rec,
            msg: tr("이용권 코드가 확인됐어요. 심화 리포트를 열었습니다.")
          };
        }
        if (a.status >= 500) { serverError = true; break; }
      }
    }

    if (netError)
      return { ok: false, msg: tr("Polar에 연결하지 못했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.") };
    if (serverError)
      return { ok: false, msg: tr("Polar가 응답하지 않아요. 잠시 후 다시 시도해 주세요.") };
    return {
      ok: false,
      msg: tr("이용권 코드를 확인하지 못했어요. 결제 완료 메일이나 Polar 고객 포털에 있는 코드를 그대로 붙여넣어 주세요.")
    };
  }

  /* ---------- 페이지 로드 시 기간 · 상태 재검증 ----------
     · 저장된 만료 시각이 지났으면 네트워크 없이 바로 잠근다.
     · Polar에 다시 물어 status가 granted가 아니면 잠근다.
     · 네트워크·서버 오류에서는 결제한 사람을 잠그지 않도록 저장된 기록을 둔다.
  ------------------------------------------------ */
  async function revalidatePurchase() {
    const rec = state.purch;
    if (!rec || state.preview) return;
    const exp = recordExpiry(rec);
    if (exp !== null && exp <= Date.now()) { expirePurchase(); return; }
    if (!polarReady()) return;
    const key = rec.licenseKey || rec.code;
    let r;
    try {
      r = await polarCall("validate", polarBody(key));
    } catch (e) {
      return;
    }
    if (r.ok) {
      const d = r.data || {};
      const status = d.status || "granted";
      if (status !== "granted") { expirePurchase(); return; }
      const next = Object.assign({}, rec, {
        status: status,
        expiresAt: d.expires_at || rec.expiresAt || null,
        checkedAt: new Date().toISOString()
      });
      if (!recordValid(next)) { expirePurchase(); return; }
      savePurchase(next);
      return;
    }
    if (r.status === 404) {
      // 기기 활성화가 필요한 상품이면 validate가 404다. activate로 한 번 더 확인한다.
      let a;
      try {
        a = await polarCall("activate", Object.assign(polarBody(key), { label: deviceLabel() }));
      } catch (e) {
        return;
      }
      if (a.ok) {
        const lk = (a.data && a.data.license_key) || a.data || {};
        const next = Object.assign({}, rec, {
          status: lk.status || "granted",
          expiresAt: lk.expires_at || rec.expiresAt || null,
          checkedAt: new Date().toISOString()
        });
        if (!recordValid(next)) { expirePurchase(); return; }
        savePurchase(next);
        return;
      }
      if (a.status === 404) { expirePurchase(); return; } // 없는 코드 = 회수·삭제된 이용권
      return; // 403(활성화 한도) 등은 저장된 기록 유지
    }
    // 5xx·기타 오류는 서버 점검으로 보고 저장된 기록을 유지한다.
  }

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

  function compatRow(r, rank, isWarn) {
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
          '<p class="pc-risk">' + esc(pick.diff ? p.diffRisk : p.sameRisk) + '</p>') +
      "</div>";
  }

  function loveHTML(code, deep, ratios) {
    const lists = compatLists(code);
    // 가장 강하게 기운 축을 갈등 장면으로 쓴다 (그 쪽에서 부딪히기 쉬움)
    let gap = null;
    let gapPct = -1;
    AXES.forEach(function (ax) {
      const p = pctOf(ratios, ax.key);
      if (p != null && p > gapPct) { gapPct = p; gap = ax.key; }
    });
    const cf = CONFLICT[gap || "TF"];

    return secTitle("02", tr("연애 · 결혼 심층"), tr("패턴과 궁합")) +
      '<div class="pro-card"><h4><span class="ico">💗</span>' + tr("내 연애의 반복 패턴") + '</h4>' +
      '<p>' + esc(deep.love.pattern) + '</p>' +
      '<div class="pro-tip"><span class="ti">🔍</span><span><b>' + tr("상대가 서운해하는 지점") + '</b><br>' + esc(deep.love.blind) + '</span></div>' +
      "</div>" +

      '<div class="pro-card"><h4><span class="ico">💞</span>' + tr("잘 맞는 유형 TOP 3") + '</h4>' +
      '<p class="pro-lead">' + tr("응답 비율과 유형 조합으로 계산한 순서예요. 궁합 지수가 높을수록 부딪힘이 적고, 낮을수록 배울 게 많아요.") + '</p>' +
      '<div class="pro-compat">' + lists.top.map((r, i) => compatRow(r, i + 1, false)).join("") + "</div>" +
      "</div>" +

      '<div class="pro-card"><h4><span class="ico">⚠️</span>' + tr("주의할 유형 TOP 3") + '</h4>' +
      '<p class="pro-lead">' + tr("나쁜 궁합이 아니라, 설명 없이 지나가면 서로 상처가 되는 조합이에요. 아래 문장만 기억하면 훨씬 편해져요.") + '</p>' +
      '<div class="pro-compat">' + lists.warn.map((r, i) => compatRow(r, i + 1, true)).join("") + "</div>" +
      "</div>" +

      '<div class="pro-card"><h4><span class="ico">🌩</span>' + tr("갈등 패턴과 화해법") + '</h4>' +
      '<p>' + esc(cf.scene) + '</p>' +
      '<div class="pro-tip"><span class="ti">🛠</span><span><b>' + tr("화해 문장") + '</b><br>' + esc(deep.love.reconcile) + '</span></div>' +
      '<div class="pro-tip" style="margin-top:7px"><span class="ti">✅</span><span><b>' + tr("다음에 이렇게") + '</b><br>' + esc(cf.fix) + '</span></div>' +
      "</div>" +

      '<div class="pro-card"><h4><span class="ico">🏠</span>' + tr("같이 살게 된다면") + '</h4>' +
      '<p>' + esc(deep.love.marriage) + '</p></div>';
  }

  function moneyHTML(deep) {
    return secTitle("03", tr("소비 · 재테크 딥다이브"), tr("새는 곳 찾기")) +
      '<div class="pro-card"><h4><span class="ico">🎯</span>' + tr("충동소비 트리거") + '</h4>' +
      '<ul class="pro-trig">' + deep.money.trigger.map((x, i) =>
        '<li><span class="tri-no">' + (i + 1) + '</span><span>' + esc(x) + '</span></li>').join("") + "</ul>" +
      '<p style="margin-top:12px">' + esc(deep.money.style) + '</p></div>' +

      '<div class="pro-card"><h4><span class="ico">🧾</span>' + tr("돈이 새는 지점") + '</h4>' +
      '<p>' + esc(deep.money.leak) + '</p>' +
      '<div class="pro-tip" style="margin-top:11px"><span class="ti">📌</span><span><b>' + tr("이번 달 규칙") + '</b><br>' + esc(deep.money.rule) + '</span></div></div>' +

      '<div class="pro-card"><h4><span class="ico">🏦</span>' + tr("나에게 맞는 저축 · 투자") + '</h4>' +
      '<div class="pro-cell"><b>' + tr("저축") + '</b><p>' + esc(deep.money.save) + '</p></div>' +
      '<div class="pro-cell"><b>' + tr("투자") + '</b><p>' + esc(deep.money.invest) + '</p></div>' +
      '<p class="pro-fine" style="margin-top:10px">' + tr("※ 투자 정보는 일반적인 성향 안내이며, 종목 추천이나 수익 보장이 아니에요.") + '</p></div>';
  }

  function workHTML(deep) {
    return secTitle("04", tr("커리어 · 협업"), tr("강점과 소진")) +
      '<div class="pro-card"><h4><span class="ico">🧭</span>' + tr("강점 포지션") + '</h4>' +
      '<p>' + esc(deep.work.position) + '</p>' +
      '<p style="margin-top:9px">' + esc(deep.work.role) + '</p></div>' +

      '<div class="pro-card"><h4><span class="ico">🤝</span>' + tr("협업에서 부딪히는 지점") + '</h4>' +
      '<p>' + esc(deep.work.friction) + '</p>' +
      '<div class="pro-tip" style="margin-top:11px"><span class="ti">🌱</span><span><b>' + tr("다음 단계") + '</b><br>' + esc(deep.work.growth) + '</span></div></div>' +

      '<div class="pro-card"><h4><span class="ico">🔋</span>' + tr("번아웃 신호와 회복법") + '</h4>' +
      '<p class="pro-lead">' + tr("아래 신호가 2개 이상 보이면, 지금은 성과보다 회복이 먼저예요.") + '</p>' +
      '<ul class="pro-signal">' + deep.work.burnout.map((x) =>
        '<li><span>⚠️</span><span>' + esc(x) + '</span></li>').join("") + "</ul>" +
      '<div class="pro-fix">' + deep.work.recover.map((x) =>
        '<div><span class="ti">✓</span><span>' + esc(x) + '</span></div>').join("") + "</div></div>";
  }

  function weeklyHTML(code, deep) {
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

    return secTitle("05", tr("나만의 주간 실행 팁"), tr("이번 주")) +
      '<div class="pro-card">' +
      '<h4><span class="ico">📅</span>' + tr("요일별로 하나씩") + '</h4>' +
      '<div class="pro-week">' + rows.join("") + '</div></div>' +
      '<div class="pro-card"><h4><span class="ico">✍️</span>' + tr("이번 주에 꼭 해볼 것") + '</h4>' +
      '<ul class="pro-steps">' + deep.weekly.map((x) => '<li>' + esc(x) + '</li>').join("") + "</ul></div>";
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
    return secTitle("06", tr("축 정밀 해석"), tr("응답 비율")) +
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
      moneyHTML(deep) +
      workHTML(deep) +
      weeklyHTML(code, deep) +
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

  function teaserHTML(code) {
    const deep = DEEP()[code];
    const t = TYPES()[code];
    if (!deep) return "";
    const top = compatLists(code).top.map((r) => r.code + " " + r.score).join(" · ");
    const rows = [
      ["💗", tr("연애의 반복 패턴"), truncate(deep.love.pattern, 64)],
      ["🫶", tr("잘 맞는 유형 TOP 3"), top],
      ["⚠️", tr("주의할 유형과 갈등 패턴"), truncate(deep.love.conflict, 56)],
      ["🎯", tr("충동소비 트리거"), koMode() ? deep.money.trigger[0] + tr(" 외 2개") : trf("{t} + 2 more", { t: deep.money.trigger[0] })],
      ["🏦", tr("저축 · 투자 스타일"), truncate(deep.money.save, 52)],
      ["🧭", tr("강점 포지션"), truncate(deep.work.position, 46)],
      ["🔋", tr("번아웃 신호"), truncate(deep.work.burnout[0], 44)],
      ["📅", tr("주간 실행 팁"), truncate(deep.weekly[0], 44)]
    ];
    return '<div class="pro-blur">' +
      '<div class="pro-blur-in">' +
      rows.map((r) => '<div class="pb-row"><span>' + r[0] + '</span><div><b>' + r[1] + '</b><p>' + esc(r[2]) + '</p></div></div>').join("") +
      "</div>" +
      '<span class="pro-blur-tag">🔒 ' + (koMode() ? esc(t.nick) + " 심화 리포트는 이렇게 이어져요" : trf("{nick} · the full report continues like this", { nick: esc(t.nick) })) + "</span></div>";
  }

  function lockHTML() {
    const forSale = !!CONFIG.checkoutUrl;
    const feats = [
      tr("<b>연애·결혼 심층</b> — 잘 맞는/주의할 유형 TOP 3, 갈등 패턴과 화해 문장"),
      tr("<b>소비·재테크</b> — 충동소비 트리거, 새는 지점, 나에게 맞는 저축·투자"),
      tr("<b>커리어·협업</b> — 강점 포지션, 부딪히는 지점, 번아웃 신호와 회복법"),
      tr("<b>주간 실행 팁</b> — 요일별로 하나씩, 이번 주에 바로 해볼 것")
    ];
    return '<div class="pro-lock">' +
      '<div class="lock-ico">🔒</div>' +
      "<h3>" + tr("MBTI 심화 리포트 전체 열기") + (forSale ? " — " + esc(CONFIG.priceText) : "") + "</h3>" +
      (state.expired
        ? '<div class="pro-notice is-err" style="margin-bottom:12px"><span>⏳</span><span>' + trf("이용권 이용 기간({n}일)이 끝나 잠금 상태로 돌아갔어요. 새 이용권 코드를 입력하면 다시 열려요.", { n: esc(String(CONFIG.accessDays)) }) + '</span></div>' 
        : "") +
      '<p class="lock-desc">' + tr("지금 본 무료 결과는 유형과 기본 성향까지예요. 심화 리포트는 <b>내 응답 비율(E/I·S/N·T/F·J/P)</b>까지 반영해서 연애·돈·일을 따로 더 깊게 봐요.") + '</p>' +
      '<ul class="pro-feats">' + feats.map((f) => '<li><span class="tick">✦</span><span>' + f + "</span></li>").join("") + "</ul>" +
      (forSale
        ? '<div class="pro-price-row"><span class="pro-price">' + esc(CONFIG.priceText) + "<small>" + esc(tr(CONFIG.priceNote)) + "</small></span></div>" +
          '<button class="pro-cta" type="button" data-pro-act="open">' + tr("심화 리포트 전체 열기") + ' · ' + esc(CONFIG.priceText) + "</button>" +
          '<div class="pro-cta-line"><button class="pro-cta is-ghost" type="button" data-pro-act="key">' + tr("이용권 코드 입력") + '</button></div>' 
        : '<div class="pro-cta-line"><button class="pro-cta" type="button" data-pro-act="key">' + tr("이용권 코드 입력하고 열기") + '</button></div>') +
      '<p class="pro-lockfoot">' +
      (forSale
        ? trf("{n}일 이용권이에요. Polar 결제 후 발급되는 이용권 코드(License Key)를 입력하면 이 브라우저에 저장돼 {n}일 동안 유지됩니다.", { n: esc(String(CONFIG.accessDays)) })
        : trf("이용권 코드(License Key)가 있으면 심화 리포트를 볼 수 있어요. 코드를 입력하면 이 브라우저에 저장돼 {n}일 동안 유지됩니다.", { n: esc(String(CONFIG.accessDays)) })) +
      "</p>" +
      "</div>" + teaserHTML(state.type);
  }

  function openBarHTML() {
    if (state.preview) {
      return '<div class="pro-openbar is-preview"><span class="dot-live"></span><span>' + tr("심화 미리보기 모드예요 — 실제 결제 없이 열린 화면") + '</span>' +
        '<button class="ob-btn" type="button" data-pro-act="preview-off">' + tr("끄기") + '</button></div>';
    }
    const until = state.purch ? fmtDay(state.purch.expiresAt) : "";
    return '<div class="pro-openbar"><span class="dot-live"></span><span>' + tr("심화 리포트 열림 · 이용권 코드") + ' ' +
      maskCode((state.purch && (state.purch.licenseKey || state.purch.code)) || "") + (until ? trf(" · {d}까지", { d: until }) : "") + "</span>" +
      '<button class="ob-btn" type="button" data-pro-act="key">' + tr("이용권 코드 변경") + '</button></div>';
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
        if (act === "open") openSheet("pay");
        else if (act === "key") openSheet("key");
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
    animateMeters(host);
    sync();
  }

  function rerender() {
    if (state.type) attachMBTI(state.type, state.ratios);
  }

  /* =========================================================
     결제 / 이용권 시트
     ========================================================= */
  let modalEl = null;
  let lastTriggerBottom = 0;

  // iframe 임베드에서는 position:fixed 가 iframe 맨 아래(부모 화면 밖)에 붙는다.
  // 그래서 임베드일 때는 결제 버튼이 있던 자리에 시트를 띄운다.
  function embedMode() {
    return !!(window.parent && window.parent !== window);
  }
  function trackTrigger(e) {
    const t = e.target && e.target.closest
      ? e.target.closest("[data-pro-act],[data-pro-pay],[data-pro-activate],[data-pro-close]")
      : null;
    if (!t) return;
    const r = t.getBoundingClientRect();
    lastTriggerBottom = Math.round(r.bottom + (window.pageYOffset || 0));
  }

  function buildSheet(kind, notice) {
    const isPay = kind === "pay";
    const noLink = !CONFIG.checkoutUrl;
    return '<div class="pm-bg" data-pro-close="1"></div>' +
      '<div class="pm-sheet" role="dialog" aria-modal="true" aria-label="' + tr("심화 리포트 열기") + '">' +
      '<div class="pm-grab"></div>' +
      '<div class="pm-head"><h3>' + (isPay ? tr("심화 리포트 열기") : tr("이용권 코드 입력")) + "</h3>" +
      '<button class="pm-x" type="button" data-pro-close="1" aria-label="' + tr("닫기") + '">✕</button></div>' +
      '<p class="pm-desc">' +
      (isPay
        ? trf("결제 1건으로 ceptall 심화 리포트가 {n}일 동안 열려요. Polar 결제창에서 결제를 마치면 이용권 코드(License Key)가 메일과 Polar 고객 포털에 발급되고, 그 코드를 아래에 입력하면 이 브라우저에 저장돼 다음에도 열려요.", { n: esc(String(CONFIG.accessDays)) })
        : trf("Polar 결제를 마치면 이용권 코드(License Key)가 결제 메일과 고객 포털에 발급돼요. 받은 코드를 그대로 붙여넣으면 확인 후 잠금이 풀리고, 한 번 확인된 코드는 이 브라우저에 저장돼 {n}일 동안 열려 있어요.", { n: esc(String(CONFIG.accessDays)) })) +
      "</p>" +
      (isPay
        ? '<div class="pro-box"><div class="bx-t"><b>' + esc(tr(CONFIG.productName)) + '</b><span>' + esc(CONFIG.priceText) + "</span></div>" +
          '<p>' + esc(tr(CONFIG.priceNote)) + "<br>" + tr("결제는 Polar(Polar Software, Inc.) 보안 결제창에서 이뤄지고, 카드 정보는 이 사이트에 저장되지 않아요.") + "</p></div>"
        : "") +
      (notice ? '<div class="pro-notice ' + (notice.tone === "err" ? "is-err" : notice.tone === "ok" ? "is-ok" : "") + '" data-live="1">' +
        '<span>' + (notice.tone === "err" ? "⚠️" : notice.tone === "ok" ? "✅" : "ℹ️") + "</span><span>" + esc(notice.msg) + "</span></div>" : "") +
      (isPay
        ? '<button class="pro-cta' + (noLink ? " is-off" : "") + '" type="button" data-pro-pay="1">' +
          (noLink ? tr("Polar 연동 준비 중") : tr("Polar 결제창 열기") + " · " + esc(CONFIG.priceText)) + "</button>" +
          (noLink
            ? '<div class="pro-notice" style="margin-top:10px"><span>🛠</span><span>' + tr("결제 링크가 아직 연결되지 않았어요. 이용권 코드(License Key)가 있으면 아래에 입력해 주세요.") + '</span></div>' 
            : "") +
          '<hr class="pro-hr" />'
        : "") +
      '<div class="pro-form">' +
      '<label for="pro-key">' + tr("이용권 코드 (License Key)") + '</label>' +
      '<input id="pro-key" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + tr("예: CEPTALL-1C285B2D-6CE6-4BC7-B8BE-ADB6A7E304DA") + '" />' +
      '<button class="pro-cta" type="button" data-pro-activate="1">' + tr("이용권 코드 확인하고 열기") + '</button>' +
      "</div>" +
      (CONFIG.portalUrl
        ? '<p class="pro-fineprint" style="margin-top:2px"><a href="' + esc(CONFIG.portalUrl) + '" target="_blank" rel="noopener" style="color:#5a4bd0;font-weight:700">' + tr("Polar 고객 포털에서 내 이용권 코드 찾기") + '</a></p>' 
        : "") +
      '<p class="pro-fineprint">' + tr("· 코드 확인은 Polar의 고객용 공개 License Key API로 처리하며, 인증 토큰은 페이지에 들어가지 않아요. 확인된 기록은 이 브라우저에만 저장돼요.") + '<br>' +
      tr("· 코드가 보이지 않으면 결제 완료 메일에 온 링크나 Polar 고객 포털에서도 같은 코드를 볼 수 있어요.") + "</p>" +
      "</div>";
  }

  function openSheet(kind, notice) {
    if (!modalEl) return;
    modalEl.innerHTML = buildSheet(kind === "key" ? "key" : "pay", notice);
    if (embedMode()) {
      const docH = (document.body && document.body.scrollHeight) || 0;
      const top = docH > 700 ? Math.min(lastTriggerBottom, docH - 640) : lastTriggerBottom;
      modalEl.style.top = Math.max(0, top) + "px";
      modalEl.classList.add("is-anchored");
    } else {
      modalEl.style.top = "";
      modalEl.classList.remove("is-anchored");
    }
    modalEl.classList.add("on");
    bindSheet();
    sync();
    const inp = modalEl.querySelector("#pro-key");
    if (kind === "key" && inp) setTimeout(() => inp.focus(), 260);
  }

  function closeSheet() {
    if (!modalEl) return;
    modalEl.classList.remove("on");
    modalEl.classList.remove("is-anchored");
    modalEl.style.top = "";
    modalEl.innerHTML = "";
    sync();
  }

  function liveNotice(tone, msg) {
    if (!modalEl) return;
    let live = modalEl.querySelector(".pro-notice[data-live]");
    if (!live) {
      const form = modalEl.querySelector(".pro-form");
      if (!form) return;
      live = document.createElement("div");
      live.setAttribute("data-live", "1");
      form.insertBefore(live, form.firstChild);
    }
    live.className = "pro-notice" + (tone === "err" ? " is-err" : tone === "ok" ? " is-ok" : "");
    live.innerHTML = "<span>" + (tone === "err" ? "⚠️" : tone === "ok" ? "✅" : "ℹ️") + "</span><span>" + esc(msg) + "</span>";
    sync();
  }

  function bindSheet() {
    Array.prototype.forEach.call(modalEl.querySelectorAll("[data-pro-close]"), function (el) {
      el.addEventListener("click", closeSheet);
    });

    const pay = modalEl.querySelector("[data-pro-pay]");
    if (pay)
      pay.addEventListener("click", function () {
        if (!CONFIG.checkoutUrl) {
          const inp = modalEl.querySelector("#pro-key");
          if (inp) inp.focus();
          liveNotice("", tr("Polar 결제 링크 연동 준비 중이에요. 링크가 연결되면 이 버튼에서 바로 Polar 결제창이 열립니다. 지금은 이용권 코드 입력이나 미리보기로 심화 화면을 확인할 수 있어요."));
          toast(tr("Polar 연동 준비 중이에요"));
          return;
        }
        startCheckout();
      });

    const act = modalEl.querySelector("[data-pro-activate]");
    if (act)
      act.addEventListener("click", async function () {
        if (state.busy) return;
        const inp = modalEl.querySelector("#pro-key");
        const code = inp ? inp.value : "";
        state.busy = true;
        const label = act.textContent;
        act.disabled = true;
        act.textContent = tr("이용권 코드 확인 중…");
        let res;
        try {
          res = await verifyLicense(code);
        } catch (e) {
          res = { ok: false, msg: tr("이용권 코드를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.") };
        }
        state.busy = false;
        act.disabled = false;
        act.textContent = label;
        if (res.ok) {
          if (res.rec) savePurchase(res.rec);
          closeSheet();
          rerender();
          toast(tr("이용권 코드가 확인됐어요 · 심화 리포트를 열었어요"));
        } else {
          liveNotice("err", res.msg || tr("확인하지 못했어요."));
        }
      });

    const inp = modalEl.querySelector("#pro-key");
    if (inp)
      inp.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          const b = modalEl.querySelector("[data-pro-activate]");
          if (b) b.click();
        }
      });
  }

  // Polar Checkout Link 열기 (iframe 안에서는 새 탭)
  function startCheckout() {
    const url = CONFIG.checkoutUrl;
    if (!url) return false;
    const inFrame = !!(window.parent && window.parent !== window);
    if (!inFrame) {
      try { location.href = url; } catch (e) { window.top.location.href = url; }
      return true;
    }
    try {
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch (e) {}
    try { window.top.location.href = url; } catch (err) { location.href = url; }
    return true;
  }

  // Polar 결제 후 돌아온 주소의 파라미터 처리
  //   ?license_key=…  → 바로 검증
  //   ?checkout_id=…  → 결제 세션 ID일 뿐 코드가 아니므로 코드 입력을 안내
  async function checkReturnParams() {
    let params;
    try { params = new URLSearchParams(location.search); } catch (e) { return; }
    const licKey = params.get("license_key") || params.get("licenseKey") || params.get("licensekey") || "";
    const checkoutId = params.get("checkout_id") || params.get("checkoutId") || "";
    if (!licKey && !checkoutId) return;

    try {
      const u = new URL(location.href);
      ["license_key", "licenseKey", "licensekey", "checkout_id", "checkoutId", "session_id"].forEach(function (k) {
        u.searchParams.delete(k);
      });
      history.replaceState({}, "", u.pathname + u.search + u.hash);
    } catch (e) {}

    if (licKey) {
      openSheet("key", { tone: "", msg: tr("결제 후 받은 이용권 코드를 확인하고 있어요…") });
      const res = await verifyLicense(licKey);
      if (res.ok) {
        if (res.rec) savePurchase(res.rec);
        closeSheet();
        rerender();
        toast(tr("이용권 코드가 확인됐어요 · 심화 리포트를 열었어요"));
      } else {
        liveNotice("err", res.msg);
        const inp = modalEl && modalEl.querySelector("#pro-key");
        if (inp) inp.value = licKey;
      }
      return;
    }

    openSheet("key", {
      tone: "",
      msg: tr("Polar 결제 후 돌아왔어요. 결제 완료 메일이나 Polar 고객 포털의 이용권 코드(License Key)를 붙여넣으면 심화 리포트가 열려요.")
    });
  }

  /* =========================================================
     부트
     ========================================================= */
  function previewFromUrl() {
    try {
      return new URLSearchParams(location.search).get(CONFIG.previewParam) === CONFIG.previewValue;
    } catch (e) {
      return false;
    }
  }

  function init() {
    relocalize();
    if (window.I18N) {
      window.I18N.onChange(function () {
        relocalize();
        closeSheet();
        if (state.type) rerender();
      });
    }
    state.preview = state.preview || previewFromUrl();
    state.purch = loadPurchase();

    // 기간제 검증 — 만료됐거나 Polar에서 granted가 아니면 잠금 화면으로 되돌린다
    if (state.purch) {
      const exp = recordExpiry(state.purch);
      if (exp !== null && exp <= Date.now()) {
        expirePurchase();
        rerender();
      } else {
        revalidatePurchase().then(function () { rerender(); });
      }
    }

    modalEl = document.createElement("div");
    modalEl.className = "pro-modal";
    document.body.appendChild(modalEl);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && modalEl && modalEl.classList.contains("on")) closeSheet();
    });
    document.addEventListener("click", trackTrigger, true);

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

    // Polar 결제 후 ?license_key=... / ?checkout_id=... 로 돌아온 경우
    checkReturnParams();
  }

  /* 공개 API */
  window.ProMBTI = {
    attach: attachMBTI,
    isUnlocked: isUnlocked,
    openSheet: openSheet,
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
})(window, document);
