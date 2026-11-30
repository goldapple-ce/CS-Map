# 한눈에 보기

Native Method Stack은 `Native Method`를 실행하는 데 필요한 `정보를 관리하는 메모리 영역`입니다.
Java는 `JNI`를 통해 Native Code를 호출하고, Java와 Native Code 사이의 실행 환경을 전환할 수 있습니다.
JVM Stack과 Native Method Stack은 서로 다른 실행 모델을 따르기 때문에 JVM 명세에서 논리적으로 구분합니다.
HotSpot JVM의 Platform Thread에서는 두 Stack을 물리적으로 분리하지 않고 하나의 OS Thread Stack을 사용합니다.

---

# Native Method Stack이란?

Native Method Stack은 `Native Method`의 호출 정보, 지역 변수, 반환 주소 등의 `실행 정보를 관리하는 메모리 영역`입니다.
JVM Stack과 마찬가지로 Thread 단위로 관리되며, Method 호출과 종료에 따라 Stack Frame을 추가하고 제거합니다.
다만 JVM Stack은 JVM 명세에서 정의한 실행 모델을 따르는 반면, Native Method Stack은 `CPU 아키텍처와 OS의 함수 호출 규약`을 따릅니다.

---

# Native Method란?

Native Method는 Java가 아닌 C/C++ 등의 언어로 구현되어 있으며, `Java Code에서 호출할 수 있는 Method`입니다.
주로 운영체제의 기능을 사용하거나 기존 Native Library를 활용하기 위해 사용합니다.
Java에서는 `native` 키워드를 통해 Native Method를 선언할 수 있습니다.

```java
public class NativeExample {
    static {
        System.loadLibrary("example");
    }

    public native int add(int a, int b);
}
```

native로 선언된 Method는 Java 내부에 구현부가 존재하지 않습니다.
실제 구현은 Native Library에 존재하며, JVM은 JNI를 통해 해당 Method를 호출할 수 있습니다.

## JNI

JNI는 Java Native Interface의 약자로, `Java Code와 Native Code가 상호작용`할 수 있도록 제공하는 `인터페이스`입니다.
대표적으로 다음과 같은 기능을 제공합니다.

- Java에서 Native Method 호출
- Native Code에서 Java 객체 및 필드 접근
- Native Code에서 Java Method 호출

Native Code는 이미 기계어로 Compile되어 있으므로 Interpreter나 JIT Compiler를 거치지 않고 `CPU가 직접 실행`합니다.
이때 별도의 프로세스가 생성되는 것이 아니라 동일한 JVM 프로세스와 호출 Thread에서 실행됩니다.

---

# Native Library와 플랫폼 독립성

앞서 말했듯 Native Library는 기계어로 Compile되어 있으므로 Java Bytecode와 달리 특정 `OS와 CPU 아키텍처에 종속`됩니다.
따라서 다음과 같은 방식으로 배포할 수 있습니다.

- `통합 배포`: 지원하는 환경별 Native Library를 하나의 JAR에 포함하고, Runtime에 적합한 라이브러리를 선택하여 로드합니다.
- `환경별 배포`: OS와 CPU 아키텍처에 맞는 Native Library를 각각 배포합니다.

즉, Native Library를 사용하는 Application의 플랫폼 독립성은 제공하는 Native Library의 지원 범위에 따라 결정됩니다.

---

# JVM Stack과 Native Method Stack

JVM 명세에서 두 Stack을 구분하는 이유는 Java Method와 Native Method의 `실행 모델이 다르기 때문`입니다.

- `JVM Stack`: Local Variable Array, Operand Stack, Runtime Constant Pool 참조 등 JVM의 실행 규칙에 따른 정보를 관리합니다.
- `Native Method Stack`: 매개변수, 반환 주소, 지역 변수, 레지스터 저장 정보 등 Native 함수의 호출 규약에 따른 실행 정보를 관리합니다.

두 Stack은 논리적으로 구분되지만, JVM 명세에서 물리적으로 분리된 메모리 영역을 사용하도록 강제하지는 않습니다.

## HotSpot JVM의 구현 방식

HotSpot JVM의 Platform Thread에서는 JVM Stack과 Native Method Stack을 물리적으로 분리하지 않고 `하나의 OS Thread Stack에 Java Frame과 Native Frame을 함께 쌓습니다.`

```
OS Thread Stack
┌─────────────────────┐
│ Native Method Frame │
├─────────────────────┤
│ JNI Wrapper Frame   │
├─────────────────────┤
│ Java Method Frame   │
├─────────────────────┤
│ main() Frame        │
└─────────────────────┘
```

Java Method에서 Native Method를 호출하면 다음과 같은 과정이 이루어집니다.

1. JNI 호출 처리 코드를 통해 Java 실행 환경에서 Native 실행 환경으로 전환합니다.
2. 동일한 Stack에 Native Frame을 구성하고 CPU가 Native Code를 실행합니다.
3. Native Method의 실행이 종료되면 반환 주소를 통해 기존 호출 지점으로 복귀합니다.
4. 반환값을 처리하고 Java Method의 실행을 이어갑니다.

따라서 두 Stack 중 어느 Stack을 우선 실행할지 판단하는 것이 아니라, 하나의 Thread에서 함수 호출과 반환에 따라 실행 흐름을 이어갑니다.

만약 두 Stack을 물리적으로 분리하여 구현한다면 Stack Pointer와 복귀 위치 등의 실행 전환 정보를 별도로 관리해야 합니다.
다만 이러한 구체적인 구현 방식은 JVM 명세에서 정의하지 않습니다.
