/* ==========================================================================
 * awards-deco.js — 연말 장식: 천천히 내리는 눈, 축하 꽃가루
 *  - 화면 움직임 줄이기 설정을 켠 기기에서는 눈이 내리지 않습니다.
 *  - 눈을 끄고 싶으면 아래 SNOW 값을 0으로 바꾸세요.
 * ========================================================================== */
(function () {
  'use strict';
  var SNOW = 22; // 눈송이 개수
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function snow() {
    if (!SNOW || calm) return;
    var box = document.createElement('div'); box.className = 'snow'; box.setAttribute('aria-hidden', 'true');
    var flakes = ['❄', '❅', '✦', '•'];
    for (var i = 0; i < SNOW; i++) {
      var f = document.createElement('i');
      f.textContent = flakes[i % flakes.length];
      f.style.left = (Math.random() * 100) + 'vw';
      f.style.fontSize = (8 + Math.random() * 14) + 'px';
      f.style.opacity = (0.35 + Math.random() * 0.5).toFixed(2);
      f.style.animationDuration = (9 + Math.random() * 10) + 's';
      f.style.animationDelay = (-Math.random() * 18) + 's';
      f.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px');
      box.appendChild(f);
    }
    document.body.appendChild(box);
  }

  // 축하 꽃가루 (투표 완료, 결과 공개 때)
  function confetti(count) {
    if (calm) return;
    var colors = ['#F6D27A', '#C9962E', '#C8343B', '#FF7A7F', '#1E7A4F', '#4CD39A', '#FFFFFF', '#7A8CFF'];
    var box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < (count || 90); i++) {
      var c = document.createElement('i');
      c.style.left = (Math.random() * 100) + 'vw';
      c.style.background = colors[i % colors.length];
      c.style.width = (6 + Math.random() * 8) + 'px';
      c.style.height = (10 + Math.random() * 10) + 'px';
      c.style.animationDelay = (Math.random() * 0.6) + 's';
      c.style.animationDuration = (2 + Math.random() * 1.6) + 's';
      c.style.setProperty('--dx', (Math.random() * 240 - 120) + 'px');
      c.style.setProperty('--rot', (Math.random() * 900 - 450) + 'deg');
      box.appendChild(c);
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 4500);
  }

  window.AwardsDeco = { confetti: confetti };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', snow); else snow();
})();
