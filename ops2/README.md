# SELECT-IN OPS 2.0 (대표 전용)

기존 OPS(`docs/`, `apps-script/허브.gs`)와 **완전히 분리된 폴더**다. 기존 화면·서버·시트·자동화를 바꾸지 않고, 원본 시트를 읽기만 한다.

## 구조
```
브라우저(web/) ─ Cloudflare Access 로그인 ─ functions/api ─ 서명 ─ Apps Script(server/, 시트 읽기 권한만) ─ 기존 구글시트
```
| 파일 | 하는 일 |
|---|---|
| `contract.json` | 읽을 탭·필수 머리글·가져올 열. **원본 구조가 바뀌면 여기만 고친다** |
| `server/Gate.gs` | 머리글 이름으로 필요한 열만 자르기, 개인 이름 가리기 |
| `server/Code.gs` | 읽기 전용 자료 서버(별도 Apps Script 프로젝트). 서명 확인, 확인 표시 저장 |
| `functions/api/[[path]].js` | 로그인 증명 검증, 대표 허용 목록, 서명 |
| `web/core.js` | 매출·손익·정산·알림·캘린더 계산(순수 함수) |
| `web/app.js` `data.js` `index.html` | 화면, 자료 가져오기 |

`web/contract.js` `web/gate.js` `server/Contract.gs`는 생성 파일이다. 고친 뒤 `node ops2/tools/build.mjs`.

## 계산 기준
- 이익은 **매입원가가 적힌 행만** 센다. 원가 없는 매출은 금액과 비율을 따로 보여준다. 수수료는 채널별 요율이라 「추정」.
- 정산은 예정 / 플랫폼 지급완료 / 통장 실입금 세 단계. 서로 더하지 않는다. 통장 입금 한 건은 정산 한 건에만 맞춘다.
- 겐더샵 통장·국세청은 권한이 없어 「권한 없음」. 추정하지 않는다.
- 크림 매출은 정산일 기준 「정산 대기+지급완료」. 포이즌은 주문일 기준 「거래 성공」(참고값).
- 원본을 못 읽으면 0이 아니라 「확인 불가」.
- 알림 번호는 `규칙|대상`으로 고정해 중복이 생기지 않는다. 「확인」은 봤다는 표시, 「해결」은 원본에서 문제가 사라졌을 때만.

## 점검
```
node ops2/tools/build.mjs
node --test ops2/test/*.test.mjs
node ops2/tools/build.mjs <폴더> <tables.json>   # 화면 점검용 묶음 (실데이터는 저장소 밖에)
node ops2/test/ui-check.mjs <폴더>               # 26화면 × 사업체 2 × 폭 5
```

## 배포 (대표 승인 후)
1. 새 Apps Script 프로젝트에 `server/` 4개 파일을 넣고 스크립트 속성 `OPS2_KEY`, `BOOK_*` 등록 → 웹 앱 배포
2. Cloudflare Pages 프로젝트: 루트 `ops2`, 출력 `web`. 비밀값 `ACCESS_TEAM` `ACCESS_AUD` `OWNERS` `GATE_URL` `GATE_KEY`
3. Cloudflare Access 앱을 **사용자 도메인과 `*.pages.dev` 주소 둘 다**에 건다. 설정 전에는 API가 모두 503
4. 검증 후 사용자 도메인 연결. 되돌리기는 Pages의 이전 배포 선택

## 규칙
- 이 저장소는 공개다. 시트 ID, 이메일, 키, 실데이터, 보안 점검 상세를 올리지 않는다(테스트가 검사한다).
- 시트 쓰기, 메일 발송, 발주, 송금, 가격 변경 기능을 넣지 않는다.
- 셀러 모니터링 시트는 읽기 전용. 새 탭을 만들지 않는다.

## 교차 검토 요청 (ChatGPT/Codex)
1. `functions/api` 로그인 검증: 다른 앱의 증명, 만료, 키 교체 때 우회가 가능한지
2. `server/Code.gs` 서명·재사용 방지, 읽기 권한만으로 Sheets 고급 서비스가 도는지
3. `core.js` `settlements` 통장 매칭: 같은 날 같은 금액이 여러 건일 때
4. `resellGap` 기준: 크림 정산일 기준이 장부와 맞는지, 포이즌 기준을 무엇으로 할지
5. `alerts` 규칙의 긴급도와 담당 구분, 빠진 규칙
6. `turnover`: 모음전 상품과 스마트스토어 직접 주문을 어떻게 이을지
7. `live`: 자정·월초에 장부와 실시간이 겹치거나 빠지지 않는지
