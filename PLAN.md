# Scene별 생성 파일 분리

## 현재 상태

구현 완료. 브라우저 직접 확인 여부는 기록되지 않았다.

## 배경

기존에는 모든 Scene이 `frontend/src/content/generated/content-data.ts` 하나에 들어 있어, `inspect` 같은 도구에서 특정 Scene만 파일 단위로 읽기 어려웠다. 이번에는 생성물만 Scene별로 나누고, 브라우저의 초기 로딩과 조회 방식은 그대로 유지했다.

## 반영 결과

- `generated/scenes/<scene-id>.ts`에 Scene별 지도 데이터, Layout, Markdown 설명(Scene·Topic·Area)과 퀴즈를 생성한다. 현재 Scene 파일은 29개다.
- `generated/index.ts`가 모든 Scene 파일을 정적으로 가져와 기존 `contentData`를 제공한다. 브라우저는 이전처럼 시작할 때 데이터를 전부 읽고, 원본 콘텐츠와 화면 동작은 변경하지 않았다.
- 빌드는 이전 단일 파일과 삭제된 Scene의 생성 파일을 정리한다. 콘텐츠 검증은 생성 파일의 누락, 내용 불일치, 남아 있는 이전 생성물을 확인한다.

## 확인 결과와 범위

- 이전 작업에서 분리 전후 생성 데이터가 동일함을 확인했다(Scene 29개, 퀴즈 279개). 콘텐츠 검증, 배포 빌드, 기존 테스트 101개가 통과했다.
- Lazy loading과 prefetch는 추가하지 않았다. `inspect`를 Scene별 생성물에 연결하거나 원본 파일명·줄 번호를 별도로 보존하는 작업은 포함하지 않았다. `inspect`는 여전히 원본 YAML과 Markdown을 읽는다.
- 이 기록을 작성하면서 테스트·빌드·타입 검사를 다시 실행하지 않았다. 앞으로 테스트는 사용자가 요청할 때만 실행한다.
