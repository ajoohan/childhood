# 이미지 에셋 넣는 곳 (public/img/)

이 폴더에 아래 이름 그대로 WebP를 넣으면 홈 화면에 자동 반영됩니다.
파일이 없으면 이모지/기본 아이콘으로 자동 폴백돼요.

## 규격 (공통)
- 형식: WebP(PNG보다 10배쯤 작아 홈이 빨리 뜬다. PNG를 받으면 품질 90으로 바꿔 넣는다) (배경 투명 권장 — 아이콘/마스코트/크라운/아바타)
  - 카드 사진(act-*)은 꽉 찬 사각형이라 배경 있어도 OK
- 해상도: 표시 크기의 2~3배 (레티나). 아래 권장 크기는 @3x 기준
- 색공간: sRGB

## 필요한 파일 목록

### 큰 타일 아이콘 (투명 WebP, ~168×168)
- tile-story.webp   (3D 말풍선)
- tile-heart.webp   (3D 하트)

### 추천/놀이 카드 이미지 (꽉 찬 사각형, ~360×300, 세로형)
파일명 = act-{활동ID}.webp
- act-story_listen.webp   (동화 들어요)
- act-story_make.webp     (이야기 만들기)
- act-learn_hangul.webp   (한글 배우기)
- act-learn_english.webp  (영어 놀이)
- act-learn_ask.webp      (궁금한 거 물어봐요)
- act-learn_homework.webp (숙제 도움)
- act-draw_idea.webp      (그림 놀이)
- act-feel_talk.webp      (기분 이야기)
- act-habit_routine.webp  (생활습관)

### 마스코트 / 장식 (투명 WebP)
- mascot.webp   (추천 옆 로봇, ~180×180)
- crown.webp    (프리미엄 배너 왕관, ~120×120)

### 프로필 아바타 (선택, 투명 또는 원형, ~168×168)
파일명 = avatar-{이모지}.webp  또는  avatar-default.webp
예) 현재 아바타가 🦊면 avatar-🦊.webp
(주기 어려우면 avatar-default.webp 하나만 줘도 모든 아이에게 적용)

## 임시 이미지 (나중에 시안 이미지로 교체)
아래 8장은 시안 이미지가 없어서 직접 그려 넣은 **임시 일러스트**입니다(420×420, 클레이 느낌의 벡터 → WebP).
같은 파일명으로 덮어쓰면 바로 교체됩니다.
- act-story_listen / act-story_make / act-learn_english / act-learn_ask
- act-game_word / act-game_fun / act-learn_homework / act-feel_talk
