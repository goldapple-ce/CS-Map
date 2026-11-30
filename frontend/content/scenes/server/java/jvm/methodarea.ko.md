# 한눈에 보기

Method Area는 JVM에서 `클래스 단위의 정보를 저장하고 관리하는 메모리 영역`입니다.
클래스의 구조, 필드 및 메서드 정보, Bytecode, Runtime Constant Pool 등이 저장되며 모든 Thread가 공유합니다.
클래스 메타데이터는 해당 클래스를 정의한 `ClassLoader의 생명주기와 밀접한 관련`이 있습니다.

---

# Method Area란?

Method Area는 JVM이 클래스를 로드하고 실행하는 데 필요한 `클래스 단위의 정보를 저장하는 메모리 영역`입니다.
JVM이 시작될 때 생성되며, 모든 Thread가 공유합니다.

동일한 클래스로 여러 객체를 생성하더라도 클래스의 구조와 메서드 정보는 동일합니다.
따라서 객체마다 클래스 정보를 저장하지 않고 Method Area에서 관리하며, JVM은 이를 기반으로 객체 생성, 필드 접근, 메서드 호출 등을 수행합니다.

---

# 저장되는 정보

- `클래스 정보`: 클래스 이름, 접근 제어자, 상속 관계, 구현한 인터페이스 등의 정보
- `필드 정보`: 필드 이름, 타입, 접근 제어자, Offset 등의 정보
- `메서드 정보`: 메서드 이름, 매개변수 타입, 반환 타입, 접근 제어자 등의 정보
- `Bytecode`: 메서드를 실행하기 위한 JVM 명령어
- `Runtime Constant Pool`: 클래스, 필드, 메서드에 대한 Symbolic Reference와 상수 등의 정보
- `객체 정보`: 인스턴스의 메모리 크기, 필드 배치, 메모리 정렬 등의 정보

HotSpot JVM에서는 이러한 정보를 기반으로 객체 생성 시 필요한 메모리 크기를 파악하고, 필드 접근 시 객체 내부의 필드 위치를 확인합니다.
단, 배열은 길이에 따라 객체의 크기가 달라지므로 클래스 메타데이터와 배열의 길이를 함께 사용하여 필요한 메모리 크기를 계산합니다.

---

# Runtime Constant Pool

Runtime Constant Pool은 클래스 로딩 과정에서 .class 파일의 Constant Pool을 기반으로 구성되며, 클래스마다 독립적으로 존재합니다.

- `Literal`: 정수, 실수, 문자열 등 초기화 및 연산에 사용되는 상수 정보
- `Symbolic Reference`: 클래스, 필드, 메서드를 이름과 Descriptor 등을 기반으로 참조하는 정보

JVM은 Linking의 Resolution 과정에서 Symbolic Reference를 실제 대상에 접근할 수 있는 Direct Reference로 해결합니다.
이후 Bytecode를 실행할 때 해결된 참조 정보를 재사용할 수 있습니다.

## 클래스 메타데이터와 실제 값

Method Area는 필드의 정의 정보를 관리하는 영역이지, 필드의 실제 값을 저장하는 영역은 아닙니다.
Runtime Constant Pool에 존재하는 `상수는 초기화나 연산에 사용되는 데이터`이며, 필드의 `실제 값과는 별개`입니다.
따라서 필드의 값이 변경되더라도 Runtime Constant Pool의 상수는 변경되지 않습니다.

---

# Method Area의 구현 방식과 변화

Method Area는 JVM 명세에서 정의한 논리적인 메모리 영역으로, HotSpot JVM에서는 Java 7까지 PermGen을 사용했으며, Java 8부터 Metaspace를 사용합니다.

- `PermGen`: 클래스 메타데이터를 관리하기 위한 `Heap의 특수한 영역`으로, 최대 크기가 제한되어 있어 필요한 메모리 크기를 사전에 예측하고 설정해야 했습니다.
- `Metaspace`: PermGen을 대체하여 `Native Memory`에서 클래스 메타데이터를 관리하며, 필요한 메모리 공간을 동적으로 확장할 수 있습니다.

클래스 메타데이터에 필요한 Metaspace 공간을 확보하지 못하면 `OutOfMemoryError: Metaspace`가 발생할 수 있습니다.

---

## PermGen에서 Metaspace로 변경된 이유

클래스 메타데이터는 일반적인 Heap 객체와 달리 해당 클래스를 정의한 ClassLoader 단위로 생명주기를 공유합니다.
하지만 `PermGen`은 클래스 메타데이터를 `GC가 직접 관리`하는 메모리 영역에 저장했기 때문에, GC에서 일반 객체와 클래스 메타데이터의 서로 다른 특성을 고려해야 했습니다.

이를 개선하기 위해 `Metaspace`는 클래스 메타데이터를 `Native Memory로 분리`하고, `ClassLoader 단위로 메모리를 할당`하도록 변경했습니다.
ClassLoader가 언로딩되면 해당 ClassLoader에 할당된 메모리 공간을 일괄적으로 회수할 수 있으므로 메모리 관리가 단순해지고 GC 구현의 복잡성도 줄어듭니다.

또한 Native Memory를 사용하여 PermGen처럼 최대 메모리 크기를 사전에 예측하고 설정해야 하는 부담을 줄였습니다.
