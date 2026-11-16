# 한눈에 보기

RequestMatcher는 `HTTP 요청이 특정 조건과 일치하는지 판단`하는 인터페이스입니다.
매칭 조건과 실제 보안 처리 로직을 분리하기 위해 사용합니다.

---

# RequestMatcher란?

RequestMatcher는 현재 `HTTP 요청이 특정 조건을 충족하는지 판단`하는 인터페이스입니다.
URL, HTTP Method, Header 등의 요청 정보를 기준으로 매칭 여부를 판단하며, Spring Security에서는 특정 보안 처리의 적용 대상을 결정하기 위해 사용합니다.

```java
@FunctionalInterface
public interface RequestMatcher {

    boolean matches(HttpServletRequest request);

    default MatchResult matcher(HttpServletRequest request) {
        boolean match = matches(request);
        return new MatchResult(match, Collections.emptyMap());
    }
}
```

- `matches()`: HTTP 요청이 조건에 일치하는지 반환합니다.
- `matcher()`: 매칭 여부와 요청에서 추출한 변수를 MatchResult로 반환합니다.

---

# RequestMatcher의 주요 구현체

- `PathPatternRequestMatcher`: URL 경로 패턴을 기반으로 요청을 매칭합니다.
- `RegexRequestMatcher`: 정규 표현식을 기반으로 요청을 매칭합니다.
- `AnyRequestMatcher`: 모든 HTTP 요청에 대해 매칭됩니다.
