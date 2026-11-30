# 한눈에 보기

JVM Stack은 Java Method의 실행에 필요한 정보를 관리하는 Thread 단위의 메모리 영역입니다.
Method가 호출되면 Stack Frame이 생성되고, 실행이 종료되면 제거됩니다.
Stack Frame은 Local Variable Array, Operand Stack, Runtime Constant Pool 참조 등으로 구성됩니다.
Stack의 허용 크기를 초과하면 `StackOverflowError`가 발생할 수 있습니다.

---

# JVM Stack이란?

JVM Stack은 `Java Method`의 호출과 실행에 필요한 `정보를 관리하는 메모리 영역`입니다.
Thread가 생성될 때 JVM Stack이 함께 생성되며, 각 Thread는 독립적인 JVM Stack을 가집니다.

Method가 호출되면 해당 Method의 실행 정보를 담은 `Stack Frame을 추가`하고, Method 실행이 종료되면 해당 Stack Frame을 제거합니다.
Method의 호출과 반환은 가장 마지막에 호출된 Method가 먼저 종료되는 LIFO 구조를 가지므로 Stack을 사용합니다.

---

# Stack Frame

Stack Frame은 하나의 Method를 실행하는 데 필요한 정보를 관리하는 단위입니다.
동일한 Method라도 호출될 때마다 독립적인 Stack Frame이 생성됩니다.
Stack Frame의 주요 구성 요소는 다음과 같습니다.

- `Local Variable Array`: 매개변수, 지역 변수, 객체 참조값 등을 저장합니다.
- `Operand Stack`: Bytecode 명령어를 실행하는 데 필요한 피연산자와 연산 결과를 저장합니다.
- `Runtime Constant Pool 참조`: 현재 실행 중인 Method가 속한 클래스의 Runtime Constant Pool을 참조하며, 클래스, 필드, Method 등의 참조를 해결하는 데 사용합니다.

## Runtime Constant Pool 참조

각 Stack Frame은 현재 실행 중인 Method가 정의된 클래스의 Runtime Constant Pool에 대한 참조를 가집니다.
JVM은 Bytecode를 실행하면서 해당 참조를 통해 클래스, 필드, Method에 대한 `Symbolic Reference를 확인하고 필요한 경우 Resolution`을 수행합니다.

Runtime Constant Pool 자체를 Stack Frame마다 생성하는 것이 아니라, Method Area에 존재하는 Runtime Constant Pool을 공유하여 사용합니다.

---

# Method 호출과 반환

다음 코드를 기준으로 Stack Frame의 생성과 제거 과정을 살펴보겠습니다.

```java
public class Main {
    public static void main(String[] args) {
        int result = add(10, 20);
    }

    static int add(int a, int b) {
        return a + b;
    }
}
```

- main()이 호출되면 JVM Stack에 Stack Frame이 생성됩니다.
- add()를 호출하기 위해 매개변수를 main()의 Operand Stack에 적재합니다.
- add()의 Stack Frame을 생성하고 매개변수를 Local Variable Array에 전달합니다.
- add()의 실행이 종료되면 반환값을 main()의 Operand Stack에 전달하고 해당 Stack Frame을 제거합니다.
- 반환값을 main()의 Local Variable Array에 저장하고 기존 실행을 이어갑니다.

---

# StackOverflowError

Method가 호출될 때마다 Stack Frame이 생성되므로, 호출 깊이가 증가하면 JVM Stack의 사용량도 증가합니다.

```java
public static void recursive() {
    recursive();
}
```

위와 같이 종료 조건 없이 재귀 호출하면 `Stack Frame이 계속 쌓이게 됩니다.`
JVM Stack의 허용 크기를 초과하면 `StackOverflowError`가 발생합니다.

HotSpot JVM에서는 `-Xss` 옵션을 통해 Platform Thread의 Stack 크기를 설정할 수 있습니다.

---

# HotSpot JVM의 구현 방식

JVM Stack은 JVM 명세에서 정의한 논리적인 메모리 영역입니다.
HotSpot JVM의 Platform Thread에서는 `JVM Stack과 Native Method Stack`을 물리적으로 분리하지 않고 `하나의 OS Thread Stack에서 관리`합니다.

또한 JIT Compiler가 Method Inlining이나 레지스터 활용 등의 최적화를 수행하면 Stack Frame 생성이나 Operand Stack을 통한 연산이 생략될 수 있습니다.
따라서 실제 물리적인 Stack 구조는 JVM의 논리적인 실행 모델과 다를 수 있습니다.
