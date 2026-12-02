/* DOSTER — script.js : 사이트의 "움직임". 사진을 바꿀 때는 수정할 필요 없습니다. */
(function () {
  'use strict';
  window.dosterReady = true;

  var doc = document, root = doc.documentElement, body = doc.body;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var desktopMQ = window.matchMedia('(min-width: 900px)');
  var reduceMotion = reduceMQ.matches;
  // CSS가 스크롤 연동(첫 화면·큰 사진 확대)을 직접 처리하는 브라우저에서는 JS가 하지 않음
  var cssScroll = !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()'));
  var viewList = null;                           // 사진 뷰어 목록 캐시

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function easeInOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  /* 1. 사진 파일이 없으면 그 자리에 파일 이름 상자 표시 */
  function showMissing(img) {
    if (!img || !img.parentNode || img.getAttribute('data-missing')) return;
    if (!img.getAttribute('src') || img.closest('#viewer') || img.classList.contains('img-guard')) return;   // 뷰어의 빈 이미지는 '사진 없음'이 아님
    if (img.hasAttribute('data-optional')) { img.remove(); viewList = null; return; }   // 네거티브(-nt)가 없으면 상자 없이 생략
    img.setAttribute('data-missing', '1');
    var file = img.getAttribute('src') || '(no file)';
    var box = doc.createElement('div');
    box.className = 'img-missing';
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', img.getAttribute('alt') || file);
    var w = img.getAttribute('width'), h = img.getAttribute('height');
    if (w && h) box.style.aspectRatio = w + ' / ' + h;
    var name = doc.createElement('span'); name.textContent = file;
    var note = doc.createElement('small'); note.textContent = '사진 파일을 찾을 수 없습니다 — images 폴더와 파일 이름을 확인하세요';
    box.appendChild(name); box.appendChild(note);
    var frame = img.closest('.reveal-img');
    if (frame) frame.classList.add('is-in');
    img.replaceWith(box);
    viewList = null;
  }
  window.dosterShowMissing = showMissing;
  (window.__dosterMissing || []).forEach(showMissing);
  window.__dosterMissing = [];

  /* 2. 스크롤하면 나타나기 */
  var revealEls = doc.querySelectorAll('.reveal, .reveal-img');
  function revealAll() { revealEls.forEach(function (el) { el.classList.add('is-in'); }); }
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealAll();
  } else {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); revealObserver.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.01 });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  }

  /* 3. 밝은/어두운 전시실 전환 + 전시실 이름 */
  var wayfinder = doc.getElementById('wayfinder');
  if ('IntersectionObserver' in window) {
    var themeObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        body.setAttribute('data-theme', en.target.getAttribute('data-theme'));
        if (!wayfinder) return;
        var room = en.target.getAttribute('data-room');
        if (room) { wayfinder.textContent = 'Room ' + room; wayfinder.classList.add('is-visible'); }
        else wayfinder.classList.remove('is-visible');
      });
    }, { rootMargin: '-50% 0px -50% 0px', threshold: 0 });
    doc.querySelectorAll('main > section[data-theme]').forEach(function (s) { themeObserver.observe(s); });
  }

  /* 4. 상단 메뉴 · 모바일 메뉴 */
  var header = doc.getElementById('site-header');
  var hero = doc.querySelector('.hero');
  var menu = doc.getElementById('menu');
  var menuToggle = doc.querySelector('.menu-toggle');
  var menuOpen = false, lastY = window.scrollY;
  var metrics = { heroH: 0, headerH: 64 };       // 매 프레임 읽지 않고 필요할 때만 측정
  function measure() {
    metrics.heroH = hero ? hero.offsetHeight : 0;
    metrics.headerH = header ? header.offsetHeight : 64;
  }

  function updateHeader(y) {
    if (!header) return;
    var heroEnd = metrics.heroH - metrics.headerH;
    header.classList.toggle('is-top', y < heroEnd);
    if (menuOpen) { header.classList.remove('is-hidden'); lastY = y; return; }
    var d = y - lastY;
    if (d > 6 && y > 240) header.classList.add('is-hidden');
    else if (d < -6) header.classList.remove('is-hidden');
    lastY = y;
  }
  if (header) header.addEventListener('focusin', function () { header.classList.remove('is-hidden'); });

  function setMenu(open) {
    if (!menu || !menuToggle) return;
    menuOpen = open;
    menuToggle.setAttribute('aria-expanded', String(open));
    body.classList.toggle('menu-open', open);
    if (open) {
      menu.hidden = false;
      requestAnimationFrame(function () { menu.classList.add('is-open'); });
      var first = menu.querySelector('a'); if (first) first.focus();
    } else {
      menu.classList.remove('is-open');
      menu.hidden = true;
    }
  }
  if (menu && menuToggle) {
    menuToggle.addEventListener('click', function () { setMenu(!menuOpen); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menuOpen) { setMenu(false); menuToggle.focus(); }
    });
  }

  /* 5. 스크롤에 맞춘 효과 */
  var heroImg = doc.querySelector('.hero-img');
  var heroContent = doc.getElementById('hero-content');
  var zoomFrames = Array.prototype.slice.call(doc.querySelectorAll('.zoom-on-scroll'));
  var hscrolls = Array.prototype.slice.call(doc.querySelectorAll('[data-hscroll]')).map(function (el) {
    return { el: el, track: el.querySelector('.hscroll-track'), dist: 0 };
  });
  var expands = Array.prototype.slice.call(doc.querySelectorAll('[data-expand]')).map(function (el) {
    var fig = el.closest('figure');
    return { el: el, frame: el.querySelector('.expand-frame'), sticky: el.querySelector('.expand-sticky'), label: fig && fig.querySelector('figcaption') };
  });
  var negFrames = Array.prototype.slice.call(doc.querySelectorAll('.negative-fade')).map(function (el) {
    return { el: el, img: el.querySelector('img[data-negative]'), zoom: el.querySelector('.pano-zoom') };
  });
  var pinned = false;

  function heroFx(y, vh) {                       // 첫 화면: 사진은 천천히, 글자는 서서히 사라짐 (CSS 미지원 브라우저용)
    if (cssScroll || !heroImg || !hero) return;
    var h = metrics.heroH || vh;
    if (y > h) return;
    var p = y / h;
    heroImg.style.transform = 'translate3d(0,' + (y * 0.28).toFixed(1) + 'px,0) scale(' + (1 + p * 0.05).toFixed(4) + ')';
    if (heroContent) {
      heroContent.style.opacity = clamp(1 - p * 1.6, 0, 1).toFixed(3);
      heroContent.style.transform = 'translate3d(0,' + (y * -0.08).toFixed(1) + 'px,0)';
    }
  }
  function zoomFx(frame, vh) {                   // 화면 가득 사진: 지나가며 아주 살짝 확대 (CSS 미지원 브라우저용)
    var r = frame.getBoundingClientRect();
    if (r.bottom < -50 || r.top > vh + 50) return;
    var img = frame.querySelector('img'); if (!img) return;
    var p = clamp((vh - r.top) / (vh + r.height), 0, 1);
    img.style.transform = 'scale(' + (1 + p * 0.1).toFixed(4) + ')';
  }
  function negFx(o, vh) {                        // 파노라마: 고정된 동안 네거티브 → 현상본 + 천천히 확대 (CSS 미지원 브라우저용, CSS와 같은 구간)
    var r = o.el.getBoundingClientRect();
    if (r.bottom < -50 || r.top > vh + 50) return;
    var total = r.height - vh;
    var p = total > 0 ? clamp(-r.top / total, 0, 1) : 1;                  // 고정 구간 진행도
    var cp = clamp((vh - r.top) / (vh + r.height), 0, 1);                  // 지나가는 전체 진행도
    if (o.img) o.img.style.opacity = (1 - clamp((p - 0.10) / 0.55, 0, 1)).toFixed(3);
    if (o.zoom) o.zoom.style.transform = 'scale(' + (1 + cp * 0.02).toFixed(4) + ')';
  }
  function measureE(o) {                         // 휴대폰: 작은 사진 아래 빈 공간만큼 캡션을 끌어올려 사진에 붙임
    if (!o.label || !o.sticky || !o.frame) return;
    if (desktopMQ.matches || reduceMotion) { o.label.style.marginTop = ''; return; }
    var gap = (o.sticky.offsetHeight - o.frame.offsetHeight) / 2;
    o.label.style.marginTop = gap > 18 ? (18 - gap).toFixed(0) + 'px' : '';
  }
  function measureH(o) {                         // 가로 시퀀스 길이 계산
    if (!o.track) return;
    if (!pinned) {                               // 휴대폰: 바뀐 게 있을 때만 되돌림 (주소창 resize마다 레이아웃 안 건드림)
      if (o.measured) { o.el.style.height = ''; o.track.style.transform = ''; o.measured = false; }
      return;
    }
    o.dist = Math.max(0, o.track.offsetWidth - window.innerWidth);
    o.el.style.height = (o.dist + window.innerHeight) + 'px';
    o.measured = true;
  }
  function hFx(o, vh) {                          // 세로 스크롤 → 가로 이동
    if (!pinned || !o.visible || !o.track || o.dist <= 0) return;
    var r = o.el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    var p = clamp(-r.top / o.dist, 0, 1);
    o.track.style.transform = 'translate3d(' + (-p * o.dist).toFixed(1) + 'px,0,0)';
  }
  function expandFx(o, vh) {                     // 작은 액자 → 화면 전체
    if (!o.visible || !o.frame || !o.el.classList.contains('is-active')) return;
    var r = o.el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    var total = r.height - vh;
    var p = total > 0 ? clamp(-r.top / (total * 0.8), 0, 1) : 1;
    var start = desktopMQ.matches ? 0.42 : 0.62;
    o.frame.style.transform = 'scale(' + (start + (1 - start) * easeInOut(p)).toFixed(4) + ')';
  }

  var ticking = false;
  function update() {
    ticking = false;
    var y = window.scrollY, vh = window.innerHeight;
    updateHeader(y);
    if (reduceMotion) return;
    heroFx(y, vh);
    if (!cssScroll) { zoomFrames.forEach(function (f) { zoomFx(f, vh); }); negFrames.forEach(function (o) { negFx(o, vh); }); }
    hscrolls.forEach(function (o) { hFx(o, vh); });
    expands.forEach(function (o) { expandFx(o, vh); });
  }
  function requestUpdate() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }

  // 화면 근처에 있는 가로 시퀀스 · 확대 액자만 계산
  var fxItems = hscrolls.concat(expands);
  fxItems.forEach(function (o) { o.visible = !('IntersectionObserver' in window); });
  if ('IntersectionObserver' in window) {
    var fxObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { en.target.__fx.visible = en.isIntersecting; });
      requestUpdate();
    });
    fxItems.forEach(function (o) { o.el.__fx = o; fxObserver.observe(o.el); });
  }

  function applyMode() {
    measure();
    pinned = !reduceMotion && desktopMQ.matches;
    hscrolls.forEach(function (o) { o.el.classList.toggle('is-pinned', pinned); measureH(o); });
    expands.forEach(function (o) {
      o.el.classList.toggle('is-active', !reduceMotion);
      if (reduceMotion && o.frame) o.frame.style.transform = '';
    });
    if (reduceMotion) {
      if (heroImg) heroImg.style.transform = '';
      if (heroContent) { heroContent.style.opacity = ''; heroContent.style.transform = ''; }
      zoomFrames.forEach(function (f) { var i = f.querySelector('img'); if (i) i.style.transform = ''; });
      negFrames.forEach(function (o) { if (o.img) o.img.style.opacity = ''; if (o.zoom) o.zoom.style.transform = ''; });
      revealAll();
    }
    expands.forEach(measureE);
    if (menuOpen && desktopMQ.matches) setMenu(false);
    requestUpdate();
  }

  // 가로 시퀀스 사진은 가까워지면 미리 불러오기
  if ('IntersectionObserver' in window) {
    var preload = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.querySelectorAll('img[loading="lazy"]').forEach(function (img) { img.loading = 'eager'; });
        preload.unobserve(en.target);
      });
    }, { rootMargin: '150% 0px' });
    hscrolls.forEach(function (o) { preload.observe(o.el); });
  }
  hscrolls.forEach(function (o) {
    if (!o.track) return;
    o.track.querySelectorAll('img').forEach(function (img) {
      img.addEventListener('load', function () { measureH(o); requestUpdate(); });
    });
  });

  expands.forEach(function (o) {
    var img = o.frame && o.frame.querySelector('img');
    if (img) img.addEventListener('load', function () { measureE(o); });
  });

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { measure(); hscrolls.forEach(measureH); expands.forEach(measureE); requestUpdate(); }, 120);
  });
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('load', function () { measure(); hscrolls.forEach(measureH); expands.forEach(measureE); requestUpdate(); });
  function onMQChange() { reduceMotion = reduceMQ.matches; applyMode(); }
  if (reduceMQ.addEventListener) {
    reduceMQ.addEventListener('change', onMQChange);
    desktopMQ.addEventListener('change', onMQChange);
  }
  applyMode();

  /* 6. 사진 크게 보기 (Enter 열기 · ← → 이동 · Esc 닫기 · 휴대폰은 좌우로 밀기) */
  /* 사진 보호: 사진 위에 보이지 않는 막(워터마크가 들어간 저해상도 사본)을 덮음.
     우클릭 저장·복사·드래그를 하면 원본 대신 이 사본이 저장됨. 사본은 images/guard/ 에 같은 이름으로 있음 */
  function guardSrc(img) {
    var full = img.getAttribute('src') || '', s = full.split('?')[0], q = full.slice(s.length);   // ?v=… (친구 서버의 버전 표시)는 그대로 이어 붙임
    return s.indexOf('images/') === 0 && s.indexOf('images/guard/') !== 0 ? 'images/guard/' + s.slice(7) + q : null;
  }
  function makeGuard(src) {
    var g = doc.createElement('img');
    g.className = 'img-guard'; g.alt = ''; g.setAttribute('aria-hidden', 'true');
    g.decoding = 'async';
    if (src) { g.loading = 'lazy'; g.src = src; }
    return g;
  }
  function guardAll() {
    Array.prototype.forEach.call(doc.querySelectorAll('main img'), function (img) {
      if (img.hasAttribute('data-negative') || img.classList.contains('img-guard')) return;
      var src = guardSrc(img), pa = img.parentNode;
      if (!src || !pa || pa.querySelector(':scope > .img-guard')) return;
      img.setAttribute('draggable', 'false');
      var g = makeGuard(src); g.__img = img;
      if (img.hasAttribute('data-viewable')) g.style.cursor = 'zoom-in';
      if (getComputedStyle(pa).position === 'static') pa.style.position = 'relative';
      pa.appendChild(g);
    });
  }

  var viewer = doc.getElementById('viewer');
  if (viewer && typeof viewer.showModal === 'function') {
    var vImg = viewer.querySelector('.viewer-img');
    vImg.setAttribute('draggable', 'false');
    var vCap = viewer.querySelector('.viewer-caption');
    var vCount = viewer.querySelector('.viewer-count');
    var current = 0, opener = null, savedY = 0;
    var vGuard = makeGuard();                      // 뷰어의 큰 사진 위 보호막 (사진 크기·위치에 맞춤)
    vImg.parentNode.appendChild(vGuard);
    var vHint = doc.createElement('span');         // 사진에 마우스를 올리면 뜨는 안내
    vHint.className = 'viewer-hint'; vHint.setAttribute('aria-hidden', 'true');
    vHint.innerHTML = 'Click to look closer <span class="arrow">→</span>';
    vImg.parentNode.appendChild(vHint);
    var zoomed = false;
    var peekPrev = doc.createElement('img'), peekNext = doc.createElement('img');   // 양옆 사진 미리보기
    [peekPrev, peekNext].forEach(function (pk, k) {
      pk.className = 'viewer-peek ' + (k ? 'viewer-peek--next' : 'viewer-peek--prev');
      pk.alt = ''; pk.setAttribute('aria-hidden', 'true'); pk.setAttribute('draggable', 'false'); pk.decoding = 'async';
      viewer.appendChild(pk);
    });
    var noPeek = window.matchMedia('(max-width: 899px), (pointer: coarse) and (max-height: 520px)');   // style.css와 같은 조건: 휴대폰은 미리보기 없음
    function updatePeeks(list) {
      var n = list.length; if (n < 2 || noPeek.matches) { peekPrev.removeAttribute('src'); peekNext.removeAttribute('src'); return; }
      [[peekPrev, list[(current - 1 + n) % n]], [peekNext, list[(current + 1) % n]]].forEach(function (pair) {
        var src = pair[1].currentSrc || pair[1].src;
        if (pair[0].getAttribute('src') === src) return;
        pair[0].src = src;
        if (viewer.open && animOK()) pair[0].animate([{ opacity: 0 }, {}], { duration: 600, easing: 'ease-out' });
      });
    }
    function contentRect() {                       // 상자 안에서 실제 사진이 그려진 영역 (여백 제외, 뷰어 기준 좌표)
      var x = vImg.offsetLeft, y = vImg.offsetTop, w = vImg.offsetWidth, h = vImg.offsetHeight;
      var nw = vImg.naturalWidth, nh = vImg.naturalHeight;
      if (zoomed || !nw || !nh) return { x: x, y: y, w: w, h: h };
      var k = Math.min(w / nw, h / nh), cw = nw * k, ch = nh * k;
      return { x: x + (w - cw) / 2, y: y + (h - ch) / 2, w: cw, h: ch };
    }
    function placeVGuard() {                       // 보호막·안내를 '사진이 있는 부분'에만 맞춤
      var r = contentRect(), st = vGuard.style;
      st.left = r.x + 'px'; st.top = r.y + 'px';
      st.setProperty('width', r.w + 'px', 'important');
      st.setProperty('height', r.h + 'px', 'important');
      vHint.style.left = (r.x + r.w / 2) + 'px';
      vHint.style.top = (r.y + r.h - 54) + 'px';
    }
    vImg.addEventListener('load', placeVGuard);
    window.addEventListener('resize', function () { if (viewer.open) placeVGuard(); });

    function viewables() {                       // 매번 DOM을 뒤지지 않고 캐시 (사진이 없어 교체되면 다시 만듦)
      // 전시실 사진. Room 00 — Winter 는 겨울 시즌에만 (시즌이 아니면 숨어 있으므로 제외)
      if (!viewList) viewList = Array.prototype.slice.call(doc.querySelectorAll('.room img'))
        .filter(function (img) { return !img.closest('a') && !img.hasAttribute('data-negative') &&
          (!img.closest('.season-only') || root.classList.contains('season-winter')); });
      return viewList;
    }
    function captionParts(img) {
      var fig = img.closest('figure'), cap = fig && fig.querySelector('figcaption');
      if (!cap) return [];
      return Array.prototype.map.call(cap.children, function (c) { return c.textContent.trim(); }).filter(Boolean);
    }
    function renderCaption(img) {                  // 제목은 한 줄, 정보는 항목이 중간에 끊기지 않게
      var parts = captionParts(img), fig = img.closest('figure');
      vCap.textContent = '';
      if (!parts.length) return;
      var hasTitle = !!(fig && fig.querySelector('figcaption .label-title'));   // 제목 없는 사진(Room 00 의 2026 사진)은 카메라부터 바로
      if (hasTitle) { var t = doc.createElement('span'); t.className = 'vc-title'; t.textContent = parts[0]; vCap.appendChild(t); }
      var rest = hasTitle ? parts.slice(1) : parts;
      rest.forEach(function (txt, k) {             // 구분점(·)은 앞 항목에 붙여서 줄 맨 앞에 오지 않게
        var it = doc.createElement('span'); it.className = 'vc-item'; it.textContent = txt;
        if (k < rest.length - 1) { var sep = doc.createElement('span'); sep.className = 'vc-sep'; sep.setAttribute('aria-hidden', 'true'); sep.textContent = '·'; it.appendChild(sep); }
        vCap.appendChild(it); vCap.appendChild(doc.createTextNode(' '));
      });
    }
    /* 뷰어 움직임: 투명도·이동만 써서 부드럽게 (무거운 3D·필터 없음) */
    var EASE = 'cubic-bezier(.22, .61, .36, 1)';
    function animOK() { return !reduceMotion && typeof vImg.animate === 'function'; }
    var ghost = null, closing = false, closeTimer = null, outAnim = null;
    function dropGhost() { if (ghost) { ghost.remove(); ghost = null; } }
    function ready(im, cb) {                        // 새 사진을 미리 풀어 둔(decode) 뒤에 보여줌 → 버벅임·빈 화면 없음
      var done = false;
      function go() { if (!done) { done = true; cb(); } }
      if (im.decode) im.decode().then(go, go);
      else if (im.complete) go();
      else im.addEventListener('load', go, { once: true });
      setTimeout(go, 700);                          // 너무 오래 걸리면 그냥 진행
    }
    function setPhoto(img) {
      var list = viewables();
      vImg.src = img.src;                           // 크게 보기는 항상 원본 (폰 화면용 작은 사본 아님)
      vImg.alt = img.alt || '';
      var gs = guardSrc(img);
      if (gs) vGuard.src = gs; else vGuard.removeAttribute('src');
      renderCaption(img);
      updatePeeks(list);
      vCount.textContent = String(current + 1).padStart(2, '0') + ' / ' + String(list.length).padStart(2, '0');
    }
    var decoded = [];                              // 미리 받아서 '압축까지 풀어 둔' 사진 (넘기는 순간 버벅이지 않게)
    function predecode(src) {
      if (!src || decoded.some(function (d) { return d.src === src; })) return;
      var pre = new Image(); pre.decoding = 'async'; pre.src = src;
      if (pre.decode) pre.decode().catch(function () {});
      decoded.push({ src: src, im: pre }); if (decoded.length > 6) decoded.shift();
    }
    function preload(list) {                       // 양옆 사진을 미리 받아 둠
      [current - 1, current + 1, current + 2].forEach(function (k) {
        var im = list[(k + list.length) % list.length];
        if (im) predecode(im.src);
      });
    }
    function show(i, dir, fromX) {                 // dir: 1 다음, -1 이전 / fromX: 손가락으로 끌던 위치
      var list = viewables(); if (!list.length) return;
      current = (i + list.length) % list.length;
      var img = list[current];
      setLifted(null);
      dropGhost();
      if (!dir || !animOK() || !viewer.open || !vImg.getAttribute('src')) {
        vImg.style.transform = ''; vImg.style.opacity = '';
        setPhoto(img); preload(list); return;
      }
      var x0 = fromX || 0, o0 = parseFloat(vImg.style.opacity || '1');
      var g = vImg.cloneNode(false);               // 지금 사진을 잠깐 위에 남겨 두고, 새 사진이 준비되면 교차
      g.className = 'viewer-ghost'; g.alt = ''; g.setAttribute('aria-hidden', 'true');
      g.removeAttribute('style');
      var st = g.style;
      st.left = vImg.offsetLeft + 'px'; st.top = vImg.offsetTop + 'px';
      st.width = vImg.offsetWidth + 'px'; st.height = vImg.offsetHeight + 'px';
      st.transform = 'translateX(' + x0 + 'px)'; st.opacity = String(o0);
      vImg.parentNode.insertBefore(g, vGuard);
      ghost = g;
      vImg.style.transform = ''; vImg.style.opacity = '0';
      setPhoto(img);
      var D = 48 * dir;
      settle(700);
      ready(vImg, function () {
        if (ghost !== g) return;                    // 그 사이 또 넘겼으면 이번 건 건너뜀
        g.animate([
          { transform: 'translateX(' + x0 + 'px)', opacity: o0 },
          { transform: 'translateX(' + (x0 - D) + 'px)', opacity: 0 }
        ], { duration: 380, easing: EASE, fill: 'forwards' }).onfinish = function () {
          g.remove(); if (ghost === g) ghost = null;
        };
        vImg.style.opacity = '';
        vImg.animate([{ transform: 'translateX(' + D + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
          { duration: 560, easing: EASE });
        vCap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
      });
      preload(list);
    }
    var lifted = null;                             // 뷰어로 '들어 올린' 페이지 속 사진 (그동안 제자리는 비워 둠)
    function setLifted(im) {
      if (lifted && lifted !== im) lifted.style.visibility = '';
      lifted = im || null;
      if (lifted) lifted.style.visibility = 'hidden';
    }
    function pageRect(im) {                        // 페이지 속 사진이 실제로 보이는 영역 (액자 밖으로 잘린 부분 제외)
      if (!im || !im.isConnected) return null;
      var r = im.getBoundingClientRect(), f = im.parentNode.getBoundingClientRect();
      var x = Math.max(r.left, f.left), y = Math.max(r.top, f.top);
      var w = Math.min(r.right, f.right) - x, h = Math.min(r.bottom, f.bottom) - y;
      if (w < 8 || h < 8 || y > window.innerHeight || y + h < 0 || x > window.innerWidth || x + w < 0) return null;
      return { x: x, y: y, w: w, h: h };
    }
    function transformTo(o) {                      // 뷰어 사진(여백 제외 부분)을 o 자리에 겹쳐 보이게 하는 변환
      var c = contentRect(), fr = fig.getBoundingClientRect();
      var b = { left: fr.left + vImg.offsetLeft, top: fr.top + vImg.offsetTop };   // 확대 효과(scale)와 무관한 상자 위치
      var cx = fr.left + c.x, cy = fr.top + c.y; if (!c.w) return null;
      var s = o.w / c.w;
      return 'translate(' + (o.x - b.left - (cx - b.left) * s) + 'px,' + (o.y - b.top - (cy - b.top) * s) + 'px) scale(' + s + ')';
    }
    function open(img) {
      var i = viewables().indexOf(img); if (i < 0) return;
      clearTimeout(closeTimer); closing = false; viewer.classList.remove('is-closing');
      if (outAnim) { outAnim.cancel(); outAnim = null; }
      opener = img; current = i; dropGhost();
      vImg.style.transform = '';
      if (animOK()) vImg.style.opacity = '0';
      setPhoto(img);
      savedY = window.scrollY;                     // 닫을 때 이 위치로 돌아옴 (iOS가 포커스 복원하며 화면을 옮기는 문제 방지)
      root.classList.add('viewer-open');
      if (doc.activeElement && doc.activeElement !== body && doc.activeElement.blur) doc.activeElement.blur();   // 닫을 때 브라우저가 터치한 사진으로 '스크롤 이동'하지 않게
      viewer.showModal();
      viewer.querySelector('.viewer-close').focus({ preventScroll: true });
      if (animOK()) settle(900);
      if (animOK()) ready(vImg, function () {      // 페이지 속 그 사진이 제자리에서 떠올라 가운데로 커지며 이동 (배경은 서서히 어두워짐)
        if (!viewer.open || closing) return;
        vImg.style.opacity = '';
        var o = pageRect(img), from = o && vImg.naturalWidth ? transformTo(o) : null;
        if (from) {
          setLifted(img);
          vImg.animate([{ transformOrigin: '0 0', transform: from }, { transformOrigin: '0 0', transform: 'none' }],
            { duration: 640, easing: EASE });
        } else {
          vImg.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }],
            { duration: 640, easing: EASE });
        }
      });
      setTimeout(function () { if (viewer.open) preload(viewables()); }, 800);
    }
    /* 확대해서 둘러보기 */
    var fig = vImg.parentNode, drag = null, dragMoved = false;
    function flip(from, to) {                      // from 위치·크기에서 지금 자리로 부드럽게 이동
      if (!animOK()) return;
      var s = from.w / to.w;
      vImg.animate([
        { transformOrigin: '0 0', transform: 'translate(' + (from.x - to.x) + 'px,' + (from.y - to.y) + 'px) scale(' + s + ')' },
        { transformOrigin: '0 0', transform: 'none' }
      ], { duration: 560, easing: EASE });
    }
    function enterZoom(cx, cy) {
      var nw = vImg.naturalWidth, nh = vImg.naturalHeight; if (!nw || !nh) return;
      var before = vImg.getBoundingClientRect(), c = contentRect(), fr = fig.getBoundingClientRect();
      var from = { x: fr.left + c.x, y: fr.top + c.y, w: c.w, h: c.h };
      var fx = (cx - from.x) / from.w, fy = (cy - from.y) / from.h;
      var vw = window.innerWidth, vh = window.innerHeight;
      var cover = Math.max(vw / nw, vh / nh), fit = c.w / nw;
      var z = Math.max(cover, Math.min(fit * 2.2, 1));   // 화면을 꽉 채우고, 디테일이 보이게 조금 더 크게 (원본보다 크게는 안 함)
      zoomed = true; viewer.classList.add('is-zoomed'); viewer.classList.remove('is-hover');
      vImg.style.width = Math.round(nw * z) + 'px'; vImg.style.height = Math.round(nh * z) + 'px';
      fig.scrollLeft = fx * nw * z - cx; fig.scrollTop = fy * nh * z - cy;   // 누른 곳이 손가락·마우스 아래에 오게
      placeVGuard();
      var r = vImg.getBoundingClientRect();
      flip(from, { x: r.left, y: r.top, w: r.width, h: r.height });
    }
    function exitZoom() {
      if (!zoomed) return;
      var z = vImg.getBoundingClientRect();
      zoomed = false; viewer.classList.remove('is-zoomed', 'is-dragging');
      vImg.style.width = ''; vImg.style.height = '';
      fig.scrollLeft = 0; fig.scrollTop = 0;
      placeVGuard();
      var c = contentRect(), fr = fig.getBoundingClientRect(), b = vImg.getBoundingClientRect();
      if (!animOK() || !c.w) return;
      var s = z.width / c.w;                          // 상자 속 사진 부분이 확대돼 있던 자리에서 시작
      var tx = z.left - b.left - (fr.left + c.x - b.left) * s, ty = z.top - b.top - (fr.top + c.y - b.top) * s;
      vImg.animate([
        { transformOrigin: '0 0', transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')' },
        { transformOrigin: '0 0', transform: 'none' }
      ], { duration: 520, easing: EASE });
    }
    vGuard.addEventListener('click', function (e) {
      if (dragMoved) { dragMoved = false; return; }   // 끌어서 둘러본 경우는 클릭으로 치지 않음
      if (zoomed) exitZoom(); else enterZoom(e.clientX, e.clientY);
    });
    var settling = 0;                               // 사진이 움직이는 동안은 마우스 올림 효과를 미룸
    function settle(ms) {
      settling++; viewer.classList.remove('is-hover');
      setTimeout(function () {
        settling--;
        if (!settling && viewer.open && !zoomed && !closing && vGuard.matches(':hover')) viewer.classList.add('is-hover');
      }, ms);
    }
    vGuard.addEventListener('mouseenter', function () { if (!zoomed && !settling && !closing) viewer.classList.add('is-hover'); });
    vGuard.addEventListener('mouseleave', function () { viewer.classList.remove('is-hover'); });
    fig.addEventListener('pointerdown', function (e) {   // 컴퓨터: 확대된 사진을 마우스로 끌어서 둘러보기
      dragMoved = false;
      if (!zoomed || e.pointerType !== 'mouse' || e.button !== 0) return;
      e.preventDefault();                          // 글자 선택·이미지 끌어놓기 대신 둘러보기
      drag = { x: e.clientX, y: e.clientY, l: fig.scrollLeft, t: fig.scrollTop };
    });
    fig.addEventListener('dragstart', function (e) { if (zoomed) e.preventDefault(); });
    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!dragMoved && Math.abs(dx) + Math.abs(dy) > 5) { dragMoved = true; viewer.classList.add('is-dragging'); }
      if (dragMoved) { fig.scrollLeft = drag.l - dx; fig.scrollTop = drag.t - dy; }
    });
    window.addEventListener('pointerup', function () { if (drag) { drag = null; viewer.classList.remove('is-dragging'); } });
    fig.addEventListener('wheel', function (e) {   // 가로로만 넘치는 사진은 휠을 가로 이동으로
      if (!zoomed || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (fig.scrollHeight <= fig.clientHeight + 1 && fig.scrollWidth > fig.clientWidth) { fig.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });

    function close() {                             // 사진이 살짝 작아지며 서서히 사라진 뒤 닫힘
      if (!viewer.open || closing) return;
      if (!animOK()) { viewer.close(); return; }
      closing = true;
      dropGhost();
      viewer.classList.remove('is-hover');
      viewer.classList.add('is-closing');
      var target = viewables()[current], o = !zoomed && vImg.naturalWidth ? pageRect(target) : null, to = o ? transformTo(o) : null;
      if (to) {                                     // 지금 보던 사진이 페이지 속 제자리로 돌아가며 내려앉음
        setLifted(target);
        outAnim = vImg.animate([{ transformOrigin: '0 0', transform: 'none' }, { transformOrigin: '0 0', transform: to }],
          { duration: 520, easing: 'cubic-bezier(.32, .0, .2, 1)', fill: 'forwards' });
      } else {                                      // 페이지에 안 보이는 사진이면 살짝 작아지며 사라짐
        outAnim = vImg.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }],
          { duration: 420, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' });
      }
      closeTimer = setTimeout(function () { viewer.close(); }, to ? 540 : 440);
    }
    function blockPage(e) {                        // 확대해서 둘러볼 때(사진 영역 안)만 스크롤 허용
      if (zoomed && fig.contains(e.target)) return;
      if (e.cancelable) e.preventDefault();
    }
    viewer.addEventListener('wheel', blockPage, { passive: false });
    viewer.addEventListener('touchmove', blockPage, { passive: false });
    viewer.addEventListener('keydown', function (e) {
      if (!zoomed && ['PageDown', 'PageUp', 'Home', 'End', 'ArrowUp', 'ArrowDown'].indexOf(e.key) > -1) e.preventDefault();
      if (!zoomed && e.key === ' ' && !(e.target.closest && e.target.closest('button'))) e.preventDefault();
    });
    viewer.addEventListener('cancel', function (e) { e.preventDefault(); if (zoomed) exitZoom(); else close(); });   // Esc: 확대 중이면 먼저 돌아가고, 아니면 서서히 닫힘

    viewer.addEventListener('close', function () {
      root.classList.remove('viewer-open');
      vImg.removeAttribute('src');
      vGuard.removeAttribute('src');
      dropGhost();
      clearTimeout(closeTimer); closing = false; viewer.classList.remove('is-closing');
      if (outAnim) { outAnim.cancel(); outAnim = null; }
      vImg.style.transform = ''; vImg.style.opacity = '';
      zoomed = false; viewer.classList.remove('is-zoomed', 'is-hover', 'is-dragging');
      setLifted(null);
      vImg.style.width = ''; vImg.style.height = ''; fig.scrollLeft = 0; fig.scrollTop = 0;
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
      restoreScroll();
      requestAnimationFrame(restoreScroll);
      var rt = [setTimeout(restoreScroll, 80), setTimeout(restoreScroll, 200)];
      function userMoved() {                       // 사용자가 바로 스크롤하면 위치 되돌리기는 멈춤
        rt.forEach(clearTimeout);
        ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (t) { window.removeEventListener(t, userMoved, true); });
      }
      ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (t) { window.addEventListener(t, userMoved, { capture: true, passive: true }); });
      setTimeout(userMoved, 250);
    });
    function restoreScroll() {                     // 부드러운 스크롤 없이 원래 자리로 즉시 복귀 → 확대 사진도 그대로
      if (Math.abs(window.scrollY - savedY) < 2) return;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, savedY);
      root.style.scrollBehavior = '';
      requestUpdate();
    }
    window.dosterOpenRandomPhoto = function () {   // 🎄 산타 선물: 전시 사진 중 하나를 랜덤으로 크게 보기
      var list = viewables(); if (list.length) open(list[Math.floor(Math.random() * list.length)]);
    };
    viewables().forEach(function (img) {
      img.setAttribute('data-viewable', '');
      img.setAttribute('tabindex', '0');
      img.setAttribute('role', 'button');
      img.setAttribute('aria-label', 'View larger: ' + (img.alt || 'photograph'));
    });
    doc.addEventListener('click', function (e) {
      var t = e.target && e.target.__img ? e.target.__img : e.target;   // 보호막을 눌렀으면 그 아래 사진
      var img = t.closest && t.closest('img[data-viewable]');
      if (img) open(img);
    });
    doc.addEventListener('keydown', function (e) {
      var t = e.target;
      if (t && t.matches && t.matches('img[data-viewable]') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(t); }
    });
    viewer.querySelector('.viewer-close').addEventListener('click', close);
    viewer.querySelector('.viewer-prev').addEventListener('click', function () { if (!zoomed) show(current - 1, -1); });
    viewer.querySelector('.viewer-next').addEventListener('click', function () { if (!zoomed) show(current + 1, 1); });
    viewer.addEventListener('click', function (e) {
      if (zoomed) return;
      if (e.target === viewer || e.target.classList.contains('viewer-figure')) close();
    });
    viewer.addEventListener('keydown', function (e) {
      if (zoomed) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); show(current + 1, 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); show(current - 1, -1); }
    });
    var touchX = null, dragX = 0;                  // 휴대폰: 사진이 손가락을 따라오다가 넘어감
    viewer.addEventListener('touchstart', function (e) {
      touchX = e.touches.length === 1 ? e.touches[0].clientX : null; dragX = 0;
    }, { passive: true });
    viewer.addEventListener('touchmove', function (e) {
      if (touchX === null || closing || zoomed || !animOK()) return;
      if (e.touches.length !== 1) { touchX = null; return; }
      dragX = (e.touches[0].clientX - touchX) * 0.55;
      vImg.style.transform = 'translateX(' + dragX.toFixed(1) + 'px)';
      vImg.style.opacity = String(1 - Math.min(Math.abs(dragX) / 520, 0.35));
      if (noPeek.matches) return;
      viewer.classList.add('is-dragging-peek');
      var pk = dragX < 0 ? peekNext : peekPrev, other = dragX < 0 ? peekPrev : peekNext, edge = window.innerWidth < 900 ? 10 : 46;
      pk.style.transform = 'translate(calc(' + (dragX < 0 ? '100% - ' : '-100% + ') + (edge + Math.abs(dragX) * 1.4).toFixed(1) + 'px), -50%)';
      pk.style.opacity = String(Math.min(0.3 + Math.abs(dragX) / 300, 0.8));
      other.style.transform = ''; other.style.opacity = '';
    }, { passive: true });
    viewer.addEventListener('touchend', function (e) {
      if (touchX === null) return;
      if (zoomed) { touchX = null; return; }        // 확대 중에는 손가락으로 둘러보기만
      var dx = e.changedTouches[0].clientX - touchX, from = dragX;
      touchX = null; dragX = 0;
      viewer.classList.remove('is-dragging-peek');
      [peekPrev, peekNext].forEach(function (pk) { pk.style.transform = ''; pk.style.opacity = ''; });
      if (Math.abs(dx) > 50) { var d = dx < 0 ? 1 : -1; show(current + d, d, from); return; }
      if (from) {                                   // 조금만 끌었으면 제자리로 부드럽게 돌아옴
        var o = parseFloat(vImg.style.opacity || '1');
        vImg.style.transform = ''; vImg.style.opacity = '';
        vImg.animate([{ transform: 'translateX(' + from + 'px)', opacity: o }, { transform: 'none', opacity: 1 }],
          { duration: 280, easing: EASE });
      }
    }, { passive: true });
  }

  guardAll();                                    // 페이지의 모든 사진에 보호막
  // 보호막이 아닌 진짜 사진은 끌어서 저장·우클릭 저장이 안 되게 (사진이 움직이는 애니메이션 도중에도)
  function isOriginal(t) { return t && t.tagName === 'IMG' && !t.classList.contains('img-guard'); }
  doc.addEventListener('dragstart', function (e) { if (isOriginal(e.target)) e.preventDefault(); }, true);
  doc.addEventListener('contextmenu', function (e) { if (isOriginal(e.target)) e.preventDefault(); }, true);

  /* 메뉴 이동 (Exhibition · About · Contact · 맨 위로): 길게 굴러 내려가지 않고,
     화면이 목적지 색으로 살짝 덮였다가 → 한 번에 이동 → 서서히 걷힘 */
  var veil = doc.createElement('div');
  veil.className = 'page-veil'; veil.setAttribute('aria-hidden', 'true');
  body.appendChild(veil);
  function jumpY(t) {
    if (t.id === 'top') return 0;
    var y = t.getBoundingClientRect().top + window.scrollY;
    if (t.querySelector('.vseq-aside')) {          // Portrait처럼 제목이 옆에 따라오는 방: 첫 사진이 아래로 잘리면 사진 전체가 보일 만큼만 더 내려감
      var img = t.querySelector('.vseq-list img:not(.img-guard)');
      if (img) {
        var r = img.parentNode.getBoundingClientRect(), vh = window.innerHeight;
        var top = r.top + window.scrollY - y, bottom = r.bottom + window.scrollY - y;   // 방 맨 위 기준 사진 위치
        var need = bottom + 24 - vh, room = top - (metrics.headerH || 64) - 16;      // 아래 여백 24px, 위는 메뉴바에 안 가리게
        if (need > 0) y += Math.max(0, Math.min(need, room));
      }
    }
    return Math.round(y);
  }
  function jumpNow(y) {
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, y);
    root.style.scrollBehavior = '';
  }
  function jumpTo(t) {
    if (reduceMotion) { jumpNow(jumpY(t)); return; }
    var dark = (t.getAttribute('data-theme') || (t.closest('[data-theme]') || body).getAttribute('data-theme')) !== 'light';
    veil.style.backgroundColor = getComputedStyle(root).getPropertyValue(dark ? '--dark-bg' : '--light-bg') || '#0a0a0a';
    veil.classList.remove('is-out'); veil.classList.add('is-on');
    setTimeout(function () {
      jumpNow(jumpY(t));
      // 사진이 늦게 불러와지며 위쪽 높이가 바뀌어도 정확히 목적지에 서도록 몇 번 다시 맞춤
      requestAnimationFrame(function () { jumpNow(jumpY(t)); });
      setTimeout(function () { jumpNow(jumpY(t)); veil.classList.add('is-out'); veil.classList.remove('is-on'); }, 120);
      setTimeout(function () { var y = jumpY(t); if (Math.abs(y - window.scrollY) > 2) jumpNow(y); }, 700);
    }, 360);
  }
  // 다른 페이지(앱 소개 등)에서 index.html#exhibition 처럼 주소에 목적지를 달고 들어왔을 때:
  // 브라우저가 부드럽게 굴러가는 도중 위쪽 사진(계절 사진 등)이 불러와지며 높이가 바뀌면 사진 중간에 멈춤 →
  // 바로 그 자리로 옮기고, 사진·글꼴이 다 불러와질 때까지 몇 번 다시 맞춤. 사용자가 직접 움직이면 그만둠.
  (function settleHash() {
    var id = location.hash.slice(1); if (!id) return;
    var t; try { t = doc.getElementById(decodeURIComponent(id)); } catch (err) { return; }
    if (!t) return;
    var done = false, user = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    function stop() { done = true; user.forEach(function (ev) { window.removeEventListener(ev, stop); }); }
    user.forEach(function (ev) { window.addEventListener(ev, stop, { passive: true }); });
    function fix() { if (done) return; var y = jumpY(t); if (Math.abs(y - window.scrollY) > 1) jumpNow(y); }
    fix(); requestAnimationFrame(fix);
    [150, 400, 800, 1500, 2500].forEach(function (ms) { setTimeout(fix, ms); });
    window.addEventListener('load', function () { fix(); setTimeout(fix, 300); });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fix);
    setTimeout(stop, 4000);
  })();
  doc.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (!a.closest('.site-header, #menu, .site-footer, .room-index')) return;     // 위 메뉴·휴대폰 메뉴·방 목록·맨 아래 '처음으로'
    var t = doc.getElementById(a.getAttribute('href').slice(1)); if (!t) return;
    e.preventDefault();
    if (menuOpen) setMenu(false);
    jumpTo(t);
  });

  /* 7. 첫 화면 SCROLL 안내: 15초 동안 아무 움직임이 없으면 서서히 나타남 */
  var cue = doc.querySelector('.scroll-cue');
  if (cue) {
    var CUE_DELAY = 15000, lastMove = Date.now(), cueTimer = null;
    var cueEvents = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart', 'scroll'];
    var cueActive = function () { lastMove = Date.now(); };
    var cueCheck = function () {
      var idle = Date.now() - lastMove;
      if (idle < CUE_DELAY || window.scrollY > 40) { cueTimer = setTimeout(cueCheck, Math.max(1000, CUE_DELAY - idle)); return; }
      cue.classList.add('is-visible');
      cueEvents.forEach(function (ev) { window.removeEventListener(ev, cueActive); });
    };
    cueEvents.forEach(function (ev) { window.addEventListener(ev, cueActive, { passive: true }); });
    cueTimer = setTimeout(cueCheck, CUE_DELAY);
  }

  /* 9. 🎄 겨울 시즌: 첫 화면에 눈 + 위쪽에 늘어진 전구 줄 (12/1 ~ 1/6 에만)
        '움직임 줄이기' 설정이면 눈은 없이 전구만 가만히 켜 둠.
        첫 화면이 보일 때만 그리고, 다른 탭이거나 아래로 내려가면 멈춰서 배터리를 아낌 */
  (function winter() {
    if (!root.classList.contains('season-winter') || !hero) return;
    var still = reduceMotion;
    var canvas = doc.createElement('canvas');
    canvas.className = 'snow';
    canvas.setAttribute('aria-hidden', 'true');
    var media = hero.querySelector('.hero-media');
    hero.insertBefore(canvas, media ? media.nextSibling : hero.firstChild);
    var ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }

    function sprite(r, g, b) {                     // 흐릿한 빛 한 장을 미리 그려 두고 재사용 (색별로)
      var c = doc.createElement('canvas'); c.width = c.height = 64;
      var x = c.getContext('2d'), rg = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      rg.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
      rg.addColorStop(.18, 'rgba(' + r + ',' + g + ',' + b + ',.75)');
      rg.addColorStop(.5, 'rgba(' + r + ',' + g + ',' + b + ',.22)');
      rg.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
      x.fillStyle = rg; x.fillRect(0, 0, 64, 64); return c;
    }
    var soft = sprite(255, 244, 230);
    var bulbs = [sprite(255, 178, 92), sprite(255, 178, 92), sprite(255, 214, 150), sprite(255, 96, 64), sprite(255, 150, 70)];   // 호박색 위주 + 가끔 붉은 전구

    var flakes = [], strings = [], w = 0, h = 0, dpr = 1, raf = 0, last = 0, visible = true;
    function flake(top) {
      var z = Math.random(), bokeh = Math.random() < .18;   // 18% 는 초점 밖 눈송이: 크고 흐릿하게
      return { x: Math.random() * w, y: top ? -12 : Math.random() * h,
               r: bokeh ? 5 + z * 6 : 1 + z * 2.6, vy: bokeh ? 34 + z * 24 : 16 + z * 34,
               sway: 6 + Math.random() * 18, ph: Math.random() * 6.28, sp: .3 + Math.random() * .6,
               a: bokeh ? .22 + z * .16 : .45 + z * .45, bokeh: bokeh };
    }
    function garland() {                           // 화면 위쪽 양끝에 걸린 전구 줄 두 가닥 (가운데가 처짐)
      strings = [];
      var top = Math.max(64, h * .075), gap = w < 700 ? 24 : 34;
      [[top, h * .07, 0], [top + h * .035, h * .1, .5]].forEach(function (s, k) {
        var y0 = s[0], sag = s[1], pts = [], n = Math.ceil((w + 40) / gap);
        for (var i = 0; i <= n; i++) {
          var t = i / n, x = -20 + t * (w + 40), y = y0 + sag * 4 * t * (1 - t);
          pts.push({ x: x, y: y + 5, s: bulbs[(i * 7 + k * 3) % bulbs.length], ph: Math.random() * 6.28, sp: .6 + Math.random() * 1.4,
                     big: (w < 700 ? 15 : 20) + Math.random() * 8 });
        }
        strings.push({ y0: y0, sag: sag, pts: pts });
      });
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = hero.clientWidth; h = hero.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      var n = still ? 0 : Math.round(clamp(w / 5, 80, 260));
      while (flakes.length < n) flakes.push(flake(false));
      flakes.length = n;
      garland();
      if (still) draw(0, 0);
    }
    function draw(t, dt) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      // 전구 줄: 가는 전선 + 깜빡이는 전구 (빛은 더해지듯 겹침)
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = .45;
      ctx.strokeStyle = '#1a120c'; ctx.lineWidth = 1;
      strings.forEach(function (s) {
        ctx.beginPath();
        for (var i = 0; i <= 40; i++) { var u = i / 40; ctx.lineTo(-20 + u * (w + 40), s.y0 + s.sag * 4 * u * (1 - u)); }
        ctx.stroke();
      });
      ctx.globalCompositeOperation = 'lighter';
      strings.forEach(function (s) {
        s.pts.forEach(function (p) {
          var tw = still ? 1 : .72 + .28 * Math.sin(t / 1000 * p.sp + p.ph);
          ctx.globalAlpha = .7 * tw; ctx.drawImage(p.s, p.x - p.big, p.y - p.big, p.big * 2, p.big * 2);   // 번지는 빛
          ctx.globalAlpha = tw; ctx.drawImage(p.s, p.x - 4.5, p.y - 4.5, 9, 9);                       // 전구 알
        });
      });
      // 눈
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fffaf2';
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy * dt; f.ph += f.sp * dt;
        if (f.y > h + 12) { flakes[i] = f = flake(true); }
        ctx.globalAlpha = f.a;
        var fx = f.x + Math.sin(f.ph) * f.sway;
        if (f.bokeh) { ctx.drawImage(soft, fx - f.r * 2, f.y - f.r * 2, f.r * 4, f.r * 4); continue; }
        ctx.beginPath(); ctx.arc(fx, f.y, f.r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    function frame(t) {
      raf = 0;
      var dt = last ? Math.min((t - last) / 1000, .05) : 0; last = t;
      draw(t, dt);
      if (visible && !doc.hidden) raf = requestAnimationFrame(frame);
    }
    function start() { if (!still && !raf && visible && !doc.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
    resize();
    window.addEventListener('resize', resize, { passive: true });
    doc.addEventListener('visibilitychange', start);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; start(); }).observe(hero);
    }
    if (reduceMQ.addEventListener) reduceMQ.addEventListener('change', function (e) {
      if (e.matches) { still = true; flakes.length = 0; draw(0, 0); }
    });
    start();
    requestAnimationFrame(function () { canvas.classList.add('is-on'); });
  })();

  /* 9-1. 🎄 겨울 시즌 효과음 (도현이 만든 소리): 눈사람 부서질 때(snow 4개), 선물이 바닥에 떨어질 때(cloth 4개) 각각 랜덤.
         누른 순간(사용자 동작)에만 남. 파일(다 합쳐 70KB)은 첫 화면이 다 뜬 뒤 미리 받아 둬서 첫 클릭부터 소리가 남 */
  var sfx = (function () {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !root.classList.contains('season-winter')) return { load: function () {}, wake: function () {}, play: function () {} };
    var FILES = { snow: ['snow1', 'snow2', 'snow3', 'snow4'], fall: ['cloth1', 'cloth2', 'cloth3', 'cloth4'] };
    var VOL = { snow: .75, fall: .6 };             // 원본 크기가 달라서 비슷하게 맞춤
    var ac = null, bufs = {}, last = {};
    function load() {                              // 오디오 준비 + 소리 파일 받아서 풀어 두기 (소리는 아직 안 남)
      if (!ac) {
        try { ac = new AC(); } catch (e) { return; }
        Object.keys(FILES).forEach(function (k) {
          FILES[k].forEach(function (name) {
            fetch('audio/sfx/' + name + '.mp3').then(function (r) { return r.arrayBuffer(); })
              .then(function (d) { return new Promise(function (ok, no) { ac.decodeAudioData(d, ok, no); }); })
              .then(function (b) { bufs[name] = b; }).catch(function () {});
          });
        });
      }
    }
    function wake() { load(); if (ac && ac.state === 'suspended') ac.resume(); }   // 누를 때 깨움 (아이폰 필수)
    function play(kind, gainMul) {
      if (!ac) return;
      var list = FILES[kind], i = 0;
      do { i = Math.floor(Math.random() * list.length); } while (list.length > 1 && i === last[kind]);   // 같은 소리 연속은 피함
      last[kind] = i;
      var b = bufs[list[i]]; if (!b) return;
      var src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = b; src.playbackRate.value = .94 + Math.random() * .14;   // 매번 살짝 다르게
      g.gain.value = VOL[kind] * (gainMul == null ? 1 : gainMul);
      src.connect(g); g.connect(ac.destination); src.start();
    }
    return { load: load, wake: wake, play: play };
  })();

  /* 9-2. 🎄 글자 위에 쌓이는 눈 (첫 화면 DOSTER · 맨 아래 LET'S MAKE SOMETHING.)
          글자를 보이지 않는 캔버스에 똑같이 그려 보고, 줄마다·세로줄마다 '하늘이 보이는' 맨 윗면을 찾아 그 위에 눈을 얹음.
          평평한 곳(T 의 가로획)엔 두껍게, 둥근 곳(S·O)은 얇게. 눈 캔버스는 제목 안에 넣어서 제목이 움직이면 같이 움직임 */
  function snowCap(title) {
    var cap = doc.createElement('canvas'), cg = cap.getContext('2d');
    if (!cg || !title) return null;
    cap.className = 'snowcap'; cap.setAttribute('aria-hidden', 'true');
    if (getComputedStyle(title).position === 'static') title.style.position = 'relative';
    title.appendChild(cap);
    var lines = [], capW = 0, capH = 0, capPad = 0, capMax = 0, capDpr = 1, g = 0, api;
    var seed = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28];
    function layout() {
      var cs = getComputedStyle(title), size = parseFloat(cs.fontSize) || 80;
      capMax = Math.max(4.5, size * .07); capPad = Math.ceil(capMax * 2.4);
      capW = Math.ceil(title.offsetWidth + capPad * 2); capH = Math.ceil(title.offsetHeight + capPad * 2);
      if (!title.offsetWidth) return;
      var off = doc.createElement('canvas'); off.width = capW; off.height = capH;
      var o = off.getContext('2d', { willReadFrequently: true }); if (!o) return;
      var ttl = title.getBoundingClientRect(), sx = ttl.width / title.offsetWidth || 1, sy = ttl.height / title.offsetHeight || 1;   // 나타나는 중(살짝 움직이는 중)이어도 제자리 기준으로
      var r = doc.createRange(), bands = [], walk = doc.createTreeWalker(title, NodeFilter.SHOW_TEXT), node;
      while ((node = walk.nextNode())) {
        var ps = getComputedStyle(node.parentNode), txt = node.nodeValue;
        o.font = ps.fontStyle + ' ' + ps.fontWeight + ' ' + ps.fontSize + ' ' + ps.fontFamily;
        var asc = o.measureText('H').fontBoundingBoxAscent;
        for (var i = 0; i < txt.length; i++) {     // 글자 하나씩 실제 화면 위치에 (자간까지 똑같이)
          if (/\s/.test(txt[i])) continue;
          r.setStart(node, i); r.setEnd(node, i + 1);
          var cr = r.getBoundingClientRect(); if (!cr.width) continue;
          var x = capPad + (cr.left - ttl.left) / sx, y = capPad + (cr.top - ttl.top) / sy, hh = cr.height / sy;
          o.fillText(txt[i], x, y + (asc || hh * .8));
          var b = null;
          for (var k = 0; k < bands.length; k++) if (Math.abs(bands[k].top - y) < hh * .3) b = bands[k];
          if (!b) bands.push({ top: y, bot: y + hh }); else b.bot = Math.max(b.bot, y + hh);
        }
      }
      var px = o.getImageData(0, 0, capW, capH).data;
      lines = bands.map(function (b) {             // 줄마다 따로: 아랫줄 글자 윗면에도 눈이 쌓이게
        var y0 = Math.max(0, Math.floor(b.top)), y1 = Math.min(capH, Math.ceil(b.bot));
        var tops = new Float32Array(capW), thick = new Float32Array(capW), x, y;
        for (x = 0; x < capW; x++) {
          tops[x] = -1;
          for (y = y0; y < y1; y++) if (px[(y * capW + x) * 4 + 3] > 110) { tops[x] = y; break; }
        }
        for (x = 0; x < capW; x++) {               // 경사가 급할수록 눈이 미끄러져 얇게
          if (tops[x] < 0) continue;
          var l = x > 2 ? tops[x - 3] : -1, rr = x < capW - 3 ? tops[x + 3] : -1;
          var slope = ((l < 0 ? 9 : Math.abs(l - tops[x])) + (rr < 0 ? 9 : Math.abs(rr - tops[x]))) / 6;
          thick[x] = clamp(1 - slope / 1.15, 0, 1);
        }
        var R = Math.max(2, Math.round(capMax * .8)), tmp = new Float32Array(capW);
        for (var pass = 0; pass < 2; pass++) {     // 부드럽게 (가장자리는 둥글게 줄어듦)
          for (x = 0; x < capW; x++) {
            if (tops[x] < 0) { tmp[x] = 0; continue; }
            var sum = 0, n = 0;
            for (var kk = -R; kk <= R; kk++) { var j = x + kk; if (j >= 0 && j < capW && tops[j] >= 0 && Math.abs(tops[j] - tops[x]) < capMax) { sum += thick[j]; n++; } else n++; }
            tmp[x] = sum / n;
          }
          thick.set(tmp);
        }
        for (x = 0; x < capW; x++) {               // 울퉁불퉁하게
          thick[x] *= .72 + .28 * (.5 + .25 * Math.sin(x * .09 + seed[0]) + .15 * Math.sin(x * .23 + seed[1]) + .1 * Math.sin(x * .037 + seed[2]));
        }
        return { tops: tops, thick: thick };
      });
      capDpr = Math.min(window.devicePixelRatio || 1, 2);
      cap.width = Math.round(capW * capDpr); cap.height = Math.round(capH * capDpr);
      cap.style.width = capW + 'px'; cap.style.height = capH + 'px';
      cap.style.left = -capPad + 'px'; cap.style.top = -capPad + 'px';
      draw();
    }
    function draw() {
      cg.setTransform(capDpr, 0, 0, capDpr, 0, 0); cg.clearRect(0, 0, capW, capH);
      if (g > 0) lines.forEach(drawLine);
      if (api.onDraw) api.onDraw();
    }
    function drawLine(ln) {
      var tops = ln.tops, thick = ln.thick, hgt = capMax * g, runs = [], cur = null;
      for (var x = 0; x < capW; x++) {             // 이어진 윗면끼리 묶기
        var ok = tops[x] >= 0 && thick[x] * hgt > .35 && (!cur || Math.abs(tops[x] - tops[x - 1]) < 4);
        if (ok) { if (!cur) { cur = [x, x]; runs.push(cur); } else cur[1] = x; }
        else cur = null;
      }
      function edge(run, dy) { cg.beginPath(); for (var x = run[0]; x <= run[1]; x++) cg.lineTo(x, tops[x] + dy); }
      // 1) 눈이 글자 면에 드리우는 푸르스름한 그림자 (글자와 눈이 구분되게)
      cg.lineCap = 'butt'; cg.lineJoin = 'round';
      [1, .86, .72, .58, .44, .3, .18].forEach(function (b) {   // 여러 겹으로 겹쳐 부드러운 그라데이션처럼
        cg.lineWidth = capMax * b * Math.min(1, g * 2); cg.strokeStyle = 'rgba(70, 82, 120, .05)';
        runs.forEach(function (run) { edge(run, 1.5 + cg.lineWidth / 2); cg.stroke(); });
      });
      // 2) 눈 덩어리: 위는 새하얗고 아래로 갈수록 살짝 푸른 회색 + 둘레에 따뜻한 빛
      cg.shadowColor = 'rgba(255, 230, 214, .55)'; cg.shadowBlur = capMax * .6;
      runs.forEach(function (run) {
        var lo = Infinity, hi = -Infinity;
        cg.beginPath();
        for (var x = run[0]; x <= run[1]; x++) { var y = tops[x] - thick[x] * hgt; cg.lineTo(x, y); lo = Math.min(lo, y); hi = Math.max(hi, tops[x]); }
        for (x = run[1]; x >= run[0]; x--) cg.lineTo(x, tops[x] + 1.8);
        cg.closePath();
        var gr = cg.createLinearGradient(0, lo, 0, hi + 2);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(.55, '#fbfcff'); gr.addColorStop(1, '#d9e0ee');
        cg.fillStyle = gr; cg.fill();
      });
      cg.shadowBlur = 0;
      // 3) 맨 윗면 반짝임
      cg.lineWidth = Math.max(1, capMax * .12); cg.strokeStyle = 'rgba(255, 255, 255, .9)';
      runs.forEach(function (run) {
        cg.beginPath();
        for (var x = run[0] + 2; x <= run[1] - 2; x++) cg.lineTo(x, tops[x] - thick[x] * hgt + cg.lineWidth * .6);
        cg.stroke();
      });
    }
    function grow(ms) {                            // ms 동안 천천히 쌓임 (0.15초마다만 다시 그림). 0 이면 바로 다 쌓인 모습
      if (!ms) { g = 1; draw(); return; }
      var t0 = 0;
      (function tick(now) {
        if (!t0) t0 = now;
        var u = Math.min(1, (now - t0) / ms);
        g = .08 + .92 * (1 - (1 - u) * (1 - u));
        draw();
        if (u < 1) setTimeout(function () { requestAnimationFrame(tick); }, 150);
      })(performance.now());
    }
    api = {
      layout: layout, grow: grow, onDraw: null,
      heightAt: function (x) {                     // 제목 왼쪽에서 x 만큼 떨어진 곳(첫 줄)에 쌓인 눈 높이(px)
        var ln = lines[0], i = Math.round(x + capPad);
        return ln && i >= 0 && i < capW ? ln.thick[i] * capMax * g : 0;
      }
    };
    return api;
  }

  /* 9-3. 🎄 겨울 시즌: Room 00 — Winter 와 맨 아래 Contact 에 조용히 내리는 눈.
          사진·글자보다 뒤에서 내려서 가리지 않음. 화면에 보일 때만 그리고, '움직임 줄이기'면 없음 */
  function quietSnow(section, density) {
    if (!section || reduceMotion) return;
    var cv = doc.createElement('canvas'), ctx = cv.getContext('2d');
    if (!ctx) return;
    cv.className = 'amb-snow'; cv.setAttribute('aria-hidden', 'true');
    section.insertBefore(cv, section.firstChild); section.classList.add('has-amb-snow');
    var flakes = [], w = 0, h = 0, dpr = 1, raf = 0, last = 0, visible = false;
    function flake(top) {
      var z = Math.random();
      return { x: Math.random() * w, y: top ? -8 : Math.random() * h, r: .8 + z * 1.8, vy: 12 + z * 26,
               sway: 5 + Math.random() * 14, ph: Math.random() * 6.28, sp: .25 + Math.random() * .5, a: .16 + z * .4 };
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      var n = Math.round(clamp(w * h / 9000 * density, 24, 150));
      while (flakes.length < n) flakes.push(flake(false));
      flakes.length = n;
    }
    function frame(t) {
      raf = 0;
      var dt = last ? Math.min((t - last) / 1000, .05) : 0; last = t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#fffaf2';
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy * dt; f.ph += f.sp * dt;
        if (f.y > h + 8) flakes[i] = f = flake(true);
        ctx.globalAlpha = f.a; ctx.beginPath(); ctx.arc(f.x + Math.sin(f.ph) * f.sway, f.y, f.r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (visible && !doc.hidden) raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf && visible && !doc.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
    resize();
    window.addEventListener('resize', resize, { passive: true });
    doc.addEventListener('visibilitychange', start);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        visible = en[0].isIntersecting;
        if (visible) { if (!w) resize(); cv.classList.add('is-on'); }
        start();
      }).observe(section);
    } else { visible = true; cv.classList.add('is-on'); start(); }
  }
  if (root.classList.contains('season-winter')) {
    quietSnow(doc.getElementById('room-winter'), .8);
    quietSnow(doc.getElementById('contact'), 1);
  }

  /* 10. 🎄 겨울 시즌: DOSTER 의 T 위에서 작은 눈사람이 만들어짐. 누르면 파스스 부서졌다가 조금 뒤 다시 만들어짐 */
  (function snowman() {
    if (!root.classList.contains('season-winter') || !heroContent) return;
    var SM_Y = 38, SM_H = 104;                     // 그림 범위 (SVG 좌표 y 38 ~ 142). 발(눈덩이 아래)은 y 138
    var title = heroContent.querySelector('.hero-title');
    if (!title || !title.firstChild || title.firstChild.nodeType !== 3) return;
    var btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'snowman';
    btn.setAttribute('aria-label', 'A snowman on the letter T. Tap to knock it over.');
    btn.innerHTML =
      '<svg viewBox="0 ' + SM_Y + ' 100 ' + SM_H + '" aria-hidden="true" focusable="false">' +
        '<defs>' +
          '<radialGradient id="sm-snow" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f3f0ea"/><stop offset="1" stop-color="#c9ccd6"/></radialGradient>' +
        '</defs>' +
        '<g class="sm-body">' +
          '<ellipse class="sm-shadow" cx="50" cy="139" rx="31" ry="3" fill="rgba(0,0,0,.28)"/>' +
          '<g class="sm-part sm-base"><circle cx="50" cy="108" r="30" fill="url(#sm-snow)"/>' +
            '<circle cx="50" cy="94" r="2.2" fill="#1c1714"/><circle cx="50" cy="103" r="2.2" fill="#1c1714"/><circle cx="50" cy="112" r="2.2" fill="#1c1714"/></g>' +
          '<g class="sm-part sm-arms" stroke="#5a3a24" stroke-width="2.6" stroke-linecap="round" fill="none">' +
            '<path d="M22 98 L6 84 M11 88 L7 80"/><path d="M78 98 L94 82 M89 86 L95 89"/></g>' +
          '<g class="sm-part sm-head"><circle cx="50" cy="62" r="19" fill="url(#sm-snow)"/>' +
            '<g class="sm-eyes"><circle cx="43.5" cy="57" r="2.3" fill="#1c1714"/><circle cx="56.5" cy="57" r="2.3" fill="#1c1714"/></g>' +
            '<path d="M50 62 L68 65 L50 67.5 Z" fill="#e8742c"/>' +
            '<g fill="#1c1714"><circle cx="42" cy="69" r="1.2"/><circle cx="46" cy="71.6" r="1.2"/><circle cx="54" cy="71.6" r="1.2"/><circle cx="58" cy="69" r="1.2"/></g></g>' +
          '<g class="sm-part sm-scarf"><path d="M32 77 C42 84 58 84 68 77 L69 83 C58 90 42 90 31 83 Z" fill="#b3262d"/>' +
            '<path d="M58 84 L64 102 L56 102 L53 86 Z" fill="#9c1f26"/></g>' +
        '</g>' +
      '</svg>' +
      '<span class="sm-say" aria-hidden="true">hey! stop!!</span>';
    heroContent.appendChild(btn);

    // 글자 위에 쌓이는 눈 (9-2). 눈사람은 쌓인 눈 위에 서 있도록 조금씩 올라감
    var cap = snowCap(title);
    function lift() {
      if (!cap) return;
      btn.style.marginTop = (-(cap.heightAt(btn.offsetLeft + btn.offsetWidth / 2 - title.offsetLeft) * .7)).toFixed(1) + 'px';
    }
    if (cap) cap.onDraw = lift;

    var kicker = heroContent.querySelector('.hero-kicker');
    function place() {
      title.style.marginTop = '';
      var box = measure();
      if (kicker) {                                // 휴대폰처럼 윗줄 글(kicker)과 겹치면 DOSTER 를 그만큼 아래로 띄움
        var kr = doc.createRange(); kr.selectNodeContents(kicker);
        var kl = kicker.offsetLeft, kRight = kl + kr.getBoundingClientRect().width, kBottom = kicker.offsetTop + kicker.offsetHeight;
        if (box.left < kRight && box.left + box.w > kl && kBottom > box.top - 6) {
          title.style.marginTop = Math.ceil(kBottom - box.top + 10) + 'px';
          box = measure();
        }
      }
      btn.style.width = box.w.toFixed(1) + 'px'; btn.style.height = box.h.toFixed(1) + 'px';
      btn.style.left = box.left.toFixed(1) + 'px'; btn.style.top = box.top.toFixed(1) + 'px';
      btn.style.setProperty('--sm-h', box.h.toFixed(1) + 'px');
      if (cap) cap.layout();
    }
    function measure() {                           // T 글자의 윗면(가로획) 가운데에 눈사람 발이 닿게
      var cs = getComputedStyle(title), size = parseFloat(cs.fontSize) || 80;
      var lh = parseFloat(cs.lineHeight) || size * .78;
      var capTop = size * .03;                     // 측정이 안 되는 브라우저용 대략값
      try {
        var c = doc.createElement('canvas').getContext('2d');
        c.font = cs.fontWeight + ' ' + size + 'px ' + cs.fontFamily;
        var m = c.measureText('T');
        if (m.fontBoundingBoxAscent && m.actualBoundingBoxAscent) {
          capTop = (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent - m.actualBoundingBoxAscent;
        }
      } catch (e) {}
      var r = doc.createRange(); r.setStart(title.firstChild, 3); r.setEnd(title.firstChild, 4);
      var tr = r.getBoundingClientRect(), ttl = title.getBoundingClientRect();
      var cx = title.offsetLeft + (tr.left - ttl.left) + tr.width / 2 + size * .03;
      var h = size * (window.innerWidth < 600 ? .6 : .36), w = h * 100 / SM_H;   // 글자 높이의 반쯤 (휴대폰은 글자가 작아서 조금 더 크게)
      return { w: w, h: h, left: cx - w / 2, top: title.offsetTop + capTop - h * ((138 - SM_Y) / SM_H) };   // 발(y=138)이 글자 윗면에 닿도록
    }
    place();
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(place);
    window.addEventListener('resize', place, { passive: true });

    function build() {
      btn.classList.remove('is-building', 'is-built'); void btn.offsetWidth;
      btn.classList.add(reduceMotion ? 'is-built' : 'is-building');
    }
    if (reduceMotion) { build(); if (cap) cap.grow(0); }
    else {
      setTimeout(build, 2300);                     // DOSTER 글자가 다 올라온 뒤 만들기 시작
      setTimeout(sfx.load, 3500);                  // 효과음 미리 받아 두기
      setTimeout(function () { if (cap) cap.grow(30000); }, 2000);
    }

    // 누르면: 눈사람 모양 그대로 눈가루로 흩어져 떨어짐 → 5초쯤 뒤 다시 만들어짐
    var PARTS = [                                  // [x, y, 반지름, 색] (SVG 좌표). 눈덩이 둘 + 목도리·당근 코·단추 조금
      [50, 108, 30, '#f6f3ee'], [50, 62, 19, '#f6f3ee'],
      [50, 82, 10, '#b3262d', .04], [59, 65, 3, '#e8742c', .012], [50, 103, 7, '#1c1714', .01]
    ];
    var down = false;
    function crumble() {
      var w = btn.offsetWidth, h = btn.offsetHeight, k = h / SM_H;
      var cv = doc.createElement('canvas'), W = w * 3, H = h * 1.9, ox = w, oy = h * .3;   // 눈사람보다 넓게: 옆과 아래로 흩어짐
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.className = 'sm-dust'; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.style.left = -ox + 'px'; cv.style.top = -oy + 'px';
      btn.appendChild(cv);
      var g = cv.getContext('2d'); if (!g) { cv.remove(); return; }
      var floor = oy + (138 - SM_Y) * k, bits = [], count = Math.round(clamp(w * 4, 90, 420));
      PARTS.forEach(function (pt, pi) {
        var n = pi < 2 ? Math.round(count * pt[2] * pt[2] / 1666) : Math.max(2, Math.round(count * pt[4]));
        for (var i = 0; i < n; i++) {
          var a = Math.random() * 6.2832, d = Math.sqrt(Math.random()) * pt[2];
          var x = ox + (pt[0] + Math.cos(a) * d) * k, y = oy + (pt[1] - SM_Y + Math.sin(a) * d) * k;
          var cx = ox + 50 * k, cy = oy + (pt[1] - SM_Y) * k;
          bits.push({ x: x, y: y, vx: (x - cx) * (1.2 + Math.random() * 2.2) + (Math.random() - .5) * 30 * k,
                      vy: (y - cy) * (.6 + Math.random()) - (20 + Math.random() * 60) * k,
                      r: (.5 + Math.random() * 1.3) * Math.max(1, k * 1.6), c: pt[3], life: .9 + Math.random() * .8, t: 0 });
        }
      });
      var last = 0;
      (function tick(now) {
        var dt = last ? Math.min((now - last) / 1000, .05) : 0; last = now;
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        var alive = 0;
        bits.forEach(function (b) {
          b.t += dt; if (b.t >= b.life) return; alive++;
          b.vy += 420 * k * dt; b.vx *= 1 - 1.6 * dt;
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.y > floor && Math.abs(b.x - (ox + 50 * k)) < 40 * k && b.vy > 0) { b.y = floor; b.vy *= -.25; b.vx *= .6; }   // T 윗면에 살짝 튀며 쌓임
          g.globalAlpha = Math.min(1, (b.life - b.t) * 2.2);
          g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 6.2832); g.fill();
        });
        if (alive) requestAnimationFrame(tick); else cv.remove();
      })(performance.now());
    }
    var breaks = 0, sayTimer = 0;
    function say() {                               // 5번 넘게 부수면 다시 만들어진 눈사람이 한마디
      btn.classList.remove('is-saying'); void btn.offsetWidth;
      btn.classList.add('is-saying');
      clearTimeout(sayTimer);
      sayTimer = setTimeout(function () { btn.classList.remove('is-saying'); }, 2600);
    }
    btn.addEventListener('pointerdown', sfx.wake);   // 첫 클릭에도 소리가 나도록 미리 깨움
    btn.addEventListener('click', function () {
      sfx.wake();
      if (down || !(btn.classList.contains('is-building') || btn.classList.contains('is-built'))) return;
      down = true; breaks++;
      sfx.play('snow');
      if (!reduceMotion) crumble();
      clearTimeout(sayTimer);
      btn.classList.remove('is-building', 'is-built', 'is-saying');   // 눈사람 모양은 바로 사라지고 눈가루만 남음
      setTimeout(function () {
        down = false; build();
        if (breaks >= 5) setTimeout(function () { if (!down) say(); }, reduceMotion ? 200 : 2800);
      }, 4500 + Math.random() * 1500);
    });
  })();

  /* 11. 🎄 겨울 시즌: 가끔 루돌프가 끄는 썰매를 탄 산타가 첫 화면 하늘을 지나감 ('움직임 줄이기' 설정이면 안 나옴) */
  (function santa() {
    if (!root.classList.contains('season-winter') || reduceMotion || !hero) return;
    var deer = function (x, y, k) {
      return '<g class="sl-deer" style="--k:' + k + '"><use href="#sl-deer" x="' + x + '" y="' + y + '" width="71" height="55"/></g>';
    };
    var el = doc.createElement('div');
    el.className = 'santa';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<svg viewBox="0 0 320 96" focusable="false">' +
        '<defs>' +
          '<symbol id="sl-deer" viewBox="0 -8 62 48">' +
            '<path d="M12 18 C14 13 22 12 30 13 C36 13.5 40 14 42 16 L44 12 C45 9 47 6 50 5 L54 5 C56 6 58 7 59 8.5 C59.5 10 58 10.8 56 10.8 L53 11 C51 13 49 17 46 21 C44 24 40 25 36 25 L20 25 C16 25 12 23 12 18 Z"/>' +
            '<path d="M49 6 L46 3 L50 4.5 Z M12.5 17 L7 13.5 L9.5 19.5 Z"/>' +
            '<path d="M50 5 C49 1 47 -2 44 -4 M47.5 0 C46 -1 44.5 -.5 43 1 M46 -2.5 L45.5 -7 M52.5 4.5 C53 0 55 -3 57.5 -5 M54.2 0 L57.5 -1" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>' +
            '<path d="M40 23 L48 29 L52 27.5 M37 24 L44 31.5 L48 31 M18 23 L9 27 L5.5 25.5 M21 24 L12 31 L8.5 31" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
          '</symbol>' +
          '<radialGradient id="sl-nose"><stop offset="0" stop-color="#ff5a3c" stop-opacity=".9"/><stop offset="1" stop-color="#ff3b2f" stop-opacity="0"/></radialGradient>' +
        '</defs>' +
        '<g class="sl-trail" fill="#ffe0a8"><circle cx="6" cy="70" r="1.4"/><circle cx="-4" cy="64" r="1"/><circle cx="-14" cy="74" r="1.2"/><circle cx="-24" cy="67" r=".9"/></g>' +
        '<g class="sl-all" fill="currentColor">' +
          '<path d="M24 52 C20 38 30 30 39 34 C45 38 44 48 40 54 Z"/>' +
          '<path d="M46 56 C43 43 47 33 57 32 C67 33 71 43 69 56 Z"/>' +
          '<circle cx="58" cy="26" r="6"/>' +
          '<path d="M52 23 C53 14 61 11 69 16 L74 23 C68 19 63 20 64 24 Z"/><circle cx="75" cy="24" r="2.6"/>' +
          '<path d="M18 46 C18 40 24 38 30 40 L36 56 L84 56 C90 56 94 52 96 46 L101 46 C100 58 93 66 83 66 L34 66 C24 66 18 58 18 46 Z"/>' +
          '<path d="M30 66 L30 75 M78 66 L78 75 M12 76 L90 76 C99 76 103 70 101 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M64 42 L80 40" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
          '<path d="M80 40 C110 48 130 50 150 49 C172 47 192 43 212 42 C234 40 254 37 274 35" fill="none" stroke="currentColor" stroke-width=".9" opacity=".8"/>' +
          deer(104, 28, 0) + deer(166, 22, 1) + deer(228, 16, 2) +
        '</g>' +
        '<circle class="sl-glow" cx="295.5" cy="35" r="10" fill="url(#sl-nose)"/>' +
        '<circle cx="295.5" cy="35" r="2.2" fill="#ff3b2f"/>' +
      '</svg>';
    hero.insertBefore(el, hero.querySelector('canvas.snow') || hero.querySelector('.hero-content'));
    // 썰매 전체가 아니라 마지막 루돌프의 코만 따로 움직이므로 코도 같은 박자로 흔들리게 묶음
    var last = el.querySelectorAll('.sl-deer')[2], nose = el.querySelectorAll('svg > circle');
    if (last) nose.forEach(function (n) { last.appendChild(n); });

    // 날아가는 건 JS 로 (잡고 흔들 수 있게). 잡고 흔들면 선물을 떨어뜨리고, 선물을 누르면 열리면서 사진 한 장이 랜덤으로 나옴
    var visible = true, timer = 0, raf = 0, st = null, held = null, fLast = 0;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(hero);
    function apply() { el.style.transform = 'translate3d(' + st.x.toFixed(1) + 'px,' + st.y.toFixed(1) + 'px,0)'; }
    function fly() {
      if (!visible || doc.hidden || st) { timer = setTimeout(fly, 5000); return; }
      var hw = hero.clientWidth, hh = hero.clientHeight, w = el.offsetWidth || 240, dur = hw < 900 ? 8 : 11;
      st = { x: -w * 1.1, y: hh * (.18 + Math.random() * .22), vx: (hw + w * 2.2) / dur, vy: -90 / dur, gifts: 0 };
      el.classList.add('is-flying'); apply();
      fLast = 0; raf = requestAnimationFrame(tick);
    }
    function tick(now) {
      raf = 0; if (!st) return;
      var dt = fLast ? Math.min((now - fLast) / 1000, .05) : 0; fLast = now;
      if (!held) { st.x += st.vx * dt; st.y += st.vy * dt; apply(); }
      if (!held && st.x > hero.clientWidth + 20) { land(); return; }
      raf = requestAnimationFrame(tick);
    }
    function land() {                              // 오른쪽 끝으로 사라짐 → 25~50초 뒤 다시
      st = null; el.classList.remove('is-flying', 'is-held');
      timer = setTimeout(fly, 25000 + Math.random() * 25000);
    }
    timer = setTimeout(fly, 7000);                 // 처음엔 7초 뒤

    function heroXY(e) { var r = hero.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    el.addEventListener('pointerdown', function (e) {
      if (!st || held) return;
      sfx.wake();
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      var p = heroXY(e);
      held = { id: e.pointerId, dx: p.x - st.x, dy: p.y - st.y, px: e.clientX, py: e.clientY, dir: 0, run: 0, flips: 0, at: 0, vx: 0, vy: 0, t: performance.now() };
      el.classList.add('is-held');
    });
    el.addEventListener('pointermove', function (e) {
      if (!held || e.pointerId !== held.id) return;
      var p = heroXY(e), now = performance.now(), dt = Math.max(1, now - held.t) / 1000;
      st.x = p.x - held.dx; st.y = p.y - held.dy; apply();
      var mx = e.clientX - held.px, my = e.clientY - held.py;
      held.vx = mx / dt; held.vy = my / dt; held.px = e.clientX; held.py = e.clientY; held.t = now;
      var v = Math.abs(mx) >= Math.abs(my) ? mx : my;   // 주로 움직인 방향으로 흔들림 판단
      if (Math.abs(v) > 1) {
        var sgn = v > 0 ? 1 : -1;
        if (held.dir && sgn !== held.dir) {        // 방향이 바뀜 = 한 번 흔듦 (조금이라도 움직였을 때만)
          if (held.run > 10) { if (now - held.at > 700) held.flips = 0; held.flips++; held.at = now; }
          held.run = 0;
        }
        held.dir = sgn; held.run += Math.abs(v);
        if (held.flips >= 4) { held.flips = 0; dropGift(); }
      }
    });
    function release(e) {
      if (!held || (e && e.pointerId !== held.id)) return;
      held = null; el.classList.remove('is-held');
      if (st) { var hw = hero.clientWidth, dur = hw < 900 ? 8 : 11; st.vx = (hw + el.offsetWidth * 2.2) / dur; st.vy = -90 / dur; }
    }
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);

    // 선물: 썰매에서 떨어져 첫 화면 바닥(모래사장)에 툭 떨어짐
    var gifts = [], gRaf = 0, gLast = 0;
    var WRAP = [['#b3262d', '#e8c46a'], ['#1f5a3f', '#e8c46a'], ['#efe9dc', '#b3262d'], ['#2b3a67', '#e8c46a']];
    function dropGift() {
      if (!st || st.gifts >= 3 || gifts.length >= 6) return;
      st.gifts++;
      var w = el.offsetWidth, hh = hero.clientHeight, size = Math.round(clamp(w * .12, 26, 42)), c = WRAP[Math.floor(Math.random() * WRAP.length)];
      var b = doc.createElement('button');
      b.type = 'button'; b.className = 'gift'; b.setAttribute('aria-label', 'Open the present');
      b.style.width = b.style.height = size + 'px';
      b.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
        '<rect x="6" y="17" width="28" height="20" rx="1.5" fill="' + c[0] + '"/><rect x="18" y="17" width="4" height="20" fill="' + c[1] + '"/>' +
        '<rect x="6" y="17" width="28" height="3" fill="rgba(0,0,0,.18)"/>' +
        '<g class="g-lid"><rect x="4" y="11" width="32" height="7" rx="1.5" fill="' + c[0] + '"/><rect x="18" y="11" width="4" height="7" fill="' + c[1] + '"/>' +
        '<path d="M20 11 C16 4 9 5 11 9 C12 11 16 11 20 11 Z M20 11 C24 4 31 5 29 9 C28 11 24 11 20 11 Z" fill="' + c[1] + '"/></g>' +
        '<g class="g-spark" fill="#ffe0a8"><circle cx="20" cy="6" r="1.4"/><circle cx="9" cy="10" r="1"/><circle cx="31" cy="9" r="1.1"/><circle cx="14" cy="2" r=".9"/><circle cx="27" cy="2" r=".9"/></g>' +
        '</svg>';
      hero.appendChild(b);
      var o = { el: b, size: size, x: st.x + w * (58 / 320) - size / 2, y: st.y + w * (54 / 320) - size / 2,
                vx: (held ? held.vx * .35 : st.vx * .6) + (Math.random() - .5) * 120, vy: (held ? held.vy * .35 : 0) - 120 - Math.random() * 80,
                rot: 0, vr: (Math.random() - .5) * 300, floor: hh - size - hh * (.015 + Math.random() * .045), bounced: 0, done: false };
      o.vx = clamp(o.vx, -500, 500); o.vy = clamp(o.vy, -700, 500);
      gifts.push(o);
      b.addEventListener('click', function () { openGift(o); });
      if (!gRaf) { gLast = 0; gRaf = requestAnimationFrame(gTick); }
    }
    function gTick(now) {
      gRaf = 0;
      var dt = gLast ? Math.min((now - gLast) / 1000, .05) : 0; gLast = now;
      var hw = hero.clientWidth, moving = false;
      gifts.forEach(function (o) {
        if (o.done) return;
        if (o.settle) {                            // 바닥에 닿으면 똑바로 서도록 살짝 흔들리며 돌아옴
          o.rot += (0 - o.rot) * Math.min(1, dt * 9);
          if (Math.abs(o.rot) < .5) { o.rot = 0; o.done = true; }
        } else {
        o.vy += 1500 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt;
        if (o.x < 4) { o.x = 4; o.vx = Math.abs(o.vx) * .4; }
        if (o.x > hw - o.size - 4) { o.x = hw - o.size - 4; o.vx = -Math.abs(o.vx) * .4; }
        if (o.y >= o.floor) {
          o.y = o.floor;
          if (o.vy > 160) sfx.play('fall', o.bounced ? .45 : 1);   // 툭 (튕길 때는 작게)
          if (o.bounced < 2 && o.vy > 160) { o.vy *= -.32; o.vx *= .55; o.vr *= .4; o.bounced++; }
          else { o.vy = 0; o.vx = 0; o.vr = 0; o.rot = ((o.rot % 360) + 540) % 360 - 180; o.settle = true; }
        }
        }
        o.el.style.transform = 'translate3d(' + o.x.toFixed(1) + 'px,' + o.y.toFixed(1) + 'px,0) rotate(' + o.rot.toFixed(1) + 'deg)';
        if (!o.done) moving = true;
      });
      if (moving) gRaf = requestAnimationFrame(gTick);
    }
    function openGift(o) {
      if (o.opened) return; o.opened = true;
      o.el.classList.add('is-open');
      setTimeout(function () { if (window.dosterOpenRandomPhoto) window.dosterOpenRandomPhoto(); }, 520);
      setTimeout(function () { o.el.remove(); gifts.splice(gifts.indexOf(o), 1); }, 1100);
    }
  })();

  /* 12. 🎄 겨울 시즌: 테마 음악 (도현이 오케스트라로 편곡한 Ditto 크리스마스 버전)
         배경에 잔잔하게 깔리도록: 작은 볼륨 + 고음을 살짝 눌러 부드럽게 + 6초에 걸쳐 천천히 들어옴.
         자동 재생 없음. 상단 메뉴의 'Sound' 를 눌러야 받기 시작. 다른 탭으로 가면 조용히 멈췄다가 돌아오면 다시 */
  (function music() {
    if (!root.classList.contains('season-winter')) return;
    var SRC = 'audio/ditto-christmas.mp3', NAME = 'Ditto, Christmas orchestral arrangement by DOSTER';
    var VOL = .08, IN = 6, OUT = 1.4;              // 볼륨(0~1, 작게: 배경에 은은하게), 들어오는/나가는 시간(초)
    var b = doc.querySelector('#site-header .tune');   // 버튼은 index.html·apps.html 상단 메뉴에 있음 (메뉴와 같이 처음부터 보이게)
    if (!b) return;
    var a = null, ac = null, gain = null, on = false, credited = false, stopT = 0, fadeT = 0;
    function set(v) {
      on = v; b.classList.toggle('is-on', v); b.setAttribute('aria-pressed', v ? 'true' : 'false');
      b.setAttribute('aria-label', 'Sound: ' + NAME);
    }
    function setup() {
      a = new Audio(SRC); a.loop = true; a.preload = 'auto';
      a.addEventListener('error', function () { set(false); });
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { a.volume = 0; return; }
      try {                                         // 아이폰은 audio.volume 이 안 먹어서 Web Audio 로 볼륨을 조절
        ac = new AC();
        var src = ac.createMediaElementSource(a), soft = ac.createBiquadFilter();
        soft.type = 'highshelf'; soft.frequency.value = 4000; soft.gain.value = -6;   // 고음을 살짝 눌러 멀리서 들리듯
        gain = ac.createGain(); gain.gain.value = 0;
        src.connect(soft); soft.connect(gain); gain.connect(ac.destination);
      } catch (e) { ac = gain = null; a.volume = 0; }
    }
    function ramp(to, sec) {
      clearTimeout(stopT); clearInterval(fadeT);
      if (gain) {
        var now = ac.currentTime, g = gain.gain;
        g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(to, now + sec);
      } else {
        var from = a.volume, t0 = performance.now();
        fadeT = setInterval(function () {
          var u = Math.min(1, (performance.now() - t0) / (sec * 1000));
          try { a.volume = from + (to - from) * u; } catch (e) {}
          if (u >= 1) clearInterval(fadeT);
        }, 50);
      }
    }
    function play() {
      if (ac && ac.state === 'suspended') ac.resume();
      var p = a.play(); if (p && p.catch) p.catch(function () { set(false); });
      ramp(VOL, IN);
    }
    function stop(sec) { ramp(0, sec); stopT = setTimeout(function () { a.pause(); }, sec * 1000 + 50); }
    set(false);
    b.addEventListener('click', function () {
      if (!a) setup();
      set(!on);
      if (on) {
        play();
        if (!credited) {                            // 처음 켤 때만 곡 이름을 잠깐 보여줌 (영화 크레딧처럼)
          credited = true; b.classList.add('is-credit');
          setTimeout(function () { b.classList.remove('is-credit'); }, 4800);
        }
      } else stop(OUT);
    });
    doc.addEventListener('visibilitychange', function () {
      if (!a || !on) return;
      if (doc.hidden) stop(.4); else play();
    });

    // 다른 페이지(Apps ↔ 메인)로 넘어가도 음악이 이어지도록: 켜 둔 상태와 재생 위치를 기억했다가 다음 페이지에서 이어 틂.
    // 브라우저가 자동 재생을 막으면 꺼진 채로 두었다가, 화면을 처음 누르는 순간 이어서 나옴
    var KEY = 'doster-sound';
    window.addEventListener('pagehide', function () {
      try { sessionStorage.setItem(KEY, JSON.stringify({ on: on, t: a ? a.currentTime : 0 })); } catch (e) {}
    });
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (saved && saved.on) {
      credited = true;                              // 곡 이름은 처음 켤 때만
      setup();
      try { a.currentTime = saved.t || 0; } catch (e) {}
      set(true);
      var p0 = a.play();
      var blocked = function () {
        set(false); a.pause();
        function resume(e) {
          doc.removeEventListener('pointerdown', resume, true); doc.removeEventListener('keydown', resume, true);
          if (!on && !(e.target.closest && e.target.closest('.tune'))) { set(true); play(); }
        }
        doc.addEventListener('pointerdown', resume, true); doc.addEventListener('keydown', resume, true);
      };
      if (p0 && p0.then) p0.then(function () {
        if (ac && ac.state === 'suspended') ac.resume().catch(function () {});
        setTimeout(function () { if (ac && ac.state !== 'running') blocked(); else ramp(VOL, 2.5); }, 300);
      }, blocked);
      else ramp(VOL, 2.5);
    }
  })();

  /* 13. 🎄 겨울 시즌: 맨 아래(Contact 끝)에 천천히 도는 아스키 크리스마스 트리 + 그걸 그리는 코드
         트리·선물·바닥은 3D 점들 → 글자 칸에 투영 → 가장 앞의 점만 남김(z-buffer) → 빛 세기에 맞는 글자로.
         화면에 보일 때만 움직임. 누르면 처음부터 다시 자람 */
  (function asciiTree() {
    if (!root.classList.contains('season-winter')) return;
    var contact = doc.getElementById('contact'), footer = contact && contact.querySelector('.site-footer');
    if (!footer || !window.Float32Array) return;
    function k(s) { return '<span class="k">' + s + '</span>'; }
    function f(s) { return '<span class="f">' + s + '</span>'; }
    function n(s) { return '<span class="n">' + s + '</span>'; }
    function v(s) { return '<span class="v">' + s + '</span>'; }
    function c(s) { return '<span class="c">' + s + '</span>'; }
    var CODE = [
      k('function') + ' ' + f('render') + '(t) {',
      '  ' + k('const') + ' rot = t * ' + v('SPIN') + ';',
      '  zbuf.' + f('fill') + '(' + v('Infinity') + ');',
      '  ' + k('for') + ' (' + k('const') + ' p ' + k('of') + ' scene.points) {',
      '    ' + k('if') + ' (p.born &gt; t) ' + k('continue') + ';  ' + c('// growing'),
      '    ' + k('const') + ' [col, row, z] = ' + f('project') + '(p, rot);',
      '    ' + k('if') + ' (z &gt;= zbuf[row][col]) ' + k('continue') + ';',
      '    zbuf[row][col] = z;  ' + c('// nearest wins'),
      '    ' + k('const') + ' lit = ' + n('0.14') + ' + ' + n('0.86') + ' * ' + f('light') + '(p, rot);',
      '    grid[row][col] = ' + v('RAMP') + '[lit * p.ao * ' + n('8') + ' | ' + n('0') + '];',
      '  }',
      '  ' + f('draw') + '(grid);',
      '  ' + f('glow') + '(scene.bulbs, t);',
      '  ' + f('star') + '(top, t - ' + v('T_STAR') + ');',
      '  ' + f('requestAnimationFrame') + '(render);',
      '}'
    ];
    var box = doc.createElement('div'), host = contact.querySelector('.contact-title');
    host = host && host.parentNode;                // LET'S MAKE SOMETHING. 옆 (휴대폰은 아래)
    box.className = 'xmas';
    box.innerHTML =
      '<figure class="xmas-win">' +
        '<canvas class="xmas-cv" role="img" aria-label="An ASCII Christmas tree made of characters, slowly turning, with twinkling lights and a star. Merry Christmas."></canvas>' +
        '<figcaption class="xmas-bar"><span class="xmas-file">christmas_tree.js</span><span class="xmas-stat"></span>' +
          '<span class="xmas-run"><i aria-hidden="true"></i><span class="xmas-state">running</span> <span class="xmas-fps"></span></span></figcaption>' +
        '<button class="xmas-toggle" type="button" aria-expanded="false" aria-controls="xmas-code"><span class="xmas-toggle-t">View code</span><span class="xmas-toggle-i" aria-hidden="true"></span></button>' +
        '<div class="xmas-fold" id="xmas-code"><div><pre class="xmas-code"><code>' + CODE.map(function (l) { return '<span class="ln">' + l + '</span>'; }).join('') + '</code></pre></div></div>' +
      '</figure>';
    if (host && host !== contact) {                // 제목 + 링크를 한 묶음(왼쪽)으로, 트리는 오른쪽
      var main = doc.createElement('div'); main.className = 'contact-main';
      while (host.firstChild) main.appendChild(host.firstChild);
      host.appendChild(main); host.appendChild(box); host.classList.add('has-xmas');
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    }
    else contact.insertBefore(box, footer);
    var cv = box.querySelector('.xmas-cv'), g = cv.getContext('2d');
    if (!g) { box.remove(); if (host) host.classList.remove('has-xmas'); return; }
    var toggle = box.querySelector('.xmas-toggle'), codeOpen = false;
    toggle.addEventListener('click', function () {   // 코드는 접어 두고, 누르면 펼침
      codeOpen = !codeOpen;
      box.classList.toggle('is-code', codeOpen);
      toggle.setAttribute('aria-expanded', codeOpen ? 'true' : 'false');
      toggle.firstChild.textContent = codeOpen ? 'Hide code' : 'View code';
    });
    var statEl = box.querySelector('.xmas-stat'), fpsEl = box.querySelector('.xmas-fps'), stateEl = box.querySelector('.xmas-state');
    var lines = box.querySelectorAll('.xmas-code .ln');
    var still = reduceMotion;

    // ── 장면: 점 하나 = [x, y, z, nx, ny, nz, 재료, 그늘(ao), 태어나는 시각] ──
    var RAMP = '.:-=+*#%@', SPIN = .32, T_STAR = 3.5, TIERS = 5, R0 = .43, LIGHTS = 140;
    var MATS = [[52, 140, 76], [236, 241, 250], [210, 56, 50], [56, 92, 204], [232, 224, 212], [240, 188, 70], [116, 76, 44]];
    function rnd() { return Math.random(); }
    function radius(y) { var fr = (y * TIERS) % 1; return R0 * (1 - y) * (.8 + .2 * (1 - fr)) + .012; }
    var pts = [];
    function add(x, y, z, nx, ny, nz, m, ao, born) {
      var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      pts.push(x, y, z, nx / l, ny / l, nz / l, m, ao, born);
    }
    for (var y = .03; y < 1; y += 1 / 64) {        // 나무: 5층으로 겹친 원뿔. 바늘잎처럼 반지름·방향을 조금씩 흔듦
      var r = radius(y), fr = (y * TIERS) % 1, cnt = Math.max(10, Math.round(250 * r / R0));
      for (var i = 0; i < cnt; i++) {
        var th = (i + rnd() * .7) / cnt * 6.2832, rj = r * (.88 + rnd() * .16);
        var ao = (.6 + .4 * (rj / r - .88) / .16) * (.62 + .38 * Math.pow(1 - fr, .7));
        add(Math.cos(th) * rj, y, Math.sin(th) * rj,
            Math.cos(th) + (rnd() - .5) * .6, .45 + fr * .3 + (rnd() - .5) * .5, Math.sin(th) + (rnd() - .5) * .6,
            rnd() < .05 ? 1 : 0, Math.min(1.05, ao + .12), .25 + y * 2.9 + rnd() * .25);
      }
    }
    for (var ty = -.03; ty < .04; ty += .012) for (i = 0; i < 40; i++) {   // 줄기
      var a0 = i / 40 * 6.2832; add(Math.cos(a0) * .05, ty, Math.sin(a0) * .05, Math.cos(a0), 0, Math.sin(a0), 6, .8, .1);
    }
    [[-.31, .12, .19, .15, .17, 2], [.05, -.31, .18, .17, .18, 3], [.32, .14, .16, .12, .18, 4]].forEach(function (p, bi) {   // 선물 상자 셋 + 금색 리본
      var cx = p[0], cz = p[1], w = p[2] / 2, hgt = p[3], d = p[4] / 2, st = .0105, born = T_STAR + .1 + bi * .22;
      function ribbon(x, z) { return Math.abs(x - cx) < w * .16 || Math.abs(z - cz) < d * .16 ? 5 : p[5]; }
      for (var x = -w; x <= w; x += st) for (var z = -d; z <= d; z += st) add(cx + x, hgt - .04, cz + z, 0, 1, 0, ribbon(cx + x, cz + z), 1, born);
      for (var yy = -.04; yy <= hgt - .04; yy += st) {
        for (x = -w; x <= w; x += st) { add(cx + x, yy, cz - d, 0, 0, -1, ribbon(cx + x, 99), .92, born); add(cx + x, yy, cz + d, 0, 0, 1, ribbon(cx + x, 99), .92, born); }
        for (z = -d; z <= d; z += st) { add(cx - w, yy, cz + z, -1, 0, 0, ribbon(99, cz + z), .92, born); add(cx + w, yy, cz + z, 1, 0, 0, ribbon(99, cz + z), .92, born); }
      }
    });
    var P = new Float32Array(pts); pts = null;
    var BULB_COLS = [[255, 226, 170], [255, 176, 84], [255, 84, 84], [255, 120, 196], [110, 160, 255], [180, 140, 255], [255, 226, 170]];
    var bulbs = [];
    for (i = 0; i < LIGHTS; i++) {                 // 전구 140개: 나선을 따라 감고 조금씩 흩뜨림
      var u = (i + .5) / LIGHTS, by = .06 + u * .86, bt = u * 6.2832 * 6.5 + (i % 3) * 2.1 + rnd() * .5, br = radius(by) * 1.02 + .012;
      bulbs.push({ x: Math.cos(bt) * br, y: by, z: Math.sin(bt) * br, c: i % BULB_COLS.length, ph: rnd() * 6.28, sp: 1.2 + rnd() * 2.4, born: .55 + by * 2.9 });
    }

    // ── 화면 크기에 맞춘 글자 칸 ──
    var COLS = 88, W = 0, H = 0, CW, CH, ROWS, dpr, S, CX, BY, D = 4, PITCH = .19, cp = Math.cos(PITCH), sp = Math.sin(PITCH);
    var SUN = (function () { var x = -.55, y = .58, z = -.62, l = Math.sqrt(x * x + y * y + z * z); return [x / l, y / l, z / l]; })();
    var atlas, AW, AH, zbuf, cell, lev, gZ, gCell, gLev, glows = [], starGlow, flakes = [];
    function sprite(rgb, size) {
      var s = doc.createElement('canvas'); s.width = s.height = size;
      var x = s.getContext('2d'), h = size / 2, gr = x.createRadialGradient(h, h, 0, h, h, h);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.12, 'rgba(' + rgb + ',.95)');
      gr.addColorStop(.4, 'rgba(' + rgb + ',.28)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.fillStyle = gr; x.fillRect(0, 0, size, size); return s;
    }
    function layout() {
      var w = cv.clientWidth; if (!w || w === W) return;
      W = w; H = Math.round(W * 1.1); cv.style.height = H + 'px';
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      CW = W / COLS; CH = CW * 1.62; ROWS = Math.floor(H / CH);
      S = W * .66; CX = W / 2; BY = H * .765;
      AW = Math.ceil(CW * dpr); AH = Math.ceil(CH * dpr);   // 글자 그림 묶음: 재료 7 × 밝기 9
      atlas = doc.createElement('canvas'); atlas.width = AW * 9; atlas.height = AH * MATS.length;
      var ax = atlas.getContext('2d');
      ax.font = '600 ' + (CH * dpr * .95).toFixed(1) + 'px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
      ax.textAlign = 'center'; ax.textBaseline = 'middle';
      MATS.forEach(function (m, mi) {
        for (var L = 0; L < 9; L++) {
          var t = L / 8, fct = .3 + .75 * t, hi = mi === 0 ? t * t * .45 : 0;   // 잎은 밝을수록 연두빛
          var rr = Math.min(255, m[0] * fct * (1 - hi) + 190 * hi), gg = Math.min(255, m[1] * fct * (1 - hi) + 235 * hi), bb = Math.min(255, m[2] * fct * (1 - hi) + 150 * hi);
          ax.fillStyle = 'rgb(' + (rr | 0) + ',' + (gg | 0) + ',' + (bb | 0) + ')';
          ax.fillText(RAMP[L], L * AW + AW / 2, mi * AH + AH / 2);
        }
      });
      var N = COLS * ROWS;
      zbuf = new Float32Array(N); cell = new Int8Array(N); lev = new Uint8Array(N);
      gZ = new Float32Array(N); gCell = new Int8Array(N); gLev = new Uint8Array(N);
      gZ.fill(Infinity); gCell.fill(-1);
      for (var x = -.62; x <= .62; x += .006) for (var z = -.62; z <= .62; z += .006) {   // 눈 덮인 바닥 (돌아도 모양이 같아서 한 번만 계산)
        var rr2 = x * x + z * z; if (rr2 > .62 * .62) continue;
        var px = proj(x, -.045, z); if (!px) continue;
        var id = px[1] * COLS + px[0];
        if (px[2] < gZ[id]) {
          gZ[id] = px[2]; gCell[id] = 1;
          var edge = Math.sqrt(rr2) / .62, noise = (Math.sin(x * 91 + z * 37) + Math.sin(x * 23 - z * 71)) * .5;
          gLev[id] = Math.max(0, Math.min(4, Math.round(2.6 - edge * 2.2 + noise + (rr2 < .2 ? -.6 : 0) - (px[2] < 0 ? 0 : .5))));
        }
      }
      glows = BULB_COLS.map(function (c) { return sprite(c.join(','), 64); });
      starGlow = sprite('255,206,120', 128);
      flakes = [];
      for (i = 0; i < 64; i++) flakes.push({ x: rnd() * W, y: rnd() * H, vy: H * (.018 + rnd() * .035), sw: 4 + rnd() * 10, ph: rnd() * 6.28, ch: '*+·.'[rnd() * 4 | 0], a: .2 + rnd() * .55 });
    }
    function proj(x, y, z) {                       // 0도에서의 투영 (바닥용)
      var sy = y * cp + z * sp, d = z * cp - y * sp, kk = D / (D + d);
      var col = (CX + x * S * kk) / CW | 0, row = (BY - sy * S * kk) / CH | 0;
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
      return [col, row, d];
    }

    // ── 그리기 ──
    var t = 0, raf = 0, last = 0, visible = false, seen = false, glyphs = 0, rot = 0;
    var fpsN = 0, fpsT = 0, fps = 0, uiT = 0, lineI = 0, lineT = 0;
    var year = (function () { var d = new Date(); return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); })();
    function render(dt) {
      rot = t * SPIN + .6;
      var c0 = Math.cos(rot), s0 = Math.sin(rot), i, id;
      zbuf.set(gZ); cell.set(gCell); lev.set(gLev);
      for (i = 0; i < P.length; i += 9) {
        if (P[i + 8] > t) continue;               // 아직 안 자람
        var x = P[i], y = P[i + 1], z = P[i + 2];
        var rx = x * c0 - z * s0, rz = x * s0 + z * c0;
        var sy = y * cp + rz * sp, d = rz * cp - y * sp, kk = D / (D + d);
        var col = (CX + rx * S * kk) / CW | 0, row = (BY - sy * S * kk) / CH | 0;
        if (col < 0 || col >= COLS || row < 0 || row >= ROWS) continue;
        id = row * COLS + col;
        if (d >= zbuf[id]) continue;              // 더 앞에 있는 점이 이김
        zbuf[id] = d;
        var nx = P[i + 3], ny = P[i + 4], nz = P[i + 5];
        var nrx = nx * c0 - nz * s0, nrz = nx * s0 + nz * c0;
        var lit = .14 + .86 * Math.max(0, nrx * SUN[0] + (ny * cp + nrz * sp) * SUN[1] + (nrz * cp - ny * sp) * SUN[2]);
        cell[id] = P[i + 6]; lev[id] = Math.min(8, Math.round(lit * P[i + 7] * 8));
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      // 떨어지는 눈 (글자)
      g.font = (CH * dpr * .9).toFixed(1) + 'px ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#f4f1ec';
      for (i = 0; i < flakes.length; i++) {
        var fl = flakes[i]; fl.y += fl.vy * dt; fl.ph += dt * .8;
        if (fl.y > H + 10) { fl.y = -10; fl.x = rnd() * W; }
        g.globalAlpha = fl.a; g.fillText(fl.ch, (fl.x + Math.sin(fl.ph) * fl.sw) * dpr, fl.y * dpr);
      }
      g.globalAlpha = 1; glyphs = 0;
      for (var row2 = 0; row2 < ROWS; row2++) {
        var oy = Math.round(row2 * CH * dpr);
        for (var col2 = 0; col2 < COLS; col2++) {
          id = row2 * COLS + col2; var m = cell[id]; if (m < 0) continue;
          g.drawImage(atlas, lev[id] * AW, m * AH, AW, AH, Math.round(col2 * CW * dpr), oy, AW, AH); glyphs++;
        }
      }
      // 빛: 전구 · 나선을 타고 내려오는 반짝임 · 별
      g.globalCompositeOperation = 'lighter';
      var cell2 = CW * dpr;
      for (i = 0; i < bulbs.length; i++) {
        var b = bulbs[i]; if (b.born > t) continue;
        var q = place(b.x, b.y, b.z, c0, s0); if (!q || q[2] > zbuf[q[3]] + .035) continue;
        var tw = still ? .85 : .55 + .45 * Math.sin(t * b.sp + b.ph), sz = cell2 * (3.2 + tw * 2.2);
        g.globalAlpha = .55 + .45 * tw; g.drawImage(glows[b.c], q[0] - sz / 2, q[1] - sz / 2, sz, sz);
      }
      if (!still && t > T_STAR) {
        var sp0 = ((t - T_STAR) % 5) / 5;
        for (var j = 0; j < 16; j++) {
          var s1 = sp0 - j * .006; if (s1 < 0) break;
          var cy = .95 - s1 * .88, ct = s1 * 6.2832 * 2.4 + 1.2, crr = radius(cy) * 1.07;
          var q2 = place(Math.cos(ct) * crr, cy, Math.sin(ct) * crr, c0, s0); if (!q2 || q2[2] > zbuf[q2[3]] + .05) continue;
          var a2 = (1 - j / 16), sz2 = cell2 * (4.6 * a2 + 1);
          g.globalAlpha = a2 * .9; g.drawImage(glows[0], q2[0] - sz2 / 2, q2[1] - sz2 / 2, sz2, sz2);
        }
      }
      if (t > T_STAR) {
        var st = Math.min(1, (t - T_STAR) / .6), pop = st < 1 ? 1 + Math.sin(st * Math.PI) * .5 : 1;
        var sx = CX * dpr, syy = (BY - (1.05 * cp) * S * (D / (D - 1.05 * sp))) * dpr, pulse = still ? 1 : .9 + .1 * Math.sin(t * 2.2);
        var big = cell2 * 16 * pop * pulse;
        g.globalAlpha = .85 * st; g.drawImage(starGlow, sx - big / 2, syy - big / 2, big, big);
        var ray = g.createLinearGradient(0, 0, 0, syy);
        ray.addColorStop(0, 'rgba(255,214,140,0)'); ray.addColorStop(1, 'rgba(255,214,140,.55)');
        g.globalAlpha = st; g.fillStyle = ray; g.fillRect(sx - dpr * .6, 0, dpr * 1.2, syy);
        var hr = g.createLinearGradient(sx - cell2 * 9, 0, sx + cell2 * 9, 0);
        hr.addColorStop(0, 'rgba(255,214,140,0)'); hr.addColorStop(.5, 'rgba(255,224,170,.7)'); hr.addColorStop(1, 'rgba(255,214,140,0)');
        g.fillStyle = hr; g.fillRect(sx - cell2 * 9, syy - dpr * .6, cell2 * 18, dpr * 1.2);
        g.globalCompositeOperation = 'source-over';
        g.save(); g.translate(sx, syy); g.rotate(still ? 0 : Math.sin(t * .8) * .08); g.scale(pop, pop);
        g.beginPath();
        for (j = 0; j < 10; j++) { var ang = -Math.PI / 2 + j * Math.PI / 5, rad = (j % 2 ? .42 : 1) * cell2 * 2.6; g.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad); }
        g.closePath(); g.fillStyle = '#ffd88a'; g.globalAlpha = st; g.fill();
        g.scale(.5, .5); g.fillStyle = '#fff6df'; g.fill(); g.restore();
      }
      // 글씨
      g.globalCompositeOperation = 'source-over';
      var ta = Math.max(0, Math.min(1, (t - T_STAR - .6) / 1.2));
      if (ta > 0) {
        var fs = Math.max(11, W * .03), msg = 'MERRY CHRISTMAS', gap = fs * 1.05;
        g.font = '500 ' + (fs * dpr).toFixed(1) + 'px ui-monospace, "SF Mono", Menlo, monospace';
        g.globalAlpha = ta; g.fillStyle = '#e8a85a';
        for (j = 0; j < msg.length; j++) g.fillText(msg[j], (CX + (j - (msg.length - 1) / 2) * gap) * dpr, H * .918 * dpr);
        g.font = (fs * .62 * dpr).toFixed(1) + 'px ui-monospace, Menlo, monospace'; g.fillStyle = 'rgba(232,168,90,.45)';
        g.fillText('— ' + String(year).split('').join(' ') + ' —', CX * dpr, H * .96 * dpr);
      }
      g.globalAlpha = 1;
    }
    function place(x, y, z, c0, s0) {             // 3D 점 → 화면 좌표 + 깊이 + 칸 번호
      var rx = x * c0 - z * s0, rz = x * s0 + z * c0;
      var sy = y * cp + rz * sp, d = rz * cp - y * sp, kk = D / (D + d);
      var px = CX + rx * S * kk, py = BY - sy * S * kk, col = px / CW | 0, row = py / CH | 0;
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
      return [px * dpr, py * dpr, d, row * COLS + col];
    }
    function ui(now) {
      statEl.textContent = 'rot ' + ((rot * 180 / Math.PI) % 360).toFixed(1) + '° · lights ' + LIGHTS + ' · glyphs ' + glyphs.toLocaleString('en-US');
      fpsEl.textContent = still ? '' : fps + ' fps';
      stateEl.textContent = still ? 'paused' : 'running';
    }
    function frame(now) {
      raf = 0;
      var dt = last ? Math.min((now - last) / 1000, .05) : 0; last = now;
      t += dt; render(dt);
      fpsN++; if (now - fpsT > 500) { fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsN = 0; fpsT = now; }
      if (now - uiT > 250) { uiT = now; ui(now); }
      if (codeOpen && now - lineT > 340) {                     // 지금 '실행 중'인 줄 표시
        lineT = now; lines[lineI].classList.remove('is-on');
        lineI = lineI >= 14 ? 1 : lineI + 1; if (lineI === 11 && Math.random() < .7) lineI = 4;
        lines[lineI].classList.add('is-on');
      }
      if (visible && !doc.hidden) raf = requestAnimationFrame(frame);
    }
    function start() { if (!still && !raf && visible && !doc.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
    function drawStill() { t = 9; render(0); ui(0); lines[8].classList.add('is-on'); }
    // PC: 트리 그림의 가운데(별 ~ 선물 상자)가 LET'S MAKE SOMETHING. 의 가운데와 같은 높이에 오도록 트리를 올림.
    // 코드를 펼쳐도 제목·트리 위치는 그대로 (창 크기가 바뀔 때만 다시 맞춤)
    var wide = window.matchMedia('(min-width: 900px)');
    function topIn(el, anc) { var y = 0; while (el && el !== anc) { y += el.offsetTop; el = el.offsetParent; } return y; }
    function align() {
      var title = main && main.querySelector('.contact-title');
      box.style.marginTop = '';
      if (title && wide.matches && H) {
        box.style.marginTop = '0px';
        var want = topIn(title, host) + title.offsetHeight / 2 - (topIn(cv, host) + H * .46);
        box.style.marginTop = Math.round(want) + 'px';
      }
      liftSnow();
    }
    // 배경 눈(9-3)이 Contact 내용 맨 위에서 시작하는데, PC 에서는 트리 창이 그보다 위로 올라가 있어
    // 트리 안의 눈과 글자 쪽 눈이 생기는 높이가 달랐음 → 배경 눈 시작점을 트리 창 위쪽에 맞춤 (휴대폰은 트리가 아래라 0)
    function liftSnow() {                          // offsetTop 기준이라 트리가 나타나는 움직임(translateY)과 상관없음
      if (!contact.classList.contains('has-amb-snow')) return;
      var lift = topIn(contact, null) + (parseFloat(getComputedStyle(contact).paddingTop) || 0) - topIn(cv, null);
      contact.style.setProperty('--snow-lift', Math.max(0, Math.round(lift)) + 'px');
    }
    layout(); align();
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(align);
    if (still) drawStill();
    window.addEventListener('resize', function () { var w0 = W; layout(); align(); if (W !== w0 && (still || !raf)) { if (still) drawStill(); else render(0); } }, { passive: true });
    doc.addEventListener('visibilitychange', start);
    cv.addEventListener('click', function () { if (!still) { t = 0; start(); } });   // 누르면 처음부터 다시 자람
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        visible = en[0].isIntersecting;
        if (visible && !seen) { seen = true; box.classList.add('is-in'); }
        start();
      }, { rootMargin: '80px 0px' }).observe(box);
    } else { visible = true; box.classList.add('is-in'); start(); }
  })();

  /* 14. 🎄 겨울 시즌: 맨 아래 LET'S MAKE SOMETHING. 위에도 첫 화면처럼 눈이 쌓임 (9-2). 화면에 들어오면 천천히 */
  (function contactSnowCap() {
    if (!root.classList.contains('season-winter')) return;
    var title = doc.querySelector('.contact-title'), cap = snowCap(title);
    if (!cap) return;
    cap.layout();
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(cap.layout);
    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(cap.layout, 120); }, { passive: true });
    if (reduceMotion || !('IntersectionObserver' in window)) { cap.grow(0); return; }
    var io = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) return;
      io.disconnect(); setTimeout(function () { cap.grow(20000); }, 900);
    }, { threshold: .4 });
    io.observe(title);
  })();

  /* 8. 푸터 연도 자동 */
  var year = doc.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

})();
