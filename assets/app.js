/* =========================================================
   MBTI 랩 — app
   ========================================================= */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const t = (s) => (window.I18N ? window.I18N.t(s) : s);
  const ui = (k) => (window.I18N ? window.I18N.ui(k) : k);
  const f = (s, v) => (window.I18N ? window.I18N.f(s, v) : s);
  const state = { idx: 0, answers: [], type: null, ratios: null, locked: false };

  function langParam() {
    const l = window.I18N ? window.I18N.lang() : "ko";
    return l === "ko" ? "" : "&lang=" + l;
  }

  /* ---------- 마지막 결과 저장 (결제 복귀·새로고침 뒤 결과 복원) ----------
     · WP 셸에서 돌아오거나 새로고침하면 iframe 주소에 결과 파라미터가 빠져 결과 화면이 사라진다.
     · 결과를 그릴 때마다 마지막 결과를 저장해 두고, 결제 복귀 직후이거나 이 앱의
       24시간 이용권이 열려 있을 때만 되살린다. */
  const LAB_STATE_KEY = "ceptall_lab_state_mbti_v1";
  const LAB_STATE_TTL = 24 * 3600 * 1000;
  function labClearState() { try { localStorage.removeItem(LAB_STATE_KEY); } catch (e) {} }
  function labRestoreAllowed() {
    try {
      const q = new URLSearchParams(location.search);
      if (q.get("payapp_order") && q.get("payapp_token")) return true;
      const cfg = window.PAYPAL_CONFIG || {};
      if (sessionStorage.getItem("ceptall_payapp_pending_" + (cfg.appId || "mbti"))) return true;
      const keys = [cfg.storageKey, cfg.legacyStorageKey];
      for (let i = 0; i < keys.length; i++) {
        if (!keys[i]) continue;
        try {
          const r = JSON.parse(localStorage.getItem(keys[i]) || "null");
          if (!r || !r.orderId) continue;
          const exp = r.expiresAt ? Date.parse(r.expiresAt) : NaN;
          if (isNaN(exp) || exp > Date.now()) return true;
        } catch (e) {}
      }
    } catch (e) {}
    return false;
  }
  function labSaveState() {
    if (!state.type) return;
    try {
      localStorage.setItem(LAB_STATE_KEY, JSON.stringify({ type: state.type, ratios: state.ratios || null, at: Date.now() }));
    } catch (e) {}
  }
  function restoreSaved() {
    if (!labRestoreAllowed()) return false;
    try {
      const s = JSON.parse(localStorage.getItem(LAB_STATE_KEY) || "null");
      if (!s || !s.type || !TYPES[s.type]) return false;
      if (s.at && Date.now() - s.at > LAB_STATE_TTL) return false;
      state.type = s.type;
      state.ratios = Array.isArray(s.ratios) ? s.ratios : null;
      renderResult();
      show("result");
      return true;
    } catch (e) { return false; }
  }

  /* ---------- toast / share ---------- */
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("on"), 2000);
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast(t("링크를 복사했어요"));
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        toast(t("링크를 복사했어요"));
      } catch (err) {
        toast(t("복사가 안 돼요"));
      }
      ta.remove();
    }
  }
  function shareUrl(code) {
    return location.origin + location.pathname + "?type=" + code + langParam();
  }
  function shareText(code) {
    const ty = TYPES[code];
    return f("{code} · {nick}\n{line}\n\n{loveLabel}: {love}\n{moneyLabel}: {money}", {
      code: code,
      nick: ty.nick,
      line: ty.line,
      loveLabel: t("연애"),
      love: ty.love.t,
      moneyLabel: t("지름신 포인트"),
      money: ty.money.p[0]
    });
  }
  async function shareResult() {
    const code = state.type;
    const data = { title: ui("meta.ogTitle"), text: shareText(code), url: shareUrl(code) };
    if (navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    copy(shareUrl(code));
  }

  /* ---------- screens ---------- */
  function show(name) {
    $$(".screen").forEach((s) => s.classList.add("hidden"));
    const el = $("#screen-" + name);
    el.classList.remove("hidden");
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
    window.scrollTo(0, 0);
  }

  /* ---------- intro ---------- */
  function art(code, crop) {
    const ty = TYPES[code];
    return Illust.charArt(Object.assign({ crop: !!crop }, ty.art));
  }
  function renderHero() {
    const picks = ["INFP", "ENFJ", "ESTP"];
    $("#hero-stage").innerHTML = picks
      .map((c, i) => `<div class="hc ${["a", "b", "c"][i]}">${art(c, true)}</div>`)
      .join("");
  }
  function renderStrip() {
    const list = ["ENFP", "INFJ", "ISTJ", "ESFP", "INTP", "ENFJ", "ESTP", "ISFJ"];
    $("#strip").innerHTML = list
      .map((c) => `<div class="mini-type"><div class="face">${art(c, true)}</div><b>${c}<br><span style="font-weight:600;color:var(--muted)">${TYPES[c].nick}</span></b></div>`)
      .join("");
  }

  /* ---------- quiz ---------- */
  function renderQuiz() {
    const q = QUESTIONS[state.idx];
    $("#quiz-progress").style.width = Math.round(((state.idx + 0.4) / QUESTIONS.length) * 100) + "%";
    $("#quiz-count").textContent = `${state.idx + 1} / ${QUESTIONS.length}`;
    $("#quiz-back").disabled = state.idx === 0;
    $("#quiz-card").innerHTML = `
      <div class="q-no">${ui("quiz.qno")} ${String(state.idx + 1).padStart(2, "0")} · ${q.axis.split("").join(" / ")}</div>
      <h2 class="q-title">${q.q}</h2>
      <div class="opts">
        ${q.a
          .map(
            (op, i) => `<button class="opt" data-i="${i}" type="button">
              <span class="k">${i === 0 ? "A" : "B"}</span><span>${op.t}</span>
            </button>`
          )
          .join("")}
      </div>`;
    $$("#quiz-card .opt").forEach((b) => b.addEventListener("click", () => choose(+b.dataset.i, b)));
  }

  function choose(i, btn) {
    if (state.locked) return;
    state.locked = true;
    state.answers[state.idx] = i;
    btn.classList.add("on");
    $$("#quiz-card .opt").forEach((b) => b !== btn && b.classList.add("dim"));
    setTimeout(() => {
      state.locked = false;
      if (state.idx < QUESTIONS.length - 1) {
        state.idx++;
        renderQuiz();
      } else finish();
    }, 240);
  }

  /* ---------- scoring ---------- */
  function compute() {
    const count = { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 };
    const last = {};
    state.answers.forEach((ai, qi) => {
      const q = QUESTIONS[qi];
      const v = q.a[ai].v;
      count[v]++;
      last[q.axis] = v;
    });
    let code = "";
    const ratios = [];
    AXIS_INFO.forEach((ax) => {
      const a = count[ax.a], b = count[ax.b];
      let win;
      if (a === b) win = last[ax.a + ax.b] || ax.a;
      else win = a > b ? ax.a : ax.b;
      code += win;
      const total = a + b || 1;
      ratios.push({ ax, a, b, win, pct: Math.round((Math.max(a, b) / total) * 100) });
    });
    return { code, ratios };
  }

  function finish() {
    const { code, ratios } = compute();
    state.type = code;
    state.ratios = ratios;
    history.replaceState(null, "", "?type=" + code + (window.I18N && window.I18N.lang() !== "ko" ? "&lang=" + window.I18N.lang() : ""));
    labSaveState();
    renderResult();
    show("result");
  }

  /* ---------- result ---------- */
  function renderResult() {
    const code = state.type;
    const ty = TYPES[code];
    if (!ty) return;
    const ratios = state.ratios || null;

    $("#result-hero").innerHTML = art(code, false);

    $("#result-content").innerHTML = `
      <div class="result-label">${ui("quiz.yourType")}</div>
      <div class="code-display"><b>${code}</b><span>${ty.emoji} ${ty.nick}</span></div>
      <p class="type-line">${ty.line}</p>
      <div class="chips">${ty.kws.map((k) => `<span class="chip">${k}</span>`).join("")}</div>

      ${
        ratios
          ? `<div class="card">
              <h3><span class="ico">📊</span>${t("나의 축 비율")}</h3>
              <div class="axis-ratio">
                ${ratios
                  .map(
                    (r) => `<div class="ratio-wrap">
                      <div class="ratio">
                        <span>${r.ax.a}</span>
                        <div class="bar"><i class="l" data-w="${Math.round((r.a / (r.a + r.b || 1)) * 100)}"></i><i class="r" data-w="${Math.round((r.b / (r.a + r.b || 1)) * 100)}"></i></div>
                        <span>${r.ax.b}</span>
                      </div>
                      <div class="ratio"><span></span><div class="pct">${r.ax.an} ${Math.round((r.a / (r.a + r.b || 1)) * 100)}% · ${r.ax.bn} ${Math.round((r.b / (r.a + r.b || 1)) * 100)}%</div><span></span></div>
                    </div>`
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }

      <div class="card">
        <h3><span class="ico">💗</span>${t("연애 스타일")} · ${ty.love.t}</h3>
        <p>${ty.love.d}</p>
        <ul class="list" style="margin-top:12px">
          ${ty.love.p.map((x) => `<li><span class="n">·</span><div>${x}</div></li>`).join("")}
        </ul>
      </div>

      <div class="card">
        <h3><span class="ico">💸</span>${t("소비 성향")} · ${ty.money.t}</h3>
        <p>${ty.money.d}</p>
        <ul class="list" style="margin-top:12px">
          ${ty.money.p.map((x) => `<li><span class="n">·</span><div>${x}</div></li>`).join("")}
        </ul>
      </div>

      <div class="card">
        <h3><span class="ico">💞</span>${t("환상의 찰떡궁합")}</h3>
        <div class="pair">
          ${ty.best.map((c) => `<div><b>${c}</b><span>${TYPES[c].nick}</span></div>`).join("")}
        </div>
        <p style="margin-top:12px">${ty.bestWhy}</p>
      </div>

      <div class="card">
        <h3><span class="ico">⚠️</span>${t("조심할 궁합")}</h3>
        <div class="pair">
          ${ty.worst.map((c) => `<div style="border-color:rgba(210,120,120,.25)"><b style="color:#b45a5a">${c}</b><span>${TYPES[c].nick}</span></div>`).join("")}
        </div>
        <p style="margin-top:12px">${ty.worstWhy}</p>
      </div>

      <div class="share">
        <p>${t("내 유형을 친구에게 알려주세요")}</p>
        <div class="btn-row">
          <button class="btn btn-primary" id="share-btn" type="button">${t("결과 공유하기")}</button>
          <button class="btn btn-soft" id="copy-btn" type="button">${t("링크 복사")}</button>
        </div>
        <div class="btn-row" style="margin-top:8px">
          <button class="btn btn-ghost" id="again-btn" type="button">${t("다시 테스트하기")}</button>
          <button class="btn btn-ghost" id="types-btn" type="button">${t("16유형 전체 보기")}</button>
        </div>
      </div>

      <!-- 유료 심화 리포트 (assets/pro.js) -->
      <div id="mbti-pro"></div>
    `;

    requestAnimationFrame(() => {
      $$("#result-content .ratio .bar i").forEach((i) => (i.style.width = i.dataset.w + "%"));
    });

    $("#share-btn").addEventListener("click", shareResult);
    $("#copy-btn").addEventListener("click", () => copy(shareUrl(code)));
    $("#again-btn").addEventListener("click", start);
    $("#types-btn").addEventListener("click", openSheet);

    // 유료 심화 리포트 붙이기 (assets/pro.js)
    if (window.Pro && typeof window.Pro.attachMBTI === "function") {
      window.Pro.attachMBTI(code, ratios);
    }
  }

  /* ---------- sheet ---------- */
  function renderSheet() {
    const order = ["ISTJ", "ISFJ", "INFJ", "INTJ", "ISTP", "ISFP", "INFP", "INTP", "ESTP", "ESFP", "ENFP", "ENTP", "ESTJ", "ESFJ", "ENFJ", "ENTJ"];
    $("#type-grid").innerHTML = order
      .map((c) => `<button class="tcell" data-code="${c}" type="button">${c}</button>`)
      .join("");
    $$("#type-grid .tcell").forEach((b) =>
      b.addEventListener("click", () => {
        state.type = b.dataset.code;
        state.ratios = null;
        closeSheet();
        labSaveState();
        renderResult();
        show("result");
        history.replaceState(null, "", "?type=" + state.type + (window.I18N && window.I18N.lang() !== "ko" ? "&lang=" + window.I18N.lang() : ""));
      })
    );
  }
  function openSheet() {
    $("#sheet").classList.add("on");
    document.body.style.overflow = "hidden";
  }
  function closeSheet() {
    $("#sheet").classList.remove("on");
    document.body.style.overflow = "";
  }

  /* ---------- boot ---------- */
  function start() {
    state.idx = 0;
    state.answers = [];
    state.locked = false;
    state.type = null;
    state.ratios = null;
    labClearState();
    history.replaceState(null, "", location.pathname + (window.I18N && window.I18N.lang() !== "ko" ? "?lang=" + window.I18N.lang() : ""));
    show("quiz");
    renderQuiz();
  }

  function restore() {
    const code = new URLSearchParams(location.search).get("type");
    if (!code || !TYPES[code.toUpperCase()]) return false;
    state.type = code.toUpperCase();
    state.ratios = null;
    renderResult();
    show("result");
    return true;
  }

  function boot() {
    renderHero();
    renderStrip();
    renderSheet();
    $("#start-btn").addEventListener("click", start);
    $("#quiz-back").addEventListener("click", () => {
      if (state.idx > 0) {
        state.idx--;
        renderQuiz();
      }
    });
    $("#sheet-bg").addEventListener("click", closeSheet);
    $("#sheet-close").addEventListener("click", closeSheet);
    if (!restore()) { if (!restoreSaved()) show("intro"); }

    // 언어 변경 → 지금 화면을 그 언어로 다시 그린다
    if (window.I18N) {
      window.I18N.onChange(() => {
        closeSheet();
        const onResult = state.type && !$("#screen-result").classList.contains("hidden");
        const onQuiz = !$("#screen-quiz").classList.contains("hidden");
        if (onResult) {
          renderResult();
        } else if (onQuiz) {
          renderQuiz();
        } else {
          renderHero();
          renderStrip();
          renderSheet();
        }
      });
    }
  }

  function whenReady(fn) {
    if (window.I18N && window.I18N.ready) window.I18N.ready.then(fn);
    else fn();
  }
  document.addEventListener("DOMContentLoaded", () => whenReady(boot));

  /* 운영자 검수 · 심화 리포트 연동용 공개 핸들 */
  window.MBTILab = {
    demo(code, ratios) {
      state.type = (code && TYPES[code]) ? code : "ENFP";
      state.ratios = ratios || null;
      renderResult();
      show("result");
    },
    start,
    ratios() {
      return state.ratios;
    }
  };
})();
