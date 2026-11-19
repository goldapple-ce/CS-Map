# INBOX

## 다음 PLAN 후보

- 설명 기반 Quiz Coverage 검사: 현재 Scene과 Topic 설명에서 다루는 개념을 기존 Quiz의 `question`·`answer`와 의미적으로 연결해 Topic별 Coverage, 특정 개념 편중, 의미가 중복되는 Quiz와 Quiz에 반영되지 않은 개념 후보를 보고한다. `learningObjectives`나 `quizTargets` 없이 중요 내용의 누락을 확정하지 않고 참고용 Coverage로 시작하며, 중요 Topic의 판단 기준과 경고 강도는 후속 PLAN에서 결정한다.
- AI Quiz 근거 검사의 영구 지표·판정 이력 저장 방식과 수동 GitHub Actions 도입을 함께 재검토한다. 현재는 로컬 실행만 유지하고, Repository 영구 기록 범위, Artifact 보존 정책, Secret 관리와 Main 반영 절차를 정한 뒤 자동화 범위를 결정한다.

## 메모

- 토픽과 화살표 사이가 너무 붙어있어. 좀 떨어뜨려놔.
- lightFLow 자동 넣을까 고민중.

- 기존 Zod 오류 계약과 콘텐츠 신뢰 경계를 유지할 수 있는 범위에서 `parse*` wrapper를 축소한다.
- 실제 초기 로딩 병목이 측정되면 Scene별 generated module, dynamic import, module Promise cache와 인접 Scene prefetch를 복구하고 압축된 초기 JavaScript 크기와 실제 로딩 시간을 전후 비교한다.

- 카메라 애니메이션 중 `setCamera`로 `WorldRenderer` 전체를 매 프레임 다시 렌더링하는 구조를 개선한다. Scene 트리는 안정적으로 유지하고 `requestAnimationFrame`에서 SVG World `<g>`의 transform만 갱신하며, 애니메이션 중 임계값 기반 Scene mount/unmount를 막고 종료 시 React 카메라 상태를 동기화한다. 변경 전후 frame time과 dropped frame을 측정해 효과를 확인한다.

- 설명과 퀴즈 Markdown 렌더링 통일: 별도 `QuizMarkdown`을 제거하거나 축소하고 공통 Markdown renderer 하나로 Scene·Topic·Area 설명, Scene Quiz, 독립 Quiz와 Home Preview가 heading, list, emphasis, code, blockquote, link, image와 table을 같은 규칙으로 지원하게 한다. Raw HTML과 JavaScript는 계속 차단하며, `quiz.ko.yaml`의 상대 로컬 이미지도 설명 Markdown과 같은 Content Build 경로로 검증·처리한다.
