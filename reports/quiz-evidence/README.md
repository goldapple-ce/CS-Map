# Quiz Evidence Reports

`runs/<run-id>.json`은 검사 결과의 원본이며 같은 ID를 덮어쓰지 않는다. `runs/<run-id>.md`는 읽기용 요약이고 `latest.html`은 최신 Run과 `decisions.json`에서 다시 생성한다.

이 디렉터리에는 API Key, 전체 Prompt, 원본 설명 전체와 Binary를 저장하지 않는다. Run과 작성자 Decision은 일반 변경처럼 검토한 뒤 Commit한다.
