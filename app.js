/* 제니의 여행 영어 — 1~100일차 화면 동작
   외부 라이브러리 없음 · file:// 에서도 그대로 동작 */
(function () {
  'use strict';

  var DATA = window.JENNY_TRAVEL;
  var DAYS = (DATA && DATA.days) || [];
  var STAGES = (DATA && DATA.stages) || [];

  var ICON = {
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    speaker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l4 3.5v-11L7 10H4z"/><path d="M15.5 9.2a4 4 0 0 1 0 5.6"/><path d="M18 7a7.5 7.5 0 0 1 0 10"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5z" fill="currentColor" stroke="none"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.6" fill="currentColor" stroke="none"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
    yt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.6 7.2a2.9 2.9 0 0 0-2-2C17.8 4.7 12 4.7 12 4.7s-5.8 0-7.6.5a2.9 2.9 0 0 0-2 2A30 30 0 0 0 2 12a30 30 0 0 0 .4 4.8 2.9 2.9 0 0 0 2 2c1.8.5 7.6.5 7.6.5s5.8 0 7.6-.5a2.9 2.9 0 0 0 2-2A30 30 0 0 0 22 12a30 30 0 0 0-.4-4.8zM10 15.5v-7l6 3.5-6 3.5z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>'
  };

  var STORAGE_LEARNED = 'jenny-travel-english:learned:v1';
  var STORAGE_RATE = 'jenny-travel-english:rate:v1';

  var state = {
    q: '',
    stage: 'all',
    rate: 0.8,
    learned: {},
    openDay: null,
    playingDay: null,
    playingBtn: null
  };

  /* ── 저장소 (막혀 있으면 조용히 넘어감) ────────────── */
  function loadJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function saveJSON(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 무시 */ }
  }

  /* ── 준비 ──────────────────────────────────────── */
  var els = {};
  var byDay = {};
  var cards = {};

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function norm(s) {
    return String(s).toLowerCase().replace(/[\s\u00a0]+/g, '');
  }

  function init() {
    if (!DAYS.length) {
      document.getElementById('list').innerHTML =
        '<p class="empty">학습 데이터(data.js)를 불러오지 못했습니다. data.js 파일이 index.html 과 같은 폴더에 있는지 확인해 주세요.</p>';
      return;
    }

    els.list = document.getElementById('list');
    els.search = document.getElementById('search');
    els.searchClear = document.getElementById('searchClear');
    els.chips = document.getElementById('stageChips');
    els.resultCount = document.getElementById('resultCount');
    els.empty = document.getElementById('empty');
    els.learnedCount = document.getElementById('learnedCount');
    els.learnedPct = document.getElementById('learnedPct');
    els.progressFill = document.getElementById('progressFill');
    els.progressBar = document.getElementById('progressBar');
    els.btnContinue = document.getElementById('btnContinue');
    els.btnReset = document.getElementById('btnReset');
    els.btnShowAll = document.getElementById('btnShowAll');
    els.voiceNote = document.getElementById('voiceNote');
    els.toast = document.getElementById('toast');

    var saved = loadJSON(STORAGE_LEARNED, []);
    if (Object.prototype.toString.call(saved) === '[object Array]') {
      saved.forEach(function (d) { if (d >= 1 && d <= 100) state.learned[d] = true; });
    }
    var savedRate = loadJSON(STORAGE_RATE, null);
    if (savedRate && [0.7, 0.8, 1].indexOf(Number(savedRate)) !== -1) state.rate = Number(savedRate);

    DAYS.forEach(function (d) {
      byDay[d.day] = d;
      d._hay = norm([
        d.day + '일차', d.title, d.stageName,
        d.sentences.map(function (s) { return s.en; }).join(' '),
        d.sentences.map(function (s) { return s.ko; }).join(' ')
      ].join(' '));
    });

    renderChips();
    renderCards();
    bindEvents();
    updateRateButtons();
    updateProgress();
    updateVoiceNote();
    applyFilter();

    var m = /^#day-(\d{1,3})$/.exec(window.location.hash || '');
    if (m && byDay[Number(m[1])]) openCard(Number(m[1]), true);
  }

  /* ── 필터 칩 ───────────────────────────────────── */
  function renderChips() {
    var html = '<button type="button" class="chip-filter" data-stage="all" aria-pressed="true">' +
      '전체 <small>100</small></button>';
    STAGES.forEach(function (s) {
      var n = DAYS.filter(function (d) { return d.stage === s.no; }).length;
      html += '<button type="button" class="chip-filter" data-stage="' + s.no + '" aria-pressed="false">' +
        esc(s.name) + ' <small>' + n + '</small></button>';
    });
    els.chips.innerHTML = html;
  }

  /* ── 카드 ──────────────────────────────────────── */
  function renderCards() {
    var html = DAYS.map(cardHTML).join('');
    els.list.innerHTML = html;
    DAYS.forEach(function (d) { cards[d.day] = document.getElementById('day-' + d.day); });
  }

  function cardHTML(d) {
    var videoChip = d.videoId
      ? '<span class="chip chip-video">▶ 영상 있음</span>'
      : '<span class="chip chip-soon">영상 준비중</span>';
    var star = d.star ? ' <span class="star" aria-label="인기 주제">★</span>' : '';

    var sentences = d.sentences.map(function (s, i) {
      return '<li class="sent" data-i="' + i + '">' +
        '<div class="sent-text">' +
          '<p class="sent-en" lang="en">' + esc(s.en) + '</p>' +
          '<p class="sent-ko">' + esc(s.ko) + '</p>' +
        '</div>' +
        '<button type="button" class="btn-speak" data-act="speak" data-i="' + i + '"' +
          ' aria-label="' + (i + 1) + '번째 문장 발음 듣기">' +
          ICON.speaker + '<span>발음</span>' +
        '</button>' +
      '</li>';
    }).join('');

    var videoBtn = d.videoId
      ? '<a class="btn btn-yt" href="https://youtube.com/shorts/' + esc(d.videoId) + '"' +
        ' target="_blank" rel="noopener noreferrer" data-act="video">' + ICON.yt +
        '<span>유튜브 쇼츠 보기</span></a>'
      : '<span class="btn btn-soon" aria-disabled="true" data-act="soon">' + ICON.clock +
        '<span>영상 준비중</span></span>';

    return '<article class="card" id="day-' + d.day + '" data-day="' + d.day + '" data-stage="' + d.stage + '">' +
      '<h3 class="card-h">' +
        '<button type="button" class="card-toggle" aria-expanded="false" aria-controls="body-' + d.day + '">' +
          '<span class="num" aria-hidden="true">' + d.day + '<span class="unit">일차</span></span>' +
          '<span class="head-text">' +
            '<span class="title">' + esc(d.title) + star + '</span>' +
            '<span class="meta">' +
              '<span class="chip chip-stage">' + esc(d.stageName) + '</span>' +
              videoChip +
              '<span class="chip chip-done" hidden>✓ 외웠어요</span>' +
            '</span>' +
          '</span>' +
          '<span class="chev">' + ICON.chev + '</span>' +
        '</button>' +
      '</h3>' +
      '<div class="card-body" id="body-' + d.day + '" hidden>' +
        '<ol class="sentences">' + sentences + '</ol>' +
        '<div class="card-actions">' +
          '<button type="button" class="btn btn-primary" data-act="playall">' + ICON.play +
            '<span>3문장 연속 듣기</span></button>' +
          '<button type="button" class="btn btn-learn" data-act="learn" aria-pressed="false">' + ICON.check +
            '<span>오늘 외웠어요</span></button>' +
          videoBtn +
        '</div>' +
      '</div>' +
    '</article>';
  }

  /* ── 펼치기 / 접기 ─────────────────────────────── */
  function setOpen(day, open, scroll) {
    var card = cards[day];
    if (!card) return;
    var toggle = card.querySelector('.card-toggle');
    var body = card.querySelector('.card-body');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { body.removeAttribute('hidden'); } else { body.setAttribute('hidden', ''); }
    card.classList.toggle('is-open', open);
    if (open) {
      state.openDay = day;
      if (scroll) {
        window.setTimeout(function () {
          card.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }, 30);
      }
    } else if (state.openDay === day) {
      state.openDay = null;
    }
  }

  function openCard(day, scroll) {
    if (state.openDay && state.openDay !== day) setOpen(state.openDay, false, false);
    setOpen(day, true, scroll);
    setLearnButton(day);
    try {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', '#day-' + day);
      }
    } catch (e) { /* file:// 일부 브라우저는 해시 변경을 막지 않음 */ }
  }

  function closeAll() {
    if (state.openDay) setOpen(state.openDay, false, false);
  }

  /* ── 검색 · 단계 필터 ──────────────────────────── */
  function matches(d) {
    var q = state.q.trim();
    if (!q) return true;
    var num = /^(\d{1,3})\s*일?(차)?$/.exec(q);
    if (num) {
      var n = Number(num[1]);
      if (n >= 1 && n <= 100) return d.day === n;
    }
    var qn = norm(q);
    return qn.length > 0 && d._hay.indexOf(qn) !== -1;
  }

  function applyFilter() {
    var shown = 0;
    var sel = state.stage === 'all' ? 'all' : Number(state.stage);
    DAYS.forEach(function (d) {
      var ok = (sel === 'all' || d.stage === sel) && matches(d);
      var card = cards[d.day];
      if (ok) { card.removeAttribute('hidden'); shown++; } else { card.setAttribute('hidden', ''); }
      if (!ok && state.openDay === d.day) { setOpen(d.day, false, false); stopSpeech(); }
    });

    if (state.q.trim()) {
      els.resultCount.textContent = '‘' + state.q.trim() + '’ 검색 결과 ' + shown + '일';
    } else if (state.stage !== 'all') {
      var st = STAGES.filter(function (s) { return String(s.no) === String(state.stage); })[0];
      els.resultCount.textContent = (st ? st.name : '') + ' ' + shown + '일';
    } else {
      els.resultCount.textContent = '전체 100일 · 단계를 고르거나 검색해 보세요';
    }

    els.empty.hidden = shown !== 0;
  }

  function setStage(stage) {
    state.stage = stage;
    Array.prototype.forEach.call(els.chips.querySelectorAll('.chip-filter'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-stage') === String(stage)));
    });
    applyFilter();
  }

  /* ── 진도 ──────────────────────────────────────── */
  function learnedList() {
    return Object.keys(state.learned).filter(function (k) { return state.learned[k]; })
      .map(Number).sort(function (a, b) { return a - b; });
  }

  function updateProgress() {
    var n = learnedList().length;
    els.learnedCount.textContent = n;
    els.learnedPct.textContent = '(' + Math.round((n / 100) * 100) + '%)';
    els.progressFill.style.width = n + '%';
    els.progressBar.setAttribute('aria-valuenow', String(n));
    DAYS.forEach(function (d) {
      var card = cards[d.day];
      if (!card) return;
      var on = !!state.learned[d.day];
      card.classList.toggle('is-learned', on);
      var chip = card.querySelector('.chip-done');
      if (chip) { if (on) { chip.removeAttribute('hidden'); } else { chip.setAttribute('hidden', ''); } }
    });
  }

  function setLearnButton(day) {
    var card = cards[day];
    if (!card) return;
    var btn = card.querySelector('[data-act="learn"]');
    if (!btn) return;
    var on = !!state.learned[day];
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.querySelector('span').textContent = on ? '외웠어요 ✓' : '오늘 외웠어요';
  }

  function toggleLearn(day) {
    if (state.learned[day]) {
      delete state.learned[day];
      toast(day + '일차 표시를 지웠어요.');
    } else {
      state.learned[day] = true;
      toast(day + '일차를 외운 날로 표시했어요. 잘하셨어요!');
    }
    saveJSON(STORAGE_LEARNED, learnedList());
    setLearnButton(day);
    updateProgress();
  }

  /* ── 음성 발음 ─────────────────────────────────── */
  var synth = window.speechSynthesis || null;
  var voice = null;
  var session = 0;
  var voiceTimer = null;

  function pickVoice() {
    if (!synth) return null;
    var all = synth.getVoices() || [];
    var en = all.filter(function (v) { return /^en([-_]|$)/i.test(v.lang); });
    var us = en.filter(function (v) { return /en[-_]US/i.test(v.lang); });
    var prefer = ['Google US English', 'Samantha', 'Microsoft Aria', 'Microsoft Jenny',
      'Microsoft Zira', 'Karen', 'Daniel'];
    var found = null;
    for (var i = 0; i < prefer.length && !found; i++) {
      found = us.filter(function (v) { return v.name.indexOf(prefer[i]) === 0; })[0] || null;
    }
    voice = found || us[0] || en[0] || null;
    return voice;
  }

  function updateVoiceNote() {
    if (!synth) {
      els.voiceNote.hidden = false;
      els.voiceNote.textContent = '이 브라우저에서는 발음 듣기(음성)를 지원하지 않아요. ' +
        '크롬·엣지·사파리 최신 버전에서 열면 들을 수 있습니다. 문장과 해석은 그대로 보실 수 있어요.';
      Array.prototype.forEach.call(document.querySelectorAll('.btn-speak'), function (b) {
        b.disabled = true;
        b.style.opacity = '.55';
      });
      return;
    }
    if (!voice) {
      pickVoice();
      if (!voice) {
        if (voiceTimer) { window.clearTimeout(voiceTimer); }
        voiceTimer = window.setTimeout(function () {
          pickVoice();
          if (!voice && els.voiceNote.hidden === false) return;
        }, 1200);
      }
    }
  }

  function clearSpeaking() {
    Array.prototype.forEach.call(document.querySelectorAll('.sent.is-speaking'), function (el) {
      el.classList.remove('is-speaking');
    });
  }

  function markSpeaking(day, i) {
    clearSpeaking();
    var card = cards[day];
    if (!card) return;
    var li = card.querySelector('.sent[data-i="' + i + '"]');
    if (li) li.classList.add('is-speaking');
  }

  function setPlayLabel(btn, playing) {
    if (!btn) return;
    var span = btn.querySelector('span');
    if (span) span.textContent = playing ? '멈추기' : '3문장 연속 듣기';
    btn.classList.toggle('is-playing', playing);
    var svg = btn.querySelector('svg');
    if (svg) svg.parentNode.replaceChild(htmlToNode(playing ? ICON.stop : ICON.play), svg);
  }

  function htmlToNode(html) {
    var d = document.createElement('div');
    d.innerHTML = html;
    return d.firstChild;
  }

  function stopSpeech() {
    session++;
    if (synth) { try { synth.cancel(); } catch (e) { /* 무시 */ } }
    clearSpeaking();
    if (state.playingBtn) setPlayLabel(state.playingBtn, false);
    state.playingBtn = null;
    state.playingDay = null;
  }

  function speak(day, indices, btn) {
    if (!synth) { toast('이 브라우저는 발음 듣기를 지원하지 않아요.'); return; }
    stopSpeech();
    var my = ++session;
    var k = 0;
    var card = cards[day];
    var list = indices;
    if (list.length > 1 && btn) {
      state.playingBtn = btn;
      state.playingDay = day;
      setPlayLabel(btn, true);
    }

    function finish() {
      if (my !== session) return;
      clearSpeaking();
      if (state.playingBtn) setPlayLabel(state.playingBtn, false);
      state.playingBtn = null;
      state.playingDay = null;
    }

    function step() {
      if (my !== session) return;
      if (k >= list.length) { finish(); return; }
      var i = list[k];
      var text = card ? byDay[day].sentences[i].en : '';
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      if (voice) u.voice = voice;
      u.rate = state.rate;
      u.pitch = 1;
      markSpeaking(day, i);
      u.onend = function () { k++; step(); };
      u.onerror = function () { k++; step(); };
      try { synth.speak(u); } catch (e) { finish(); }
    }

    // 음성 목록이 늦게 로딩되는 브라우저 대응
    if (!voice) pickVoice();
    step();
  }

  /* ── 알림 ──────────────────────────────────────── */
  var toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('is-show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-show');
    }, 2600);
  }

  /* ── 설정 단추 ─────────────────────────────────── */
  function updateRateButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('.seg-btn'), function (b) {
      b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-rate')) === state.rate));
    });
  }

  /* ── 이벤트 ────────────────────────────────────── */
  function bindEvents() {
    els.list.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target.closest('[data-act], .card-toggle') : null;
      if (!t) return;
      var card = t.closest('.card');
      if (!card) return;
      var day = Number(card.getAttribute('data-day'));

      if (t.classList.contains('card-toggle')) {
        if (state.openDay === day) { setOpen(day, false, false); stopSpeech(); }
        else { openCard(day, false); }
        return;
      }
      var act = t.getAttribute('data-act');
      if (act === 'speak') {
        speak(day, [Number(t.getAttribute('data-i'))], null);
      } else if (act === 'playall') {
        if (state.playingDay === day && state.playingBtn === t) { stopSpeech(); }
        else { speak(day, [0, 1, 2], t); }
      } else if (act === 'learn') {
        toggleLearn(day);
      } else if (act === 'video') {
        // 기본 동작(새 탭) 유지
        stopSpeech();
      }
    });

    els.search.addEventListener('input', function () {
      state.q = els.search.value;
      els.searchClear.hidden = !state.q;
      applyFilter();
    });

    els.searchClear.addEventListener('click', function () {
      els.search.value = '';
      state.q = '';
      els.searchClear.hidden = true;
      els.search.focus();
      applyFilter();
    });

    els.chips.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.chip-filter') : null;
      if (!b) return;
      setStage(b.getAttribute('data-stage'));
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        if (state.openDay) { closeAll(); stopSpeech(); }
      }
    });

    Array.prototype.forEach.call(document.querySelectorAll('.seg-btn'), function (b) {
      b.addEventListener('click', function () {
        state.rate = Number(b.getAttribute('data-rate'));
        saveJSON(STORAGE_RATE, state.rate);
        updateRateButtons();
        toast('발음 속도를 ' + state.rate + '배로 바꿨어요.');
      });
    });

    els.btnContinue.addEventListener('click', function () {
      var next = null;
      for (var i = 1; i <= 100; i++) { if (!state.learned[i]) { next = i; break; } }
      if (!next) { toast('100일을 모두 외우셨어요! 대단해요.'); return; }
      els.search.value = '';
      state.q = '';
      els.searchClear.hidden = true;
      setStage('all');
      openCard(next, true);
      setLearnButton(next);
    });

    var resetArmed = false;
    var resetTimer = null;
    els.btnReset.addEventListener('click', function () {
      if (!resetArmed) {
        resetArmed = true;
        els.btnReset.textContent = '한 번 더 누르면 진도가 지워져요';
        els.btnReset.style.color = '#B84A27';
        resetTimer = window.setTimeout(function () {
          resetArmed = false;
          els.btnReset.textContent = '진도 지우기';
          els.btnReset.style.color = '';
        }, 4000);
        return;
      }
      window.clearTimeout(resetTimer);
      resetArmed = false;
      els.btnReset.textContent = '진도 지우기';
      els.btnReset.style.color = '';
      state.learned = {};
      saveJSON(STORAGE_LEARNED, []);
      updateProgress();
      toast('학습 진도를 지웠어요.');
    });

    els.btnShowAll.addEventListener('click', function () {
      els.search.value = '';
      state.q = '';
      els.searchClear.hidden = true;
      setStage('all');
      els.search.focus();
    });

    window.addEventListener('hashchange', function () {
      var m = /^#day-(\d{1,3})$/.exec(window.location.hash || '');
      if (m && byDay[Number(m[1])]) openCard(Number(m[1]), true);
    });

    if (synth) {
      pickVoice();
      if (typeof synth.addEventListener === 'function') {
        synth.addEventListener('voiceschanged', function () { pickVoice(); });
      } else {
        synth.onvoiceschanged = function () { pickVoice(); };
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
