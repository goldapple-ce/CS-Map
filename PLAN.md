# iPhone Topic 축소 렌더링 수정

## 현재 상태

- 구현과 자동 검증 완료
- Explorer의 실제 iPhone Chrome 확인 완료
- Home의 Root Scene 미리보기 확인 대기

## 발생한 현상

PC Chrome의 모바일 화면 에뮬레이션에서는 Scene이 정상적으로 축소됐다. 그러나 실제 iPhone Chrome에서는 Edge와 Edge Label만 화면 크기에 맞게 줄어들고, Topic 카드와 카드 안의 글자는 큰 크기로 남았다.

이 차이로 인해 작은 화면에서 Topic이 서로 겹치거나 Scene의 전체 흐름을 한눈에 보기 어려웠다.

Explorer를 수정한 뒤에도 Home의 Root Scene 미리보기에서는 같은 현상이 남았다. Home 미리보기는 `WorldRenderer`를 사용하지 않는 별도 SVG 렌더러였기 때문에 Explorer에 추가한 Topic 투영 방식이 적용되지 않았다.

## 원인

Edge와 Topic은 같은 방식으로 그려지지 않는다.

- Edge와 Edge Label은 SVG 요소로 렌더링되어 상위 SVG Transform을 그대로 적용받았다.
- Topic은 SVG의 `foreignObject` 안에 HTML 카드로 렌더링됐다.
- 기존 구조는 Scene 전체를 감싼 SVG Group에 Camera Scale을 적용하고, Topic의 HTML도 이 상위 Scale을 따르도록 구성했다.

iPhone Chrome은 WebKit을 사용한다. WebKit에서는 `foreignObject` 내부의 Layered HTML이 상위 SVG Group의 Transform을 일관되게 반영하지 않을 수 있다. Topic 내부에는 Button, Tooltip, Shadow와 상태 표현이 포함되어 있어 카드 전체가 SVG Scale에서 벗어나는 현상이 발생했다.

Edge Label이 정상적으로 축소된 것은 Camera 계산이나 Scene Scale 자체가 아니라, `foreignObject`와 HTML을 결합한 Topic 렌더링 경계가 원인임을 보여줬다.

Home 미리보기는 Camera 대신 SVG `viewBox`가 Edge, Area와 `foreignObject` HTML을 함께 축소하도록 구성되어 있었다. 따라서 Explorer와 원리는 같지만 화면 좌표를 구하는 기준이 달랐고, 미리보기의 실제 렌더링 크기와 `viewBox` Bounds를 이용한 별도 Projection이 필요했다.

## 수정 목표

- 실제 iPhone에서도 Topic 카드와 글자를 Camera 배율에 맞게 축소한다.
- Explorer와 Home 미리보기에서 같은 `SceneNode` Projection 계약을 사용한다.
- 정상 동작하던 Edge와 Scene Area 렌더링은 변경하지 않는다.
- Topic 선택, Child Scene 이동, 선택 상태, Light Flow 강조, Label 맞춤과 Tooltip을 유지한다.
- 브라우저 이름이나 운영체제를 감지하는 조건부 우회 코드를 만들지 않는다.

## 수정 순서

### 1. 렌더링 방식 비교

1. Edge Label이 순수 SVG `text`로 렌더링되는지 확인했다.
2. Topic이 Scale된 SVG Group 내부의 `foreignObject`와 HTML로 렌더링되는지 확인했다.
3. Viewport 크기 감지와 Camera Scale 재계산이 이미 동작하고 있음을 확인했다.
4. 실제 기기에서만 Topic 전체가 크게 남는 현상을 WebKit의 `foreignObject` Transform 경계 문제로 좁혔다.

### 2. SVG와 HTML의 Scale 책임 분리

1. Edge와 Scene Area는 기존처럼 SVG Group 안에서 World Transform을 적용받게 유지했다.
2. Topic Node는 Scale된 SVG Group 밖으로 이동했다.
3. `WorldRenderer`가 Camera 결과로 Topic의 화면상 원점과 배율을 계산해 `SceneNode`에 전달하게 했다.

### 3. Topic을 화면 좌표로 투영

1. `SceneNode`가 로컬 Layout 좌표에 화면 원점과 배율을 적용해 `foreignObject`의 `x`, `y`, `width`, `height`를 직접 계산하게 했다.
2. `foreignObject` 내부 HTML에는 같은 배율을 CSS Transform으로 적용했다.
3. 카드와 글자뿐 아니라 내부 보기 표시, Tooltip, 선택 효과와 Light Flow 효과도 하나의 HTML Layer에서 함께 축소되게 했다.

### 4. Home 미리보기 투영 분리

1. 미리보기 Wrapper의 실제 너비와 높이를 `ResizeObserver`로 측정했다.
2. Edge와 Scene Area는 기존 `viewBox` 기반 SVG에 유지했다.
3. Topic은 화면 좌표를 사용하는 별도의 1:1 Overlay SVG로 분리했다.
4. `previewNodeProjection`이 Scene Bounds와 실제 렌더링 크기로 `preserveAspectRatio="meet"`의 원점과 배율을 계산하게 했다.
5. 계산 결과를 Explorer와 같은 `SceneNode` Projection에 전달해 카드 내부 HTML까지 함께 축소했다.

### 5. 기존 동작 보존

1. Topic 클릭과 Scene 이동 Callback을 유지했다.
2. 선택 상태와 비활성 상태 표시를 유지했다.
3. Label의 작성 줄바꿈과 Node 안에서의 글씨 크기 조절을 유지했다.
4. 화면 밖 Scene 제외와 Semantic Zoom 판단에 사용하는 기존 Camera Scale을 유지했다.

### 6. 자동 검증

1. 화면 원점, 로컬 좌표와 배율로 계산된 `foreignObject` 위치를 확인했다.
2. 투영된 카드의 너비와 높이를 확인했다.
3. HTML Layer에 동일한 Scale과 좌측 상단 Transform Origin이 적용되는지 확인했다.
4. Home 미리보기의 가로·세로 여백과 `meet` 배율 계산을 확인했다.
5. 기존 Home·Explorer 회귀 테스트와 정적 검사를 실행했다.

## 변경 결과

- Edge와 Scene Area는 기존 SVG 렌더링 방식을 그대로 사용한다.
- Topic은 더 이상 상위 SVG Group의 Scale에 의존하지 않는다.
- Camera가 계산한 화면 좌표와 크기를 Topic에 직접 적용한다.
- Topic 내부 HTML은 같은 배율로 축소되어 카드와 글자의 비율이 함께 유지된다.
- Home 미리보기에서도 실제 표시 크기에 맞춘 Overlay SVG가 같은 `SceneNode` 투영 방식을 사용한다.
- PC와 모바일이 동일한 투영 계산을 사용하며 iPhone만을 위한 분기 코드는 추가하지 않았다.

## 검증 결과

- [x] Home·Explorer 관련 테스트 23개 통과
- [x] TypeScript 검사 통과
- [x] Lint 통과
- [x] Production Build 통과
- [x] `git diff --check` 통과
- [x] Explorer를 실제 iPhone Chrome에서 확인

실제 기기에서는 다음 항목을 확인한다.

1. Explorer의 Root Scene 진입 시 Topic 카드와 Edge Label이 같은 Camera 비율로 축소되는가?
2. Home 미리보기에서도 Topic 카드와 Edge Label의 위치와 크기가 일치하는가?
3. 두 화면에서 Topic 카드, 글자와 `[내부 보기]`가 카드 안에 유지되는가?
4. Home 미리보기에서 Topic을 선택하면 Explorer로 정상 이동하는가?
5. Explorer의 Topic 선택과 Child Scene 이동이 정상 동작하는가?
6. Scene 이동과 브라우저 방향 변경 후에도 Topic 위치와 크기가 다시 맞춰지는가?
7. 선택 상태와 Light Flow 강조가 카드 크기를 깨뜨리지 않는가?

## 변경 파일

- `frontend/src/features/explorer/components/WorldRenderer.tsx`
- `frontend/src/features/explorer/components/SceneNode.tsx`
- `frontend/tests/src/features/explorer/scene-node.test.tsx`
- `frontend/src/features/home/EnterGooglePreview.tsx`
- `frontend/src/features/home/preview-node-projection.ts`
- `frontend/tests/src/features/home/enter-google-preview.test.ts`

## 기준 문서 변경

제품 요구사항과 콘텐츠 계약은 변경하지 않았다. 이번 수정은 기존 World Viewport의 화면 좌표 투영과 작은 화면 안정성 요구를 구현하는 렌더링 방식 변경이므로 `REQUIREMENTS.md`, `ARCHITECTURE.md`와 `WORDS.md`는 수정하지 않는다.
