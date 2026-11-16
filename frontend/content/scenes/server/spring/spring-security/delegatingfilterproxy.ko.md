# 한눈에 보기

DelegatingFilterProxy는 `Servlet Container와 Spring Container를 연결하는 Filter`입니다.
Spring Container에서 Filter Bean을 조회하고 요청 처리를 위임합니다.
Spring Security에서는 FilterChainProxy에 요청 처리를 위임합니다.

---

# DelegatingFilterProxy

DelegatingFilterProxy는 `Servlet Container`에서 실행되는 Filter와 `Spring Container`에서 관리하는 Bean을 `연결하기 위한 Filter`입니다.
자체적으로 인증이나 인가를 수행하지 않으며, Spring Container에서 관리하는 Filter Bean에 요청 처리를 위임합니다.

---

# 왜 DelegatingFilterProxy가 필요할까?

`Servlet Filter`는 기본적으로 Servlet Container에서 생성하고 관리하므로 Spring의 의존성 주입이나 `Bean 관리 기능을 이용할 수 없습니다.`
이를 해결하기 위해 Spring Framework는 Servlet Container와 Spring Container를 연결하는 DelegatingFilterProxy를 제공합니다.

DelegatingFilterProxy는 Servlet Container에 Filter로 등록되지만, 실제 요청 처리는 Spring Container에서 관리하는 Filter Bean에 위임합니다.
이를 통해 Filter에서도 `Spring의 의존성 주입과 Bean 생명주기 관리 기능을 이용할 수 있습니다.`

Spring Security 역시 이러한 구조를 활용하여 Spring Container에서 관리하는 보안 컴포넌트들을 사용할 수 있도록 구성되어 있습니다.

---

# DelegatingFilterProxy의 동작

실제 코드를 보면 Spring Container에서 Filter Bean을 조회하고, 해당 Filter의 `doFilter()`를 호출하는 구조로 이루어져 있습니다.

```java
public class DelegatingFilterProxy extends GenericFilterBean {

    private String targetBeanName;
    private volatile Filter delegate;

    protected Filter initDelegate(WebApplicationContext wac) throws ServletException {
        String targetBeanName = getTargetBeanName();
        Assert.state(targetBeanName != null, "No target bean name set");

        Filter delegate = wac.getBean(targetBeanName, Filter.class);

        if (isTargetFilterLifecycle()) {
            delegate.init(getFilterConfig());
        }

        return delegate;
    }

    protected void invokeDelegate(Filter delegate, ServletRequest request, ServletResponse response, FilterChain filterChain) throws ServletException, IOException {
        delegate.doFilter(request, response, filterChain);
    }
}
```

- `targetBeanName`: 요청 처리를 위임할 Spring Bean의 이름입니다.
- `delegate`: Spring Container에서 조회한 Filter Bean입니다.
- `initDelegate()`: Spring Container에서 Filter Bean을 조회합니다.
- `invokeDelegate()`: 조회한 Filter Bean에 요청 처리를 위임합니다.

조회한 Filter Bean은 내부 필드에 저장되므로 매 요청마다 Spring Container에서 조회하지 않습니다.
