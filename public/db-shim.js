// Cầu nối: giữ nguyên giao diện db (collection/doc/set/update/delete/onSnapshot) nhưng nói chuyện với máy chủ qua /api.
(function () {
  var subs = [], cache = {};
  function codes() { try { return localStorage.getItem('vm_codes') || '[]'; } catch (e) { return '[]'; } }
  function api(method, url, data) {
    return fetch(url, { method: method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-codes': codes() }, body: data === undefined ? undefined : JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && url.indexOf('/api/login') < 0) { try { localStorage.removeItem('vm_user'); sessionStorage.removeItem('vm_user'); } catch (e) {} if (window.__loggedIn) location.reload(); }
        if (!r.ok) return Promise.reject({ code: r.status, message: j.error || 'Lỗi' });
        return j; }); });
  }
  function snap(docs) { return { docs: docs.map(function (d) { return { id: d.id, exists: true, data: function () { return JSON.parse(JSON.stringify(d.data)); } }; }), size: docs.length, empty: !docs.length }; }
  function run(q, docs) {
    docs = docs.slice();
    if (q.ob) docs.sort(function (a, b) { var x = a.data[q.ob.f], y = b.data[q.ob.f]; return (x < y ? -1 : x > y ? 1 : 0) * (q.ob.d === 'desc' ? -1 : 1); });
    if (q.lim) docs = docs.slice(0, q.lim); return snap(docs);
  }
  function load(c) { return api('GET', '/api/c/' + c).then(function (j) { cache[c] = j.docs; return j.docs; }); }
  function refresh(c) { load(c).then(function () { subs.forEach(function (s) { if (s.q.c === c) s.fn(run(s.q, cache[c])); }); }).catch(function () {}); }
  function mkq(q) {
    return {
      orderBy: function (f, d) { return mkq(Object.assign({}, q, { ob: { f: f, d: d } })); },
      limit: function (n) { return mkq(Object.assign({}, q, { lim: n })); },
      onSnapshot: function (fn, err) {
        var s = { q: q, fn: fn }; subs.push(s);
        load(q.c).then(function (d) { fn(run(q, d)); }).catch(function (e) { if (err) err(e); else fn(snap([])); });
        return function () { subs = subs.filter(function (x) { return x !== s; }); };
      },
      doc: function (id) {
        var u = '/api/c/' + q.c + '/' + encodeURIComponent(id);
        return { set: function (x) { return api('PUT', u, x); }, update: function (x) { return api('PATCH', u, x); }, delete: function () { return api('DELETE', u); } };
      }
    };
  }
  var db = { collection: function (c) { return mkq({ c: c }); } };
  try { var es = new EventSource('/api/events'); es.onmessage = function (e) { refresh(e.data); }; } catch (e) {}
  setInterval(function () { subs.forEach(function (s) { }); }, 60000);
  window.__API = api;
  window.claude = { use: function (n) { return Promise.resolve(n === 'db' ? db : null); } };
})();
