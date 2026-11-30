# 한눈에 보기

Interpreter는 Java `Bytecode를 명령어 단위로 해석하여 실행`하는 Execution Engine의 구성 요소입니다.
구현 방식에 따라 Bytecode Interpreter와 Template Interpreter로 구분되며, HotSpot JVM은 일반적으로 `Template Interpreter를 사용`합니다.
별도의 컴파일 과정 없이 Bytecode를 즉시 실행할 수 있지만, 동일한 명령어를 `반복적으로 해석하는 비용`이 발생합니다.
JVM은 이를 보완하기 위해 자주 실행되는 코드를 `JIT Compiler를 통해 기계어로 컴파일`합니다.

---

# Interpreter란

Interpreter는 JVM에 로드된 `Bytecode를 명령어 단위로 해석하여 실행`하는 구성 요소입니다.
Java Bytecode는 CPU가 직접 실행할 수 있는 기계어가 아니므로, Interpreter는 각 Bytecode 명령어에 대응하는 기계어 동작을 수행합니다.
Interpreter 자체는 실행 환경에 맞는 기계어로 구성되어 있기 때문에 동일한 Bytecode라도 `서로 다른 운영체제와 CPU 환경에서 실행`할 수 있습니다.

## Bytecode 실행 과정

다음 코드를 기준으로 Interpreter의 실행 과정을 살펴보겠습니다.

```java
public class Main {
    public static void main(String[] args) {
        int a = 10;
        int b = 20;
        int result = a + b;
    }
}
```

Compile된 Bytecode에는 다음과 같은 명령이 포함될 수 있습니다.

```text
bipush 10
istore_1
bipush 20
istore_2
iload_1
iload_2
iadd
istore_3
return
```

이처럼 Interpreter는 Method Area의 Bytecode와 JVM Stack의 Stack Frame을 활용하여 명령어를 실행합니다.

---

# Interpreter의 구현 방식

Interpreter는 Bytecode 명령어에 대응하는 동작을 구현하는 방식에 따라 다음과 같이 구분할 수 있습니다.

- `Bytecode Interpreter`: C/C++ 등의 언어로 각 Bytecode 명령어의 동작을 구현하고, 실행 시 분기문을 통해 해당 동작을 수행합니다.
  - 구현이 단순하고 이식성이 높지만 명령어 해석에 따른 비용이 발생합니다.
- `Template Interpreter`: JVM 시작 시 Template을 기반으로 각 Bytecode 명령어에 대응하는 기계어 코드를 생성하고, 실행 시 해당 코드를 찾아 실행합니다.
  - CPU 아키텍처별 구현이 필요하지만 해석 비용을 줄일 수 있습니다.

HotSpot JVM은 일반적으로 Template Interpreter를 사용합니다.

---

# Interpreter의 장단점

- 장점: 별도의 컴파일 과정 없이 `Bytecode를 즉시 실행`할 수 있습니다.
- 단점: 동일한 Bytecode를 `반복적으로 실행`하더라도 명령어를 해석하고 대응하는 실행 코드를 찾아가는 과정이 반복됩니다.

특히 반복문이나 자주 호출되는 메서드에서는 이러한 해석 비용이 누적될 수 있습니다.
JVM은 이를 개선하기 위해 실행 빈도가 높은 메서드나 코드 구간을 `JIT Compiler를 통해 기계어로 컴파일`하고, 이후에는 컴파일된 기계어를 직접 실행합니다.
