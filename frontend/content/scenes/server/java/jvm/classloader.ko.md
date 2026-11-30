# 한눈에 보기

ClassLoader는 `클래스의 바이너리 데이터를 찾아 JVM에 로드`하는 역할을 합니다.
ClassLoader는 `계층 구조`를 가지며, `Parent Delegation Model`을 통해 부모 ClassLoader에게 클래스 로딩을 우선 위임합니다.
JVM에서 클래스의 고유성은 클래스의 이름과 해당 클래스를 정의한 ClassLoader의 조합으로 결정됩니다.
클래스의 생명주기는 해당 클래스를 정의한 ClassLoader의 생명주기와 밀접하게 관련됩니다.

---

# ClassLoader란?

ClassLoader는 JVM이 실행에 필요한 `클래스의 바이너리 데이터를 찾아 로드`할 수 있도록 제공하는 구성 요소입니다.
클래스의 바이너리 데이터는 .class 파일뿐만 아니라 JAR 파일, 네트워크 등 다양한 경로에서 가져올 수 있습니다.

ClassLoader는 바이너리 데이터를 JVM에 전달하며, JVM은 이를 기반으로 Method Area에 클래스 메타데이터를 구성하고 Heap에 해당 클래스를 나타내는 `Class` 객체를 생성합니다.

---

# ClassLoader의 계층 구조

Java 9 이후 기본 ClassLoader는 다음과 같은 계층 구조를 가집니다.

- `Bootstrap ClassLoader` : JVM 실행에 필요한 핵심 Java 클래스를 로드합니다.
  - java.lang.Object, java.lang.String 등이 이에 해당합니다.
- `Platform ClassLoader` : Java 플랫폼 클래스 중 Bootstrap ClassLoader가 담당하지 않는 일부 클래스를 로드합니다.
- `Application ClassLoader` : 개발자가 작성한 클래스와 외부 라이브러리 등 애플리케이션에서 사용하는 클래스를 로드합니다.

---

## Parent Delegation Model

Parent Delegation Model은 ClassLoader가 직접 클래스를 로드하기 전에 `부모 ClassLoader에게 클래스 로딩을 위임`하는 방식입니다.

```text
Application Class Loader → Platform Class Loader → Bootstrap Class Loader
```

이 구조를 사용하는 이유는 다음과 같습니다.

- `핵심 클래스 보호`: 애플리케이션에서 정의한 클래스보다 Java 플랫폼의 핵심 클래스를 우선적으로 로드할 수 있습니다.
- `중복 로딩 방지`: 여러 ClassLoader가 공통으로 사용하는 클래스를 부모 ClassLoader에서 로드하여 공유할 수 있습니다.
- `클래스 일관성 유지`: 여러 ClassLoader가 동일한 부모 ClassLoader에서 정의한 클래스를 사용하도록 하여 타입의 일관성을 유지할 수 있습니다.

Parent Delegation Model은 ClassLoader의 기본 로딩 정책이며, Custom ClassLoader를 구현하여 다른 로딩 정책을 적용할 수도 있습니다.

---

# 클래스의 고유성

JVM은 클래스의 이름만으로 클래스를 구분하지 않습니다. 클래스의 고유성은 다음 두 가지 정보의 조합으로 결정됩니다.

```text
Class 이름 + Class를 정의한 Class Loader
```

따라서 동일한 바이너리 데이터를 사용하더라도 `서로 다른 ClassLoader`가 각각 클래스를 정의하면 JVM에서는 `서로 다른 클래스로 취급`합니다.
클래스의 이름과 구조가 동일하더라도 서로 다른 타입이므로 직접적인 타입 변환이 불가능합니다.
이러한 특성을 활용하면 하나의 JVM에서 서로 다른 버전의 라이브러리를 사용하거나 애플리케이션과 플러그인 간의 클래스를 격리할 수 있습니다.
