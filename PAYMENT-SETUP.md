# 심화 리포트 결제 연동 메모 (PayPal Checkout · JavaScript SDK)

MBTI 심화 리포트(`ceptall/mbti-test`)의 유료 레이어는 **PayPal Checkout**으로 결제합니다.
설정은 `assets/pro-config.js` 한 파일만 고치면 됩니다. 서버는 쓰지 않습니다.

## 1. 지금 채워져 있는 값 (Live)

| 항목 | 값 |
| --- | --- |
| PayPal 비즈니스 계정 | `cept2all@gmail.com` (한국 개별 판매자 → 비즈니스 전환, 기본 통화 USD) |
| PayPal 앱 | `ceptall-tools` |
| Client ID | `BAAeTO2wh0AOvZnensGcDulQF-lwOSKzJBvh9-LALhnGeVCalm7EO4eif_Hh4KZat4m03_AT6GLWE3zRik` |
| 통화 / 금액 | `USD` / `2.99` |
| 이용 기간 | 결제 완료 시점부터 24시간 (`accessDays: 1`, `accessHours: 24`) |
| 상품 설명(결제창) | `ceptall MBTI Deep Insight Report` |
| SDK | `https://www.paypal.com/sdk/js?client-id=…&currency=USD&intent=capture` |

> **Client ID 는 공개 값**입니다. HTML/JS에 있어도 됩니다.
> **Secret key 는 절대 이 저장소나 프론트엔드에 넣지 않습니다.** (서버 검증을 붙일 때만 서버 환경변수로)

## 2. 결제 흐름

1. 잠금 카드 안에 `paypal.Buttons()` 를 렌더링 (PayPal / Debit or Credit Card 버튼).
2. `createOrder` → `actions.order.create({ intent: "CAPTURE", purchase_units: [{ description, amount: { currency_code: "USD", value: "2.99" } }] })`
3. `onApprove` → `actions.order.capture()` 후 `details.status === "COMPLETED"` 확인.
4. 완료되면 즉시 `localStorage["ceptall_pro_purchase_v1"]` 에 기록하고 잠금을 풉니다.

```json
{
  "provider": "paypal",
  "orderId": "5O190127TN364715T",
  "captureId": "3C679366HH908993F",
  "payerId": "QYR5Z8XDVJNXQ",
  "status": "COMPLETED",
  "amount": "2.99",
  "currency": "USD",
  "product": "MBTI 심화 리포트",
  "at": "2026-12-09T05:12:44.000Z",
  "expiresAt": "2027-01-08T05:12:44.000Z"
}
```

5. 잠금이 풀린 화면 상단에는 `주문 ID`와 `~까지` 만료일이 표시되고, `주문 ID 복사` 버튼으로 확인할 수 있습니다.
6. `onCancel` / `onError` 는 5개국어(ko/en/ja/es/zh) 안내 문구만 띄우고 화면이 깨지지 않습니다.

## 3. 저장 키 (storageKey)

`storageKey: "ceptall_pro_purchase_v1"` — 타로·사주·이상형과 **같은 키**입니다.
`ceptall.github.io` 안의 앱들은 브라우저 저장소를 공유하므로, 한 번 결제하면 같은 브라우저에서
ceptall 심화 리포트가 함께 열립니다(공용 패스 개념).
앱마다 따로 열리게 하려면 이 값을 앱별로 바꾸세요 (예: `ceptall_pro_mbti_v1`).

## 4. 운영자 검수

| 방법 | 동작 |
| --- | --- |
| `https://ceptall.github.io/mbti-test/?preview=pro` | 결제 없이 심화 리포트가 열림 (예시 유형 ENFP · 예시 응답 비율) |
| `?preview=pro&type=ISTJ` | 특정 유형의 심화 리포트 |
| 콘솔에서 `Pro.config` | 지금 페이지에 적용된 PayPal 설정 확인 |
| 잠금 해제 초기화 | 콘솔에서 `localStorage.removeItem('ceptall_pro_purchase_v1')` |

## 5. 기간제(24시간) 이용권

- 결제가 COMPLETED 로 끝난 시점 + `accessDays`(1일 = 24시간) 를 `expiresAt` 으로 저장합니다.
- 페이지를 열 때 `expiresAt` 이 지났으면 네트워크 없이 바로 잠금으로 돌아갑니다.
- 이용 기간이 끝나면 잠금 카드에 안내가 뜨고, 다시 결제하면 즉시 열립니다.

## 6. 캐시 버스터

파일을 고치면 `index.html` 의 `?v=` 값을 **함께** 올려야 방문자 브라우저에 바로 반영됩니다.
현재: `assets/pro.css?v=12`, `assets/pro-config.js?v=12`, `assets/pro.js?v=13`.

## 7. 알아 둘 것

- 이 연동은 **브라우저에서만** 확인합니다(서버 검증 없음). 이용권은 그 브라우저의 localStorage 에 남으므로,
  방문자가 저장소를 지우면 잠금으로 돌아갑니다. 결제 자체는 PayPal 에 정상 기록됩니다.
- 서버 검증·환불·영수증 재발급을 붙이려면 Secret key 를 서버(예: Cloudflare Worker, n8n)에 두고
  `GET /v1/notifications/verify-webhook-signature` 또는 Orders API 로 확인하는 단계가 필요합니다.
- PayPal 결제는 계정·카드 모두 지원하며, 카드 정보는 이 사이트에 저장되지 않습니다.


## Dodo Payments 전환 준비 (2026-12-20 · 테스트 모드)

PayPal 결제는 그대로 기본값이고, **`?pay=dodo` 플래그로만** Dodo Payments 체크아웃이 열립니다.
(한 번 `?pay=dodo` 로 열면 이 브라우저는 Dodo 로 고정되고, `?pay=paypal` 로 되돌립니다.)

| 항목 | 값 |
| --- | --- |
| 상품 (test mode) | `ceptall 30-Day All-Pass` · `pdt_0NuTbAU3y0Qfih0Kch4Yl` · $2.99 일회성 (세금 포함) |
| 체크아웃 세션 생성 | n8n `POST https://n8n.ceptall.co.kr/webhook/dodo-allpass-checkout` `{product:"allpass", app:"", returnUrl, country:"KR"}` |
| 결제 확인 | n8n `GET https://n8n.ceptall.co.kr/webhook/dodo-verify?payment_id=pay_...&app=` |
| 복귀 URL | `?pay=dodo&payment_id=pay_...&status=succeeded` → 확인 후 `localStorage["ceptall_pro_purchase_v1"]` 에 `provider:"dodo"` 기록 |
| 설정 | `assets/pro-config.js` 의 `dodo` 블록 (`enabled` / `default` / `checkoutUrl` / `verifyUrl` / `appCode`) |

- **라이브 전환**: Dodo KYC 완료 후 n8n 워크플로의 `apiBase` 를 `https://live.dodopayments.com` 으로, 상품 ID를 라이브 상품으로 바꾸고
  n8n Header Auth 크레덴셜을 라이브 API 키로 교체한 뒤, `pro-config.js` 의 `dodo.default` 를 `true` 로 한 줄만 바꾸면 됩니다.
- API 키·상품 ID는 프론트엔드에 없습니다(n8n 안에만 있음). Client Secret 은 GitHub 에 넣지 않습니다.
- 결제 버튼은 `#pp-host-{scope}` 안에 `.dodo-pay` 버튼으로 그려지고, 새 창에서 체크아웃을 엽니다.
  결제가 끝나면 원래 창은 `storage` 이벤트로 자동 잠금 해제됩니다.


## 앱 단독 24시간 이용권 + PayApp(한국어) 분기 (2026-12-25)

- 이용 기간: 결제 완료 시점부터 **24시간** (`accessDays: 1` · `accessHours: 24`, `expiresAt` = 결제 시각 + 24시간) — "결제한 브라우저에서 24시간 동안 유지됩니다" 안내가 결제 상자에 표시된다.
- 가격: 한국어(ko) 화면 = 페이앱(PayApp) 원화 **1,900원**, 해외(en·ja·es·zh) = PayPal USD **$1.99**.
  (이전의 `30일 올패스`(3개 앱 묶음) 대신 앱별 단독 결제로 변경 — 다른 앱의 잠금은 열지 않는다.)
- 결제 수단 분기: `?pay=payapp` 또는 `lang === "ko"` → 페이앱 · `?pay=paypal` → PayPal · `?pay=dodo` → Dodo 테스트 분기.
- 저장: `localStorage["ceptall_pro_purchase_mbti_v1"]` (이 앱 전용). 예전 공용 기록 `ceptall_pro_purchase_v1` 은 이미 결제한 이용자 호환용으로 계속 인정한다.
- 페이앱 백엔드: WordPress `/wp-json/lab-payapp/v1/create` · `verify` (앱별 서버 고정 금액: mbti 1,900 / ideal 1,900 / tarot 2,900원).
  WPCode 스니펫 `13215` — PayApp 판매자 설정은 기존 `dm_payapp_settings` 옵션을 그대로 쓴다.
- 페이앱 결제창: 휴대폰 번호 입력칸(`#payapp-phone`) → `recvphone` + `redirectpay=1` + `smsuse=n` → `PayApp.payrequest()` 팝업 → 3초 폴링 `verify` → `paid: true` 면 잠금 해제.


### 페이앱 결제 복귀·새로고침 복원 (2026-12-25)

- 결제창에서 돌아온 직후(`?pay=payapp&payapp_order=…&payapp_token=…`)나 결제 후 새로고침으로 iframe 주소의 결과 파라미터가 빠져도,
  마지막 결과(유형·응답 비율 / 사주 입력값·뽑은 카드)를 `localStorage["ceptall_lab_state_mbti_v1"]` 에서 되살려 결과 화면을 그대로 보여 준다
  (페이앱 복귀 직후이거나 이 앱의 24시간 이용권이 열려 있을 때만 복원 — 일반 방문자는 기존처럼 첫 화면).
- 페이앱 복귀 확인 중에는 결제 상자에 "확인 중" 안내가 표시되고, 확인이 지연·취소되면 안내와 `다시 확인` 버튼이 나타난다.
- 결제가 확인돼도 결제창이 이미 복귀 페이지(이 앱)로 돌아왔으면 그 창을 닫지 않는다.
