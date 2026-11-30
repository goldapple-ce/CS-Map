# 한눈에 보기

JIT Compiler는 Application 실행 중 `Profiling`을 통해 `Hot Code`를 식별하고 기계어로 Compile합니다.
HotSpot JVM은 C1 Compiler와 C2 Compiler를 활용하는 `Tiered Compilation`을 통해 Compile 비용과 실행 성능 사이의 균형을 유지합니다.
Runtime 정보를 기반으로 최적화를 수행하며, 최적화에 사용한 가정이 깨지면 `Deoptimization`을 수행할 수 있습니다.
이러한 특성으로 인해 Application의 Warm-up 전후로 실행 성능이 달라질 수 있습니다.

---

# JIT Compiler란?

JIT Compiler는 Just-In-Time Compiler의 약자로, Application 실행 중 `Profiling`을 통해 식별한 `Hot Code를 CPU가 직접 실행할 수 있는 기계어로 Compile`하는 Execution Engine의 구성 요소입니다.
Compile된 기계어는 `Code Cache`에 저장되며, 이후 실행에서 이를 재사용함으로써 `Interpreter`가 동일한 Bytecode를 `반복적으로 해석하는 비용을 줄입니다`.

---

# Profiling란?

Profiling은 Application 실행 과정에서 `Code의 실제 실행 정보를 수집하는 과정`입니다.
대표적으로 다음과 같은 정보를 수집합니다.

- Method 호출 횟수
- 반복문의 Backedge 실행 횟수
- 조건문의 분기 빈도
- 실제 전달되는 객체의 Type

수집된 정보는 어떤 Code가 자주 실행되는지 판단하거나, 실제 실행 패턴에 적합한 최적화를 수행하는 데 활용됩니다.
Profiling은 Interpreter뿐만 아니라 Profiling 기능이 포함된 기계어에서도 수행할 수 있습니다.

---

# Hot Code란?

Hot Code는 Application 실행 과정에서 `빈번하게 실행되는 Method나 Code 구간`을 의미합니다.
JVM은 Profiling을 통해 실행 빈도를 파악하고, 일정 기준을 충족한 Code를 JIT Compile 대상으로 선정할 수 있습니다.

```java
for (int i = 0; i < 1_000_000; i++) {
    calculate(i);
}
```

일반적으로 JIT Compilation은 `Method 단위로 수행`됩니다.
하지만 위와 같이 `반복문`이 장시간 실행된다면 Method가 종료될 때까지 기다리지 않고, 실행 도중 Compile된 기계어로 전환할 수도 있습니다. 이를 `OSR`이라고 합니다.

## OSR란?

OSR은 On-Stack Replacement의 약자로, `현재 실행 중인 Method가 종료되지 않은 상태`에서 Interpreter 또는 기존 Compile Code의 실행을 `새롭게 Compile된 기계어로 전환`하는 기법입니다.
이를 통해 반복문이 포함된 Method를 다시 호출하지 않더라도 JIT Compilation의 효과를 얻을 수 있습니다.

---

# Code Cache란?

Code Cache는 `JIT Compiler`가 생성한 `기계어 등을 저장하는 메모리 영역`입니다.
HotSpot JVM에서는 Native Memory를 사용하며, 동일한 Code가 실행될 때 Compile된 기계어를 재사용할 수 있도록 관리합니다.
Deoptimization 등으로 더 이상 사용할 수 없게 된 기계어는 이후 회수될 수 있습니다.

---

# Tiered Compilation

JIT Compiler는 Code를 분석하고 Compile하는 과정에서 CPU와 Memory를 사용하며, 높은 수준의 최적화를 수행할수록 일반적으로 Compile 비용이 증가합니다.
HotSpot JVM은 Compile 속도와 실행 성능 사이의 균형을 유지하기 위해 C1 Compiler와 C2 Compiler를 함께 사용하는 Tiered Compilation을 지원합니다.

- `C1 Compiler`: 비교적 빠르게 기계어를 생성하며, 기본적인 최적화와 Profiling 정보 수집을 수행할 수 있습니다.
- `C2 Compiler`: 수집된 Profiling 정보를 활용하여 더 높은 수준의 최적화를 수행합니다. Compile 비용이 높지만 실행 성능을 향상시킬 수 있습니다.

---

# Runtime 최적화

JIT Compiler는 단순히 Bytecode를 기계어로 변환하는 것이 아니라 Code의 구조와 Profiling 정보를 기반으로 다양한 최적화를 수행합니다.
대표적인 최적화 기법은 다음과 같습니다.

- `Method Inlining`: Method 호출 부분을 해당 Method의 본문으로 대체하여 호출 비용을 줄입니다.
- `Dead Code Elimination`: 실행 결과에 영향을 주지 않는 Code를 제거합니다.
- `Loop Optimization`: 반복문의 구조를 변경하거나 불필요한 연산을 제거하여 실행 비용을 줄입니다.
- `Escape Analysis`: 객체가 Method나 Thread 외부로 노출되는지 분석하여 불필요한 객체 할당이나 Lock을 제거하는 데 활용합니다.
- `Devirtualization`: 실제 호출할 Method를 확정하거나 예측하여 Dynamic Method Dispatch 비용을 줄입니다.

## Method Inlining

다음과 같은 Method가 빈번하게 호출된다고 가정하겠습니다.

```java
public int doubleValue(int value) {
    return value * 2;
}

int result = doubleValue(10);
```

JIT Compiler는 Method Inlining을 통해 Method 호출을 제거하고 다음과 같은 형태로 최적화할 수 있습니다.

```java
int result = 10 * 2;
```

실제로 Java Source Code를 변경하는 것은 아니며, 이에 해당하는 최적화된 기계어를 생성합니다.
다만 Profiling 정보를 기반으로 최적화를 수행한다는 것은 `현재까지의 실행 패턴을 바탕`으로 가정할 수 있다는 의미이기도 합니다.
이후 `실행 패턴이 변경`되어 기존 가정이 성립하지 않으면 JVM은 `Deoptimization을 수행`할 수 있습니다.

---

# Deoptimization란?

Deoptimization은 JIT Compiler가 최적화에 사용한 가정이 더 이상 `성립하지 않을 때 최적화된 실행 상태에서 벗어나는 과정`입니다.

```java
void play(Animal animal) {
    animal.sound();
}
```

play()에 전달되는 객체가 항상 Cat이었다면 JIT Compiler는 Cat.sound()가 호출될 것으로 가정하여 Devirtualization이나 Method Inlining을 적용할 수 있습니다.
하지만 이후 Dog 객체가 전달되면 기존 최적화의 가정이 깨질 수 있습니다.
이 경우 JVM은 필요한 경우 `Interpreter로 실행을 전환`하고, 새롭게 수집한 Profiling 정보를 기반으로 다시 Compile할 수 있습니다.
이를 통해 실행 패턴이 변경되더라도 Java Code의 실행 의미를 유지하면서 새로운 실행 환경에 맞춰 최적화할 수 있습니다.

---

# Warm-up이란

Warm-up은 Application 실행 초기부터 Profiling과 JIT Compilation 등이 진행되면서 `실행 성능이 안정화되어 가는 과정`입니다.
Application 실행 초기에는 많은 Code가 Interpreter로 실행되거나 낮은 수준으로 Compile된 상태에 있으며, Compile 작업에도 CPU와 Memory가 사용됩니다.
이후 Hot Code가 식별되고 높은 수준의 `최적화가 진행되면서 실행 성능이 개선`될 수 있습니다.

따라서 Application의 실행 시간에 따라 JIT의 효과가 달라집니다.

- 짧게 실행되는 Application: 최적화로 얻는 이점보다 Compile 비용이 상대적으로 클 수 있습니다.
- 오래 실행되는 Server Application: Compile된 기계어를 반복적으로 재사용하므로 JIT의 효과를 크게 얻을 수 있습니다.

## 성능 Test와 Warm-up

JIT Compilation으로 인해 동일한 Code라도 Application의 실행 시점에 따라 성능이 달라질 수 있습니다.
따라서 성능 Test에서는 측정 목적에 따라 `Warm-up 구간과 실제 측정 구간을 분리`하는 것이 중요합니다.

Java에서는 JMH와 같은 Benchmark 도구를 활용하여 Warm-up을 수행하고, Dead Code Elimination 등의 최적화로 인해 측정 결과가 왜곡되는 문제도 줄일 수 있습니다.

---

# 왜 모든 Code를 미리 Compile하지 않을까?

Application에 존재하는 모든 Method가 빈번하게 실행되는 것은 아닙니다. `한 번만 실행되는 Code나 아예 실행되지 않는 Code도 존재`합니다.
이러한 Code까지 Application 시작 시점에 기계어로 Compile하면 불필요한 Compile 비용이 발생하고 시작 시간도 길어질 수 있습니다.

이를 해결하는 방법은 크게 두 가지로 나눌 수 있습니다.

- `JIT Compilation`: Application 실행 중 실제로 자주 실행되는 Code를 선별하여 Compile하는 방식입니다.
  - 장시간 실행되며 반복적인 요청을 처리하고, Runtime 최적화를 통한 지속적인 처리 성능이 중요한 환경에 적합합니다.
- `AOT Compilation`: Application 빌드 시점에 미리 기계어로 Compile하여 실행 시점의 Compile 비용을 줄이는 방식입니다.
  - 인스턴스의 생성과 종료가 빈번하고, 빠른 시작 시간과 낮은 Memory 사용량이 중요한 Microservice, Serverless 등의 환경에서 유리할 수 있습니다.

HotSpot JVM은 Interpreter와 JIT Compiler를 함께 사용하여 불필요한 Compile 비용을 줄이고, 실제 Runtime 환경에 맞춰 최적화를 수행합니다.
반면 AOT Compilation은 Compile 비용을 빌드 시점으로 이전하여 Application의 시작 시간을 단축할 수 있지만, 실행 중 변화하는 실행 패턴에 맞춰 다시 Compile하고 최적화하기 어렵다는 특징이 있습니다.

---

# AOT Compilation이란?

AOT Compilation은 Ahead-Of-Time Compilation의 약자로, `빌드 시점에 Code를 기계어로 Compile`하는 방식입니다.
JIT Compilation과 달리 Compile 비용을 빌드 시점에 지불하며, 실행 시 Compile된 기계어를 바로 사용할 수 있습니다.

- 장점
  - 실행 시점의 Compile 비용이 없어 `Application의 시작 시간을 단축`할 수 있습니다.
  - JIT Compilation에 의한 Warm-up 과정이 필요하지 않습니다.
  - 실행 중 Compile에 사용되는 CPU와 Memory 비용을 줄일 수 있습니다.
- 단점
  - 생성된 실행 파일이 `특정 OS와 CPU 아키텍처에 종속`됩니다.
  - 기계어로 Compile하는 과정이 추가되므로 빌드 비용이 증가합니다.
  - Runtime의 실행 패턴 변화에 따른 동적인 최적화가 어렵습니다.

Java에서는 대표적으로 GraalVM Native Image를 통해 AOT Compilation을 사용할 수 있습니다.

---

# GraalVM Native Image

GraalVM Native Image는 Java Bytecode를 빌드 시점에 기계어로 Compile하여 독립적인 실행 파일을 생성하는 기술입니다.
`Closed World Assumption을 기반`으로 실행에 필요한 Code를 분석하고, Application 실행에 필요한 Runtime 기능을 제공하기 위해 Substrate VM을 포함합니다.

## Substrate VM

Substrate VM은 Native Image로 생성된 Application의 실행 환경을 제공하는 Runtime VM입니다.
기계어로 Compile하더라도 Garbage Collector, Thread 관리, Memory 관리 등의 기능은 여전히 필요합니다.
Substrate VM은 이러한 기능을 실행 파일에 포함하여 별도의 HotSpot JVM 없이 Application을 실행할 수 있도록 합니다.

## Closed World Assumption

Closed World Assumption은 Application `실행에 필요한 클래스와 Method의 범위를 빌드 시점에 파악할 수 있다고 가정`하는 방식입니다.
이를 통해 실행 가능한 Code를 분석하여 Compile하고, 도달할 수 없는 Code를 제거할 수 있습니다.

다만 빌드 시점에 파악하지 못한 클래스를 Runtime에 새롭게 로드하는 등의 동적인 기능에는 제약이 발생합니다.

---

# PGO

AOT Compiler는 Application 실행 전에 Compile을 완료하기 때문에 현재 실행 중인 Application의 Profiling 정보를 활용할 수 없습니다.
PGO는 Profile-Guided Optimization의 약자로, `사전에 수집한 Profiling 정보`를 Compile 과정에서 `활용하는 최적화 방식`입니다.

GraalVM Native Image에서 PGO를 활용하는 과정은 다음과 같습니다.

1. Profiling 정보를 수집할 수 있는 실행 파일을 생성합니다.
2. Application을 실행하여 Profiling 정보를 수집합니다.
3. 수집된 Profiling 정보를 기반으로 다시 AOT Compilation을 수행합니다.

이를 통해 AOT Compilation에서도 실제 객체의 Type이나 조건문의 분기 빈도 등의 정보를 활용하여 최적화할 수 있습니다.
다만 JIT Compilation과 달리 `배포 이후 실행 패턴이 변경되더라도 그에 맞춰 동적으로 최적화하지는 않습니다.`
