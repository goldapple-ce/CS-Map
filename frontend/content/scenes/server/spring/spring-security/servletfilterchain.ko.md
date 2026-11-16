# 한눈에 보기

FilterChain은 `Servlet`에서 제공하는 Filter 실행 인터페이스입니다. Tomcat에서는 ApplicationFilterChain을 통해 Filter들을 순차적으로 실행합니다.
모든 Filter를 통과하면 Servlet의 service()를 호출합니다.

---

# FilterChain

FilterChain은 `Servlet에서 제공하는 인터페이스`로, HTTP 요청에 적용되는 Filter들을 순차적으로 실행하기 위해 사용됩니다.
각 Filter는 FilterChain을 전달받으며, `chain.doFilter()`를 호출하여 다음 Filter를 실행할 수 있습니다.

```java
public interface FilterChain {
    void doFilter(ServletRequest request, ServletResponse response) throws IOException, ServletException;
}
```

---

## ApplicationFilterChain

Tomcat에서는 FilterChain의 구현체로 ApplicationFilterChain을 사용합니다.
ApplicationFilterChain은 현재 요청에 적용할 Filter 목록과 실행 위치, 최종적으로 실행할 Servlet을 관리합니다.

```java
public final class ApplicationFilterChain implements FilterChain {

    private ApplicationFilterConfig[] filters = new ApplicationFilterConfig[0];
    private int pos = 0;
    private int n = 0;
    private Servlet servlet = null;

    private void internalDoFilter(ServletRequest request, ServletResponse response) throws IOException, ServletException {
        if (pos < n) {
            ApplicationFilterConfig filterConfig = filters[pos++];
            Filter filter = filterConfig.getFilter();
            filter.doFilter(request, response, this);
            return;
        }

        servlet.service(request, response);
    }
}
```

- `filters`: 실행할 Filter의 설정 정보 목록입니다.
- `pos`: 다음에 실행할 Filter의 위치입니다.
- `n`: 실행할 Filter의 개수입니다.
- `servlet`: 모든 Filter를 통과한 후 실행할 Servlet입니다.

ApplicationFilterChain은 각 Filter를 실행할 때 자기 자신(`this`)을 전달합니다.
따라서 Filter 내부에서 `chain.doFilter()`를 호출하면 ApplicationFilterChain이 다시 실행되며, 다음 Filter로 요청이 전달됩니다.
모든 Filter를 통과하면 Servlet의 `service()`를 호출합니다.

---

# FilterChain 실행 흐름

1. Tomcat은 ApplicationFilterFactory를 통해 현재 요청에 적용할 ApplicationFilterChain을 구성합니다.
2. ApplicationFilterChain은 등록된 Filter들을 순차적으로 실행합니다.
3. 각 Filter는 `chain.doFilter()`를 호출하여 다음 Filter를 실행합니다.
4. 모든 Filter를 통과하면 Servlet의 `service()`를 호출합니다.

---

# Spring Security와의 관계

Spring Security의 VirtualFilterChain도 ApplicationFilterChain과 유사한 방식으로 동작합니다.
다만 모든 Filter를 통과한 이후의 동작에 차이가 있습니다.

- ApplicationFilterChain: Servlet의 `service()`를 호출합니다.
- VirtualFilterChain: 기존 Servlet Filter Chain의 `doFilter()`를 호출합니다.

즉, VirtualFilterChain은 기존 Servlet Filter Chain의 실행 과정에 Security Filter들을 추가로 실행하기 위한 구조입니다.
