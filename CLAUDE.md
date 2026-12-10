# CLAUDE.md — meaterick/doster

DOSTER(Photographs, Films & Code) 포트폴리오 사이트. 사이트 주인은 도현(GitHub `Lantern111`).
대화와 커밋 설명은 한국어로 한다.

## 구조

- `public/` — 사이트 본체(정적 파일): `index.html`, `gallery.html`(3D 전시장), `style.css`, `script.js`, `images/`
- `app/api/health/route.js` — 배포 헬스 체크. `next.config.mjs`가 `/`를 `public/index.html`로 연결
- `scripts/` — 사진 검사(`check-photo-safety.py`, manifest), 폰 사본 생성(`make-phone-copies.py`), 배포 패키징
- `docs/photo-safety.md` — 사진 규칙 원문. 사진을 건드리기 전에 반드시 읽는다
- `docs/SERVER_SETUP.md` — 서버(OCI 1GB, Caddy, PM2, self-hosted runner) 요약

## 배포

`main`에 push(PR 병합 포함)하면 `Deploy` 워크플로가 GitHub 러너에서 빌드하고
self-hosted 러너가 **dostervibes.kro.kr** 서버에 PM2로 올린다. 즉 **main 병합 = 실서비스 반영**이다.

같은 사이트의 사본이 `Lantern111/DOSTER-Website`(Cloudflare Pages, doster-website.pages.dev)에 있다.
그쪽은 `public/` 없이 루트에 같은 파일이 있고 og:url/og:image 주소만 다르다.
**자동으로 동기화되지 않는다.** 여기서 바꾼 내용을 그쪽에도 옮길지 도현에게 물어본다.

## 작업 규칙 (도현이 정한 것)

1. 브랜치는 `doster/<주제>-<월><일>` (예: `doster/end-line-oct23`). `main`에 직접 push하지 않는다.
2. PR을 만들고 assignee를 `Lantern111`으로 한다.
3. **병합은 도현만 한다.** 도현이 직접 "병합해/머지해"라고 말한 경우에만 merge commit으로 병합한다.
4. **사진 바이트·화질을 절대 바꾸지 않는다.** 재압축·리사이즈로 원본을 덮어쓰지 않는다.
   새 사진이나 바뀐 사진은 도현이 눈으로 확인한 뒤에만 manifest에 기록하고 병합한다.
   검사를 통과시키려고 manifest 전체를 재생성하지 않는다.
5. 사본(폰용 `images/phone/` 등)을 만들 때 원본의 **ICC 색 프로필(대부분 Adobe RGB)을 반드시 유지**한다.
   빠지면 폰에서 색이 달라진다. 검사가 이를 확인한다.

## 처음 클론했을 때 한 번

```sh
git config core.hooksPath .githooks          # push 전에 사진 검사 실행
python3 -m pip install -r scripts/photo-check-requirements.txt   # Pillow
npm install
```

## 검사·실행

```sh
python3 -B scripts/check-photo-safety.py
python3 -B -m unittest discover -s tests -p 'test_photo_safety.py'
npm run dev    # http://localhost:3000
```

`-B`는 `__pycache__`가 생기지 않게 한다(예전에 커밋된 적 있음). 훅이 실패하면 우회하지 말고 원인을 고친다.

## 3D 전시장(`public/gallery.html`) 성능 메모

- 첫 화면 게이트 → 나머지는 가까운 순서로 스트리밍, 문을 통해 보이는 방만 그림(벽은 항상 그림),
  셰이더 미리 컴파일, `createImageBitmap` 디코딩(Safari 제외), GPU 업로드는 멈춰 있을 때 프레임당 하나.
- 측정: Playwright Chromium + `--use-angle=swiftshader`, three는 `three@0.160.0`.
  끊김 지표는 long task가 아니라 **rAF 프레임 간격**.
- 이미 시도해서 효과 없던 것: 적응형 pixel ratio, fence 기반 업로드 조절, 1×1 텍스처 프라이밍,
  ImageBitmap 대신 img, 로딩 화면 뒤에서 미리 렌더.
- 실제 폰에서 첫 걸음에 멈칫하면, 로딩 후 가만히 서 있는 동안 모든 방을 한 번씩 그려 두는 방식이 유력하다.
