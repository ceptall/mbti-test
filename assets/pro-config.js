/* =========================================================
   PayPal 결제 설정 — MBTI 심화 리포트 ($2.99 · 30일 이용권)
   ---------------------------------------------------------
   운영자는 이 파일 하나만 고치면 됩니다.

   1) clientId
      PayPal 개발자 대시보드 > Apps & Credentials > Live 의 Client ID.
      · Client ID 는 공개 값이라 프론트엔드에 두어도 됩니다.
      · Secret key 는 절대 이 파일이나 GitHub 에 넣지 마세요.
        (이 앱은 서버 없이 PayPal JavaScript SDK 의 actions.order.capture() 로만 확인합니다)

   2) amount / currency / itemDesc
      결제 금액과 통화, PayPal 결제창에 표시되는 상품 설명.

   3) accessDays
      결제가 COMPLETED 로 끝난 시점부터 30일 동안 이 브라우저에서 심화 리포트가 열립니다.
      주문 ID(PayPal Order ID)와 결제 시각은 localStorage 에 저장되고 잠금 화면 위에 표시됩니다.

   4) storageKey
      'ceptall_pro_purchase_v1' — 타로·사주·이상형과 같은 키를 씁니다.
      ceptall.github.io 안의 앱들은 브라우저 저장소를 공유하므로,
      한 번 결제하면 같은 브라우저에서 ceptall 심화 리포트가 함께 열립니다.
   ========================================================= */
window.PAYPAL_CONFIG = {
  clientId: "BAAeTO2wh0AOvZnensGcDulQF-lwOSKzJBvh9-LALhnGeVCalm7EO4eif_Hh4KZat4m03_AT6GLWE3zRik",
  currency: "USD",
  intent: "capture",
  amount: "2.99",
  priceText: "$2.99",
  // PayPal JavaScript SDK — Client ID / USD / capture
  sdkUrl: "https://www.paypal.com/sdk/js?client-id=BAAeTO2wh0AOvZnensGcDulQF-lwOSKzJBvh9-LALhnGeVCalm7EO4eif_Hh4KZat4m03_AT6GLWE3zRik&currency=USD&intent=capture",
  // 기간제 이용권 — 결제 완료 시점부터 accessDays일
  accessDays: 30,
  priceNote: "30일 올패스 · MBTI·이상형 도감·타로&사주 3개 앱",
  productName: "MBTI 심화 리포트",
  itemDesc: "ceptall MBTI Deep Insight Report",
  // 이용권 기록을 보관하는 브라우저 저장소 키 (타로·사주·이상형과 공유)
  storageKey: "ceptall_pro_purchase_v1",
  // 운영자 검수용 미리보기 파라미터 (?preview=pro)
  previewParam: "preview",
  previewValue: "pro"
};
