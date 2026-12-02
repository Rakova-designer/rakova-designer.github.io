/* Портфолио — Надежда Ракова
   1) масштаб макета: 1rem = 100px при ширине 1920px
   2) бесконечная карусель
   3) видео-креативы: на десктопе — по наведению, на телефоне — в зоне видимости
   4) появление блоков при прокрутке
   5) плеер по нажатию (Rutube)
   6) мобильное меню

   Активный пункт меню не вычисляется: каждый кейс — отдельная страница,
   класс is-active проставлен в разметке.                                   */

(function () {
  'use strict';

  var DESIGN_WIDTH = 1920;
  var MOBILE_BREAKPOINT = 1200;
  var root = document.documentElement;
  var hasObserver = 'IntersectionObserver' in window;

  /* ---------------------------------------------------------------- масштаб */

  function applyScale() {
    // clientWidth, а не 100vw — чтобы вертикальный скроллбар не давал переполнение
    var width = root.clientWidth;
    if (width > MOBILE_BREAKPOINT) {
      root.style.fontSize = (width / DESIGN_WIDTH) * 100 + 'px';
    } else {
      root.style.fontSize = '';
    }
  }

  applyScale();
  window.addEventListener('resize', applyScale);
  window.addEventListener('orientationchange', applyScale);

  /* -------------------------------------------- бесконечная карусель */

  // Листание пальцем, тачпадом и клавиатурой даёт сам браузер (scroll-snap).
  // Скрипт делает ленту бесконечной и добавляет навигацию мышью.
  //
  // Бесконечность: перед карточками и после них ставится по полной копии набора.
  // Когда лента останавливается на копии, прокрутка незаметно переносится на
  // такую же карточку в оригинальном наборе — содержимое одинаковое, скачка
  // не видно. Секция стоит до видео-креативов намеренно: ролики в копиях
  // должны попасть в общий список видео и так же играть в зоне видимости.
  Array.prototype.forEach.call(document.querySelectorAll('.carousel'), function (carousel) {
    var viewport = carousel.querySelector('.carousel__viewport');
    var track = carousel.querySelector('.carousel__track');
    var cursor = carousel.querySelector('.carousel__cursor');
    if (!viewport || !track || !track.children.length) { return; }

    // При прокрутке кольцо затухает в координатах курсора и не едет вместе с лентой.
    if (cursor) { document.body.appendChild(cursor); }

    var originals = Array.prototype.slice.call(track.children);
    var count = originals.length;

    function copySet() {
      var set = document.createDocumentFragment();
      originals.forEach(function (card) {
        var copy = card.cloneNode(true);
        copy.setAttribute('aria-hidden', 'true'); // скринридеру хватит оригиналов
        copy.setAttribute('data-clone', '');
        set.appendChild(copy);
      });
      return set;
    }

    track.insertBefore(copySet(), track.firstChild);
    track.appendChild(copySet());

    // [копии][оригиналы][копии] — оригиналы занимают индексы count .. 2*count-1
    var cards = Array.prototype.slice.call(track.children);
    var drag = null;
    var current = null;
    var videoStops = new Map();
    var fadingPosters = new Set();
    var wrapPending = false;

    // Обложка остаётся отдельным слоем, пока браузер не отрисует видео.
    cards.forEach(function (card) {
      Array.prototype.forEach.call(card.querySelectorAll('video[poster]'), function (video) {
        var poster = document.createElement('img');
        poster.className = 'carousel__poster';
        poster.alt = '';
        poster.src = video.poster;
        video.after(poster);

        video.addEventListener('playing', function () {
          function revealVideo() {
            if (!video.paused && card.classList.contains('is-current')) {
              poster.classList.add('is-hidden');
            }
          }

          if (video.requestVideoFrameCallback) { video.requestVideoFrameCallback(revealVideo); }
          else { revealVideo(); }
        });

        videoStops.set(video, function () {
          video.pause();
          poster.classList.remove('is-hidden');

          function rewind() {
            if (video.paused && !card.classList.contains('is-current') && video.currentTime !== 0) {
              video.currentTime = 0;
            }
          }

          // Перематываем только под непрозрачной обложкой, чтобы первый кадр не мелькнул.
          var fade = poster.getAnimations && poster.getAnimations()[0];
          if (!fade) { rewind(); return; }
          fadingPosters.add(fade);
          function finishFade() {
            fadingPosters.delete(fade);
            if (wrapPending && !fadingPosters.size) {
              wrapPending = false;
              settled();
            }
          }
          fade.finished.then(function () { rewind(); finishFade(); }, finishFade);
        });
      });
    });

    function viewportCenter() {
      var viewportStyle = window.getComputedStyle(viewport);
      var inset = (parseFloat(viewportStyle.scrollPaddingLeft) || 0) -
        (parseFloat(viewportStyle.scrollPaddingRight) || 0);
      return (viewport.clientWidth + inset) / 2;
    }

    // прокрутка, при которой карточка стоит ровно по центру окна
    function centerOf(card) {
      return card.offsetLeft + card.offsetWidth / 2 - viewportCenter();
    }

    function currentIndex() {
      var index = 0;
      var best = Infinity;
      cards.forEach(function (card, i) {
        var distance = Math.abs(centerOf(card) - viewport.scrollLeft);
        if (distance < best) { best = distance; index = i; }
      });
      return index;
    }

    function behavior() {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    }

    function resetCurrent() {
      if (!current) { return; }
      var previous = current;
      current = null;
      previous.classList.remove('is-current');
      Array.prototype.forEach.call(previous.querySelectorAll('video'), function (video) {
        var stop = videoStops.get(video);
        if (stop) { stop(); } else { video.pause(); video.load(); }
      });
    }

    // В макете по центру средний экран, соседние свисают за края.
    viewport.scrollLeft = centerOf(cards[count + Math.floor((count - 1) / 2)]);

    function moveTo(index) {
      var left = Math.max(0, Math.min(viewport.scrollWidth - viewport.clientWidth, centerOf(cards[index])));
      if (Math.abs(viewport.scrollLeft - left) <= 1) { return false; }
      resetCurrent();
      viewport.scrollTo({ left: left, behavior: behavior() });
      return true;
    }

    function go(step) {
      moveTo(Math.max(0, Math.min(cards.length - 1, currentIndex() + step)));
    }

    viewport.addEventListener('keydown', function (event) {
      if (event.target !== viewport || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) { return; }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') { return; }
      event.preventDefault();
      go(event.key === 'ArrowLeft' ? -1 : 1);
    });

    // Центральная карточка получает is-current: ролик в карусели играет только
    // у неё, соседние стоят (см. видео-креативы ниже). Событие carousel:current
    // будит видео-логику, когда центр сменился.
    function markCurrent() {
      if (drag) { return; }
      var card = cards[currentIndex()];
      if (card === current) { return; }
      resetCurrent();
      card.classList.add('is-current');
      current = card;
      carousel.dispatchEvent(new CustomEvent('carousel:current', { bubbles: true }));
    }
    markCurrent();

    window.addEventListener('resize', function () {
      if (current && !drag) { viewport.scrollLeft = centerOf(current); }
    });

    function settled() {
      if (drag) { return; }
      var index = currentIndex();
      if (moveTo(index)) { return; }
      viewport.classList.remove('is-dragging');

      // Переносим ленту с копии на оригинал, когда обложки по краям совпадают.
      if (index < count || index >= 2 * count) {
        if (fadingPosters.size) { wrapPending = true; return; }
        viewport.scrollLeft = centerOf(cards[index < count ? index + count : index - count]);
      }
      markCurrent();
    }

    // Колесо, тачпад, клавиатура и свайп тоже сбрасывают уходящий ролик.
    viewport.addEventListener('scroll', function () {
      wrapPending = false;
      if (current && Math.abs(viewport.scrollLeft - centerOf(current)) > 2) { resetCurrent(); }
    });

    // После каждой остановки ленты проверяем, не стоим ли на копии. Где нет
    // события scrollend, ждём паузу в прокрутке.
    if ('onscrollend' in window) {
      viewport.addEventListener('scrollend', settled);
    } else {
      var settle;
      viewport.addEventListener('scroll', function () {
        clearTimeout(settle);
        settle = setTimeout(settled, 150);
      });
    }

    function isControl(target) {
      return target.closest('a[href], button, video[controls], video[data-sound]');
    }

    function hideCursor() {
      viewport.classList.remove('has-cursor');
      if (cursor) { cursor.classList.remove('is-visible', 'is-pressed'); }
    }

    var lastPointer = null;

    // При прокрутке под неподвижной мышью может оказаться другая часть страницы.
    function syncCursor() {
      var target = lastPointer && document.elementFromPoint(lastPointer.x, lastPointer.y);
      if (!target || !viewport.contains(target) || isControl(target)) {
        hideCursor();
        return;
      }
      cursor.style.transform = 'translate3d(' + lastPointer.x + 'px, ' + lastPointer.y + 'px, 0) translate(-50%, -50%)';
      cursor.classList.add('is-visible');
      viewport.classList.add('has-cursor');
    }

    function trackPointer(event) {
      if (event.type !== 'wheel' && event.pointerType !== 'mouse') { return; }
      lastPointer = { x: event.clientX, y: event.clientY };
      syncCursor();
    }

    function clearPointer() {
      lastPointer = null;
      hideCursor();
    }

    if (cursor) {
      document.documentElement.addEventListener('pointerenter', trackPointer);
      document.documentElement.addEventListener('pointerleave', clearPointer);
      window.addEventListener('pointermove', trackPointer, { passive: true });
      window.addEventListener('wheel', trackPointer, { passive: true });
      window.addEventListener('scroll', syncCursor, { passive: true, capture: true });
      window.addEventListener('blur', clearPointer);
      window.addEventListener('pointerdown', function (event) {
        if (event.pointerType !== 'mouse') { clearPointer(); }
      }, { passive: true });
    }

    viewport.addEventListener('pointerleave', function (event) {
      if (event.pointerType !== 'mouse') { return; }
      if (drag && !drag.moved) { drag = null; }
    });

    // Клик листает по направлению от центра. Палец и перо листают нативно.
    viewport.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'mouse' || event.button !== 0) { return; }
      if (isControl(event.target)) { return; }
      if (cursor) { cursor.classList.add('is-pressed'); }
      drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft };
    });

    viewport.addEventListener('pointermove', function (event) {
      if (event.pointerType !== 'mouse') { return; }
      if (!drag) { return; }
      if (!drag.moved && Math.abs(event.clientX - drag.x) < 6) { return; }
      if (!drag.moved) {
        drag.moved = true;
        resetCurrent();
        viewport.classList.add('is-dragging');
        viewport.setPointerCapture(event.pointerId);
      }
      viewport.scrollLeft = drag.left - (event.clientX - drag.x);
    });

    function release(event) {
      if (!drag || event.pointerType !== 'mouse') { return; }
      var gesture = drag;
      drag = null;
      if (cursor) { cursor.classList.remove('is-pressed'); }

      if (event.type === 'pointercancel') { hideCursor(); }
      if (!gesture.moved) {
        if (event.type === 'pointerup' && event.button === 0 && !isControl(event.target) &&
            Math.abs(event.clientX - gesture.x) < 6 && Math.abs(event.clientY - gesture.y) < 6) {
          var x = event.clientX - viewport.getBoundingClientRect().left;
          go(x < viewportCenter() ? -1 : 1);
        }
        return;
      }

      settled();
    }

    viewport.addEventListener('pointerup', release);
    viewport.addEventListener('pointercancel', release);
  });

  /* ------------------------------------------ видео-креативы (Mooni) */

  var videos = Array.prototype.slice.call(document.querySelectorAll('.media--video video, .stage__media video'));

  if (videos.length) {
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var inView = [];

    function isInView(video) { return inView.indexOf(video) !== -1; }

    function markInView(video, state) {
      var at = inView.indexOf(video);
      if (state && at === -1) { inView.push(video); }
      if (!state && at !== -1) { inView.splice(at, 1); }
    }

    // На десктопе (есть мышь) ролики в карточках играют по наведению, а не
    // сами: посетитель смотрит то, что выбрал, остальные стоят на первом кадре.
    // Обложки (.stage__media) играют сами везде. На телефоне наведения нет —
    // там всё по-старому: играет то, что на экране.
    var hoverDevice = window.matchMedia('(hover: hover) and (pointer: fine)');
    var hovered = [];
    var userStarted = [];

    function syncSoundButton(video) {
      var button = video.parentNode.querySelector('.video__sound');
      if (!button) { return; }
      var label = video.muted ? 'Включить звук' : 'Выключить звук';
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(!video.muted));
      button.title = label;
      button.classList.toggle('is-muted', video.muted);
    }

    function resetSound(video) {
      video.muted = true;
      var at = userStarted.indexOf(video);
      if (at !== -1) { userStarted.splice(at, 1); }
      syncSoundButton(video);
    }

    // Страница может попросить, чтобы все её ролики играли сами (data-autoplay
    // на секции) — так на Auto, где ролики и есть содержание кейса.
    function onHover(video) {
      return hoverDevice.matches && !video.closest('.stage__media, [data-autoplay]');
    }

    // Карточка рядом с экраном — ролик грузится заранее (preload="none" в
    // разметке), чтобы при наведении он стартовал сразу, а не через полсекунды.
    function warmUp(video) {
      if (video.preload === 'auto') { return; }
      video.preload = 'auto';
      if (video.readyState === 0) { video.load(); }
    }

    // в карусели играет только центральная карточка (is-current ставит карусель)
    function offCenter(video) {
      var card = video.closest('.carousel__track > *');
      return !!card && !card.classList.contains('is-current');
    }

    function play(video) {
      var requested = userStarted.indexOf(video) !== -1;
      if ((reducedMotion.matches && !requested) || !isInView(video) || document.hidden) { return; }
      if (onHover(video) && hovered.indexOf(video) === -1 && !requested) { return; }
      if (offCenter(video)) { video.pause(); return; }
      // autoplay может быть отклонён политикой браузера — тогда остаётся poster
      var attempt = video.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch(function () { if (video.paused) { resetSound(video); } });
      }
    }

    function stopAll() {
      videos.forEach(function (video) {
        video.pause();
        resetSound(video);
        video.removeAttribute('autoplay');
      });
    }

    if (hasObserver) {
      // играем только то, что видно, иначе шесть роликов зря греют процессор
      var playbackObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          markInView(entry.target, entry.isIntersecting);
          // соседей в карусели тоже грузим заранее: долистали — сразу играет
          if (entry.isIntersecting && (onHover(entry.target) || entry.target.closest('.carousel'))) { warmUp(entry.target); }
          if (entry.isIntersecting) { play(entry.target); } else { entry.target.pause(); }
        });
      }, { rootMargin: '100px 0px' });

      videos.forEach(function (video) { playbackObserver.observe(video); });
    } else {
      videos.forEach(function (video) { markInView(video, true); });
    }

    // ролик мог доехать позже первого play() — повторяем попытку, когда готов
    videos.forEach(function (video) {
      video.addEventListener('loadeddata', function () { play(video); });
    });

    // сменился центр карусели: старый ролик на паузу, новый запускаем
    document.addEventListener('carousel:current', function (event) {
      Array.prototype.forEach.call(event.target.querySelectorAll('video'), play);
    });

    // Наведение слушаем на карточке, а не на самом видео: поверх ролика
    // бывают рамки и подписи. Увёл курсор — пауза на текущем кадре.
    videos.forEach(function (video) {
      if (video.closest('.stage__media')) { return; }
      var card = video.parentNode;
      if (video.hasAttribute('data-sound')) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'video__sound is-muted';
        button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
          '<path d="M11 5 6 9H3v6h3l5 4V5Z" />' +
          '<path class="video__sound-on" d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />' +
          '<path class="video__sound-off" d="m16 9 6 6m0-6-6 6" /></svg>';
        card.classList.add('media--sound');
        card.appendChild(button);
        syncSoundButton(video);
        video.addEventListener('volumechange', function () { syncSoundButton(video); });
        video.addEventListener('pause', function () { resetSound(video); });

        card.addEventListener('click', function (event) {
          if (event.target !== video && !button.contains(event.target)) { return; }
          if (offCenter(video)) { return; }
          var enable = video.muted;
          videos.forEach(function (other) { if (other !== video) { resetSound(other); } });
          video.muted = !enable;
          if (userStarted.indexOf(video) === -1) { userStarted.push(video); }
          markInView(video, true);
          warmUp(video);
          play(video);
          syncSoundButton(video);
        });
      }
      // значок «плей» в углу (styles.css, .media--hover) — только там, где
      // ролик ждёт наведения; пока играет, значок спрятан
      if (onHover(video)) {
        card.classList.add('media--hover');
        video.addEventListener('playing', function () { card.classList.add('is-playing'); });
        video.addEventListener('pause', function () { card.classList.remove('is-playing'); });
      }
      card.addEventListener('mouseenter', function () {
        if (!hoverDevice.matches) { return; }
        if (hovered.indexOf(video) === -1) { hovered.push(video); }
        warmUp(video);
        play(video);
      });
      card.addEventListener('mouseleave', function () {
        if (!hoverDevice.matches) { return; }
        var at = hovered.indexOf(video);
        if (at !== -1) { hovered.splice(at, 1); }
        if (onHover(video)) { video.pause(); }
        resetSound(video);
      });
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stopAll(); } else { videos.forEach(play); }
    });
    window.addEventListener('pagehide', stopAll);

    if (reducedMotion.matches) { stopAll(); }

    reducedMotion.addEventListener('change', function (event) {
      if (event.matches) { stopAll(); } else { videos.forEach(play); }
    });

    /* ---------------------------------- уход со страницы с роликами */

    // Пока следующая страница не нарисована, браузер показывает последний
    // кадр текущей — но без роликов: видео рисуется отдельным слоем, и его
    // браузер выгружает сразу, на месте ролика мелькает пустота. Картинка
    // под роликом не спасает: место под непрозрачным видео не рисуется вовсе.
    // Поэтому перед уходом текущий кадр каждого видимого ролика переносится
    // на canvas, ролик прячется, и последний кадр страницы — уже без видео.
    var FROZEN_STYLES = ['display', 'position', 'top', 'right', 'bottom', 'left',
      'width', 'height', 'objectFit', 'objectPosition', 'borderRadius'];

    function freezeVideos() {
      var frozen = 0;
      videos.forEach(function (video) {
        if (video.readyState < 2 || video.style.display === 'none') { return; }
        var rect = video.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= window.innerHeight || !rect.width) { return; }

        var canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        try { canvas.getContext('2d').drawImage(video, 0, 0); } catch (e) { return; }

        // canvas занимает ровно место ролика и кадрируется так же
        var style = window.getComputedStyle(video);
        FROZEN_STYLES.forEach(function (name) { canvas.style[name] = style[name]; });
        canvas.setAttribute('aria-hidden', 'true');
        canvas.setAttribute('data-frozen', '');

        video.parentNode.insertBefore(canvas, video);
        video.style.display = 'none';
        frozen++;
      });
      return frozen;
    }

    // вернулись кнопкой «назад» из кэша браузера — ролики снова на месте
    window.addEventListener('pageshow', function (event) {
      if (!event.persisted) { return; }
      Array.prototype.forEach.call(document.querySelectorAll('canvas[data-frozen]'), function (canvas) {
        canvas.parentNode.removeChild(canvas);
      });
      videos.forEach(function (video) { video.style.display = ''; });
    });

    // Переход по ссылке: подменяем ролики и уходим через кадр, когда подмена
    // уже на экране. Ссылки в новой вкладке, якоря и клики с модификаторами
    // не трогаем.
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }

      var link = event.target.closest && event.target.closest('a[href]');
      if (!link || link.hasAttribute('download') ||
          (link.target && link.target !== '_self')) { return; }

      var url = new URL(link.href, location.href);
      if (!/^https?:$/.test(url.protocol)) { return; }
      if (url.pathname === location.pathname && url.search === location.search) { return; }

      if (!freezeVideos()) { return; }

      event.preventDefault();
      var gone = false;
      function leave() {
        if (gone) { return; }
        gone = true;
        location.href = url.href;
      }
      requestAnimationFrame(function () { requestAnimationFrame(leave); });
      // в фоновой вкладке кадры не рисуются — переход не должен зависнуть
      setTimeout(leave, 120);
    });

    // Уход кнопками браузера: успеваем ли подменить кадр — решает браузер,
    // но там, где событие есть, оно приходит до последней отрисовки.
    window.addEventListener('pageswap', freezeVideos);
  }

  /* -------------------------------- появление блоков при прокрутке */

  // Классы навешиваем из скрипта: без JS страница должна остаться читаемой,
  // а не белым экраном из элементов с opacity: 0.
  var lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (hasObserver && !lessMotion.matches) {
    var STEP = 90;  // шаг между блоками, мс
    var NUDGE = 40; // шаг между элементами внутри блока, мс
    var groups = [];

    // Внутри сцены анимируем сами элементы, а не блоки-обёртки: подпись,
    // абзац, список, каждый кружок палитры и каждую иконку скилов. Ряды
    // кружков разбираются поштучно — они читаются как отдельные объекты.
    function leaves(node) {
      // Разбираем только контейнеры: у абзаца дочерний элемент — это <br>,
      // и подменять им текст нельзя, абзац показывается целиком.
      if (node.tagName !== 'DIV' || !node.children.length) { return [{ node: node }]; }

      var out = [];

      Array.prototype.forEach.call(node.children, function (child) {
        if (child.classList.contains('palette') || child.classList.contains('skills')) {
          Array.prototype.forEach.call(child.children, function (item) {
            out.push({ node: item, soft: true }); // кружку 48px хватает половины дистанции
          });
        } else {
          out.push({ node: child });
        }
      });

      return out;
    }

    // Сцена собирается вручную: она видна сразу при загрузке, поэтому её
    // содержимое выезжает по очереди — заголовок, бейдж, дальше колонки.
    // Визуал и первый текстовый блок идут одной ступенью, чтобы низ сцены
    // не заполнялся заметно позже верха.
    function collectStage(stage) {
      // Сама панель только проявляется. Сдвиг ей не годится: она занимает
      // почти весь экран и на всех страницах выглядит одинаково, поэтому её
      // выезд читается как скачок всей страницы относительно сайдбара,
      // который при переходе остаётся на месте.
      var seq = [{ node: stage, delay: 0, fade: true }];
      var title = stage.querySelector('.stage__title');
      var badge = stage.querySelector('.badge');
      var visual = stage.querySelector('.col-visual, .speaker-visual');

      if (title) { seq.push({ node: title, delay: STEP }); }
      if (badge) { seq.push({ node: badge, delay: STEP * 2 }); }
      // визуал только проявляется: сдвиг вниз вылез бы за нижнюю грань сцены
      if (visual) { seq.push({ node: visual, delay: STEP * 3, fade: true }); }

      // Задержка накопительная, а не по номеру блока: у длинного блока
      // собственная очередь длиннее шага, и следующий заголовок иначе
      // выезжал бы раньше последнего абзаца предыдущего.
      var clock = STEP * 3;

      Array.prototype.forEach.call(stage.querySelectorAll('.col-text > *'), function (node) {
        var items = leaves(node);
        items.forEach(function (leaf, j) {
          seq.push({ node: leaf.node, delay: clock + j * NUDGE, soft: leaf.soft });
        });
        clock += Math.max(STEP, items.length * NUDGE);
      });

      return seq;
    }

    Array.prototype.forEach.call(document.querySelectorAll('.section > *'), function (block) {
      if (block.tagName === 'LINK') { return; } // preload обложки из Stage.astro — не блок
      if (block.classList.contains('stage')) { groups.push(collectStage(block)); return; }

      // сетка карточек выезжает по одной, прочие блоки — цельной конструкцией
      var grid = block.querySelector('.grid');
      var nodes = grid ? grid.children : [block];

      groups.push(Array.prototype.map.call(nodes, function (node, i) {
        return { node: node, delay: i * STEP };
      }));
    });

    // Блок появляется, когда готовы его картинки: иначе выезжала пустая рамка,
    // а фото «впрыгивало» в неё позже (особенно заметно с тех пор, как текст
    // перестал ждать шрифты Google). Ждём не дольше READY_WAIT — на медленном
    // интернете текст не должен висеть невидимым. Учитываются <img>, постеры
    // роликов и фон сцены (он задан в CSS, поэтому проверяется через Image).
    var READY_WAIT = 800;

    function whenReady(node, done) {
      var pending = [];
      function track(img) { if (!img.complete) { pending.push(img); } }
      function probe(url) { if (url) { var img = new Image(); img.src = url; track(img); } }

      Array.prototype.forEach.call(node.querySelectorAll('img'), track);
      Array.prototype.forEach.call(node.querySelectorAll('video[poster]'), function (video) {
        probe(video.getAttribute('poster'));
      });
      Array.prototype.forEach.call(node.querySelectorAll('.stage__media'), function (media) {
        var match = /url\(["']?([^"')]+)/.exec(window.getComputedStyle(media).backgroundImage);
        probe(match && match[1]);
      });

      if (!pending.length) { done(); return; }
      var left = pending.length;
      var finished = false;
      function finish() { if (!finished) { finished = true; done(); } }
      function tick() { if (--left <= 0) { finish(); } }
      pending.forEach(function (img) {
        img.addEventListener('load', tick, { once: true });
        img.addEventListener('error', tick, { once: true });
      });
      setTimeout(finish, READY_WAIT);
    }

    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) { return; }
        revealObserver.unobserve(entry.target); // показываем один раз
        var node = entry.target;
        // элементы сцены уже дождались картинок все вместе (ниже)
        if (node.hasAttribute('data-ready')) { node.classList.add('is-visible'); return; }
        whenReady(node, function () { node.classList.add('is-visible'); });
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });

    groups.forEach(function (group) {
      group.forEach(function (item) {
        item.node.classList.add('reveal');
        if (item.fade) { item.node.classList.add('reveal--fade'); }
        if (item.soft) { item.node.classList.add('reveal--soft'); }
        if (item.delay) { item.node.style.animationDelay = item.delay + 'ms'; }
      });

      // Сцена собирается по очереди одной анимацией: ждём её картинки (фон и
      // визуал) один раз на всю сцену, иначе очередь рассыпалась бы.
      var stage = group[0].node.classList.contains('stage') ? group[0].node : null;
      function observeAll() {
        group.forEach(function (item) {
          if (stage) { item.node.setAttribute('data-ready', ''); }
          revealObserver.observe(item.node);
        });
      }
      if (stage) { whenReady(stage, observeAll); } else { observeAll(); }
    });
  }

  // Предварительное скрытие снимаем в любом случае и в том же синхронном
  // проходе, что и расстановку классов, — промежуточный кадр не рисуется.
  root.classList.add('reveal-armed');

  /* ------------------------------------------ плеер по нажатию (Rutube) */

  // Обложка-кнопка меняется на iframe только по клику: плеер тяжёлый и до
  // нажатия не нужен. Клик — жест пользователя, после него браузер разрешает
  // запуск со звуком; плееру это разрешение передаётся через allow="autoplay".
  Array.prototype.forEach.call(document.querySelectorAll('.media--embed'), function (card) {
    var cover = card.querySelector('.embed__cover');
    if (!cover) { return; }

    cover.addEventListener('click', function () {
      var url = card.getAttribute('data-embed');
      // autostartmute=false — просим стартовать именно со звуком
      var src = url + (url.indexOf('?') === -1 ? '?' : '&') + 'autoplay=true&autostartmute=false';

      var frame = document.createElement('iframe');
      frame.src = src;
      frame.title = card.getAttribute('data-embed-title') || 'Видео';
      // полноэкранный режим разрешён здесь же, отдельный allowfullscreen не нужен
      frame.allow = 'autoplay; fullscreen; picture-in-picture; clipboard-write';

      // Rutube не гарантирует автозапуск по параметру адреса, поэтому, когда
      // плеер сообщит о готовности, дублируем «играть» и «со звуком» через его
      // postMessage-API. Слушаем только свой iframe.
      function onMessage(event) {
        if (event.source !== frame.contentWindow) { return; }
        var message = event.data;
        if (typeof message === 'string') {
          try { message = JSON.parse(message); } catch (e) { return; }
        }
        if (!message || message.type !== 'player:ready') { return; }

        ['player:play', 'player:unMute'].forEach(function (type) {
          frame.contentWindow.postMessage(JSON.stringify({ type: type, data: {} }), '*');
        });
        window.removeEventListener('message', onMessage);
      }
      window.addEventListener('message', onMessage);

      card.replaceChild(frame, cover);
      frame.focus();
    });
  });

  /* ---------------------------------------------------- мобильное меню */

  var toggle = document.querySelector('.sidebar__toggle');
  var nav = document.getElementById('nav');

  function isMobile() { return root.clientWidth <= MOBILE_BREAKPOINT; }

  function syncNavVisibility() {
    if (isMobile()) {
      if (toggle.getAttribute('aria-expanded') !== 'true') { nav.hidden = true; }
    } else {
      nav.hidden = false;
    }
  }

  if (toggle && nav) {
    syncNavVisibility();
    window.addEventListener('resize', syncNavVisibility);

    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      nav.hidden = open;
    });
  }
})();
