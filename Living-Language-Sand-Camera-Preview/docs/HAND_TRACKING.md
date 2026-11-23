# 3단계 구현 기록

2단계의 모래 높이장·재질·GPU 입자 계산을 유지하고 손 입력을 추가했습니다. 이전 원본 폴더를 덮어쓰지 않고 별도 Stage3 패키지로 제공합니다.

## 입력 경로

카메라 허용 → 640×480 목표 비디오 → MediaPipe Hand Landmarker → 21개 랜드마크 → 기하학적 제스처 분류 → 약 180ms 유지 확인 → 좌표 평활 → 모래 x/z 좌표 → 기존 brush 함수.

분류에는 MCP–PIP–TIP 각도와 손목에서의 상대 거리를 사용합니다. 주먹은 네 손끝이 손바닥 근처에 있을 때만 인정합니다. 학습된 제스처 분류기가 아닌 휴리스틱이므로 큰 회전·가림에 대한 실제 튜닝이 필요합니다.

검지는 tip 8, 다른 제스처는 손바닥 중앙을 사용합니다. 중앙 카메라 영역을 조형 범위로 매핑하고 x를 반전합니다. 전환 중에는 힘을 해제하고 확정 시 위치 이력을 초기화하여 긴 연결 선을 줄입니다. 손이 없거나 모양이 중립이면 힘을 해제하며 비디오가 멈추면 220ms 뒤 해제합니다.

손바닥과 검지가 멈추면 새 조형을 넣지 않습니다. 주먹은 정지 상태에서도 모으기가 지속되므로 주먹을 풀거나 손을 내려 멈춥니다.

## 카메라 관리

상태는 off / starting / running / error입니다. 세션 번호로 오래된 비동기 결과를 무효화하고 취소 뒤 반환된 스트림은 stop, 늦게 초기화된 모델은 close합니다. 모델 오류가 나면 이미 허용된 카메라도 종료합니다.

카메라 권한 대기 한도 30초, 영상 재생 10초, 모델 준비 40초를 적용했습니다. 탭 숨김, 창 이탈, pagehide, 장치 종료, 그래픽 컨텍스트 손실에서도 종료합니다.

## 성능·의존성

MediaPipe Tasks Vision 0.10.14의 JS와 같은 버전 WASM을 지정했습니다. 모델은 Google 배포 hand_landmarker float16 version 1입니다. GPU 초기화 실패 시 CPU delegate로 한 번 대체합니다. 네트워크 로딩은 현재 실행 환경에서 확인하지 못했습니다.

추론은 메인 스레드에서 동기 실행되며 측정 시간에 따라 10~20Hz로 제한합니다. 중복 비디오 프레임은 처리하지 않습니다. 렌더링은 requestAnimationFrame을 사용하지만 추론 중 메인 스레드 정지 제약이 남습니다. 실제 M1 성능을 측정한 뒤 필요하면 Worker로 분리합니다. 현재 Worker 기반은 아닙니다.

## 실제 점검 대기

- [ ] Chrome·Safari localhost에서 권한 요청과 모델 다운로드
- [ ] 세 제스처의 실제 분류와 전환 시간
- [ ] 좌우 방향, 검지 위치, 정지 시 안정, 빠른 이동 비산
- [ ] 손을 내리거나 카메라를 가렸을 때 멈춤
- [ ] 마우스 전환·창 전환·새로고침 뒤 카메라 사용 표시 꺼짐
- [ ] 오프라인·권한 거부 시 마우스 모드 유지
- [ ] 5분 시연 중 프레임률·발열·입력 지연

공식 API 참고: [Hand Landmarker Web](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js), [Web setup](https://developers.google.com/edge/mediapipe/solutions/setup_web). VIDEO 모드와 detectForVideo 경로를 사용하며 제스처 결정·필터·모래 연결은 프로젝트 자체 코드입니다.

## 0.3.1 수정

facingMode 기반 기본 장치 선택을 제거했습니다. enumerateDevices로 카메라 목록을 표시하고 내장 카메라 이름을 우선 선택합니다. 시작 시 명시적 deviceId가 없으면 요청하지 않고, 있으면 exact로 요청합니다. 별도 이름 확인 버튼에서만 일회성 기본 장치 요청을 허용하며 임시 스트림을 종료합니다.

참고: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/enumerateDevices 및 https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints/deviceId

## 0.3.2 수정

실제 사용자 화면에서 OverconstrainedError에 대응하는 문구를 확인했습니다. 연결 단계에서 기존 frameRate max:30 등 영상 형식 조건을 제거했습니다. 선택된 장치의 기본 형식으로 연결하며, 동일 이름·유일한 장치의 갱신된 ID만 한 차례 재시도합니다. 정확한 원인 항목은 이전 버전에 기록되지 않아 아직 미확정입니다. 오류 단계/이름/조건 표시와 no-store 응답을 추가했고 실제 장치 재검증은 대기 중입니다.

참고: https://developer.mozilla.org/en-US/docs/Web/API/OverconstrainedError
