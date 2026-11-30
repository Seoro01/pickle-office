# 🥒 피클 합동 비서실

**바로 열기 → https://seoro01.github.io/pickle-office/**

래리와 친구 피클들이 함께 일하는 아기자기한 2D 오피스 대시보드입니다.

- **메인 오피스 · 회의실 · 작업실 · 라운지** 4개의 방
- 자음(ㄱ~ㅎ) 모양 피클 캐릭터: 숨쉬기·깜빡임·말풍선 애니메이션
- 피클 추가/편집, 방 이동, 상태(업무 중·브리핑·회의 중·휴식) 변경
- 회의실의 실시간 안건·대화 로그, 작업실의 공유 To-Do 보드
- `localStorage` + URL 방 코드(`?room=...`)로 설정 없이 바로 사용
- 설정에서 **Firebase Realtime Database URL**만 넣으면 실시간 합동 모드
- 낮/밤 테마, 모바일·데스크톱 반응형

## 로컬에서 열기

```bash
python3 -m http.server 8000
# http://localhost:8000
```

빌드 도구나 의존성은 없습니다. `index.html`, `style.css`, `app.js` 세 파일이 전부입니다.

## 방 코드로 함께 쓰기

1. 주소의 `?room=PKL-XXXX` 코드를 친구에게 알려줍니다. (같은 브라우저 저장소를 쓰는 사람끼리 즉시 공유)
2. 진짜 실시간 공유는 ⚙️ 설정 → Firebase Realtime Database URL을 붙여넣으면 켜집니다.
   규칙은 `{".read":true,".write":true}`.
