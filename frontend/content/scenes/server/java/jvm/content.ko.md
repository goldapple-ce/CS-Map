# 한눈에 보기

JVM은 Java Bytecode를 실행하기 위한 `가상 머신`으로, 운영체제와 하드웨어에 독립적인 실행 환경을 제공합니다.
`ClassLoader, Runtime Data Area, Execution Engine`을 중심으로 클래스 로딩, 메모리 관리, Bytecode 실행을 수행합니다.
클래스 메타데이터를 기반으로 객체를 생성하고, 각 메모리 영역을 활용하여 프로그램을 실행합니다.
또한 `Garbage Collector`를 통해 더 이상 도달할 수 없는 객체의 메모리를 회수합니다.

---

# JVM이란?

JVM은 Java Bytecode를 실행하고 Java Application의 실행 환경을 관리하는 `가상 머신`입니다.
Java 소스 코드는 특정 운영체제나 CPU에 종속적인 기계어가 아닌 Bytecode로 컴파일됩니다. JVM은 이러한 Bytecode를 각 실행 환경에 맞게 해석하거나 기계어로 컴파일하여 실행합니다.
따라서 동일한 Bytecode를 운영체제와 하드웨어에 맞는 JVM만 있다면 별도의 재컴파일 없이 실행할 수 있습니다. 이를 통해 Java는 플랫폼 독립성을 보장합니다.
JVM은 단순히 Bytecode를 실행하는 것뿐만 아니라 클래스 로딩, 객체 생성, 메모리 관리, Thread 실행 관리 등 Java Application 실행에 필요한 전반적인 기능을 제공합니다.

---

# 구성 요소

JVM은 크게 Class Loader, Runtime Data Area, Execution Engine으로 나눠 볼 수 있습니다.

- `Class Loader`: 실행에 필요한 Class를 찾아 JVM에 불러오고 사용할 수 있는 상태로 준비합니다.
- `Runtime Data Area`: Java Application을 실행하면서 필요한 데이터를 저장하고 관리하는 Memory 영역입니다.
  - `Method Area`: Class 구조, Method Bytecode, Static Field 등 Class 단위 정보를 여러 Thread가 공유합니다.
  - `Heap`: 객체와 배열이 생성되는 영역으로 여러 Thread가 공유하며 Garbage Collector의 주요 관리 대상입니다.
  - `PC Register`: 각 Thread가 현재 실행 중인 JVM 명령의 위치를 추적합니다.
  - `JVM Stack`: 각 Thread의 Java Method 호출에 필요한 Stack Frame을 관리합니다.
  - `Native Method Stack`: 각 Thread의 Native Method 실행을 지원합니다.
- `Execution Engine`: Runtime Data Area에 적재된 Bytecode를 실제로 실행합니다.
  - `Interpreter`: Java Bytecode 명령을 하나씩 해석하여 실행합니다.
  - `JIT Compiler`: Application 실행 중 자주 실행되는 Method나 Code 구간을 현재 CPU가 직접 실행할 수 있는 기계어로 컴파일합니다.
  - `Garbage Collector`: Heap에서 더 이상 사용할 수 없는 객체가 차지한 Memory를 찾아 회수합니다.

---

# 클래스 로딩부터 객체 생성까지

다음 코드를 기준으로 main() 은 이미 실행 중이며, User 클래스는 아직 로드되지 않았다고 가정하겠습니다.

```java
class User {
    static int count = 10;
    String name = "Unknown";

    static{
        count += 5;
    }

    User(String name) {
        this.name = name;
        count++;
    }
}

public class Main {
    public static void main(String[] args) {
        User user = new User("Kim");
    }
}
```

Execution Engine은 `new User("Kim")`을 실행하면서 Method Area에 존재하는 Main 클래스의 Runtime Constant Pool 내 Symbolic Reference를 통해 대상 클래스를 확인합니다.
이 예제에서는 아직 로드되지 않은 `User` 클래스를 먼저 로드하고 초기화한 뒤 객체를 생성합니다.

전체적인 실행 흐름은 다음과 같습니다.

- 클래스 로딩 및 초기화 과정
  - `Loading`: ClassLoader를 통해 클래스의 바이너리 데이터를 읽고 클래스 메타데이터를 구성합니다.
  - `Linking`: 클래스의 유효성을 검증하고 static 필드의 저장 공간을 준비하며 Symbolic Reference를 해결합니다.
  - `Initialization`: static 필드 초기화 표현식과 static 초기화 블록을 실행합니다.
- 객체 생성 과정
  - `Memory Allocation`: 클래스 메타데이터를 기반으로 Heap에 메모리를 할당하고 인스턴스 필드를 기본값으로 초기화합니다.
  - `Instance Initialization`: 생성자를 호출하여 인스턴스를 초기화합니다.
- `Reference Assignment`: 생성된 객체의 참조값을 main()의 Stack Frame 내 Local Variable Array에 저장합니다.

클래스 로딩 및 초기화는 클래스 단위로 이루어지며, 객체 생성은 인스턴스 단위로 이루어집니다.
따라서 동일한 클래스로 여러 객체를 생성하더라도 클래스 로딩 및 초기화를 반복하지 않고, 이미 구성된 클래스 메타데이터를 활용합니다.

---

## Loading

JVM은 User 클래스가 로드되어 있지 않다면 `ClassLoader를 통해 클래스의 바이너리 데이터를 가져옵니다`.
가져온 바이너리 데이터를 기반으로 클래스 `메타데이터를 구성하여 Method Area에 저장`하고, 해당 클래스를 나타내는 `java.lang.Class 객체를 Heap에 생성`합니다.

이렇게 구성된 클래스 메타데이터는 이후 객체 생성 시 필요한 메모리 크기와 필드의 배치를 결정하고, 필드 접근 및 메서드 호출에 활용됩니다.
동일한 클래스로 여러 객체를 생성하더라도 클래스 메타데이터는 중복 생성되지 않고 공유됩니다.

### 클래스 메타데이터와 Class 객체

클래스 메타데이터는 JVM이 객체 생성, 필드 접근, 메서드 호출 등에 사용하는 내부 정보입니다.
하지만 Method Area의 클래스 `메타데이터는 Java 코드에서 직접 접근할 수 없습니다.`
따라서 JVM은 `Java 코드에서도 클래스 정보를 조회하고 활용할 수 있도록` 클래스 메타데이터와 연결된 Class 객체를 Heap에 생성합니다.
이처럼 Class 객체를 통해 `Reflection` 등의 기능을 사용할 수 있습니다. HotSpot JVM에서는 이를 Class Mirror라고 부르며, `static 필드의 실제 값도 해당 객체에 저장`됩니다.

---

## Linking

`Loading`을 통해 클래스 메타데이터가 Method Area에 적재되었지만, 아직 JVM에서 `해당 클래스를 사용하기 위한 준비가 완료된 것은 아닙니다.`
`Linking`은 로드된 클래스를 `JVM에서 사용할 수 있는 상태로 준비하는 과정`으로, 다음 세 단계로 구성됩니다.

- `Verification`: 클래스 파일의 구조와 Bytecode가 JVM 명세에 맞게 구성되어 있는지 검증합니다.
- `Preparation`: static 필드의 저장 공간을 준비하고 기본값으로 초기화합니다.
- `Resolution`: Runtime Constant Pool의 Symbolic Reference를 실제 클래스, 필드, 메서드에 접근할 수 있는 참조로 해결합니다.

Verification과 Preparation은 Initialization 이전에 완료되어야 하지만, Resolution은 실제 참조가 필요한 시점까지 지연될 수 있습니다.

---

### Verification

로드된 클래스의 바이너리 데이터와 Bytecode가 JVM 명세에 맞게 구성되어 있는지 `검증하는 과정`입니다.

- 클래스 파일의 형식이 올바른지 확인합니다.
- Bytecode 명령어와 피연산자의 타입이 올바른지 확인합니다.
- Operand Stack의 사용이 올바른지 확인합니다.
- 상속 및 접근 제한 등의 규칙을 위반하지 않는지 확인합니다.

컴파일러가 정상적인 Bytecode를 생성하더라도 클래스 파일은 외부에서 수정되거나 직접 생성될 수 있습니다.
따라서 JVM은 안전하게 Bytecode를 실행하기 위해 별도의 검증 과정을 수행합니다.

---

### Preparation

클래스의 `static 필드`에 필요한 저장 공간을 준비하고 `기본값으로 설정`하는 과정입니다.

소스에는 `static int count = 10;`으로 적혀 있지만, Preparation 단계에서 `count`의 값은 `0`입니다. 선언에 적힌 `10`을 대입하는 코드는 Initialization 단계에서 실행됩니다.
반면 `name`은 인스턴스 필드이므로 이 단계에서 실제 값을 저장하기 위한 `공간이 할당되지 않습니다.`

---

### Resolution

Runtime Constant Pool에 존재하는 `Symbolic Reference`를 JVM이 실제 클래스, 필드, 메서드에 접근할 수 있는 `Direct Reference로 변환`하는 과정입니다.
`Direct Reference`는 반드시 실제 메모리 주소를 의미하는 것은 아니며, 클래스 메타데이터에 대한 포인터나 `필드 Offset 등 실제 대상에 접근할 수 있는 내부 정보`를 의미합니다.
Resolution은 모든 Symbolic Reference에 대해 한꺼번에 수행될 필요는 없으며, Initialization 이후에도 실제 참조가 필요한 시점까지 지연될 수 있습니다. 이를 `Lazy Resolution`이라고 합니다.

---

## Initialization

클래스의 `static 필드 초기화 표현식과 static 초기화 블록을 실행`하는 단계입니다.
컴파일러는 이러한 초기화 코드를 선언 순서대로 `<clinit>()`에 구성하며, JVM은 해당 메서드를 실행합니다.

```java
static int count = 10;

static {
    count += 5;
}
```

Preparation 단계에서 기본값인 0으로 설정된 count의 값은 다음과 같이 변경됩니다.

- `static 필드 초기화 표현식`: 10을 할당합니다.
- `static 초기화 블록`: 기존 값에 5를 더하여 15로 변경합니다.

클래스 초기화는 최초의 능동적인 사용 시점에 수행되며, 이후 객체를 추가로 생성하더라도 반복되지 않습니다.

---

### static 필드의 저장 위치

HotSpot JVM에서 `count`의 정의 정보는 Method Area에서 관리하고, 초기화가 끝난 뒤 실제 값인 `15`는 Heap의 `Class` 객체에 저장합니다.

초기화에 쓰는 상수와 필드의 현재 값은 다릅니다. 작은 정수인 `10`은 Runtime Constant Pool에 들어가는 대신 `bipush 10`처럼 Bytecode 명령의 피연산자로 직접 들어갈 수 있습니다. 이후 `count`를 바꿔도 초기화에 쓰인 값은 바뀌지 않습니다.

---

## Memory Allocation

JVM은 new Bytecode 명령어를 실행하면서 클래스 메타데이터를 기반으로 Heap에 `메모리를 할당`하고 `인스턴스 필드를 기본값으로 초기화`합니다.
대표적인 메모리 할당 방식은 다음과 같습니다.

- `Bump the Pointer`: 사용 중인 메모리와 비어 있는 메모리의 경계를 가리키는 포인터를 객체의 크기만큼 이동시켜 메모리를 할당합니다.
- `Free List`: 사용 가능한 메모리 공간을 목록으로 관리하고, 객체의 크기에 맞는 빈 공간을 찾아 메모리를 할당합니다.

클래스 초기화가 끝났으므로 static 필드인 `count`는 이미 `Class` 객체에 `15`로 저장되어 있습니다. 새 인스턴스에는 `count`를 위한 공간을 따로 할당하지 않습니다.
반면 인스턴스 필드 `name`은 새 객체 안에 공간을 할당하고, 선언에 적힌 `"Unknown"`이 아니라 기본값 `null`로 초기화합니다.

---

## Instance Initialization

Memory Allocation 단계에서 기본값으로 설정된 인스턴스 필드에 명시적으로 `선언한 초기값을 할당`하는 과정입니다.

```java
String name = "Unknown";
```

Memory Allocation 단계에서 `null`로 설정된 `name`에 `"Unknown"`을 할당합니다.
인스턴스 필드 초기화 표현식과 인스턴스 초기화 블록은 클래스에 선언된 순서대로 실행됩니다.

---

### Constructor Execution

이 예제에서는 인스턴스 필드 초기화가 완료되면 아래 생성자 본문의 대입과 증가 연산을 실행합니다.

```java
class User {
    static int count = 10;
    String name = "Unknown";

    static {
        count += 5;
    }

    User(String name) {
        this.name = name;
        count++;
    }
}
```

처음 `new User("Kim")`을 실행하면 생성자 본문에서 `name`을 `"Unknown"`에서 `"Kim"`으로 바꾸고, 클래스 초기화에서 `15`가 된 `count`를 `16`으로 증가시킵니다.
JVM은 invokespecial 명령어를 통해 인스턴스 초기화 메서드인 <init>()을 호출합니다.
실제로 <init>()에는 부모 클래스의 생성자 호출, 인스턴스 필드 초기화 및 생성자 본문 실행 과정이 모두 포함됩니다.

---

## Reference Assignment

아래처럼 생성한 객체를 지역 변수에 대입하면, 객체 생성 및 초기화가 끝난 뒤 `객체의 참조값`을 현재 메서드의 Stack Frame 내 `Local Variable Array에 저장`합니다.

```java
User user = new User("Kim");
```

JVM은 astore 계열의 Bytecode 명령어를 통해 Operand Stack에 존재하는 객체 참조값을 Local Variable Array에 저장합니다.
이때 각 메모리 영역에는 다음과 같은 정보가 존재합니다.

- Method Area: User 클래스의 메타데이터
- Heap: User의 Class 객체와 생성된 User 인스턴스
- JVM Stack: main()의 Stack Frame 내 지역 변수 user에 저장된 객체 참조값

user에는 객체 자체가 아닌 참조값만 저장됩니다. 따라서 Stack Frame이 제거되더라도 다른 곳에서 해당 객체를 참조하고 있다면 Heap의 객체는 계속 유지됩니다.

---

# 객체 생성에서의 동시성 제어

여러 Thread가 동시에 객체를 생성하면 클래스 로딩, 초기화, 메모리 할당 과정에서 공유 자원에 대한 경쟁이 발생할 수 있습니다.
JVM은 이를 방지하기 위해 각 단계에서 동시성을 제어합니다.

---

## 클래스 로딩 과정에서의 동시성 제어

여러 Thread가 아직 로드되지 않았거나 초기화되지 않은 클래스를 동시에 사용하려는 경우, 각 단계에서 동시성 문제가 발생할 수 있습니다.

- `Loading`: 여러 Thread가 동일한 클래스의 로딩 여부를 확인하고 동시에 클래스를 정의하려는 문제가 발생할 수 있습니다.
  - ClassLoader는 Class Loading Lock을 통해 로딩 여부 확인과 클래스 정의 과정을 보호합니다.
- `Linking`: 여러 Thread가 동일한 Symbolic Reference에 대한 Resolution을 수행할 수 있습니다.
  - 중복 수행 자체는 문제가 되지 않지만(결과적으로 주소 값이 같음), JVM은 해결된 참조 정보의 일관성과 가시성을 보장해야 합니다.
- `Initialization`: 여러 Thread가 동일한 클래스의 static 초기화 코드를 중복으로 실행하려는 문제가 발생할 수 있습니다.
  - JVM은 클래스별 Initialization Lock과 초기화 상태를 관리하여 초기화가 한 번만 수행되도록 보장합니다.
  - 초기화가 성공하면 이후 클래스를 사용하는 다른 Thread에서도 초기화 결과를 볼 수 있습니다. 초기화 이후의 필드 변경까지 자동으로 동기화되는 것은 아닙니다.

각 단계는 반드시 연속적으로 수행되는 것이 아니므로, JVM은 전체 과정을 하나의 Lock으로 보호하지 않고 각 단계에서 필요한 동시성 제어를 수행합니다.

---

## Memory Allocation과정에서의 동시성 제어

Heap은 여러 Thread가 공유하므로 메모리 할당 과정에서 Race Condition이 발생할 수 있습니다.
Bump the Pointer 방식에서 여러 Thread가 `동시에 할당 포인터를 읽고 변경`하면 동일한 메모리 공간을 할당받을 수 있습니다.
HotSpot JVM은 `CAS 등을 활용`하여 메모리 할당의 원자성을 보장하지만, 경쟁이 심해지면 재시도 비용이 발생할 수 있습니다.
이러한 메모리 할당 경쟁을 줄이기 위해 `TLAB`을 활용합니다.

---

### TLAB

TLAB은 Thread Local Allocation Buffer의 약자로, Heap 내부에서 각 `Thread에 독립적으로 제공하는 메모리 할당` 영역입니다.
각 Thread는 자신의 TLAB 내부에서 다른 Thread와의 경쟁 없이 Bump the Pointer 방식으로 메모리를 할당할 수 있습니다.
공간이 부족하면 새로운 TLAB을 할당받거나 TLAB 외부에서 메모리를 할당합니다.

TLAB 역시 공유 Heap에서 메모리 공간을 할당받기 때문에 `TLAB을 확보하는 과정에서는 Thread 간의 경쟁이 발생`할 수 있습니다.
하지만 객체를 생성할 때마다 동기화하는 것이 아니라, 여러 객체를 생성할 수 있는 메모리 공간을 한 번에 확보함으로써 `동기화 연산의 빈도를 줄일 수 있습니다.`

또한 TLAB은 메모리 할당 영역을 분리하는 것이지 생성된 객체를 격리하는 것이 아니므로, 객체 자체의 Thread Safety를 보장하지는 않습니다.
