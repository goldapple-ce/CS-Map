# 한눈에 보기

SecurityFilterChain은 `요청 조건`과 `Security Filter 목록을 관리`합니다.
HttpSecurity를 통해 DefaultSecurityFilterChain을 생성할 수 있습니다.
FilterChainProxy가 요청에 적합한 SecurityFilterChain을 선택하고 Filter들을 실행합니다.

---

# SecurityFilterChain

SecurityFilterChain은 HTTP 요청에 대한 `매칭 조건`과 해당 요청에 적용할 `Security Filter 목록을 관리`하는 인터페이스입니다.
FilterChainProxy는 여러 SecurityFilterChain 중 현재 요청에 일치하는 첫 번째 SecurityFilterChain을 선택하고, 내부에 정의된 Filter 목록을 가져옵니다.

```java
public interface SecurityFilterChain {
    boolean matches(HttpServletRequest request);
    List<Filter> getFilters();
}
```

- `matches()`: 현재 HTTP 요청이 해당 SecurityFilterChain의 적용 대상인지 확인합니다.
- `getFilters()`: 해당 요청에 적용할 Security Filter 목록을 반환합니다.

---

# DefaultSecurityFilterChain

SecurityFilterChain의 기본 구현체는 DefaultSecurityFilterChain입니다.

```java
public final class DefaultSecurityFilterChain implements SecurityFilterChain, BeanNameAware, BeanFactoryAware {

    private final RequestMatcher requestMatcher;
    private final List<Filter> filters;

    public DefaultSecurityFilterChain(RequestMatcher requestMatcher, List<Filter> filters) {
        this.requestMatcher = requestMatcher;
        this.filters = new ArrayList<>(filters);
    }

    @Override
    public List<Filter> getFilters() {
        return this.filters;
    }

    @Override
    public boolean matches(HttpServletRequest request) {
        return this.requestMatcher.matches(request);
    }

    // ...
}
```

DefaultSecurityFilterChain은 `RequestMatcher`를 통해 요청 조건을 관리하고, `List`를 통해 실행할 Filter 목록을 관리합니다.
Filter를 직접 실행하지 않으며, FilterChainProxy가 Filter 목록을 가져가 실행하는 구조입니다.

---

# SecurityFilterChain의 생성

일반적으로 Spring Security를 설정할 때 HttpSecurity를 이용하여 SecurityFilterChain을 생성합니다.

```java
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .securityMatcher("/api/**")
            .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
            .httpBasic(Customizer.withDefaults());

        return http.build();
    }
}
```

HttpSecurity는 설정에 따라 필요한 Security Filter들을 구성하며, `build()`를 호출하면 DefaultSecurityFilterChain을 생성합니다.
