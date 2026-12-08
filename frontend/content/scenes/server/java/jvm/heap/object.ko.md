# 한눈에 보기

HotSpot JVM에서 일반적인 객체는 `Object Header, Instance Data, Padding으로 구성`됩니다.
Object Header에는 JVM의 객체 관리 정보와 클래스 메타데이터에 대한 참조가 저장됩니다.
Instance Data에는 인스턴스 필드의 값이 저장되며, 메서드 자체는 객체 내부에 저장되지 않습니다.
Padding은 객체의 크기를 메모리 정렬 기준에 맞추기 위해 사용됩니다.

---

# 객체의 메모리 구조

Java에서 new를 통해 객체를 생성하면 JVM은 일반적으로 Heap에 객체를 저장하기 위한 메모리 공간을 할당합니다.
이때 객체가 가지고 있는 인스턴스 필드뿐만 아니라 JVM이 객체를 관리하는 데 필요한 정보도 함께 저장합니다.
기존 HotSpot JVM의 객체 구조는 크게 다음 세 가지로 구성됩니다.

- `Object Header`: 객체의 관리 정보와 클래스 메타데이터에 대한 참조
- `Instance Data`: 객체가 가지고 있는 인스턴스 필드의 값
- `Padding`: 메모리 정렬을 위해 추가되는 공간

---

## Object Header

Object Header는 JVM이 객체의 타입을 식별하고 객체의 생명주기 및 동기화 상태를 관리하기 위한 영역입니다.
기존 HotSpot JVM에서는 `Mark Word`와 `Klass Pointer`로 구성됩니다.

---

### Mark Word

Mark Word는 객체의 런타임 상태를 관리하기 위한 영역입니다.

- `Identity Hash Code`: 객체의 식별성을 기반으로 생성되는 Hash Code
- `GC Age`: 객체가 Young GC에서 살아남은 횟수를 관리하기 위한 정보
- `Lock 상태`: 객체의 동기화 상태를 나타내는 정보

Mark Word는 고정된 정보를 저장하는 영역이 아니라, 객체의 Lock 상태와 JVM의 Lock 관리 방식에 따라 동일한 메모리 공간을 서로 다른 용도로 사용할 수 있습니다.

---

### Lock 상태에 따른 Mark Word의 변화

Java에서는 synchronized를 통해 객체를 기준으로 Lock을 획득할 수 있습니다.

```java
Object lock = new Object();

synchronized (lock) {
// Critical Section
}
```

JVM은 Mark Word의 하위 2bit를 통해 객체의 Lock 상태를 구분합니다.

- `01`: Unlocked
- `00`: 경량락
- `10`: Inflated Lock
- `11`: GC에서 사용하는 특수 상태(Mark)

11은 일반적인 Lock 상태가 아니라 GC 과정에서 사용되는 특수한 표시입니다. 각 상태에 따라 Mark Word에 어떤 정보가 저장되는지 알아보겠습니다

#### Unlocked

객체의 Lock을 획득하지 않은 `기본 상태`입니다. Mark Word에는 다음과 같은 객체 관리 정보가 저장됩니다.

- Identity Hash Code
- GC Age
- Lock Bits(01)

Identity Hash Code는 객체 생성 시 반드시 계산되는 것이 아니라, 필요한 시점에 생성됩니다.

#### Stack Locked

Stack Locking은 ObjectMonitor를 사용하지 않고 스레드의 `Stack Frame을 활용하여 Lock을 관리`하는 방식입니다.

1. 스레드가 자신의 Stack Frame에 Lock Record를 준비합니다.
2. 객체의 기존 Mark Word 값을 Lock Record에 저장합니다.
3. CAS를 통해 객체의 Mark Word를 Lock Record의 주소로 변경합니다.
4. CAS에 성공하면 해당 스레드가 Lock을 획득합니다.

이때 Mark Word에는 기존 Identity Hash Code와 GC Age 대신 `Lock Record의 주소가 저장`됩니다.
Lock Record에 보관된 기존 Mark Word를 Displaced Mark Word라고 합니다.

JVM은 Mark Word가 가리키는 Lock Record가 어느 스레드의 Stack에 존재하는지를 통해 Lock 소유자를 판단할 수 있습니다.

Lock을 최종적으로 해제할 때는 CAS를 통해 Lock Record에 보관했던 Mark Word를 객체에 복원합니다.
단, 그 사이에 Lock Inflation이 발생했다면 ObjectMonitor를 통해 Lock을 해제합니다.

#### Inflated Lock

여러 스레드가 동일한 객체의 Lock을 두고 경쟁하면 Stack Locking만으로는 Lock을 획득하지 못한 스레드의 대기 상태 등을 관리하기 어렵습니다.
따라서 JVM은 ObjectMonitor라는 내부 자료구조를 사용하여 Lock을 관리합니다.
이처럼 `ObjectMonitor 기반의 Lock 관리 방식으로 전환되는 것`을 `Lock Inflation`이라고 합니다.

ObjectMonitor는 다음과 같은 정보를 관리합니다.

- 기존 Mark Word
- Lock 소유자
- Lock의 재진입 횟수
- Lock 획득을 기다리는 스레드
- wait()를 호출하여 대기하는 스레드

Lock Inflation이 발생하면 `Lock Record에 보관되어 있던 기존 Mark Word는 ObjectMonitor로 옮겨지고, 객체의 Mark Word에는 ObjectMonitor의 주소와 Lock Bits(10)가 저장`됩니다.
ObjectMonitor는 Java Heap에 존재하는 일반적인 Java 객체가 아니라 JVM의 Native Memory에서 관리하는 내부 자료구조입니다.
Lock이 해제되더라도 ObjectMonitor가 즉시 제거되는 것은 아닙니다.
이후 JVM은 더 이상 사용하지 않는 ObjectMonitor를 객체에서 분리하고 기존 Mark Word를 복원할 수 있습니다. 이를 Monitor Deflation이라고 합니다.

#### Marked

`GC 과정에서 객체를 표시하는 데 사용되는 특수 상태`입니다.
스레드 간 동기화를 위한 Lock 상태는 아닙니다.

---

### Klass Pointer

Klass Pointer는 객체가 어떤 클래스의 인스턴스인지 나타내는 참조입니다.
HotSpot JVM에서는 `Metaspace에 존재하는 클래스 메타데이터를 가리킵니다.`

JVM은 이를 통해 다음과 같은 클래스 정보에 접근할 수 있습니다.

- 클래스의 타입 정보
- 상속 관계
- 필드의 타입 및 Offset
- 메서드 정보
- 객체의 메모리 레이아웃

따라서 각 객체는 클래스 정보를 개별적으로 저장할 필요 없이 동일한 클래스 메타데이터를 참조할 수 있습니다.

---

## Instance Data

Instance Data는 객체가 가지고 있는 인스턴스 필드의 값이 저장되는 영역입니다.
상위 클래스로부터 `상속받은 인스턴스 필드도 Instance Data에 포함`됩니다.
반면 `static 필드와 메서드`는 객체마다 개별적으로 `저장되지 않습니다.`

---

## Padding

HotSpot JVM은 객체를 일정한 메모리 정렬 기준에 맞추어 배치합니다.
일반적으로 객체의 크기를 `8Byte의 배수로 맞추며`, 이를 위해 필요한 경우 사용하지 않는 공간을 추가합니다.
이러한 공간을 Padding이라고 합니다.
