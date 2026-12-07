/* =========================================================
   Polar (polar.sh) 결제 설정 — MBTI 심화 리포트
   ---------------------------------------------------------
   운영자는 이 파일 하나만 고치면 됩니다.
   타로·사주(tarot-card-reader)와 같은 방식(Polar Checkout Link +
   License Key API)을 씁니다.

   1) checkoutUrl
      Polar 대시보드 > Catalog > Checkout Links 의 링크 주소.
      · 이 링크의 Success URL 은 아래처럼 checkout_id 를 붙여 이 페이지로 돌아오게 설정하세요.
        https://ceptall.github.io/mbti-test/?checkout_id={CHECKOUT_ID}
      · 비워두면 결제 버튼 없이 '이용권 코드 입력'만 보여 줍니다.

   2) organizationId / portalUrl — 확정된 값이 채워져 있습니다.
      이용권 코드(License Key) 검증에 함께 보냅니다.

   3) benefitId — 공용 ceptall 패스의 License Key Benefit ID.

   4) priceText / priceNote / accessDays
      화면 가격 문구와 기간제 일수. 이용권은 결제일부터 accessDays(30)일 열리고,
      Polar가 expires_at 을 주면 그 시각을 우선합니다.

   5) storageKey
      'ceptall_pro_purchase_v1' — 타로·사주·이상형과 같은 키를 씁니다.
      ceptall.github.io 안의 앱들은 브라우저 저장소를 공유하므로,
      한 번 결제하면 같은 브라우저에서 ceptall 심화 리포트가 함께 열립니다.
   ========================================================= */
window.POLAR_CONFIG = {
  checkoutUrl: "https://buy.polar.sh/polar_cl_5eUEYyLA5s7vToBhci5fS96NbLj3GmN31aJl33o71BK",
  organizationId: "8ddc3e9e-f7ed-4f91-b6eb-e15a7196560c",
  benefitId: "45149bf1-004f-482f-b377-ae7e8ba236c5",
  portalUrl: "https://polar.sh/ceptall/portal",
  priceText: "$2.99",
  // 기간제 이용권 — 결제일(또는 Polar expires_at)부터 accessDays일
  accessDays: 30,
  priceNote: "30일 이용권 · MBTI·이상형 심화 리포트",
  productName: "MBTI 심화 리포트",
  // 이용권 코드 확인 기록을 보관하는 브라우저 저장소 키 (타로·사주·이상형과 공유)
  storageKey: "ceptall_pro_purchase_v1",
  // 운영자 검수용 미리보기 파라미터 (?preview=pro)
  previewParam: "preview",
  previewValue: "pro",
  // Polar 고객용 공개 API 주소 (샌드박스는 https://sandbox-api.polar.sh)
  apiBase: "https://api.polar.sh"
};
