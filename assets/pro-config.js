/* =========================================================
   결제 설정 — MBTI 심화 리포트 (앱 단독 24시간 이용권 · 1,900원 / $1.99)
   ---------------------------------------------------------
   · 한국어(ko) 방문자 → 페이앱(PayApp · 원화 1,900원)
   · 해외(en·ja·es·zh) 방문자 → PayPal (USD $1.99)
   · ?pay=payapp / ?pay=paypal 로 이 브라우저에서만 수동 전환(테스트)
   · ?pay=dodo 는 기존 Dodo Payments 테스트 분기
   ---------------------------------------------------------
   1) clientId
      PayPal 개발자 대시보드 > Apps & Credentials > Live 의 Client ID.
      · Client ID 는 공개 값이라 프론트엔드에 두어도 됩니다.
      · Secret key 는 절대 이 파일이나 GitHub 에 넣지 마세요.
        (PayPal 결제는 서버 없이 JavaScript SDK 의 actions.order.capture() 로만 확인합니다)

   2) amount / currency / priceText
      해외 방문자 PayPal 결제 금액(USD). 한국어 방문자는 payapp.krw 원화로 결제합니다.

   3) accessDays
      결제가 완료된 시점부터 24시간 동안 이 브라우저에서 '이 앱의' 심화 리포트가 열립니다.
      앱마다 저장 키가 달라서 다른 LAB 앱의 잠금은 열어 주지 않습니다.

   4) storageKey / legacyStorageKey
      storageKey: 이 앱 전용 이용권 기록 키.
      legacyStorageKey: 예전 '30일 올패스'(3개 앱 공용) 기록 키 — 이미 결제했던 이용자가
      잠기지 않도록 계속 인정한다. 새 결제는 앱 전용 키에만 저장된다.

   5) payapp
      페이앱(원화) 결제 설정. 금액·결제 확인·피드백 웹훅은 ceptall.co.kr WordPress
      /wp-json/lab-payapp/v1/* (앱별 서버 고정 금액) 이 담당하고, PayApp 키는 WordPress 옵션에만 있다.
      · krw: 이 앱의 원화 금액 (서버 고정 금액과 동일 · 화면 표시용)
      · ?pay=payapp 또는 한국어(ko) 화면이면 페이앱, 그 외 언어는 PayPal.
      · payapp.default = false 로 두면 한국어 방문자도 PayPal 기본으로 돌아간다.
   ========================================================= */
window.PAYPAL_CONFIG = {
  clientId: "BAAeTO2wh0AOvZnensGcDulQF-lwOSKzJBvh9-LALhnGeVCalm7EO4eif_Hh4KZat4m03_AT6GLWE3zRik",
  currency: "USD",
  intent: "capture",
  amount: "1.99",
  priceText: "$1.99",
  // PayPal JavaScript SDK — Client ID / USD / capture
  sdkUrl: "https://www.paypal.com/sdk/js?client-id=BAAeTO2wh0AOvZnensGcDulQF-lwOSKzJBvh9-LALhnGeVCalm7EO4eif_Hh4KZat4m03_AT6GLWE3zRik&currency=USD&intent=capture",
  // 기간제 이용권 — 결제 완료 시점부터 accessDays일 (이 앱만)
  accessDays: 1,
  accessHours: 24,
  priceNote: "24시간 이용권 · MBTI 심화 리포트",
  productName: "MBTI 심화 리포트",
  itemDesc: "ceptall MBTI Deep Insight Report",
  appId: "mbti",
  // 이 앱 전용 이용권 저장 키 (앱끼리 서로 열어 주지 않는다)
  storageKey: "ceptall_pro_purchase_mbti_v1",
  // 예전 '30일 올패스' 공용 기록 — 이미 결제한 이용자 호환용으로 계속 인정
  legacyStorageKey: "ceptall_pro_purchase_v1",
  // 운영자 검수용 미리보기 파라미터 (?preview=pro)
  previewParam: "preview",
  previewValue: "pro",
  /* ── Dodo Payments (테스트·라이브 공용) ──────────────────────
     ?pay=dodo 를 한 번 붙여 열면 이 브라우저는 Dodo 결제로 전환된다(?pay=paypal 로 되돌림).
     라이브 전환: 아래 default 를 true 로 바꾸면 방문자 전부가 Dodo로 결제한다.
     상품 ID·API 키는 n8n 안에만 있고 프론트엔드에는 비밀값이 없다. */
  dodo: {
    enabled: true,
    default: false,
    payParam: "pay",
    appCode: "mbti",
    checkoutUrl: "https://n8n.ceptall.co.kr/webhook/dodo-allpass-checkout",
    verifyUrl: "https://n8n.ceptall.co.kr/webhook/dodo-verify"
  },
  /* ── PayApp (국내 원화 결제 · WordPress lab-payapp REST 경유) ──
     한국어(ko) 방문자 → 페이앱(원화 1,900원) · 해외(en·ja·es·zh) → PayPal(USD $1.99)
     ?pay=payapp / ?pay=paypal 로 이 브라우저에서만 수동 전환(테스트) */
  payapp: {
    enabled: true,
    default: true,
    payParam: "pay",
    appId: "mbti",
    krw: 1900,
    krwText: "1,900원",
    createUrl: "https://ceptall.co.kr/wp-json/lab-payapp/v1/create",
    verifyUrl: "https://ceptall.co.kr/wp-json/lab-payapp/v1/verify",
    healthUrl: "https://ceptall.co.kr/wp-json/lab-payapp/v1/health",
    jsUrl: "https://lite.payapp.kr/public/api/v2/payapp-lite.js"
  }
};
