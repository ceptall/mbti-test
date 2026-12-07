/* =========================================================
   ceptall 5개 언어 레이어 (KO / EN / JA / ES / ZH)
   ---------------------------------------------------------
   · 언어 결정: ?lang= → localStorage → navigator.language (미지원 → en)
   · t("한국어 원문")  : 코드 안의 문구를 사전에서 찾아 번역
   · ui("key")          : 정적 마크업(data-ui) 문구
   · L(obj)             : 데이터(문항·유형·심화) 문자열 일괄 번역
   · 번역 사전은 assets/lang/{lang}.js 에서 지연 로드합니다.
     (로드 전에는 한국어 원문이 그대로 보입니다)
   ========================================================= */
(function (w, d) {
  "use strict";

  var LANGS = ["ko", "en", "ja", "es", "zh"];
  var NATIVE = { ko: "한국어", en: "English", ja: "日本語", es: "Español", zh: "中文" };
  var V = "20261208b"; // 사전 캐시 버스터
  var STORE = "ceptall_lang";
  var NS = "MBTI_LANG";
  var DATA = ["TYPES", "QUESTIONS", "AXIS_INFO", "MBTI_DEEP"];

  /* ---------- 정적 문구 (한국어 원문) ---------- */
  var UI = {
    ko: {
      "meta.title": "MBTI 연애·소비 성향 테스트 | 12문항으로 알아보는 내 유형",
      "meta.desc": "12문항으로 내 MBTI와 연애 스타일, 소비 성향(지름신 포인트), 찰떡궁합·조심할 궁합까지. 16가지 유형으로 한 번에 정리했어요.",
      "meta.ogTitle": "MBTI 연애·소비 성향 테스트",
      "meta.ogDesc": "12문항으로 내 MBTI와 연애 스타일, 소비 성향, 찰떡궁합까지 한 번에.",
      "meta.siteName": "MBTI 연애·소비 성향 테스트",
      "brand": "MBTI 랩",
      "brandSub": "TYPE &amp; TASTE",
      "langLabel": "언어 선택",
      "intro.pill": "💜 연애 · 소비 성향 테스트",
      "intro.h1": "내 MBTI로 보는<br /><em>연애와 소비</em>",
      "intro.lead": "12개의 질문으로 16가지 유형 중 내 유형을 찾아드려요. 연애 스타일부터 지름신 포인트, 찰떡궁합까지.",
      "intro.badge": "16유형 · 12문항 · 1분",
      "intro.q": "질문",
      "intro.min": "소요 시간",
      "intro.minVal": "1분",
      "intro.types": "MBTI 유형",
      "intro.start": "테스트 시작하기 →",
      "intro.stripTitle": "이런 유형들이 있어요",
      "intro.note": "정답은 없어요. 평소의 나와 더 가까운 쪽을 골라주세요.",
      "quiz.back": "이전 질문",
      "quiz.qno": "QUESTION",
      "quiz.yourType": "YOUR TYPE",
      "foot.1": "MBTI 랩 · 12문항 연애·소비 성향 테스트",
      "foot.2": "MBTI는 공식 심리검사가 아니라 재미로 보는 성격 유형이에요.",
      "sheet.title": "16가지 MBTI 유형",
      "sheet.sub": "궁금한 유형을 눌러 바로 결과를 볼 수 있어요.",
      "sheet.close": "닫기",
      "sheet.aria": "16유형 전체",
      "cep.line": "오늘의 스타일부터 한 끼 메뉴, 운세와 심리 테스트까지. ceptall.co.kr에서 이어서 즐겨보세요.",
      "cep.home": "ceptall 홈 바로가기",
      "cep.deal": "오늘의 쿠팡 특가·베스트",
      "cep.tarot": "🔮 타로·사주",
      "cep.eat": "🍚 오늘 뭐 먹지",
      "cep.ideal": "💘 이상형 도감",
      "cep.time": "⏱ 시간 감각 게임"
    }
  };

  /* ---------- 상태 ---------- */
  var dicts = {};
  var lang = "ko";
  var listeners = [];
  var src = {};
  var cache = {};
  var resolveReady;
  var ready = new Promise(function (r) { resolveReady = r; });

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function pick(v) {
    if (v === null || v === undefined || v === "") return null;
    var s = String(v).toLowerCase();
    var two = s.slice(0, 2);
    if (LANGS.indexOf(two) >= 0) return two;
    return null;
  }

  function detect() {
    var p = null;
    try { p = new URLSearchParams(w.location.search).get("lang"); } catch (e) {}
    var l = pick(p);
    if (l) return l;
    try { l = pick(w.localStorage.getItem(STORE)); if (l) return l; } catch (e) {}
    var nav = (w.navigator.languages && w.navigator.languages[0]) || w.navigator.language || "en";
    return pick(nav) || "en";
  }

  function loadScript(src) {
    return new Promise(function (res) {
      var s = d.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = function () { res(true); };
      s.onerror = function () { res(false); };
      (d.head || d.documentElement).appendChild(s);
    });
  }

  var keysLoaded = null;
  function loadKeys() {
    if (w.MBTI_KEYS) return Promise.resolve();
    if (!keysLoaded) keysLoaded = loadScript("assets/lang/_keys.js?v=" + V);
    return keysLoaded;
  }

  function load(l) {
    if (l === "ko" || dicts[l]) return Promise.resolve();
    return loadKeys()
      .then(function () { return loadScript("assets/lang/" + l + ".js?v=" + V); })
      .then(function () {
        var raw = (w[NS] && w[NS][l]) || {};
        var map = {};
        if (raw.str && w.MBTI_KEYS) {
          for (var i = 0; i < w.MBTI_KEYS.length; i++) {
            var v = raw.str[i];
            if (typeof v === "string") map[w.MBTI_KEYS[i]] = v;
          }
        }
        map.ui = raw.ui || {};
        dicts[l] = map;
      });
  }

  function T(s) {
    if (typeof s !== "string" || !s) return s;
    if (lang !== "ko") {
      var a = dicts[lang];
      if (a && has(a, s)) return a[s];
      var e = dicts.en;
      if (e && has(e, s)) return e[s];
    }
    return s;
  }

  function U(k) {
    if (lang !== "ko") {
      var a = dicts[lang];
      if (a && a.ui && has(a.ui, k)) return a.ui[k];
      var e = dicts.en;
      if (e && e.ui && has(e.ui, k)) return e.ui[k];
    }
    return has(UI.ko, k) ? UI.ko[k] : k;
  }

  function F(s, vars) {
    return String(T(s)).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && has(vars, k) ? vars[k] : m;
    });
  }

  function L(v) {
    if (typeof v === "string") return T(v);
    if (Array.isArray(v)) {
      var out = [];
      for (var i = 0; i < v.length; i++) out.push(L(v[i]));
      return out;
    }
    if (v && typeof v === "object") {
      var o = {};
      for (var k in v) if (has(v, k)) o[k] = L(v[k]);
      return o;
    }
    return v;
  }

  /* ---------- 데이터 접근자 (문항·유형·심화) ---------- */
  function install() {
    DATA.forEach(function (name) {
      if (!has(w, name) || !w[name]) return;
      src[name] = w[name];
      cache[name] = {};
      try {
        Object.defineProperty(w, name, {
          configurable: true,
          get: function () {
            var c = cache[name];
            // 사전이 아직 로드되지 않았으면 캐시하지 않는다 (한국어가 새어 들어가는 것 방지)
            if (lang === "ko" || dicts[lang]) {
              if (!c[lang]) c[lang] = L(src[name]);
              return c[lang];
            }
            return L(src[name]);
          },
          set: function (v) { src[name] = v; cache[name] = {}; }
        });
      } catch (e) {}
    });
  }

  /* ---------- 정적 마크업 ---------- */
  function setMeta(attr, name, val) {
    var el = d.querySelector("meta[" + attr + '="' + name + '"]');
    if (el && val) el.setAttribute("content", val);
  }

  function applyStatic() {
    var els = d.querySelectorAll("[data-ui]");
    for (var i = 0; i < els.length; i++) els[i].innerHTML = U(els[i].getAttribute("data-ui"));

    var at = d.querySelectorAll("[data-ui-attr]");
    for (var j = 0; j < at.length; j++) {
      var spec = (at[j].getAttribute("data-ui-attr") || "").split(":");
      if (spec.length === 2) at[j].setAttribute(spec[0], U(spec[1]));
    }

    d.title = U("meta.title");
    setMeta("name", "description", U("meta.desc"));
    setMeta("property", "og:title", U("meta.ogTitle"));
    setMeta("property", "og:description", U("meta.ogDesc"));
    setMeta("property", "og:site_name", U("meta.siteName"));
    setMeta("property", "og:locale", { ko: "ko_KR", en: "en_US", ja: "ja_JP", es: "es_ES", zh: "zh_CN" }[lang]);
    setMeta("name", "twitter:title", U("meta.ogTitle"));
    setMeta("name", "twitter:description", U("meta.ogDesc"));
  }

  /* ---------- 언어 전환 UI ---------- */
  function paint() {
    var bs = d.querySelectorAll(".lang-switch button");
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].getAttribute("data-lang") === lang;
      bs[i].className = on ? "is-on" : "";
      bs[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  function buildSwitch() {
    var host = d.querySelector("[data-lang-host]");
    if (!host || host.getAttribute("data-built")) return;
    host.setAttribute("data-built", "1");
    var box = d.createElement("div");
    box.className = "lang-switch";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", U("langLabel"));
    LANGS.forEach(function (l) {
      var b = d.createElement("button");
      b.type = "button";
      b.setAttribute("data-lang", l);
      b.textContent = l.toUpperCase();
      b.title = NATIVE[l];
      b.addEventListener("click", function () { setLang(l); });
      box.appendChild(b);
    });
    host.appendChild(box);
    paint();
  }

  function putUrl(l) {
    try {
      var u = new URL(w.location.href);
      u.searchParams.set("lang", l);
      w.history.replaceState(w.history.state, "", u.pathname + u.search + u.hash);
    } catch (e) {}
  }

  function setLang(l) {
    var n = pick(l) || "en";
    if (n === lang) return Promise.resolve();
    return load(n).then(function () {
      lang = n;
      try { w.localStorage.setItem(STORE, n); } catch (e) {}
      d.documentElement.setAttribute("lang", n);
      putUrl(n);
      applyStatic();
      paint();
      listeners.forEach(function (fn) { try { fn(n); } catch (e) {} });
      if (typeof w.ceptallSyncHeight === "function") {
        setTimeout(function () { try { w.ceptallSyncHeight(); } catch (e) {} }, 80);
      }
    });
  }

  /* ---------- 부트 ---------- */
  function init() {
    install();
    lang = detect();
    load(lang).then(function () {
      d.documentElement.setAttribute("lang", lang);
      buildSwitch();
      applyStatic();
      resolveReady(lang);
    });
  }

  w.I18N = {
    LANGS: LANGS,
    lang: function () { return lang; },
    t: T,
    ui: U,
    f: F,
    L: L,
    setLang: setLang,
    ready: ready,
    onChange: function (fn) { if (typeof fn === "function") listeners.push(fn); },
    applyStatic: applyStatic
  };

  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", init);
  else init();
})(window, document);
