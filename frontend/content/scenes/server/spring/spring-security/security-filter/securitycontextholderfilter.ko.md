# 한눈에 보기

SecurityContextHolderFilter는 `SecurityContextHolder의 요청 단위 생명주기를 관리`합니다.
요청 처리 시작 시 `SecurityContextRepository에서 제공하는 Supplier를 설정`하여 SecurityContext를 지연 조회할 수 있도록 합니다.
요청 처리가 종료되면 SecurityContextHolder에 저장된 정보를 제거합니다.

---

# SecurityContextHolderFilter란?

SecurityContextHolderFilter는 `SecurityContextRepository`에서 `SecurityContext를 조회`하여 `SecurityContextHolder에 설정`하는 Filter입니다.
이를 통해 이후 실행되는 Security Filter들은 SecurityContextHolder를 통해 기존 인증 정보에 접근할 수 있습니다.
또한 요청 처리가 종료되면 SecurityContextHolder에 저장된 정보를 제거하는 역할을 수행합니다.

---

## SecurityContextHolderFilter의 동작

```java
public class SecurityContextHolderFilter extends GenericFilterBean {

    private final SecurityContextRepository securityContextRepository;
    private SecurityContextHolderStrategy securityContextHolderStrategy = SecurityContextHolder.getContextHolderStrategy();

    private void doFilter(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        Supplier<SecurityContext> deferredContext = this.securityContextRepository.loadDeferredContext(request);

        try {
            this.securityContextHolderStrategy.setDeferredContext(deferredContext);
            chain.doFilter(request, response);
        } finally {
            this.securityContextHolderStrategy.clearContext();
        }
    }
}
```

1. `loadDeferredContext()`: SecurityContextRepository로부터 SecurityContext를 지연 조회할 수 있는 Supplier를 가져옵니다.
2. `setDeferredContext()`: SecurityContextHolder에 Supplier를 설정합니다.
3. `chain.doFilter()`: 다음 Security Filter를 실행합니다.
4. `clearContext()`: 요청 처리가 종료되면 SecurityContextHolder에 저장된 정보를 제거합니다.

---

# 왜 지연 조회를 사용할까?

`모든 HTTP 요청에서 인증 정보가 필요한 것은 아닙니다.` 예를 들어 permitAll()로 설정된 요청은 인증 정보를 조회하지 않고도 인가를 처리할 수 있습니다.
따라서 SecurityContext를 즉시 조회하는 것이 아니라 Supplier를 등록하고, 실제 인증 정보가 필요한 시점에 조회하도록 구성되어 있습니다.

---

# 왜 finally에서 SecurityContext를 제거할까?

`SecurityContextHolder는 기본적으로 ThreadLocal을 이용`하여 인증 정보를 관리합니다.
하지만 Tomcat과 같은 Servlet Container는 Thread Pool을 사용하므로 요청 처리가 종료된 이후에도 Thread가 재사용됩니다.

인증 정보를 제거하지 않으면 이후 동일한 Thread에서 처리되는 요청이 `이전 사용자의 인증 정보를 참조할 수 있습니다.`
이를 방지하기 위해 finally에서 clearContext()를 호출하여 예외 발생 여부와 관계없이 인증 정보를 제거합니다.
