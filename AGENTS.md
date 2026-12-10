<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 언어

모든 대화는 한글로 한다. 답변, 질문, 커밋 메시지, PR 문안까지 해당된다.

경로, 명령어, 식별자, 라이브러리 이름, 로그 인용은 원문을 유지한다.

# 브라우저 검증

- 실행 중인 앱의 런타임 검증은 `next-dev-loop` 스킬(`/_next/mcp` + `agent-browser`)로 한다. 브라우저 확인을 요구하는 다른 스킬(`implement`, `build-prototype` 등)도 같은 도구를 쓴다.
- `agent-browser`를 세션에서 처음 쓰기 전에 `agent-browser skills get core`를 실행해 설치된 버전의 사용법을 읽고 따른다.
- Playwright(`e2e/*.spec.ts`, `bun run test:e2e`)는 반복 실행할 E2E 테스트 코드 전용이다. 런타임 검증을 Playwright 스크립트로 대신하지 않는다.

<!-- BEGIN managed: public-data-apis (add-stack-context) -->
# 공공 데이터 API

공식 스킬, `llms.txt`, MCP 서버가 없습니다(2026-12 확인). 연동 코드를 쓰거나 고치기 전에 아래 공식 페이지를 그때그때 열어 현재 명세(엔드포인트, 요청 변수, 응답 필드, 트래픽 한도)를 확인하고, 코드와 다르면 공식 명세를 따릅니다. 커뮤니티 스킬은 공식 맥락으로 쓰지 않습니다.

- 한국관광공사 TourAPI 국문 관광정보 서비스(`KorService2`): https://www.data.go.kr/data/15101578/openapi.do , 활용 매뉴얼은 한국관광 통합포털 https://api.visitkorea.or.kr
- 기상청 단기예보 조회서비스(`VilageFcstInfoService_2.0`): https://www.data.go.kr/data/15084084/openapi.do
- 경기데이터드림 키즈카페 현황(`https://openapi.gg.go.kr`, 인증키는 경기데이터드림에서 발급): https://data.gg.go.kr/portal/openapi/usagePage.do , 데이터셋 소개는 https://www.data.go.kr/data/15058336/openapi.do . 서비스 이름과 응답 필드는 경기데이터드림의 명세서 파일에서 확인합니다.
<!-- END managed: public-data-apis -->
