# 한눈에 보기

Router는 서로 다른 네트워크를 연결합니다.
Routing을 통해 목적지까지의 경로 정보를 구성하고 관리합니다.
Forwarding을 통해 목적지 IP 주소에 따라 Packet을 전달합니다.

---

# Router

Router는 `서로 다른 네트워크를 연결`하고, Packet을 목적지까지 전달하는 네트워크 장비입니다.
목적지까지 도달할 수 있는 경로 정보를 관리하며, 이를 기반으로 Packet을 전달할 다음 지점을 결정합니다.

---

# Router의 주요 역할

- `Routing`: 목적지까지 도달할 수 있는 경로를 탐색하고 선택하는 과정입니다.
- `Forwarding`: 구성된 경로 정보를 기반으로 Packet을 다음 Router 또는 목적지 네트워크로 전달하는 과정입니다.

---

# Routing

목적지까지 도달할 수 있는 경로는 여러 개 존재할 수 있습니다.
Router는 경로 정보를 수집하고 `일정한 기준에 따라 경로를 선택`하여 `Routing Table`을 구성합니다.

경로 정보를 구성하는 방식은 다음과 같습니다.

- `Static Routing`: 관리자가 직접 경로 정보를 설정하는 방식입니다.
- `Dynamic Routing`: Router들이 경로 정보를 교환하여 동적으로 경로를 구성하는 방식입니다.

---

## Routing Algorithm

Dynamic Routing에서는 경로 정보를 수집하고 경로를 선택하기 위해 다양한 Routing Algorithm을 사용합니다.

- `Distance Vector`: 인접한 Router와 목적지까지의 거리 정보를 교환하여 최적의 경로를 계산합니다. (RIP)
- `Link State`: Router 간의 연결 상태를 공유하고, 네트워크의 연결 구조를 기반으로 최적의 경로를 계산합니다. (OSPF, IS-IS)
- `Path Vector`: 목적지까지 거쳐가는 네트워크 경로를 공유하고, 경로 정보와 정책을 기반으로 경로를 선택합니다. (BGP)

Distance Vector는 Bellman-Ford Algorithm을 기반으로 하며, Link State는 Dijkstra Algorithm을 기반으로 합니다.

---

# Forwarding

Router는 Packet을 전달받을 때마다 목적지까지의 전체 경로를 계산하지 않습니다.
Routing을 통해 `미리 구성된 경로 정보를 기반으로 Packet을 전달`합니다.

1. Packet의 IP Header에서 목적지 IP 주소를 확인합니다.
2. 목적지 IP 주소와 일치하는 경로 정보를 조회합니다.
3. 여러 경로가 일치하면 Longest Prefix Match를 통해 가장 구체적인 경로를 선택합니다.
4. 선택된 경로에 따라 Packet을 다음 Router 또는 목적지 네트워크로 전달합니다.

이러한 과정이 각 Router에서 반복되면서 Packet은 최종 목적지에 도달합니다.
