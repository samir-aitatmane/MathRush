(function () {
  'use strict';

  var GAME_SECONDS = 60;
  var SKIP_PENALTY = 2;

  var tg = window.Telegram && window.Telegram.WebApp;
  var inTelegram = !!(tg && tg.initData);

  if (tg) {
    tg.ready();
    tg.expand();
    if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
  }

  // ---------- Appels au serveur ----------
  // Dans Telegram : endpoints Serverless (tgcloud/endpoints/*.js).
  // Hors Telegram (test dans un navigateur) : simulation locale avec localStorage.
  function call(name, input) {
    if (inTelegram && tg.Serverless) {
      return new Promise(function (resolve, reject) {
        tg.Serverless.call(name, input || {}, function (err, result) {
          if (err) reject(err); else resolve(result);
        });
      });
    }
    return localApi(name, input || {});
  }

  function localApi(name, input) {
    var KEY = 'calcul_express_local';
    var st = JSON.parse(localStorage.getItem(KEY) || '{"best":0,"bestCorrect":0,"games":0,"next":1}');
    var save = function () { localStorage.setItem(KEY, JSON.stringify(st)); };
    var res;
    if (name === 'startGame') {
      res = { gameId: st.next++ };
    } else if (name === 'submitScore') {
      var rec = input.score > st.best;
      if (rec) { st.best = input.score; st.bestCorrect = input.correct; }
      st.games++;
      res = { newRecord: rec, best: st.best, rank: st.best ? 1 : null, total: 1 };
    } else if (name === 'leaderboard') {
      res = {
        top: st.best ? [{ tgId: 0, name: 'Toi (mode test)', bestScore: st.best, bestCorrect: st.bestCorrect }] : [],
        me: { tgId: 0, best: st.best, gamesPlayed: st.games, rank: st.best ? 1 : null },
        total: st.best ? 1 : 0,
        botUsername: null,
      };
    }
    save();
    return new Promise(function (r) { setTimeout(function () { r(res); }, 120); });
  }

  // ---------- Utilitaires ----------
  function $(id) { return document.getElementById(id); }
  function rand(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function haptic(kind) {
    if (!tg || !tg.HapticFeedback) return;
    try {
      if (kind === 'tap') tg.HapticFeedback.impactOccurred('light');
      else tg.HapticFeedback.notificationOccurred(kind);
    } catch (e) { /* vieux client Telegram */ }
  }

  function show(screen) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove('active');
    $('screen-' + screen).classList.add('active');
    if (tg && tg.BackButton) {
      if (screen === 'board') tg.BackButton.show(); else tg.BackButton.hide();
    }
  }

  // ---------- Génération des calculs ----------
  // Niveau 1 à 6, il monte toutes les 5 bonnes réponses.
  function makeQuestion(level) {
    var a, b, op;
    switch (level) {
      case 1:
        op = pick(['+', '−']);
        a = rand(1, 9); b = rand(1, 9);
        break;
      case 2:
        op = pick(['+', '−', '×']);
        if (op === '×') { a = rand(2, 5); b = rand(2, 9); }
        else { a = rand(5, 20); b = rand(2, 15); }
        break;
      case 3:
        op = pick(['+', '−', '×', '×']);
        if (op === '×') { a = rand(3, 9); b = rand(3, 9); }
        else { a = rand(12, 50); b = rand(6, 40); }
        break;
      case 4:
        op = pick(['+', '−', '×', '÷']);
        if (op === '×') { a = rand(4, 12); b = rand(6, 12); }
        else if (op === '÷') { b = rand(2, 9); a = b * rand(2, 12); }
        else { a = rand(25, 99); b = rand(15, 80); }
        break;
      case 5:
        op = pick(['+', '−', '×', '÷']);
        if (op === '×') { a = rand(11, 19); b = rand(3, 9); }
        else if (op === '÷') { b = rand(3, 12); a = b * rand(4, 15); }
        else { a = rand(60, 199); b = rand(25, 150); }
        break;
      default:
        op = pick(['+', '−', '×', '÷']);
        if (op === '×') { a = rand(12, 25); b = rand(4, 12); }
        else if (op === '÷') { b = rand(6, 15); a = b * rand(6, 20); }
        else { a = rand(150, 499); b = rand(80, 350); }
    }
    if (op === '−' && b > a) { var t = a; a = b; b = t; } // jamais de résultat négatif
    var answer =
      op === '+' ? a + b :
      op === '−' ? a - b :
      op === '×' ? a * b : a / b;
    return { text: a + ' ' + op + ' ' + b, answer: answer };
  }

  // ---------- État de la partie ----------
  var game = null;
  var profile = { best: 0, rank: null, botUsername: null };

  function levelFor(correct) { return Math.min(6, 1 + Math.floor(correct / 5)); }

  function startGame() {
    $('btn-play').disabled = true;
    $('btn-replay').disabled = true;

    game = {
      id: null,
      score: 0,
      correct: 0,
      combo: 0,
      bestCombo: 0,
      typed: '',
      q: null,
      lastText: '',
      endAt: 0,
      timer: null,
      over: false,
    };

    // On enregistre le début de partie côté serveur (sert à valider le score).
    var g = game;
    call('startGame', {}).then(function (r) { g.id = r.gameId; })
      .catch(function () { g.id = null; });

    $('hud-score').textContent = '0';
    $('hud-combo').textContent = '×0';
    show('game');
    nextQuestion();

    game.endAt = Date.now() + GAME_SECONDS * 1000;
    tick();
    game.timer = setInterval(tick, 100);

    $('btn-play').disabled = false;
    $('btn-replay').disabled = false;
  }

  function nextQuestion() {
    var level = levelFor(game.correct);
    var q;
    do { q = makeQuestion(level); } while (q.text === game.lastText);
    game.q = q;
    game.lastText = q.text;
    game.typed = '';
    $('question').textContent = q.text;
    $('answer').innerHTML = '&nbsp;';
    $('hud-level').textContent = level;
  }

  function tick() {
    var left = Math.max(0, game.endAt - Date.now());
    var frac = left / (GAME_SECONDS * 1000);
    $('timer-bar').style.transform = 'scaleX(' + frac + ')';
    $('timer-bar').classList.toggle('low', left <= 10000);
    $('timer-text').textContent = Math.ceil(left / 1000);
    if (left <= 0) endGame();
  }

  function floatText(text, cls) {
    var el = $('float');
    el.textContent = text;
    el.className = 'float';
    void el.offsetWidth; // relance l'animation
    el.className = 'float show ' + cls;
  }

  function flash(cls) {
    var box = document.querySelector('.question-box');
    box.classList.remove('good', 'bad');
    void box.offsetWidth;
    box.classList.add(cls);
  }

  function press(key) {
    if (!game || game.over) return;

    if (key === 'del') {
      game.typed = game.typed.slice(0, -1);
      $('answer').innerHTML = game.typed || '&nbsp;';
      haptic('tap');
      return;
    }

    if (key === 'skip') {
      game.endAt -= SKIP_PENALTY * 1000;
      game.combo = 0;
      $('hud-combo').textContent = '×0';
      floatText('−' + SKIP_PENALTY + ' s', 'minus');
      haptic('warning');
      nextQuestion();
      tick();
      return;
    }

    if (game.typed.length >= 4) return;
    game.typed += key;
    $('answer').textContent = game.typed;
    haptic('tap');

    // Validation automatique dès qu'on a tapé autant de chiffres que la réponse.
    var expected = String(game.q.answer);
    if (game.typed.length < expected.length) return;

    if (game.typed === expected) {
      var level = levelFor(game.correct);
      var points = 10 * level + 2 * Math.min(game.combo, 10);
      game.score += points;
      game.correct++;
      game.combo++;
      game.bestCombo = Math.max(game.bestCombo, game.combo);
      $('hud-score').textContent = game.score;
      $('hud-combo').textContent = '×' + game.combo;
      floatText('+' + points, 'plus');
      flash('good');
      haptic('success');
      nextQuestion();
    } else {
      game.combo = 0;
      $('hud-combo').textContent = '×0';
      flash('bad');
      haptic('error');
      game.typed = '';
      setTimeout(function () { if (game && !game.over && !game.typed) $('answer').innerHTML = '&nbsp;'; }, 250);
    }
  }

  function endGame() {
    if (!game || game.over) return;
    game.over = true;
    clearInterval(game.timer);
    haptic('success');

    $('result-score').textContent = game.score;
    $('result-correct').textContent = game.correct;
    $('result-combo').textContent = game.bestCombo;
    $('result-record').classList.add('hidden');
    $('result-best').textContent = '…';
    $('result-rank').textContent = '…';
    $('result-msg').textContent = 'Enregistrement du score…';
    show('result');

    var g = game;
    waitForId(g, 3000).then(function () {
      if (!g.id) throw new Error('no game id');
      return call('submitScore', { gameId: g.id, score: g.score, correct: g.correct });
    }).then(function (r) {
      profile.best = r.best;
      profile.rank = r.rank;
      $('result-best').textContent = r.best;
      $('result-rank').textContent = r.rank ? '#' + r.rank + (r.total ? ' / ' + r.total : '') : '–';
      $('result-record').classList.toggle('hidden', !r.newRecord);
      $('result-msg').textContent = messageFor(g);
      refreshHome();
    }).catch(function (err) {
      $('result-best').textContent = profile.best || '–';
      $('result-rank').textContent = profile.rank ? '#' + profile.rank : '–';
      $('result-msg').textContent = (err && err.message) ? 'Score non enregistré : ' + err.message : 'Score non enregistré (connexion ?)';
    });
  }

  // Le startGame peut ne pas avoir encore répondu : on attend un peu.
  function waitForId(g, ms) {
    return new Promise(function (resolve) {
      var t0 = Date.now();
      (function check() {
        if (g.id || Date.now() - t0 > ms) return resolve();
        setTimeout(check, 100);
      })();
    });
  }

  function messageFor(g) {
    if (g.correct === 0) return 'Allez, on s’échauffe !';
    if (g.correct < 10) return 'Pas mal ! Essaie d’enchaîner les combos.';
    if (g.correct < 20) return 'Très bien ! Tu calcules vite.';
    if (g.correct < 30) return 'Impressionnant !';
    return 'Calculatrice humaine 🤯';
  }

  // ---------- Classement ----------
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function loadBoard() {
    var list = $('board-list');
    list.innerHTML = '<li class="empty">Chargement…</li>';
    $('board-me').textContent = '';
    show('board');
    call('leaderboard', {}).then(function (r) {
      applyProfile(r);
      if (!r.top.length) {
        list.innerHTML = '<li class="empty">Personne n’a encore joué. Lance-toi !</li>';
      } else {
        var medals = ['🥇', '🥈', '🥉'];
        list.innerHTML = r.top.map(function (p, i) {
          var me = p.tgId === r.me.tgId ? ' class="me"' : '';
          return '<li' + me + '><span class="pos">' + (medals[i] || (i + 1)) + '</span>' +
            '<span class="name">' + escapeHtml(p.name) + '</span>' +
            '<span class="pts">' + p.bestScore + '</span></li>';
        }).join('');
      }
      $('board-me').textContent = r.me.best
        ? 'Ton record : ' + r.me.best + ' pts — rang #' + r.me.rank + ' sur ' + r.total
        : 'Tu n’as pas encore de score.';
    }).catch(function () {
      list.innerHTML = '<li class="empty">Impossible de charger le classement.</li>';
    });
  }

  function applyProfile(r) {
    profile.best = r.me.best;
    profile.rank = r.me.rank;
    profile.botUsername = r.botUsername;
    refreshHome();
  }

  function refreshHome() {
    $('home-best').textContent = profile.best || '–';
    $('home-rank').textContent = profile.rank ? '#' + profile.rank : '–';
  }

  // ---------- Partage ----------
  function share() {
    var score = game ? game.score : profile.best;
    var text = 'J’ai fait ' + score + ' points à Calcul Express 🧮 Tu fais mieux ?';
    var link = profile.botUsername ? 'https://t.me/' + profile.botUsername : '';
    var url = 'https://t.me/share/url?url=' + encodeURIComponent(link || ' ') + '&text=' + encodeURIComponent(text);
    if (tg && tg.openTelegramLink && inTelegram) tg.openTelegramLink(url);
    else window.open(url, '_blank');
  }

  // ---------- Événements ----------
  $('keypad').addEventListener('pointerdown', function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;
    e.preventDefault();
    press(btn.getAttribute('data-k'));
  });

  document.addEventListener('keydown', function (e) {
    if (!game || game.over || !$('screen-game').classList.contains('active')) return;
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
    else if (e.key === 'Enter' || e.key === ' ') press('skip');
  });

  $('btn-play').addEventListener('click', startGame);
  $('btn-replay').addEventListener('click', startGame);
  $('btn-board-play').addEventListener('click', startGame);
  $('btn-board').addEventListener('click', loadBoard);
  $('btn-result-board').addEventListener('click', loadBoard);
  $('btn-board-back').addEventListener('click', function () { show('home'); });
  $('btn-share').addEventListener('click', share);
  if (tg && tg.BackButton) tg.BackButton.onClick(function () { show('home'); });

  // Au démarrage : récupérer record + rang.
  call('leaderboard', {}).then(applyProfile).catch(function () { /* hors ligne */ });
})();
