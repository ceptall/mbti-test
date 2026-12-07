/* =========================================================
   MBTI 랩 — app
   ========================================================= */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const state = { idx: 0, answers: [], type: null, ratios: null, locked: false };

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
      toast("링크를 복사했어요");
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        toast("링크를 복사했어요");
      } catch (err) {
        toast("복사가 안 돼요");
      }
      ta.remove();
    }
  }
  function shareUrl(code) {
    return location.origin + location.pathname + "?type=" + code;
  }
  function shareText(code) {
    const t = TYPES[code];
    return `나의 MBTI는 ${code} · ${t.nick}\n${t.line}\n\n연애: ${t.love.t}\n지름신 포인트: ${t.money.p[0]}`;
  }
  async function shareResult() {
    const code = state.type;
    const data = { title: "MBTI 연애·소비 성향 테스트", text: shareText(code), url: shareUrl(code) };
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
    const t = TYPES[code];
    return Illust.charArt(Object.assign({ crop: !!crop }, t.art));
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
      <div class="q-no">QUESTION ${String(state.idx + 1).padStart(2, "0")} · ${q.axis.split("").join(" / ")}</div>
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
    history.replaceState(null, "", "?type=" + code);
    renderResult();
    show("result");
  }

  /* ---------- result ---------- */
  function renderResult() {
    const code = state.type;
    const t = TYPES[code];
    if (!t) return;
    const ratios = state.ratios || null;

    $("#result-hero").innerHTML = art(code, false);

    $("#result-content").innerHTML = `
      <div class="result-label">YOUR TYPE</div>
      <div class="code-display"><b>${code}</b><span>${t.emoji} ${t.nick}</span></div>
      <p class="type-line">${t.line}</p>
      <div class="chips">${t.kws.map((k) => `<span class="chip">${k}</span>`).join("")}</div>

      ${
        ratios
          ? `<div class="card">
              <h3><span class="ico">📊</span>나의 축 비율</h3>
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
        <h3><span class="ico">💗</span>연애 스타일 · ${t.love.t}</h3>
        <p>${t.love.d}</p>
        <ul class="list" style="margin-top:12px">
          ${t.love.p.map((x) => `<li><span class="n">·</span><div>${x}</div></li>`).join("")}
        </ul>
      </div>

      <div class="card">
        <h3><span class="ico">💸</span>소비 성향 · ${t.money.t}</h3>
        <p>${t.money.d}</p>
        <ul class="list" style="margin-top:12px">
          ${t.money.p.map((x) => `<li><span class="n">·</span><div>${x}</div></li>`).join("")}
        </ul>
      </div>

      <div class="card">
        <h3><span class="ico">💞</span>환상의 찰떡궁합</h3>
        <div class="pair">
          ${t.best.map((c) => `<div><b>${c}</b><span>${TYPES[c].nick}</span></div>`).join("")}
        </div>
        <p style="margin-top:12px">${t.bestWhy}</p>
      </div>

      <div class="card">
        <h3><span class="ico">⚠️</span>조심할 궁합</h3>
        <div class="pair">
          ${t.worst.map((c) => `<div style="border-color:rgba(210,120,120,.25)"><b style="color:#b45a5a">${c}</b><span>${TYPES[c].nick}</span></div>`).join("")}
        </div>
        <p style="margin-top:12px">${t.worstWhy}</p>
      </div>

      <div class="share">
        <p>내 유형을 친구에게 알려주세요</p>
        <div class="btn-row">
          <button class="btn btn-primary" id="share-btn" type="button">결과 공유하기</button>
          <button class="btn btn-soft" id="copy-btn" type="button">링크 복사</button>
        </div>
        <div class="btn-row" style="margin-top:8px">
          <button class="btn btn-ghost" id="again-btn" type="button">다시 테스트하기</button>
          <button class="btn btn-ghost" id="types-btn" type="button">16유형 전체 보기</button>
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
        renderResult();
        show("result");
        history.replaceState(null, "", "?type=" + state.type);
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
    history.replaceState(null, "", location.pathname);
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
    if (!restore()) show("intro");
  }
  document.addEventListener("DOMContentLoaded", boot);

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
