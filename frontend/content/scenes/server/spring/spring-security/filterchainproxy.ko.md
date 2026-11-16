# 한눈에 보기

FilterChainProxy는 현재 요청에 일치하는 `SecurityFilterChain을 선택`합니다.
VirtualFilterChain은 Security Filter들을 순차적으로 실행한 후 기존 Servlet Filter Chain으로 돌아갑니다.

---

# FilterChainProxy란?

FilterChainProxy는 Spring Security에서 `여러 SecurityFilterChain을 관리`하고 실행하는 Filter입니다.
DelegatingFilterProxy로부터 요청을 전달받으면 현재 요청에 일치하는 SecurityFilterChain을 찾고, 해당 SecurityFilterChain에 포함된 Security Filter들을 실행합니다.

---

# 왜 FilterChainProxy가 필요할까?

`모든 HTTP 요청에 동일한 보안 정책을 적용할 필요는 없습니다`. 예를 들어 일반 웹 페이지에는 Session 기반 인증을 적용하고, REST API에는 JWT 기반 인증을 적용할 수 있습니다.
FilterChainProxy는 여러 SecurityFilterChain을 관리함으로써 요청에 따라 서로 다른 Security Filter를 적용할 수 있도록 합니다.

---

# FilterChainProxy의 동작

```java
public class FilterChainProxy extends GenericFilterBean {

    private List<SecurityFilterChain> filterChains;
    private FilterChainDecorator filterChainDecorator = new VirtualFilterChainDecorator();

    private void doFilterInternal(ServletRequest request, ServletResponse response, FilterChain chain) throws IOException, ServletException {
        List<Filter> filters = getFilters((HttpServletRequest) request);

        if (filters == null || filters.isEmpty()) {
            this.filterChainDecorator.decorate(chain).doFilter(request, response);
            return;
        }

        this.filterChainDecorator.decorate(chain, filters).doFilter(request, response);
    }

    private List<Filter> getFilters(HttpServletRequest request) {
        for (SecurityFilterChain chain : this.filterChains) {
            if (chain.matches(request)) {
                return chain.getFilters();
            }
        }
        return null;
    }

    public static final class VirtualFilterChainDecorator implements FilterChainDecorator {
        public FilterChain decorate(FilterChain original) {
            return original;
        }

        public FilterChain decorate(FilterChain original, List<Filter> filters) {
            return new VirtualFilterChain(original, filters);
        }
    }
}
```

- `getFilters()`: 현재 요청에 일치하는 첫 번째 SecurityFilterChain의 Filter 목록을 반환합니다.
- 실행할 Security Filter가 없다면 기존 Servlet Filter Chain을 이어서 실행합니다.
- 실행할 Security Filter가 있다면 `FilterChainDecorator`를 통해 새로운 FilterChain을 구성하고 실행합니다.

---

# VirtualFilterChain란?

SecurityFilterChain은 요청 조건과 Filter 목록을 관리할 뿐, Filter를 직접 실행하지 않습니다.
실제 Security Filter의 실행은 VirtualFilterChain에서 이루어집니다.

```java
private static final class VirtualFilterChain implements FilterChain {

    private final FilterChain originalChain;
    private final List<Filter> additionalFilters;
    private final int size;
    private int currentPosition = 0;

    private VirtualFilterChain(FilterChain chain, List<Filter> additionalFilters) {
        this.originalChain = chain;
        this.additionalFilters = additionalFilters;
        this.size = additionalFilters.size();
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response) throws IOException, ServletException {
        if (this.currentPosition == this.size) {
            this.originalChain.doFilter(request, response);
            return;
        }

        this.currentPosition++;
        Filter nextFilter = this.additionalFilters.get(this.currentPosition - 1);
        nextFilter.doFilter(request, response, this);
    }
}
```

VirtualFilterChain은 `currentPosition`을 통해 현재 실행할 Security Filter를 관리합니다.
각 Security Filter에서 `chain.doFilter()`를 호출할 때마다 다음 Security Filter가 실행되며, 모든 Security Filter를 통과하면 기존 Servlet Filter Chain을 이어서 실행합니다.
