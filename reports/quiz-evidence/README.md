# Quiz Evidence Reports

`runs/<run-id>.json`은 검사 결과의 원본이며 같은 ID를 덮어쓰지 않는다. `index.json`은 실행 목록, `decisions.json`은 작성자 판단을 저장한다.

`frontend`에서 `npm run quiz:report`를 실행하면 현재 JSON 이력으로 `report.html`이 만들어진다. 브라우저에서 열면 최신 실행이 먼저 보이고, 실행 목록에서 이전 실행을 열 수 있다. HTML은 필요할 때 다시 생성하는 로컬 파일이라 Git에는 포함하지 않는다.

이 디렉터리에는 API Key, 전체 Prompt, 원본 설명 전체와 Binary를 저장하지 않는다. Run과 작성자 Decision은 일반 변경처럼 검토한 뒤 Commit한다.
