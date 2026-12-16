# 살아 있는 언어 · Living Language

> 한때 매일 쓰던 말은 어디로 갔을까?

《살아 있는 언어》는 한국어 신조어와 유행어의 생애를 모래로 표현한 인터랙티브 미디어아트입니다.

**[웹에서 작품 체험하기](https://codusnee.github.io/living-language/)**

졸업작품세미나 · 김채연

<details open>
<summary><b>English</b></summary>

> Where do the words we once used every day go?

**Living Language** is an interactive media artwork about the lifecycle of Korean neologisms and slang. Words that once sparkled in everyday speech pour out of an hourglass, crumble into grains of sand and settle in a desert, where small "sand children" are born from them. As old footprints fade, new ones appear beside them: a visual metaphor for how language lives, fades and is reborn.

**[Try it in your browser](https://codusnee.github.io/living-language/)**

### Features

- **Shape the sand with your hands.** Sweep, gather or handwrite in the sand using the mouse, or connect a webcam and use hand gestures (open palm to sweep, fist to gather, index finger to write).
- **Character mirror.** With the camera on, you appear as an ASCII-style mirror made of Hangul and symbols.
- **Bury your own words.** Write a word in the sand and bury it in a time capsule, then revisit it alongside the neologisms collected in the piece.
- **Posters.** Save a poster of your handwriting rendered in characters and sand grains, in a day or night tone.
- **Private by design.** Camera video is processed entirely in the browser and is never stored or sent anywhere. Buried words and handwriting are saved only in your own browser.

### Tech

- Plain JavaScript (ES modules) with WebGL shaders for the sand height field and GPU particle simulation
- Hand tracking with [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) and a lightweight geometric gesture classifier
- Tests with the built-in Node.js test runner

### Run locally

```bash
npm start   # serves the project with python3 serve.py
npm test    # runs the test suite
```

</details>

## 오프닝 · 말이 모래가 되는 순간

모래시계 속에서 반짝이던 말이 알갱이로 흩어져 사막에 쌓입니다. 그 모래에서 작은 아이들이 태어납니다. 먼저 지나간 아이의 발자국이 옅어지면, 그 옆에 새 발자국이 남습니다.

<img src="docs/images/hourglass.jpg" width="800" alt="빛으로 그린 모래시계 안에서 신조어들이 반짝이고, 알갱이가 아래로 흘러내리는 모습">

오프닝 음악 · 〈Footsteps in the Sand〉 (Suno를 활용해 직접 제작)

## 관객의 손으로 모래 움직이기

<img src="docs/images/sand-children.jpg" width="800" alt="모래 아이들과 캡슐이 있는 사막. 화면 아래의 쓸기, 모으기, 손글씨 버튼과 오른쪽 아래의 메뉴 버튼">

카메라 없이 마우스로 바로 체험할 수 있어요. 손동작으로 참여하고 싶다면 오른쪽 아래 **메뉴 → 손으로 참여**에서 카메라를 연결해 주세요.

| 하고 싶은 일 | 마우스 | 손동작 |
| --- | --- | --- |
| **쓸기** | 쓸기를 고르고 모래를 누른 채 움직여요. | 손바닥을 펼쳐 움직여요. |
| **모으기** | 모으기를 고르고 한곳을 누르고 있어요. | 주먹을 쥐고 한곳에 머물러요. |
| **손글씨** | 손글씨를 고르고 모래 위에 써요. | 검지만 펴서 모래 위에 써요. |

## 문자로 보는 내 모습

카메라를 연결한 뒤 **메뉴 → 카메라 화면 보기**를 누르면, 내 모습이 한글과 기호로 이루어진 **아스키 스타일의 문자 거울**에 나타나요. 카메라에 얼굴을 비추는 게 쑥스럽다면 미리보기를 숨기거나 마우스로 참여해도 돼요. 카메라 영상은 브라우저 안에서 처리되며 저장하거나 전송하지 않습니다.

<img src="docs/images/ascii-camera.png" width="336" alt="카메라 영상 속 관객의 모습이 한글과 기호로 표현된 문자 거울">

## 내가 남긴 말

모래에 글씨를 쓴 뒤 **담기**를 눌러 캡슐을 묻어보세요. **메뉴 → 캡슐 보기**에서는 내가 남긴 말과 작품에 담긴 신조어를 다시 만날 수 있어요. **포스터 보기**에서는 손글씨가 문자와 모래알로 표현된 포스터를 낮과 밤 두 가지 톤으로 저장할 수 있어요. 묻은 말과 손글씨는 참여한 브라우저에 저장됩니다.

<img src="docs/images/poster-day.jpg" width="310" alt="밝은 모래색 바탕에 손글씨가 청록색 문자로 새겨진 낮 포스터"> <img src="docs/images/poster-night.jpg" width="310" alt="어두운 바탕에 같은 손글씨가 빛나는 문자로 새겨진 밤 포스터">

## 라이선스 · License

코드는 [MIT 라이선스](LICENSE)를 따릅니다. 배경음악 〈Footsteps in the Sand〉(`media/`)는 MIT 라이선스 대상이 아닙니다.

The code is released under the [MIT License](LICENSE). The background music "Footsteps in the Sand" (`media/`) is not covered by the MIT License.
