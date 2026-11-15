# GA4 방문·이용 통계

## 목표

- 배포된 CS Map의 방문과 기본 이용 현황을 GA4에서 확인한다.
- Google Tag가 자동으로 수집하는 기본 이벤트를 사용한다.
- 같은 방문이 중복 집계되지 않도록 애플리케이션에서 별도의 `page_view`나 Custom Event를 전송하지 않는다.

## 적용 순서

1. `REQUIREMENTS.md`에서 개인정보를 수집하지 않는다는 기존 요구를 제거한다.
2. GA4를 통해 방문과 기본 이용 통계를 수집한다는 요구사항을 추가한다.
3. `frontend/index.html`에 Measurement ID `G-Z0PTQF57Q8`의 Google Tag를 직접 설치한다.
4. Page View와 기본 상호작용은 GA4 Enhanced Measurement에 맡긴다.
5. 수동 `page_view`, Router 추적 코드와 Custom Event는 추가하지 않는다.

## 완료 조건

- [x] `REQUIREMENTS.md`가 실제 GA4 수집 동작과 일치한다.
- [x] `frontend/index.html`에서 Google Tag가 한 번만 초기화된다.
- [x] `G-Z0PTQF57Q8` 외의 Measurement ID나 중복 이벤트 전송 코드가 없다.
- [x] TypeScript 검사 통과
- [x] Lint 통과
- [x] Production Build 통과
- [x] `git diff --check` 통과
- [ ] 사용자가 GA4 Realtime에서 현재 방문을 확인
- [ ] 필요하면 사용자가 GA4 DebugView에서 자동 이벤트를 확인

## 제외 범위

사용자 요청에 따라 동의 배너와 Consent Mode는 이번 작업에 포함하지 않는다.
