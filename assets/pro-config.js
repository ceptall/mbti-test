/* =========================================================
   Polar (polar.sh) 결제 설정 — MBTI 심화 리포트
   ---------------------------------------------------------
   운영자는 이 파일 하나만 고치면 됩니다.
   타로·사주(tarot-card-reader)와 같은 방식(Polar Checkout Link +
   License Key API)을 씁니다.

   1) organizationId / portalUrl  — 확정된 값이 채워져 있습니다.
   2) checkoutUrl  — 아직 비어 있습니다(아래 '결제 링크 선택' 참고).
      비어 있는 동안 사이트는 "Polar 연동 준비 중" 안내를 띄우고
      이용권 코드 입력으로 유도합니다. 코드 확인은 그대로 동작해요.

   ── 결제 링크 선택 (운영자 결정) ────────────────────────────
   (A) 공용 ceptall 패스 하나로 모든 앱을 열기
       타로·사주에서 쓰는 공용 Checkout Link 를 그대로 넣습니다.
         checkoutUrl: "https://buy.polar.sh/polar_cl_5eUEYyLA5s7vToBhci5fS96NbLj3GmN31aJl33o71BK"
       · 같은 License Key(prefix CEPTALL)로 타로·사주와 MBTI가 함께 열립니다.
       · 단, 그 링크의 Success URL 은 타로 페이지로 돌아가게 되어 있어요.
         Polar 대시보드에서 Success URL 을 아래처럼 MBTI 로 바꾸거나,
         링크를 하나 더 만들어 MBTI 전용 Success URL 을 지정하세요.
           https://ceptall.github.io/mbti-test/?checkout_id={CHECKOUT_ID}

   (B) MBTI 전용 상품을 따로 팔기
       Catalog > Products 에서 상품 + License Key Benefit(prefix 예: MBTI)을 만들고
       Checkout Link 를 새로 만든 뒤 그 주소를 checkoutUrl 에 넣습니다.
       이때 benefitId 도 새 Benefit ID 로 바꿔 주세요.

   3) benefitId — 지금은 공용 패스의 License Key Benefit 입니다.
      전용 상품을 만들면 그 상품의 Benefit ID 로 교체하세요.

   4) priceText / priceNote  화면에 보이는 가격 문구
   5) storageKey
      'ceptall_pro_purchase_v1' — 타로·사주와 같은 키를 씁니다.
      ceptall.github.io 안의 앱들은 브라우저 저장소를 공유하므로,
      한 번 결제하면 같은 브라우저에서 ceptall 심화 리포트가 함께 열립니다.
      앱마다 따로 열리게 하려면 이 값을 앱별로 바꾸세요.
      예) storageKey: "ceptall_pro_mbti_v1"
   ========================================================= */
window.POLAR_CONFIG = {
  // (A)/(B) 중 고른 Checkout Link 주소. 비워두면 '연동 준비 중' 안내가 뜹니다.
  checkoutUrl: "",
  organizationId: "8ddc3e9e-f7ed-4f91-b6eb-e15a7196560c",
  portalUrl: "https://polar.sh/ceptall/portal",
  // 공용 패스(타로·사주)의 License Key Benefit. 전용 상품을 만들면 교체하세요.
  benefitId: "45149bf1-004f-482f-b377-ae7e8ba236c5",
  priceText: "$2.99",
  priceNote: "1회 결제 · ceptall 심화 리포트 패스",
  productName: "MBTI 심화 리포트",
  // 이용권 코드 확인 기록을 보관하는 브라우저 저장소 키 (타로·사주와 공유)
  storageKey: "ceptall_pro_purchase_v1",
  // 운영자 검수용 미리보기 파라미터 (?preview=pro)
  previewParam: "preview",
  previewValue: "pro",
  // Polar 고객용 공개 API 주소 (샌드박스는 https://sandbox-api.polar.sh)
  apiBase: "https://api.polar.sh"
};
