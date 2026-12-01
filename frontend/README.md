# Frontend

CS Map의 화면, 탐색과 콘텐츠 표시 기능을 구현하는 React 애플리케이션이다.

## 실행

`frontend` 디렉터리에서 다음 순서로 실행한다.

1. `npm install`: 필요한 패키지 설치
2. `npm run dev`: 콘텐츠 생성 후 개발 서버 실행

배포 파일은 `npm run build`, 생성 결과 확인은 `npm run preview`를 사용한다. 콘텐츠 형식만 확인하려면 `npm run content:validate`를 실행한다.

## GitHub Pages 배포

기본 branch의 변경은 [GitHub Pages workflow](../.github/workflows/deploy-pages.yml)가 `frontend`를 빌드해 배포한다. 저장소 이름이나 Custom Domain에 따른 base path는 GitHub Pages 설정에서 받아오므로 코드에 고정하지 않는다.

저장소의 `Settings > Pages > Build and deployment > Source`에서 `GitHub Actions`를 선택한다. 이후 `main` branch에 push하거나 Actions 화면에서 workflow를 직접 실행한다.

배포 후에는 홈페이지, `/quiz`, 깊은 `/explore/...` 경로와 Topic·Area Fragment가 붙은 공유 URL을 직접 열고 새로고침해 확인한다. GitHub Pages는 SPA rewrite를 제공하지 않으므로 workflow가 `index.html`과 같은 `404.html`을 함께 배포한다. 이 fallback으로 Browser Router가 직접 경로를 복원하지만 최초 HTTP 응답 상태는 `404`다.

## 주요 디렉터리

- `content`: Scene, Topic 설명과 퀴즈
- `scripts`: YAML과 Markdown을 검증하고 실행용 콘텐츠를 생성하는 Node.js 도구
- `shared`: Content Build와 브라우저가 공유하는 타입·Layout 계약, 브라우저와 검사기가 사용하는 Content Repository와 생성 데이터
- `src`: 브라우저에서 실행되는 애플리케이션
  - `app`: Route, Provider와 애플리케이션 조립
  - `features/explorer`: Scene 렌더링, Layout, Camera와 탐색 상태
  - `features/explanation`: 설명 Markdown과 퀴즈 표시
  - `components/ui`: 여러 기능에서 재사용하는 기본 UI
  - `lib`: 특정 기능에 속하지 않는 작은 공통 함수
- `tests`: Content Build, Repository와 Layout의 회귀 테스트

## Scripts와 애플리케이션

`scripts`는 개발 서버나 배포 빌드가 시작되기 전에 Node.js에서 실행된다. Content Build는 작성 YAML을 Zod로 검증하고 Scene 관계, Route와 Layout을 계산한 뒤 Scene별 콘텐츠와 Layout을 `shared/content/generated/scenes/<scene-id>.ts`에 작성한다. `shared/content/generated/index.ts`는 Route 목록을 담고 Scene 파일들을 정적 import로 묶는다.

브라우저는 생성 데이터를 처음에 한꺼번에 읽으며 원본 YAML이나 Markdown을 다시 읽지 않는다. 브라우저와 Quiz 근거 검사 도구는 `shared/content/content-repository.ts`에서 Scene을 동기적으로 조회한다. 생성 파일은 직접 수정하지 않고 `npm run content:build`로 갱신한다.

의존 방향은 다음과 같다.

```text
Content Build ──생성──> shared/content/generated/
브라우저 · Quiz Inspector ──조회──> shared/content/content-repository.ts
```

## Quiz 근거 검사

작성자는 로컬 Node.js 도구로 현재 Scene의 Quiz Answer를 같은 Scene 설명과 대조한다. Browser와 별개로 실행하며, 기본 Provider는 OpenAI이고 Model은 코드에 고정하지 않는다.

```sh
cp .env.quiz-evidence.example .env.quiz-evidence
# .env.quiz-evidence에 OPENAI_API_KEY와 QUIZ_EVIDENCE_MODEL 입력
npm run quiz:inspect -- --scene https
```

`quiz:inspect`는 `frontend/.env.quiz-evidence`를 자동으로 읽는다. 이 파일만 Git ignore 규칙의 적용을 받으며 `.env.quiz-evidence.example`은 추적한다. 파일이 없어도 기존 `export` 방식은 그대로 사용할 수 있고, 같은 값이 양쪽에 있으면 Process 환경 변수가 로컬 파일보다 우선한다.

검사 전에 Content Build가 생성 파일을 갱신한다. 검사 단계는 공통 Repository와 검사 전용 생성물 `shared/content/generated/quiz-evidence.json`만 사용하며, 원본 폴더나 YAML·Markdown은 다시 읽지 않는다. 리포트의 원본 파일명·줄 번호와 미게시 Scene 검사에 필요한 정보도 빌드 때 생성한다.

AI는 Answer 전체를 분할하지 않고 근거가 부족하거나 모순되는 구간만 보고한다. 보고된 문제가 없다는 결과는 모든 근거가 검증됐다는 뜻은 아니다.

전체 Scene은 비용이 발생할 수 있으므로 명시적으로 실행한다.

```sh
npm run quiz:inspect -- --all
```

Network와 Key 없이 Source·검증·Report 흐름만 확인할 때는 결정적 기준 Provider를 사용한다.

```sh
npm run quiz:inspect -- --scene https --provider exact-match
```

검사 결과는 저장소 루트 `reports/quiz-evidence`에 JSON 이력으로 남는다. 보고서를 보려면 아래 명령을 실행하고 출력된 `report.html`을 브라우저에서 연다. 최신 실행이 먼저 열리고, 실행 목록에서 이전 결과를 볼 수 있다. 새 검사나 작성자 판단을 반영하려면 보고서 명령을 다시 실행한다.

```sh
npm run quiz:report
```

Report의 Finding ID로 작성자 판단과 해결을 따로 기록한다.

```sh
npm run quiz:review -- --finding <id> --decision accepted --note "설명 보강 필요"
npm run quiz:review -- --finding <id> --resolution resolved
```

평가는 저장된 Run과 고정 Ground Truth를 명시한다. `verification`이 `human-verified`가 아닌 Fixture 결과는 사람이 검증한 정답률로 주장하지 않는다.

```sh
npm run quiz:evaluate -- --run <run-id> --ground-truth tests/fixtures/quiz-evidence/development/https/ground-truth.json
```

선택적으로 `QUIZ_EVIDENCE_INPUT_USD_PER_MILLION`, `QUIZ_EVIDENCE_OUTPUT_USD_PER_MILLION`을 설정하면 Token Usage에서 추정 비용을 기록한다. 실제 Key 값은 `.env`나 문서, Report에 저장하지 않는다.

`scripts`와 `src`의 애플리케이션 코드는 서로 가져오지 않는다. 콘텐츠 작성 형식의 검증과 runtime 정규화는 `scripts/content-build`에서 담당하며, `shared`는 어느 쪽의 애플리케이션 코드에도 의존하지 않는다.

## 관련 문서

- [제품 요구사항](../docs/REQUIREMENTS.md)
- [아키텍처](../docs/ARCHITECTURE.md)
- [코드 작성 가이드](../docs/CODE_GUIDE.md)
- [콘텐츠 작성 가이드](../docs/CONTENT_GUIDE.md)
