/* ==========================================================================
 * awards-store.js — 우리 반 어워즈 저장소 (학생 화면, 선생님 화면이 함께 씀)
 *
 * 저장 위치 (Firebase 프로젝트 mjwnote 의 Firestore)
 *   awards/{코드}                    반 이름, 학생 명단, 열림/닫힘 (비밀번호는 여기 없음)
 *   awards/{코드}/keys/{열쇠}         비밀번호를 암호화한 값이 문서 이름. 비밀번호를 아는 사람만 찾을 수 있음
 *   awards/{코드}/teachers/{로그인ID}  열쇠로 들어온 선생님 기기 (결과를 읽을 수 있는 기기)
 *   awards/{코드}/votes/{암호화된 이름} "이 학생은 냈음" 표시 (두 번 내기 방지)
 *   awards/{코드}/responses/{무작위}   응답 1개 (누가 냈는지는 적지 않음 = 익명). 선생님만 읽을 수 있음
 *
 * 보안 규칙은 ../firestore.rules 에 있습니다.
 * 주소 끝에 ?local=1 을 붙이면 Firebase 대신 이 브라우저에만 저장합니다(연습용).
 * ========================================================================== */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var cfg = window.FIREBASE_CONFIG || {};
  var useFirebase = params.get('local') !== '1' && !!(cfg.apiKey && String(cfg.apiKey).indexOf('여기에') < 0);

  function up(code) { return String(code).trim().toUpperCase(); }
  async function sha256(text) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function voterId(code, name) { return sha256('awards|' + up(code) + '|' + String(name).trim()); }
  function keyOf(code, pw) { return sha256('awards-pw|' + up(code) + '|' + pw); }
  function randomId() {
    var a = new Uint8Array(12); crypto.getRandomValues(a);
    return Array.from(a).map(function (b) { return b.toString(36).padStart(2, '0'); }).join('').slice(0, 20);
  }

  // ---------------- Firebase ----------------
  function firebaseBackend() {
    firebase.initializeApp(cfg);
    var db = firebase.firestore();
    var ready = firebase.auth().signInAnonymously();
    function room(code) { return db.collection('awards').doc(up(code)); }
    function sub(code, name, id) { return room(code).collection(name).doc(id); }
    async function uid() { await ready; return firebase.auth().currentUser.uid; }
    return {
      ready: ready,
      getConfig: async function (code) { await ready; var s = await room(code).get(); return s.exists ? s.data() : null; },
      saveConfig: async function (code, patch) { await ready; await room(code).update(patch); },
      create: async function (code, config, key) {
        await ready;
        if ((await room(code).get()).exists) throw new Error('이미 있는 투표 코드예요. 다른 코드를 쓰세요.');
        var b = db.batch();
        b.set(room(code), config);
        b.set(sub(code, 'keys', key), { k: 1 });
        b.set(sub(code, 'teachers', await uid()), { key: key });
        await b.commit();
      },
      // 비밀번호(열쇠)가 맞으면 이 기기를 선생님 기기로 등록
      login: async function (code, key) {
        await ready;
        if (!(await room(code).get()).exists) throw new Error('이 코드로 만든 투표가 없어요.');
        if (!(await sub(code, 'keys', key).get()).exists) throw new Error('비밀번호가 맞지 않아요.');
        await sub(code, 'teachers', await uid()).set({ key: key });
      },
      hasVoted: async function (code, vid) { await ready; return (await sub(code, 'votes', vid).get()).exists; },
      submitOnce: async function (code, vid, rid, data) {
        await ready;
        return db.runTransaction(async function (t) {
          var v = await t.get(sub(code, 'votes', vid));
          if (v.exists) return false;
          t.set(sub(code, 'votes', vid), { done: true }); // 시간은 적지 않음(응답과 짝짓지 못하게)
          t.set(sub(code, 'responses', rid), data);
          return true;
        });
      },
      loadAll: async function (code) {
        await ready;
        var c = await room(code).get();
        var rs = await room(code).collection('responses').get();
        var vs = await room(code).collection('votes').get();
        var responses = [], voted = {};
        rs.forEach(function (d) { responses.push(Object.assign({ id: d.id }, d.data())); });
        vs.forEach(function (d) { voted[d.id] = true; });
        return { config: c.exists ? c.data() : null, responses: responses, votedIds: voted };
      },
      delVote: async function (code, vid) { await ready; await sub(code, 'votes', vid).delete(); },
      delResponse: async function (code, rid) { await ready; await sub(code, 'responses', rid).delete(); }
    };
  }

  // ---------------- 연습 모드 (이 브라우저에만 저장) ----------------
  function localBackend() {
    var KEY = 'awards_local_v2';
    function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
    function save(m) { localStorage.setItem(KEY, JSON.stringify(m)); }
    function room(m, code) { return m[up(code)]; }
    return {
      ready: Promise.resolve(),
      getConfig: async function (code) { var r = room(load(), code); return r ? r.config : null; },
      saveConfig: async function (code, patch) { var m = load(); Object.assign(room(m, code).config, patch); save(m); },
      create: async function (code, config, key) {
        var m = load();
        if (m[up(code)]) throw new Error('이미 있는 투표 코드예요. 다른 코드를 쓰세요.');
        m[up(code)] = { config: config, key: key, votes: {}, responses: {} }; save(m);
      },
      login: async function (code, key) {
        var r = room(load(), code);
        if (!r) throw new Error('이 코드로 만든 투표가 없어요.');
        if (r.key !== key) throw new Error('비밀번호가 맞지 않아요.');
      },
      hasVoted: async function (code, vid) { var r = room(load(), code); return !!(r && r.votes[vid]); },
      submitOnce: async function (code, vid, rid, data) {
        var m = load(), r = room(m, code);
        if (r.votes[vid]) return false;
        r.votes[vid] = { done: true }; r.responses[rid] = data; save(m); return true;
      },
      loadAll: async function (code) {
        var r = room(load(), code);
        if (!r) return { config: null, responses: [], votedIds: {} };
        return {
          config: r.config, votedIds: r.votes,
          responses: Object.keys(r.responses).map(function (id) { return Object.assign({ id: id }, r.responses[id]); })
        };
      },
      delVote: async function (code, vid) { var m = load(); delete room(m, code).votes[vid]; save(m); },
      delResponse: async function (code, rid) { var m = load(); delete room(m, code).responses[rid]; save(m); }
    };
  }

  var be = useFirebase ? firebaseBackend() : localBackend();

  window.AwardsStore = {
    mode: useFirebase ? 'firebase' : 'local',
    ready: be.ready,

    getConfig: function (code) { return be.getConfig(code); },
    saveConfig: function (code, patch) { return be.saveConfig(code, patch); },

    createVote: async function (code, info, password) {
      await be.create(code, { className: info.className, roster: info.roster, open: true, createdAt: Date.now() }, await keyOf(code, password));
    },
    checkPassword: async function (code, password) { await be.login(code, await keyOf(code, password)); },

    hasVoted: async function (code, name) { return be.hasVoted(code, await voterId(code, name)); },

    // 응답 저장. 이미 낸 학생이면 false
    submit: async function (code, name, answers) {
      return be.submitOnce(code, await voterId(code, name), randomId(), { answers: answers, at: Date.now() });
    },

    // 선생님용: 설정 + 모든 응답 + 낸 학생 이름
    loadAll: async function (code) {
      var d = await be.loadAll(code), voted = [];
      d.responses.sort(function (a, b) { return a.at - b.at; });
      if (d.config) {
        for (var i = 0; i < d.config.roster.length; i++) {
          if (d.votedIds[await voterId(code, d.config.roster[i])]) voted.push(d.config.roster[i]);
        }
      }
      return { config: d.config, responses: d.responses, voted: voted };
    },

    // 선생님용: 다른 친구 이름으로 잘못 낸 경우, 진짜 주인이 낼 수 있게 "냈음" 표시 지우기
    allowRevote: async function (code, name) { return be.delVote(code, await voterId(code, name)); },
    deleteResponse: function (code, rid) { return be.delResponse(code, rid); }
  };
})();
