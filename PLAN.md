# AI 기반 Quiz 근거 검사 — 기능 도입 제안서

## 현재 상태

- **Claim Span 정규화 완료 — Concurrency 운영 검증 계속**
- Source 수집, OpenAI·결정적 기준 Provider, 구조화 출력 검증, CLI, JSON·Markdown·HTML Report, 이력·Review와 Evaluation Runner를 로컬 도구로 구현했다.
- HTTPS 개발 실험과 Garbage Collector 최종 보정 실험에서 실제 AI 호출, 실행 시간과 Token, 사용자 판정 결과를 기록했다. 다만 고정 Ground Truth와 Concurrency Holdout이 없으므로 최종 정확도 평가는 완료되지 않았다.
- Garbage Collector 결과를 통해 Claim 분리와 `partially-supported` 판정 기준을 보정했으며, 검증되지 않은 `confidence`와 별도 활용 가치가 없는 Scope 판정을 출력 계약에서 제거했다. 같은 Prompt에서도 Claim 수가 달라질 수 있음을 확인해 Claim 수 기반 Evidence Coverage를 제거하고 Quiz 단위 검토 지표로 바꿨다.

## 배경 및 문제 정의

### 현재 구조와 검사하려는 위험

CS Map은 Scene 설명과 Quiz를 별도 파일로 관리한다. 콘텐츠가 추가·수정되면 다음과 같은 Drift가 생길 수 있다.

- Quiz Answer가 현재 Scene에서 설명하지 않은 지식을 요구한다.
- Answer의 주장과 Scene 설명이 서로 모순된다.
- Quiz 또는 설명 한쪽만 수정돼 기존의 근거 관계가 깨진다.

이는 이번 기능이 검사하려는 위험 유형이다. HTTPS와 Garbage Collector에서 후보를 확인했지만, 전체 콘텐츠에서 각 문제가 얼마나 발생하는지는 아직 측정하지 않았다.

### 기존 방식의 한계

작성자가 Quiz와 설명을 직접 대조할 수 있지만, 콘텐츠가 늘어날수록 모든 Answer Claim의 근거를 반복해서 찾는 데 시간이 든다. 기존 Content Build와 규칙 기반 검사는 Schema·파일·참조의 유효성은 정확하게 검증하지만, 표현이 다른 문장의 의미적 일치, 일부 조건 누락과 설명·정답 사이의 모순은 판단하기 어렵다.

## 도입 목적과 검증 가설

### 목적

각 Scene의 `quiz.ko.yaml`에 있는 `question`과 `answer`를 함께 분석한다. Answer를 교육적 결론 단위의 Claim으로 나누고 현재 Scene의 설명에서 근거를 찾아 Claim별 지원 상태를 구조화한다. 프로그램은 AI가 반환한 파일·위치·인용을 다시 검증하고, 작성자가 검토할 Terminal·Markdown·HTML Report를 생성한다.

최초 버전은 작성자용 Report-only 도구다. Browser 사용자에게 노출하지 않고, AI가 콘텐츠를 수정하거나 Content Build·배포를 차단하지 않는다.

### 검증 가설

- 의미 검사를 AI에 맡기면 규칙 기반 검사만 사용할 때보다 유효한 오류 후보를 더 찾을 수 있다.
- AI가 발견한 실제 문제를 작성자가 수정하면 확인된 콘텐츠 불일치 건수를 줄일 수 있다.
- 선택적으로 수동 검토와 AI Report 보조 검토를 비교하면 원인·근거 식별 시간의 변화를 확인할 수 있다.

이 가설들은 아직 검증되지 않았다. AI가 나눈 Claim 수나 Finding 수가 증가했다는 사실만으로 콘텐츠 품질이 좋아졌다고 판단하지 않는다.

### 기대 효과

- Quiz가 현재 Scene에서 설명하지 않은 지식을 요구하거나 설명과 어긋나는지 게시 전에 확인한다.
- 작성자가 전체 문서를 처음부터 대조하는 대신 Finding과 근거 위치부터 검토한다.
- 변경한 Scene만 반복 검사하고 필요할 때 전체 상태를 확인한다.
- 결과가 충분히 안정되면 후속 설명 기반 Quiz Coverage나 선택적 Semantic Gate의 도입 여부를 판단할 근거를 확보한다.

## 포함 범위와 제외 범위

### 포함

- Answer를 교육적 결론 단위의 Claim으로 분해
- Claim을 `supported`, `partially-supported`, `unsupported`, `contradicted`로 분류
- 실제 근거 파일·위치·짧은 인용 제시와 참조 유효성 검사
- 특정 Scene 검사와 명시적인 전체 검사
- JaCoCo 형태의 HTML Coverage Report와 작성자 검토·해결 이력
- 사람이 만든 고정 Fixture를 이용한 정확도·시간·비용 비교

기존 Quiz·Scene 형식에는 `learningObjectives`나 `quizTargets`를 추가하지 않는다.

### 제외

- 설명에서 Quiz Coverage와 중요 Topic 누락을 판정하는 반대 방향 검사
- Child Scene과 다른 Scene을 자동 근거로 사용하는 분석
- AI의 Quiz·설명 생성, 자동 수정, Commit과 배포
- AI Finding을 이용한 Content Build·배포 차단
- Browser 사용자용 AI 기능, GA4·개인별 학습 분석과 실제 학습 효과 측정
- 실시간 분석과 별도 관리자 Dashboard
- GitHub Actions 실행, Artifact 배포와 외부 자동화

설명 기반 Quiz Coverage 검사는 별도 후속 PLAN 후보로 유지한다.

## 대안 비교와 AI 선택 이유

| 방식 | 장점 | 한계 | 이번 기능에서의 역할 |
| --- | --- | --- | --- |
| 작성자 수동 대조 | 전체 의미와 맥락을 직접 판단 | 반복 검토 부담과 검토자 편차 | Finding의 최종 판정과 해결 확인 |
| 규칙 기반 검사 | 재현 가능하고 빠르며 비용이 낮음 | 의미적 누락·모순 판단이 어려움 | 입력·출력 Schema, 파일·위치·인용 검증 |
| AI Semantic QA | Claim 분해와 의미적 근거·모순 후보 탐색 | 비결정성, 오탐, 환각과 호출 비용 | 검토할 Finding과 근거 후보 생성 |

파일 존재 여부, 인용문 위치와 JSON 유효성처럼 코드로 확정할 수 있는 사실은 AI에 맡기지 않는다. AI의 도입 가치는 고정 Fixture에서 규칙 기반 검사보다 의미적 오류를 추가로 찾는지와 정확도·시간·비용이 운영 가능한지로 우선 판단한다. 검토 시간 감소는 별도의 비교 실험을 수행한 경우에만 주장한다.

## 실제 사용 흐름

1. 작성자가 특정 Scene의 Quiz 또는 설명 Markdown을 수정한다.
2. 다음 명령으로 해당 Scene만 검사한다.

   ```bash
   npm run quiz:inspect -- --scene <scene-id>
   ```

3. 비용이 드는 전체 검사는 명시적인 `--all`에서만 실행한다.
4. Terminal Summary에서 전체 Quiz 수, 검토가 필요한 Quiz 수, 진단용 Claim 상태별 건수, 실행 시간·Usage·비용과 Report 경로를 확인한다.
5. HTML Report에서 전체 → Scene → Quiz → Claim 순서로 내려가 판정 이유와 근거 위치를 확인한다.
6. Review 명령으로 Finding을 `실제 문제`, `오탐` 또는 `보류`로 판정하고 필요하면 Note를 남긴다.

   ```bash
   npm run quiz:review -- --finding <finding-id> --decision accepted --note "설명 보강 필요"
   ```

7. 실제 문제라면 Quiz 또는 설명을 수정하고 같은 Scene을 재검사한다.
8. 재검사에서 사라진 Finding은 `해결 후보`로만 표시한다. 작성자가 해결을 직접 확인한 뒤에만 `해결 완료`로 기록한다.

   ```bash
   npm run quiz:review -- --finding <finding-id> --resolution resolved
   ```

콘텐츠 Finding은 Report-only 결과이므로 Process와 기존 Content Build를 성공 상태로 유지한다. Provider 호출 실패, 응답 Schema 위반과 Report 생성 실패처럼 검사를 완료하지 못한 경우만 실행 실패로 구분한다.

## 시스템 설계와 책임 경계

### 검사 입력과 근거 범위

검사 대상은 현재 Scene의 `question`, `answer`이며 근거는 다음으로 한정한다.

- Scene `content.ko.md`
- 현재 Scene Topic·Scene Area의 Markdown 설명
- 현재 Scene Topic의 Inline Description

Child Scene 내부 문서와 다른 Scene 문서는 기본 근거에서 제외한다. 필요한 지식이 다른 Scene에만 있다면 현재 Scene 기준에서는 `unsupported` 후보로 보고하되, 다른 Scene을 자동으로 근거에 섞지 않는다.

### Claim 판정 계약

하나의 Claim은 하나의 교육적 결론을 나타내는 연속된 Answer Source Span이다. 서로 다른 근거로 독립적으로 지지되거나 반박될 수 있는 별개의 핵심 결론만 분리한다. 원인과 결과의 관계 자체가 학습 결론이면 하나의 Claim으로 유지하며, 핵심 결론을 바꾸지 않는 수식어와 예시는 별도 Claim으로 분리하지 않는다.

AI는 Claim 전체의 상태를 정하기 전에 원인·조건·범위·예외·비교·정도·보장 여부와 절대성처럼 결론을 제한하는 중요한 한정을 각각 확인한다. 핵심 결론에 근거가 있더라도 중요한 한정 하나가 현재 Scene에서 뒷받침되지 않으면 `supported`가 아니라 `partially-supported`로 판단하며, 핵심 결론의 근거가 한정 누락을 덮지 않는다.

| 상태 | 판정 기준 |
| --- | --- |
| `supported` | 현재 Scene 근거가 Claim을 직접 뒷받침하거나, 여러 근거의 관계와 맥락에서 대상 독자가 자연스럽게 결론을 도출할 수 있다. |
| `partially-supported` | 핵심 결론은 뒷받침되지만 질문에 답하는 데 필요한 원인·조건·범위·중요한 정도나 비교·예외 중 하나가 빠져 있다. 핵심을 바꾸지 않는 수식어·예시·표현 차이는 포함하지 않는다. |
| `unsupported` | 현재 Scene에서 근거를 찾지 못했다. |
| `contradicted` | 현재 Scene 설명이 Claim과 반대되거나 양립할 수 없다. |

중요한 정도 표현은 질문의 학습 결론을 구성하면 생략할 수 없다. Garbage Collector Q5의 `작은 Runtime 비용`, Q6의 `Old Generation은 크기가 크다`와 `요청 지연은 추론할 수 있지만 Timeout까지는 확립되지 않는다`는 각각 중요한 한정 일부가 누락된 `partially-supported` 사례다.

보장 여부, `항상`·`절대` 같은 절대성, 수치와 성능 비용의 크기·상한은 중요한 한정이다. 이러한 한정은 그 자체를 확립하는 현재 Scene의 근거나 구체적 사례가 있어야 하며, `목표` 같은 주변 표현만으로 `보장되지 않는다`는 결론을 추론하지 않는다.

이 상태는 콘텐츠 오류의 확정이 아니라 작성자가 검토할 AI 판정이다.

### AI 출력과 프로그램 검증

AI는 JSON Schema에 맞춰 다음을 반환한다.

- Scene·Quiz 식별자와 `claimId`, Answer의 Claim 원문 또는 Source Span
- Claim 상태와 판단 이유
- 근거 파일, 위치·Heading·짧은 인용 또는 근거 없음
- 현재 Scene 밖 지식이 필요하다고 판단한 이유

프로그램은 AI의 의미 판단과 별개로 다음을 검증한다.

- Scene·Quiz·Claim과 근거 파일이 실제 입력에 존재하는가
- AI가 반환한 Source Span의 형식 Schema가 통과한 뒤 의미 검증에서 잘못된 범위는 Claim 원문의 유일한 정확 일치로만 복구하고, 복구할 수 없거나 모호한 음수·역전·Answer 경계 밖 범위를 JavaScript `slice` 보정으로 잘못 수용하지 않는가
- 정규화한 Source Span, 근거 위치와 인용이 원문과 일치하는가
- 상태와 전체 JSON이 허용된 Schema를 준수하는가
- 입력에 없던 파일·Claim·근거를 만들지 않았는가

### Report와 영구 기록

검증된 Run JSON을 Source of Truth로 삼아 Terminal·Markdown 요약과 JaCoCo 형태의 HTML Coverage Report를 생성한다. HTML은 색상과 텍스트를 함께 사용해 Claim 상태를 구분하고, 전체 → Scene → Quiz → Claim Drill-down에서 근거 위치, 작성자 판단과 해결 상태를 보여준다.

요약에는 전체 Quiz 수와 `supported`가 아닌 Claim이 하나 이상 있어 검토가 필요한 Quiz 수를 표시한다. Claim 수와 상태별 원시 건수는 문제 위치와 판정 결과를 확인하는 진단값으로만 제공하며, Claim 수를 분모로 한 품질 비율은 계산하지 않는다.

```text
reports/quiz-evidence/
├── index.json
├── decisions.json
├── latest.html
└── runs/
    ├── <run-id>.json
    └── <run-id>.md
```

- Run JSON은 실행 시각, Commit SHA, 검사 범위, Provider·Model·Prompt Version, Finding, Latency, Usage와 비용을 담은 불변 기록이다.
- `index.json`은 Scene별 최신 Run과 누적 통계를 가리킨다.
- `decisions.json`은 AI 상태와 분리한 작성자 판단·Note·해결 이력을 Finding ID별로 보존한다.
- `latest.html`은 JSON과 Decision에서 다시 만들며 실행별 HTML 사본은 저장하지 않는다.
- 원본 Markdown, 전체 Prompt, API Key, Screenshot과 Binary는 복제하지 않는다.

별도 Branch·Database·외부 저장소 없이 Main Repository에 Text-only 기록을 영구 보존한다. Git History 누적은 허용하되 대형·중복 산출물은 저장하지 않는다.

### 작성자 판단과 재검사

AI Claim 상태와 작성자 판단, 해결 상태를 분리한다.

| 내부 값 | Report 표시 | 의미 |
| --- | --- | --- |
| `pending` | 검토 전 | 아직 판단하지 않음 |
| `accepted` | 실제 문제 | AI Finding이 유효하다고 확인 |
| `rejected` | 오탐 | AI Finding이 유효하지 않음 |
| `deferred` | 보류 | 판단이나 수정을 미룸 |
| `resolved` | 해결 완료 | 실제 문제를 수정하고 해결을 직접 확인 |

`실제 문제` 판정은 Finding의 유효성만 확인한다. Finding ID로 재검사 결과를 `new`, `unresolved`, `resolutionCandidate`로 비교하되 Claim 분리와 판정의 비결정성 때문에 ID가 달라질 수 있으며 자동으로 `resolved` 처리하지 않는다.

```text
unsupported Finding
→ 실제 문제 판정: Finding 채택률만 변화
→ 설명 또는 Quiz 수정
→ 재검사에서 supported·해결 후보: 검토 필요 Quiz와 Finding 상태 변화
→ 작성자 해결 확인: 해결률 변화
```

### 실행·보안 경계

- Local 실행은 Run과 Decision을 `reports/quiz-evidence/`에 기록하며 작성자가 일반 변경과 함께 Commit한다.
- 실행과 Review는 로컬 명령으로만 수행하며 외부 Workflow나 Artifact를 사용하지 않는다.
- API Key는 Local 환경 변수에서만 읽고 Browser Bundle·Log·Report에 남기지 않는다.

## 평가 데이터와 성공 기준

### Ground Truth와 Fixture

원본 콘텐츠 전체를 정답이라고 가정하지 않는다. 작성자가 정상으로 확인한 일부 Quiz와 직접 만든 Mutation Fixture를 고정 평가 세트로 사용한다. AI가 Fixture나 Ground Truth Label을 생성하지 않는다.

2026-11-18 Source Content를 기준으로 다음 세 Scene을 역할별 Fixture로 사용한다.

| 역할 | Scene | Quiz | Markdown | 설명 분량 | 사용 범위 |
| --- | --- | ---: | ---: | ---: | --- |
| 개발 Fixture | HTTPS | 7개 | 3개 | 약 4,029자 | Prompt·Schema·Report를 개발하고 조정한다. |
| 중간 검증 Fixture | Garbage Collector | 15개 | 15개 | 약 38,942자 | 다른 도메인과 여러 문서에 분산된 근거에서도 동작하는지 확인한다. |
| 최종 Holdout Fixture | Concurrency | 26개 | 16개 | 약 55,625자 | Prompt와 Model을 확정한 뒤 최종 성능을 한 번 평가한다. |

이 수치는 Fixture를 고정한 시점의 Snapshot이며 Source Content가 바뀌면 Fixture Version과 함께 갱신한다. Live Content를 직접 변형하지 않고 별도 복사본에 정상 Fixture와 Mutation을 만든다. HTTPS와 Garbage Collector 결과는 개발·중간 검증에 사용할 수 있지만, 그 결과를 이용해 Concurrency의 Mutation이나 Ground Truth를 조정하지 않는다. Concurrency 결과를 본 뒤 Prompt나 Model을 다시 조정하면 해당 결과는 최종 Holdout 성능으로 사용하지 않고 새 Holdout을 마련한다.

Mutation은 다음 오류를 포함한다.

- 정답의 근거가 되는 설명 문단 삭제
- Answer에 현재 Scene에서 설명하지 않은 주장 추가
- Answer를 설명과 반대되는 내용으로 변경
- Quiz를 근거가 없는 Scene 범위에 배치

Ground Truth에는 오류 유형, 대상 Quiz·Claim, 기대 상태와 근거 파일·위치를 기록한다. Finding과 Ground Truth를 같은 오류로 판단하는 Matching 규칙도 평가 전에 고정한다.

Concurrency Fixture의 Mutation 상세와 Ground Truth는 최종 Holdout 평가 전까지 Prompt·Model 조정에 사용하지 않는다. Holdout 결과를 본 뒤 다시 조정하면 해당 Run은 최종 성능에서 제외하고 새로운 Holdout을 마련한다.

### 평가 지표

고정 Fixture 성능과 실제 콘텐츠 운영 지표를 섞지 않는다.

| 구분 | 지표 |
| --- | --- |
| 고정 Fixture | Precision, Recall, F1, 정상 Fixture False Positive Rate, 모순 탐지율, 근거 위치 Top-1·Top-3 정확도, 가짜 참조 차단률 |
| 실제 콘텐츠 | 전체 Quiz 수, 검토 필요 Quiz 수, Finding 채택률, Finding 오탐 비율, 해결률, 확인된 문제·해결 건수 |
| 운영 성능 | Scene당 실행 시간, Token·비용, Provider 실패율 |
| 선택적 효율 실험 | 수동 검토와 AI Report 보조 검토의 원인·근거 식별 시간 |

각 실제 콘텐츠 지표는 다음처럼 계산한다.

- `검토 필요 Quiz 수 = supported가 아닌 Claim이 하나 이상 존재하는 Quiz 수`. 전체 Quiz 수와 함께 표시하고, Claim 상태별 원시 건수는 진단값으로만 제공한다.
- `Finding 채택률 = 실제 문제 / (실제 문제 + 오탐)`. `검토 전`과 `보류`는 제외한다.
- `Finding 오탐 비율 = 오탐 / (실제 문제 + 오탐)`. 고정 Fixture의 통계적 False Positive Rate와 구분한다.
- `해결률 = 해결 완료 / 실제 문제`.

Finding 채택률과 오탐 비율도 AI의 Claim 분리에 따라 Finding 수와 ID가 달라질 수 있으므로 실제 콘텐츠 운영에서 작성자 검토 경향을 확인하는 보조 지표로만 사용한다. 모델 성능은 독립적으로 고정한 Ground Truth의 Seeded Error 탐지와 Precision·Recall로 평가한다.

### 실험 절차

1. 세 Fixture의 복사본, Mutation, Ground Truth와 Matching 규칙을 고정하고 Version을 기록한다.
2. Inspector, Report와 동일 Fixture를 채점할 Evaluation Runner를 구현한다.
3. Evaluation Runner에서 규칙 기반 검사와 AI 검사를 같은 Fixture로 실행한다.
4. HTTPS에서 Prompt·Schema·Report를 개발하고 Garbage Collector에서 중간 검증한다.
5. HTTPS·Garbage Collector 결과를 참고해 성공 임계값, Prompt·Model·Version을 고정한다.
6. 결과를 보지 않은 Concurrency Holdout에서 최종 정확도, 근거 위치, 실행 시간·Token·비용을 한 번 측정한다.
7. 실제 콘텐츠를 Report-only로 검사하고 작성자가 Finding을 판정한다.
8. 확인한 실제 문제를 수정·재검사하고 해결 여부를 직접 확인한다.
9. 검토 시간 감소를 주장하려면 난이도가 비슷한 별도 검사 묶음으로 수동 검토와 AI Report 보조 검토를 비교한다. 한 명의 측정은 개인 Benchmark라고 명시한다.

### 도입 판단 기준

정량적 합격 임계값은 HTTPS·Garbage Collector 개발·검증 결과와 Fixture 규모를 확인한 뒤, Concurrency Holdout 결과를 보기 전에 확정한다. 임의의 개선율을 먼저 정하거나 Holdout 결과에 맞춰 바꾸지 않는다.

- 규칙 기반 검사보다 의미적 오류 탐지에서 추가 가치가 있는가
- 정상 Fixture 오탐과 실제 Finding 오탐이 검토 가능한 수준인가
- 가짜 Schema·파일·근거 참조를 코드가 차단하는가
- 확인된 실제 문제의 수정·해결 내역이 재현 가능하게 남는가
- Scene당 시간·비용이 지속적으로 운영 가능한가
- 기존 Content Build와 배포 경로에 영향을 주지 않는가

수동 검토 대비 시간 감소는 선택적 효율 실험의 도입 기준이다. 이 실험을 수행하지 않으면 정확도·근거 위치·실행 시간·비용만 결과로 보고하고 검토 시간 절감을 주장하지 않는다.

## 예상 한계, 위험과 미결정 사항

### 한계와 위험

- Ground Truth도 작성자가 만들기 때문에 사람의 오류를 완전히 제거할 수 없다.
- Mutation 성능이 실제 콘텐츠의 모든 오류 탐지 성능을 대변하지 않는다.
- 동일 입력과 같은 Prompt에서도 Claim 분해와 판정이 달라질 수 있어 Finding ID, 채택·오탐 비율과 해결 후보 비교가 흔들릴 수 있다. Claim 수 기반 비율은 품질·성능 지표로 사용하지 않는다.
- 파일·인용이 실제 존재해도 해당 Claim을 의미적으로 충분히 뒷받침한다는 보장은 없다.
- Main Repository의 영구 Report 기록은 Git History를 계속 증가시킨다.
- 이 기능은 콘텐츠 검토 효율과 정합성을 평가하며 사용자 학습 효과를 측정하지 않는다.

### 실제 평가 전 결정할 사항

- Prompt·Model Version 식별 방식과 비용 단가
- Finding ID와 Ground Truth Matching 세부 규칙
- Fixture별 Mutation 수, Ground Truth Matching 규칙과 정량적 도입 임계값

Schema 검증, 결정적 기준 Provider와 Fixture 평가 Harness는 외부 설정 없이 구현했다. 실제 AI 실행 시간과 Token은 기록했지만 고정 Ground Truth와 Holdout이 없으므로 최종 정확도를 주장할 수 없다.

## 구현 순서와 완료 조건

### 1단계 — Fixture 계약 확정

- [ ] HTTPS 개발 Fixture, Garbage Collector 중간 검증 Fixture와 Concurrency 최종 Holdout Fixture를 Live Content와 분리해 고정한다.
- [ ] Fixture Version, 정상·Mutation Ground Truth와 Finding Matching 규칙을 기록한다.
- [ ] 개발·중간 검증 Fixture와 최종 Holdout의 Mutation·Ground Truth를 분리하고 Holdout을 Prompt·Model 조정에 사용하지 않는다.

### 2단계 — 기준 문서와 검사 계약

- [x] `REQUIREMENTS.md`에 작성자용 Quiz Semantic QA와 Report-only 경계를 반영한다.
- [x] `ARCHITECTURE.md`에 Source 수집, Provider Adapter, 검증·Report·평가 Pipeline, Secret과 영구 기록 경계를 반영한다.
- [x] 중요한 한정을 Claim status 전에 각각 확인하고 핵심 결론이 누락을 덮지 않도록 하는 Prompt v5를 확정한다.
- [x] Provider·Model·Prompt Version과 비용 단가를 설정으로 분리한다.
- [x] 사용자 화면 용어가 추가되지 않으므로 `WORDS.md`는 변경하지 않는다.

### 3단계 — 콘텐츠 수집과 AI 분석

- [x] 기존 Content Build의 탐색 규칙을 재사용해 Scene별 Quiz와 허용된 설명을 수집한다.
- [x] 현재 Scene 밖 문서가 포함되지 않는 입력 Package를 구성한다.
- [x] Provider Adapter를 통해 Claim, 상태와 근거를 구조화해 반환한다.
- [x] AI Claim Source Span의 형식 Schema 통과 후 의미 검증에서 원문의 유일한 정확 일치로 정규화하고, 복구 불가능한 Answer 경계·방향 오류와 파일·위치·인용을 코드로 검증한다.
- [x] 결정적 Provider와 Validator로 Schema 위반과 가짜 근거 차단을 검증한다.

### 4단계 — 실행, Report와 이력

- [x] 특정 Scene 검사와 명시적인 `--all` 전체 검사를 구현한다.
- [x] JSON에서 전체 Quiz·검토 필요 Quiz와 진단용 Claim 상태 건수를 포함한 Terminal·Markdown 요약 및 전체 → Scene → Quiz → Claim HTML Report를 생성한다.
- [x] Claim 상태, Evidence, 작성자 판단과 해결 상태를 색상과 텍스트로 표시한다.
- [x] Main Repository에 불변 Run·Index·Decision을 Text-only로 영구 기록한다.
- [x] Review 명령과 Finding ID로 `new`, `unresolved`, `resolutionCandidate`를 비교하되 Claim 분리 변동으로 ID가 달라질 수 있음을 Report 해석에 반영한다.
- [x] 콘텐츠 Finding과 실행 실패를 구분하고 기존 Build를 차단하지 않는다.
- [x] Local 환경 변수에서만 Secret을 읽고 Browser Bundle·Log·Report에 남기지 않는 실행 경계를 구성한다.
- [x] 고정 Fixture의 Ground Truth와 Finding을 비교해 규칙 기반 검사와 AI 검사의 지표를 계산하는 Evaluation Runner를 구현한다.

### 5단계 — 평가와 효과 검증

- [x] HTTPS에서 Prompt·Schema·Report를 조정하고 Garbage Collector에서 중간 검증과 최종 사용자 판정을 기록한다.
- [x] HTTPS·Garbage Collector 결과를 바탕으로 Concurrency 검사에 사용할 Prompt와 Model을 확정한다.
- [ ] 확정한 Prompt와 Model로 Concurrency Holdout을 한 번 평가한다.
- [ ] Concurrency 결과를 본 뒤 재조정한 실행은 최종 성능에서 제외하고 새 Holdout 없이는 새로운 최종 성능을 주장하지 않는다.
- [ ] Precision·Recall·F1·False Positive Rate·모순 탐지율·근거 위치 정확도를 계산한다.
- [ ] Model·Prompt Version별 정확도·시간·Token·비용을 같은 Fixture에서 비교한다.
- [ ] 실제 Finding의 `실제 문제`·`오탐`·`보류`와 해결 이력을 기록해 운영 지표를 계산한다.
- [ ] 검토 시간 감소를 결과로 주장할 경우에만 난이도가 비슷한 별도 검사 묶음으로 수동·AI 보조 검토 시간을 비교한다.

### 6단계 — 사용자 확인과 도입 결정

- [ ] 정상 Quiz 오탐과 실제 콘텐츠 Finding을 작성자가 검토한다.
- [ ] 근거 위치가 콘텐츠 수정에 충분한지 확인한다.
- [ ] Scene 검사 → 판정 → 수정 → 재검사 → 해결 확인 흐름을 점검한다.
- [ ] Content Build, TypeScript, Lint, Production Build, 전체 테스트와 `git diff --check`를 실행한다.
- [ ] 정확도, 확인된 문제 해결, 실행 시간·비용과 선택적으로 측정한 검토 효율을 종합해 Report-only 운영 지속 여부를 결정한다.
