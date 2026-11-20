# 한눈에 보기

Starvation은 여러 스레드가 자원을 두고 경쟁할 때 특정 스레드만 지속적으로 작업을 진행하지 못하는 상태입니다. Deadlock과 달리 다른 스레드들의 작업은 계속 진행됩니다.
Lock-based에서는 불공정한 Lock 획득으로, Lock-Free에서는 반복적인 CAS 실패로 발생할 수 있습니다.
공정한 Lock이나 Wait-Free 알고리즘을 통해 Starvation을 방지할 수 있습니다.

---

# Starvation이란?

Starvation은 여러 스레드가 공유 자원을 두고 경쟁하는 과정에서 `특정 스레드`만 지속적으로 `작업을 진행하지 못하는 상태`를 의미합니다.
Deadlock이 여러 스레드가 서로를 기다리며 작업을 진행하지 못하는 상태라면, Starvation은 다른 스레드들의 작업은 정상적으로 진행되지만 특정 스레드만 진행하지 못한다는 차이가 있습니다.

---

# Starvation의 발생 원인

## Lock-based

특정 스레드가 공유 자원을 장시간 독점하거나 Lock 획득 기회가 불공정하게 분배될 때 발생할 수 있습니다.

```java
public class Main {
    public static void main(String[] args) throws InterruptedException {
        Object lock = new Object();

        synchronized (lock) {
            new Thread(() -> {
                synchronized (lock) {
                    System.out.println("Thread 2 작업 완료");
                }
            }).start();

            Thread.sleep(Long.MAX_VALUE);
        }
    }
}
```

1. Main 스레드는 Lock을 획득한 상태에서 장시간 대기합니다.
2. Thread 2는 동일한 Lock을 획득하려 하지만 진입하지 못합니다.
3. Main 스레드가 Lock을 해제하지 않는 동안 Thread 2는 작업을 진행할 수 없습니다.

위 예시는 자원 독점으로 인해 특정 스레드의 진행이 무기한 지연되는 상황을 단순화한 것입니다.
실제 Starvation은 다른 스레드들이 계속해서 Lock을 획득하는 동안 특정 스레드만 반복적으로 획득 기회를 얻지 못하는 상황에서도 발생합니다.

## Lock-Free

Lock-Free에서도 Starvation이 발생할 수 있습니다.
대표적으로 CAS 반복문에서는 다른 스레드와의 경쟁으로 인해 연산에 실패하면 재시도를 수행합니다.

```java
do {
    expected = count.get();
    updated = expected + 1;
} while (!count.compareAndSet(expected, updated));
```

다른 스레드가 계속해서 값을 변경하면 특정 스레드는 CAS에 반복적으로 실패하여 작업을 완료하지 못할 수 있습니다.
즉, Lock-Free는 시스템 전체의 진행을 보장하지만 개별 스레드의 진행까지 보장하지는 않습니다.

---

# Starvation의 해결 방법

## 공정한 Lock 사용

ReentrantLock은 공정성 옵션을 제공하며, 이를 통해 오랫동안 기다린 스레드가 우선적으로 Lock을 획득하도록 할 수 있습니다.

```java
static final ReentrantLock lock = new ReentrantLock(true);
```

공정한 Lock을 사용하면 특정 스레드가 반복적으로 Lock 획득에서 밀리는 상황을 방지할 수 있습니다.
다만 처리량이 감소할 수 있으며, 스레드 스케줄링의 공정성까지 보장하는 것은 아닙니다.

## Lock 점유 시간 최소화

특정 스레드가 Lock을 오랫동안 점유하면 다른 스레드의 대기 시간이 길어질 수 있습니다.
따라서 Lock이 필요한 작업만 임계 영역에 포함하고, 불필요한 작업은 Lock 외부에서 수행하도록 설계해야 합니다.

이는 Lock 경쟁과 대기 시간을 줄이는 데 도움이 되지만, Starvation 자체를 방지한다고 보장할 수는 없습니다.

## Wait-Free

Wait-Free는 Lock-Free와 달리 각각의 스레드가 제한된 연산 단계 내에 자신의 연산을 완료할 수 있도록 보장하는 방식입니다.
다른 스레드와의 경쟁으로 인해 무한히 재시도하는 상황이 발생하지 않으므로 알고리즘 수준에서 Starvation을 방지할 수 있습니다.

대표적인 구현 기법으로 Fetch-And-Add와 Helping이 있습니다.

### Fetch-And-Add

Fetch-And-Add는 현재 값을 읽고 지정된 값을 더하는 과정을 하나의 원자 연산으로 수행합니다.
CAS와 달리 예상값을 비교하지 않으므로 값의 변경으로 인한 재시도가 필요하지 않습니다.

```java
count.getAndAdd(1);
```

Fetch-And-Add 자체가 Wait-Free 원자 연산으로 제공된다면 개별 스레드의 연산 완료를 보장할 수 있습니다.
다만 Java의 `getAndAdd()`는 JVM과 CPU에 따라 내부적으로 CAS 반복문을 사용할 수 있으므로 반드시 Wait-Free를 보장하는 것은 아닙니다.

### Helping

Helping은 각 스레드가 자신의 연산뿐만 아니라 다른 스레드의 미완료 연산도 대신 처리하는 기법입니다.

1. 각 스레드는 수행하려는 연산을 공유 공간에 등록합니다.
2. 다른 스레드는 등록된 미완료 연산을 확인하고 처리를 돕습니다.
3. 각 연산이 제한된 단계 내에 완료되도록 처리 순서와 절차를 구성합니다.

이를 통해 특정 스레드의 연산이 계속해서 뒤로 밀리는 상황을 방지할 수 있습니다.
다만 Helping 자체가 Wait-Free를 보장하는 것은 아니며, 개별 연산의 완료까지 필요한 단계의 수가 제한되도록 설계해야 합니다.
