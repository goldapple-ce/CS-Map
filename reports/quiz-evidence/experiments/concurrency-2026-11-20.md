# Concurrency Quiz 근거 검사 운영 검증

## 실험 상태

- 실행일: 2026-11-20
- 대상 Scene: `server-java-java-source-concurrency`
- Provider: OpenAI
- Model: `gpt-5.6-sol`
- Prompt Version: `quiz-evidence-v5`
- 상태: 최초 검사, 콘텐츠 보강, 재검사와 사용자 확인 완료

이 검증은 HTTPS와 Garbage Collector에서 보정한 Prompt와 Model을 바꾸지 않고 새로운 Concurrency Scene에 적용해, 실제 설명 누락 후보를 찾고 콘텐츠 보강 후 해결 여부를 확인하기 위해 진행했다.

사전에 사람이 만든 고정 Ground Truth가 없었으므로 통계적인 Holdout 정확도 실험은 아니다. Prompt를 고정한 상태에서 실제 작성 흐름인 `검사 → 작성자 검토 → 콘텐츠 보강 → 재검사 → 해결 확인`이 동작하는지를 확인한 운영 검증이다.

## 실행 이력

| 단계 | Run | 전체 Quiz | 검토 필요 Quiz | Supported | Partial | 실행 시간 | Total Tokens |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 최초 검사 | [`20261120075316-fc8a6ded`](../runs/20261120075316-fc8a6ded.json) | 26 | 3 | 23 | 3 | 77.078초 | 43,721 |
| Wait-Free 설명 보강 후 | [`20261120081742-5a1cce96`](../runs/20261120081742-5a1cce96.json) | 26 | 3 | 23 | 3 | 87.932초 | 45,276 |
| Claim Span 정규화 후 최종 확인 | [`20261120091444-63cac7eb`](../runs/20261120091444-63cac7eb.json) | 26 | 2 | 24 | 2 | 93.775초 | 46,014 |

세 Run 모두 `unsupported`와 `contradicted`는 0개였다. Claim 수는 AI 분리에 따라 달라질 수 있으므로 성능 비교에 사용하지 않는다. Input·Output Token 단가를 설정하지 않아 추정 비용은 기록하지 않았다.

## 최초 검사 결과

최초 Run은 26개 Quiz 중 Q22, Q23과 Q25를 검토 대상으로 보고했다.

### 작성자 판정

| Quiz | Finding | AI 판정 | 작성자 판정 | 판단 |
| --- | --- | --- | --- | --- |
| Q22 | `b86a6a3f996095f3520a` | `partially-supported` | 실제 문제 | Lock-Free의 Starvation은 설명하지만 Answer가 비교하는 Wait-Free의 유한 단계 완료 보장은 설명하지 않았다. |
| Q23 | `8be438fa52c12da4b7d0` | `partially-supported` | 실제 문제 | 질문이 Lock-Free와 Wait-Free의 차이를 직접 묻지만 Wait-Free 설명이 없었다. |
| Q25 | `b2ef1b62e555578de250` | `partially-supported` | 오탐 | CAS 재시도에 따른 성능 저하, Lock 대기와 AQS의 `park()` 설명을 조합해 Answer의 결론을 자연스럽게 도출할 수 있다고 판단했다. |

검토한 Finding만 기준으로 한 작성자 채택률은 `2 / 3 = 66.7%`, 오탐 비율은 `1 / 3 = 33.3%`다. 표본이 세 건뿐이고 Claim 분리에 따라 Finding 수가 변할 수 있으므로 모델 전체의 Precision으로 해석하지 않는다.

Q22와 Q23은 두 개의 Quiz Finding이지만 원인은 하나의 Wait-Free 설명 누락이었다. 따라서 확인한 콘텐츠 원인은 한 건으로 구분한다.

## 콘텐츠 보강

Concurrency 설명에 다음 Wait-Free 내용을 보강했다.

- Lock-Free는 시스템 전체의 진행을 보장하지만 개별 Thread의 완료는 보장하지 않는다.
- Wait-Free는 각 Thread가 제한된 연산 단계 안에 자신의 연산을 완료하도록 보장한다.
- 다른 Thread와의 경쟁으로 무한히 재시도하지 않으므로 알고리즘 수준에서 Starvation을 방지할 수 있다.

보강 후 재검사에서 Q22와 Q23은 `supported`로 바뀌었고 기존 두 Finding은 해결 후보가 됐다. 사용자가 결과를 확인한 뒤 두 Finding을 `resolved`로 기록했다.

## 재검사에서 확인한 비결정성

Wait-Free 보강 후 Run에서는 Q22와 Q23이 사라진 대신 이전에 없던 Q1과 Q13이 검토 대상으로 나타났고, 기존 Q25도 새로운 Finding ID로 다시 나타났다.

- Q1: `Java에서는 주로 멀티스레드를 통해 동시성을 구현한다`의 `주로`
- Q13: Starvation 원인으로 제시한 `스레드 스케줄링의 불공정성`
- Q25: CAS 재시도와 Lock 대기의 성능 비교

이는 같은 Prompt에서도 의미 판정과 Claim 분리가 달라질 수 있음을 보여준다. 재검사에서 새 Finding이 나타났다는 사실만으로 콘텐츠 회귀를 확정하거나, Finding이 사라졌다는 사실만으로 자동 해결 처리하면 안 된다.

## Claim Span 검증 문제와 수정

재검사 과정에서 AI가 전체 Answer Claim에 실제 길이를 넘는 `sourceEnd` 값인 `9999`, `1000000` 등을 반환했다. JavaScript의 `slice()`가 범위를 문자열 끝으로 제한하기 때문에 기존 검증은 이 잘못된 Span을 정상으로 받아들였고, 같은 의미의 Q25 Finding이 다른 ID로 생성됐다. `sourceEnd: 0` 때문에 구조 검증이 실행 전에 실패하는 사례도 확인했다.

다음과 같이 Span 검증을 수정했다.

- 형식 Schema에서는 시작과 끝이 정수인지 확인한다.
- `0 <= sourceStart < sourceEnd <= Answer 길이`이고 실제 Slice가 Claim Text와 일치할 때만 AI Span을 신뢰한다.
- 잘못된 범위는 Claim Text가 Answer에 정확히 한 번 존재할 때 실제 위치로 정규화한다.
- Claim Text가 없거나 여러 번 나타나 위치를 특정할 수 없으면 검증에 실패한다.
- 정규화한 Span으로 Run과 Finding ID를 생성한다.

Finding ID에서 변할 수 있는 상태를 제외하는 추가 안정화는 이번 운영 검증 이후 작업으로 남긴다.

## 최종 확인

Span 정규화 후 최종 Run은 26개 Quiz 중 Q15와 Q25 두 개를 검토 대상으로 보고했다.

- Q15: `synchronized`의 재진입과 Happens-Before 가시성 설명
- Q25: CAS 재시도의 CPU 사용량과 Lock 대기의 재시도 비용 비교

사용자는 두 후보를 확인한 뒤 추가 콘텐츠 수정 없이 넘어가기로 결정했다. 이 판단은 AI 판정이 항상 콘텐츠 수정으로 이어지는 것이 아니라, 작성자가 설명의 학습 범위와 중요도를 기준으로 최종 조치 여부를 결정한다는 Report-only 경계를 확인한다.

## 결과

- 새로운 Scene의 26개 Quiz에서 검토 대상 3개를 제시했다.
- 작성자는 실제 문제 2개와 오탐 1개를 확인했다.
- 실제 문제 2개는 하나의 Wait-Free 설명 누락에서 발생했다.
- 설명 한 곳을 보강한 뒤 두 Quiz가 `supported`로 바뀐 것을 재검사로 확인했다.
- 두 Finding을 작성자 확인 후 해결 완료로 기록했다.
- 재검사 비결정성과 잘못된 Claim Span 수용 문제를 발견해 Span 정규화를 보강했다.
- Prompt Version `quiz-evidence-v5`와 Model `gpt-5.6-sol`은 Concurrency 결과를 본 뒤 변경하지 않았다.

## 해석과 한계

- 이 결과는 고정 Ground Truth가 없는 운영 검증이며 모델 전체 정확도가 아니다.
- 작성자 채택률 66.7%는 세 Finding만을 대상으로 한 작은 표본이다.
- 두 Quiz Finding은 하나의 콘텐츠 원인에서 발생했으므로 확인한 독립 콘텐츠 문제는 한 건이다.
- 같은 입력과 Prompt에서도 Claim 분리와 세부 판정이 달라질 수 있다.
- Finding ID가 Claim 상태와 분리에 영향을 받는 문제는 아직 남아 있어 누적 이력 해석에 주의해야 한다.
- 콘텐츠 수정 전후의 Git Commit SHA만으로 작업 트리의 모든 입력 차이를 설명할 수 없으므로 Run의 Source 상태를 별도로 확인해야 한다.
- 실제 사용자 학습 효과와 검토 시간 감소는 측정하지 않았다.

## 결론

Quiz 근거 검사는 실제 설명 누락 후보를 좁히고, 작성자가 채택한 문제를 콘텐츠 보강과 재검사로 해결하는 전체 흐름을 수행했다. 결과는 자동 확정이 아니라 작성자 검토를 전제로 사용해야 하며, 이후에는 Finding ID 안정화와 고정 Ground Truth 평가를 별도 개선 대상으로 다룬다.
