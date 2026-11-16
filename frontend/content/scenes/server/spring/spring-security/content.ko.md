# 한눈에 보기

Spring Security는 인증, 인가 및 다양한 `보안 기능을 제공`합니다.
`Servlet Filter를 기반`으로 동작하여 특정 웹 프레임워크에 종속되지 않고 보안 처리를 수행합니다.

---

# Spring Security란?

Spring Security는 인증, 인가 및 다양한 `보안 기능을 제공하는 프레임워크`입니다.
Servlet 기반 애플리케이션에서는 `Servlet Filter를 기반`으로 동작하며, HTTP 요청이 비즈니스 로직에 도달하기 전에 인증과 인가 등의 보안 처리를 수행합니다.

---

# Spring Security의 Filter 구조

Spring Security는 Servlet Container의 Filter Chain에 DelegatingFilterProxy를 등록하여 HTTP 요청에 대한 보안 처리를 수행합니다.
각 Security Filter를 Servlet Container에 직접 등록하는 것이 아니라, Spring Security가 별도의 Filter Chain을 구성하여 관리합니다.

- `DelegatingFilterProxy`: Servlet Container와 Spring Container를 연결하는 Filter입니다.
- `FilterChainProxy`: 여러 SecurityFilterChain을 관리하고, 현재 요청에 적용할 Filter 목록을 선택합니다.
- `SecurityFilterChain`: RequestMatcher와 Security Filter 목록을 관리합니다.
- `Security Filter`: 인증, 인가 등의 보안 처리를 실제로 수행합니다.
- `RequestMatcher`: HTTP 요청이 특정 조건에 일치하는지 판단합니다.

---

# Security Filter 실행 흐름

1. Servlet Container가 HTTP 요청을 받아 등록된 Filter들을 순차적으로 실행합니다.
2. DelegatingFilterProxy가 Spring Container의 FilterChainProxy에 요청 처리를 위임합니다.
3. FilterChainProxy는 각 SecurityFilterChain의 RequestMatcher를 통해 현재 요청에 일치하는 첫 번째 SecurityFilterChain을 찾습니다.
4. 선택된 SecurityFilterChain에 포함된 Security Filter들을 순차적으로 실행합니다
5. 모든 Security Filter를 통과하면 기존 Servlet Filter Chain을 이어서 실행합니다.

---

# 왜 Interceptor가 아닌 Filter를 사용할까?

Filter와 Interceptor 모두 비즈니스 로직이 실행되기 전에 인증과 인가를 수행할 수 있습니다.
하지만 두 기술은 동작하는 위치와 의존하는 기술에 차이가 있습니다.

- `Filter`: Servlet 표준 기술로, DispatcherServlet 이전에 동작합니다.
- `Interceptor`: Spring MVC에서 제공하는 기술로, DispatcherServlet 내부에서 동작합니다.

Java의 웹 애플리케이션은 Spring MVC 외에도 Apache Struts, Jakarta REST, Servlet 등의 기술을 이용하여 구현할 수 있습니다.
만약 Spring Security가 Interceptor를 기반으로 구현되었다면, Spring MVC를 사용하지 않는 애플리케이션에서는 동일한 보안 처리 구조를 사용할 수 없습니다.
따라서 Spring Security는 Servlet 표준 기술인 Filter를 기반으로 동작하여 `특정 웹 프레임워크에 종속되지 않고 보안 기능을 제공`합니다.
