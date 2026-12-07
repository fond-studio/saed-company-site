(function () {
  var SMS = "+16506139408";
  var view = document.getElementById("view");
  var tabs = document.getElementById("tabs");
  var STAT = {idle: "فاضي", busy: "شغال", done: "سلّم"};
  var TSTAT = {todo: "لسه", doing: "شغال", done: "خلص"};
  var current = "company", openId = null, openAdd = false, confirmStop = false;
  var running = {}, ACTIVE = null;
  var store = {
    get: function (k, d) { try { var v = window.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function ar(s) { return String(s).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".charAt(d); }); }
  function short(s, n) {
    s = String(s || "").replace(/\s+/g, " ");
    if (s.length <= n) return s;
    var cut = s.slice(0, n - 1), sp = cut.lastIndexOf(" ");
    if (sp > n * 0.45) cut = cut.slice(0, sp);
    return cut.replace(/[\s:«»]+$/, "") + "…";
  }
  function today() { return ar(new Date().toLocaleDateString("ar-EG", {day: "numeric", month: "long"})); }
  function fmtDur(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) {
      if (s === 1) return "ثانية واحدة";
      if (s === 2) return "ثانيتين";
      if (s <= 10) return ar(s) + " ثواني";
      return ar(s) + " ثانية";
    }
    var m = Math.floor(s / 60), r = s % 60;
    var mt = m === 1 ? "دقيقة" : m === 2 ? "دقيقتين" : ar(m) + " دقيقة";
    return r ? mt + " و" + ar(r) + " ثانية" : mt;
  }
  function fmtLive(ms) { return ar(Math.max(0, Math.round(ms / 1000))) + " ث"; }
  function cycleTime(f) {
    var tf = f.time || {}, sum = 0, any = false, live = false;
    for (var k in tf) {
      if (!tf.hasOwnProperty(k)) continue;
      var r = tf[k];
      if (!r || !r.start) continue;
      any = true; sum += (r.end || Date.now()) - r.start;
      if (!r.end) live = true;
    }
    if (!any) return "";
    return (live ? "الوقت" : "الوقت الكلي") + ": " + fmtDur(sum);
  }
  /* أي وقت جاي من السيرفر بصيغة ISO بيتعرض بالعربي بتوقيت القاهرة */
  function fmtTime(v) {
    var t = String(v == null ? "" : v);
    if (!/^\d{4}-\d{2}-\d{2}T/.test(t)) return t;
    var d = new Date(t);
    if (isNaN(d.getTime())) return t;
    try { return ar(d.toLocaleTimeString("ar-EG", {hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo"})); }
    catch (e) { return ar(d.toLocaleTimeString("ar-EG", {hour: "numeric", minute: "2-digit"})); }
  }
  function nowTime() { return ar(new Date().toLocaleTimeString("ar-EG", {hour: "numeric", minute: "2-digit"})); }

  /* ================= إعداد السيرفر =================
     كل نداء للسيرفر بيخرج من هنا. لو الرابط أو اسم راوت اتغير،
     بيتغير في الكائن ده بس ومفيش حاجة تانية في الصفحة تتلمس. */
  var API = {
    base: "",
    routes: {
      health: "/api/health",
      topics: "/api/topics",
      deliver: "/api/deliver",
      review: "/api/review",
      guard: "/api/guard",
      confirm: "/api/confirm",
      publish: "/api/publish",
      video: "/api/video",
      videoMeta: "/api/video/meta",
      password: "/password"
    },
    timeout: 300000
  };
  var conn = "unknown";
  function setConn(state) { if (conn === state) return; conn = state; runbar(); }
  function connHtml() {
    var cls = conn === "on" ? "on" : conn === "off" ? "off" : "wait";
    var lbl = conn === "on" ? "متصل" : conn === "off" ? "مش متصل" : "بجرب الاتصال";
    return '<span class="conn ' + cls + '">' + lbl + "</span>";
  }
  function xhr(method, url, payload, cb, tmo) {
    var x = new XMLHttpRequest(), done = false;
    function fin(err, data) { if (done) return; done = true; cb(err, data); }
    try {
      x.open(method, url, true);
      x.timeout = tmo || API.timeout;
      if (payload) x.setRequestHeader("Content-Type", "application/json");
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        if (!x.status) return fin("السيرفر مش راد، بجرب تاني");
        var data = null;
        try { data = JSON.parse(x.responseText); } catch (e) { data = null; }
        fin(null, data);
      };
      x.ontimeout = function () { fin("السيرفر مش راد، بجرب تاني"); };
      x.onerror = function () { fin("السيرفر مش راد، بجرب تاني"); };
      x.send(payload ? JSON.stringify(payload) : null);
    } catch (e) { fin("مش قادر أوصل للسيرفر"); }
  }
  function checkConn() {
    setConn("unknown");
    xhr("GET", API.base + API.routes.health, null, function (err, data) { setConn(!err && data && data.ok === true ? "on" : "off"); }, 15000);
  }
  /* نداء واحد لكل وظيفة: POST بجسم JSON، والرد {ok:true, text:"..."} أو {ok:false, error:"..."} */
  function call(route, payload, cb) {
    xhr("POST", API.base + route, payload, function (err, data) {
      if (err) { setConn("off"); return cb(err); }
      setConn("on");
      if (!data) return cb("رد السيرفر مش مفهوم");
      if (data.ok !== true) return cb(data.error ? String(data.error) : "السيرفر رجّع خطأ");
      cb(null, data);
    });
  }
  function body(topic, role, action) {
    var f = flow(), prev = "";
    if (action === "script") prev = (f.deliv[2] && f.deliv[2].text) || "";
    else if (action === "design") prev = (f.deliv[3] && f.deliv[3].text) || "";
    else if (action === "description") prev = (f.deliv[5] && f.deliv[5].text) || "";
    return {
      instruction: f.edit || "",
      script: (f.deliv[2] && f.deliv[2].text) || "",
      description: (f.deliv[5] && f.deliv[5].text) || "",
      previous: prev,
      topic: topic ? topic.angle : "",
      platform: topic ? topic.plat : "",
      why: topic ? topic.why : "",
      source: topic ? topic.src : "",
      material: topic ? [topic.news, topic.snippet, topic.why, topic.material].filter(Boolean).join("\n") : "",
      url: topic ? (topic.url || "") : "",
      role: role,
      action: action
    };
  }

  /* مواضيع مدير التخطيط: بتتجاب من السيرفر، ومفيش نص بديل صامت. */
  var TC = {items: [], state: "idle", err: "", round: -1, arch: false};
  function normTopics(list) {
    var out = [];
    for (var i = 0; i < list.length && out.length < 3; i++) {
      var t = list[i] || {};
      out.push({
        plat: t.plat || t.platform || "",
        angle: t.angle || t.title || t.topic || "",
        why: t.why || t.reason || "",
        src: t.src || t.source || "",
        url: t.url || "",
        news: t.news || "",
        snippet: t.snippet || ""
      });
    }
    return out;
  }
  function parseTopics(data) {
    var raw = data.text != null ? data.text : data.topics;
    if (Object.prototype.toString.call(raw) === "[object Array]") return normTopics(raw);
    var s = String(raw == null ? "" : raw).replace(/^\s+|\s+$/g, "");
    if (!s) return [];
    try {
      var j = JSON.parse(s);
      if (Object.prototype.toString.call(j) === "[object Array]") return normTopics(j);
      if (j && j.topics) return normTopics(j.topics);
    } catch (e) {}
    var out = [];
    s.split(/\n+/).forEach(function (line) {
      line = line.replace(/^\s*[-*\u2022\d\u0660-\u0669]+\s*[).\-:]?\s*/, "").replace(/^\s+|\s+$/g, "");
      if (!line || out.length >= 3) return;
      var p = line.split("|");
      function cl(x) { return String(x == null ? "" : x).replace(/^\s+|\s+$/g, ""); }
      if (p.length >= 2) out.push({plat: cl(p[0]), angle: cl(p[1]), why: cl(p[2]), src: cl(p[3]), url: ""});
      else out.push({plat: "", angle: line, why: "", src: "", url: ""});
    });
    return out;
  }
  function loadTopics(round) {
    TC.state = "loading"; TC.err = "";
    refresh();
    call(API.routes.topics, {role: "planner", action: "topics", round: round || 0, count: 3}, function (err, data) {
      if (err) { TC.state = "err"; TC.err = err; refresh(); return; }
      var list = parseTopics(data);
      if (!list.length) { TC.state = "err"; TC.err = "السيرفر رجّع رد فاضي"; refresh(); return; }
      TC.items = list; TC.state = "ready"; TC.round = round || 0; refresh();
    });
  }
  function maybeLoadTopics() {
    var f = flow();
    if (f.stage !== 0) return;
    if (TC.state === "idle") loadTopics(f.round || 0);
    else if (TC.state === "ready" && TC.round !== (f.round || 0)) loadTopics(f.round || 0);
  }
  document.getElementById("today").textContent = ar(new Date().toLocaleDateString("ar-EG", {weekday: "long", day: "numeric", month: "long"}));

  /* ============ نقطة التوصيل بالعامل ============
     المراحل: ٠ اختيار موضوع، ١ سكريبت، ٢ تصميم، ٣ مراجعة الجودة،
     ٤ الحامي والمراقب، ٥ الوصف والهاشتاج، ٦ جاهز للنشر.
     المرحلة ٧ (اتنشر) موجودة في الرسم بس مفيش حاجة بتوصلها،
     لأن مفيش راوت نشر على السيرفر. أي كلام عن النشر لازم ييجي
     من نشر حقيقي متأكد، مش من /confirm.
     كل الدوال دي نداءات حقيقية للسيرفر، ومفيش نص بديل صامت:
     لو السيرفر مش راد، المكتب بيقولها والدورة بتوقف.
       topics(round) -> [{plat, angle, why, src, url}]
       deliver(stage, topic, done) -> done("نص التسليم")
       review(topic, done) -> done({ok, reason})
       guard(topic, done) -> done({ok, reason})
       confirm(topic, done) -> done({plat, time})  // تأكيد جاهزية بس، مش نشر
     الصفحة مبتنشرش حاجة ومفيش زرار نشر. */
  var WORKER = {
    topics: function () { return TC.items; },
    deliver: function (stage, topic, done) {
      var role = stage === 1 ? "writer" : stage === 2 ? "designer" : "publisher";
      var action = stage === 1 ? "script" : stage === 2 ? "design" : "description";
      call(API.routes.deliver, body(topic, role, action), function (err, data) {
        if (err) return done(err);
        var text = String(data.text == null ? "" : data.text).replace(/^\s+|\s+$/g, "");
        if (!text) return done("السيرفر رجّع نص فاضي");
        done(null, text);
      });
    },
    review: function (topic, done) {
      call(API.routes.review, body(topic, "reviewer", "review"), function (err, data) {
        if (err) return done(err);
        done(null, {ok: data.pass !== false, reason: String(data.text || data.reason || "")});
      });
    },
    guard: function (topic, done) {
      call(API.routes.guard, body(topic, "guardian", "guard"), function (err, data) {
        if (err) return done(err);
        done(null, {ok: data.pass !== false, reason: String(data.text || data.reason || "")});
      });
    },
    /* النشر: بيرفع المقال الجاهز على يوتيوب. السيرفر بيرفعه مرة واحدة بس
       وبيرجع نفس الرابط لو اتطلب تاني، فمفيش نسخة تانية من نفس المقال. */
    publish: function (f, done) {
      var t = f.topic || {};
      var desc = (f.deliv && f.deliv[5] && f.deliv[5].text) || "";
      call(API.routes.publish, {angle: t.angle || "", title: t.angle || "", description: desc, privacy: "public"}, function (err, data) {
        if (err) return done(err);
        if (!data.id) return done("السيرفر مردّش برقم فيديو");
        done(null, {id: String(data.id), url: data.url || ("https://youtu.be/" + data.id), privacy: data.privacy || "public"});
      });
    },
    /* تأكيد الجاهزية. الرد معناه إن السيرفر شاف الشغل ورد، مش إن حاجة اتنشرت. */
    confirm: function (topic, done) {
      call(API.routes.confirm, body(topic, "publisher", "publish"), function (err, data) {
        if (err) return done(err);
        done(null, {
          plat: data.platform || (topic ? topic.plat : ""),
          time: data.time || nowTime()
        });
      });
    }
  };

  var FLOWKEY = "flow.v1", GUIDEKEY = "guide.v1", PUBKEY = "published.v1";
  function flow() {
    var f = store.get(FLOWKEY, null);
    if (!f || typeof f.stage !== "number") f = {stage: 0, round: 0, topic: null, deliv: {}, verdict: {}, published: null, ready: null, redo: false, auto: false};
    if (!f.deliv) f.deliv = {};
    if (!f.verdict) f.verdict = {};
    if (!f.time) f.time = {};
    if (typeof f.ready === "undefined") f.ready = null;
    return f;
  }
  function saveFlow(f) { store.set(FLOWKEY, f); }
  function refresh() {
    runbar();
    if (current === "company") show("company");
    else if (openId) openCard(openId);
  }
  function vd(f, id) { return f.verdict ? f.verdict[id] : null; }

  /* ---------- حالة المكاتب ---------- */
  function deskStates() {
    var f = flow(), st = f.stage, s = {}, rv = vd(f, 4), gd = vd(f, 7), a = f.topic ? short(f.topic.angle, 22) : "";
    function set(id, status, chip, last) { s[id] = {status: status, chip: chip || "", last: last || ""}; }
    /* "شغال" بس لما الخطوة بتشتغل فعلاً. الشغل اللي مستني خطوة بيتكتب "مستني". */
    function wc(txt) { return (ACTIVE === st ? "شغال على: " : "مستني: ") + txt; }
    set(1, st === 0 && TC.state === "loading" ? "busy" : "idle",
      st === 0 ? (TC.state === "loading" ? "شغال على: تجهيز ٣ مواضيع من ترند النهاردة" : TC.state === "ready" ? "٣ مواضيع جاهزة، اختار واحد" : "مستني اختيارك للموضوع") : "الموضوع معتمد",
      st > 0 && f.topic ? "اقترح: " + short(f.topic.angle, 26) : "");
    set(2, ACTIVE === 1 ? "busy" : "idle", st === 1 ? wc("كتابة سكريبت عن «" + a + "»") : "",
      f.deliv[2] ? "آخر شغل: " + short(f.deliv[2].text, 26) : "");
    set(3, ACTIVE === 2 ? "busy" : "idle", st === 2 ? wc(f.redo ? "تعديل بعد الرفض «" + a + "»" : "تصميم «" + a + "»") : "",
      f.deliv[3] ? "آخر شغل: " + short(f.deliv[3].text, 26) : "");
    set(4, ACTIVE === 3 ? "busy" : "idle", st === 3 ? wc("مراجعة قبل النشر") : rv ? (rv.ok ? "المراجعة: قبل" : "المراجعة: رفض — " + short(rv.reason, 18)) : "", "");
    set(7, ACTIVE === 4 ? "busy" : "idle", st === 4 ? wc("فحص التحذيرات والحقوق") : gd ? (gd.ok ? "الحماية: مفيش تحذير" : "الحماية: وقف — " + short(gd.reason, 18)) : "", "");
    set(5, ACTIVE === 5 ? "busy" : (st === 6 || st === 7) ? "done" : "idle",
      st === 5 ? wc("الوصف والهاشتاج") : st === 6 ? (f.ready ? "جاهز للنشر" : "جاهز للنشر، مستني تأكيد السيرفر") :
      st === 7 && f.published ? "اتنشر على " + f.published.plat + " " + fmtTime(f.published.time) : "",
      f.deliv[5] ? "آخر شغل: " + short(f.deliv[5].text, 26) : "");
    [6, 8, 9, 10].forEach(function (i) { set(i, "idle", "", ""); });
    if (st === 0 && TC.state === "err") { s[1].status = "idle"; s[1].chip = TC.err || "السيرفر مش راد، بجرب تاني"; s[1].bad = true; }
    if (f.err && f.err.stage === st) {
      var bad = st === 1 ? 2 : st === 2 ? 3 : st === 3 ? 4 : st === 4 ? 7 : 5;
      if (s[bad]) { s[bad].status = "idle"; s[bad].chip = f.err.msg; s[bad].bad = true; }
    }
    return s;
  }

  /* ---------- تشغيل المراحل ---------- */
  /* المراجعة أو الحماية رفضت: الشغل بيرجع للكاتب بسبب الرفض، وبعد ٣ مرات بيقف ويقول السبب. */
  function sendBack(g, reason) {
    g.redos = (g.redos || 0) + 1;
    g.deliv[2] = null; g.deliv[3] = null; g.deliv[5] = null;
    g.ready = null;
    if (g.redos > 3) {
      g.stage = 1; g.auto = false;
      g.err = {stage: 1, msg: "الشغل اترفض ٣ مرات ومش بيعدي: " + (reason || ""), date: today()};
      return;
    }
    g.edit = "المراجعة رفضت النسخة اللي فاتت. السبب: " + (reason || "") + " صحّح ده بالظبط واكتب النسخة كاملة تاني من المادة بس، من غير أي حاجة مش فيها.";
    g.stage = 1; g.redo = true;
  }
  function step() {
    var f = flow(), st = f.stage;
    if (st === 0) { refresh(); return; }
    if (st >= 6) {
      if (f.ready) { refresh(); return; }
      awaitServer(); return;
    }
    if (running[st]) return;
    running[st] = true; ACTIVE = st;
    f.time = f.time || {}; f.time[st] = {start: Date.now(), end: null}; saveFlow(f);
    refresh();
    var person = st === 1 ? 2 : st === 2 ? 3 : st === 3 ? 4 : st === 4 ? 7 : 5;
    function fail(err) {
      running[st] = false; ACTIVE = null;
      var g = flow();
      if (g.stage !== st) return;
      if (g.time && g.time[st]) g.time[st].end = Date.now();
      g.err = {stage: st, msg: err, date: today()};
      saveFlow(g);
      refresh();
    }
    if (st === 1 || st === 2 || st === 5) {
      WORKER.deliver(st, f.topic, function (err, text) {
        if (err) return fail(err);
        running[st] = false; ACTIVE = null;
        var g = flow();
        if (g.stage !== st) return;
        g.err = null;
        if (g.time && g.time[st]) g.time[st].end = Date.now();
        g.deliv[person] = {text: text, date: today()};
        g.stage = st + 1;
        if (g.stage === 3) g.redo = false;
        if (g.stage === 6 && g.edit) { g.edit = null; g.auto = false; }
        saveFlow(g);
        refresh();
        if (g.stage === 6) awaitServer();
        else if (flow().auto) step();
      });
    } else if (st === 3) {
      WORKER.review(f.topic, function (err, r) {
        if (err) return fail(err);
        running[st] = false; ACTIVE = null;
        var g = flow();
        if (g.stage !== 3) return;
        g.err = null;
        if (g.time && g.time[st]) g.time[st].end = Date.now();
        g.verdict[4] = {ok: !!r.ok, reason: r.reason || "", date: today()};
        if (r.ok) { g.stage = 4; }
        else { sendBack(g, r.reason); }
        saveFlow(g); refresh();
        if (flow().auto) step();
      });
    } else if (st === 4) {
      WORKER.guard(f.topic, function (err, r) {
        if (err) return fail(err);
        running[st] = false; ACTIVE = null;
        var g = flow();
        if (g.stage !== 4) return;
        g.err = null;
        if (g.time && g.time[st]) g.time[st].end = Date.now();
        g.verdict[7] = {ok: !!r.ok, reason: r.reason || "", date: today()};
        if (r.ok) { g.stage = 5; }
        else { sendBack(g, r.reason); }
        saveFlow(g); refresh();
        if (flow().auto) step();
      });
    }
  }
  /* /confirm بيرجع ok ووقت بس: ده تأكيد جاهزية، مش نشر.
     عشان كده المرحلة بتفضل ٦ (جاهز للنشر) ومفيش أي سطر بيقول اتنشر. */
  function awaitServer() {
    var f = flow();
    if (f.stage !== 6 || running.srv || f.ready) return;
    running.srv = true;
    WORKER.confirm(f.topic, function (err, res) {
      running.srv = false;
      if (err) {
        var e = flow();
        if (e.stage === 6 && !e.ready) {
          e.err = {stage: 6, msg: err, date: today()};
          saveFlow(e);
        }
        refresh();
        return;
      }
      var g = flow();
      if (g.stage !== 6 || !res || g.ready) return;
      var plat = res.plat || (g.topic ? g.topic.plat : "");
      var time = res.time || "";
      g.ready = {plat: plat, time: time, date: today()};
      g.err = null;
      saveFlow(g);
      refresh();
    });
  }
  function approveTopic(i, archived) {
    var f = flow(), t = TOPIC_AT[archived ? "a" + i : String(i)] || (archived ? null : TC.items[i]);
    if (!t) return;
    f.topic = t; f.stage = 1; f.deliv = {}; f.verdict = {}; f.time = {}; f.published = null; f.ready = null; f.redo = false; f.err = null; f.redos = 0; f.videoStale = false;
    confirmClear = false;
    saveFlow(f);
    show("company");
    if (f.auto) step();
  }
  function changeTopic() {
    var f = flow();
    confirmClear = false;
    f.topic = null; f.stage = 0; f.deliv = {}; f.verdict = {}; f.time = {}; f.published = null; f.ready = null; f.redo = false; f.redos = 0;
    saveFlow(f); TC.state = "idle"; TC.items = [];
    show("company");
  }
  function newRound() {
    var f = flow();
    confirmClear = false;
    f.round = (f.round || 0) + 1;
    f.topic = null; f.stage = 0; f.deliv = {}; f.verdict = {}; f.published = null; f.ready = null; f.redo = false;
    saveFlow(f); TC.state = "idle"; TC.items = [];
    show("company");
  }

  /* ---------- شريط التحكم ---------- */
  function runbar() {
    var f = flow(), el = document.getElementById("runbar");
    if (!el) return;
    el.innerHTML =
      '<div class="rbconn">' + connHtml() +
      '<span class="rbtime" id="cycletotal">' + esc(cycleTime(f)) + "</span>" +
      '<button type="button" class="rbping" id="rb-ping">' + (conn === "unknown" ? "بجرب…" : "جرب الاتصال") + "</button></div>" +
      '<div class="rbrow">' +
      '<button type="button" class="rb play' + (f.auto ? " on" : "") + '" id="rb-play">تشغيل الدورة</button>' +
      '<button type="button" class="rb" id="rb-pause">إيقاف مؤقت</button>' +
      '<button type="button" class="rb step" id="rb-step">خطوة</button>' +
      '<button type="button" class="rb stop' + (confirmStop ? " sure" : "") + '" id="rb-stop">' + (confirmStop ? "متأكد؟ دوس تاني" : "إيقاف") + "</button></div>";
  }
  setInterval(function () {
    var tf = flow().time || {}, els = document.querySelectorAll("[data-tm]");
    for (var i = 0; i < els.length; i++) {
      var r = tf[els[i].getAttribute("data-tm")];
      if (r && r.start && !r.end) els[i].textContent = fmtLive(Date.now() - r.start);
    }
    var tot = document.getElementById("cycletotal");
    if (tot) tot.textContent = cycleTime(flow());
  }, 1000);

  function startRun() {
    var f = flow();
    f.auto = true; saveFlow(f); confirmStop = false;
    refresh();
    if (f.stage >= 1 && f.stage <= 5) step();
  }
  function pauseRun() {
    var f = flow();
    f.auto = false; saveFlow(f); confirmStop = false;
    refresh();
  }
  function oneStep() {
    var f = flow();
    f.auto = false; saveFlow(f); confirmStop = false;
    if (f.stage === 0) { refresh(); return; }
    refresh(); step();
  }
  function stopRun() {
    if (!confirmStop) { confirmStop = true; runbar(); return; }
    var f = flow();
    saveFlow({stage: 0, round: f.round || 0, topic: null, deliv: {}, verdict: {}, time: {}, published: null, ready: null, redo: false, auto: false});
    confirmStop = false;
    refresh();
  }

  /* ---------- النشر والمسح ---------- */
  var pubBusy = false, confirmClear = false;
  function publishNow() {
    var f = flow();
    if (pubBusy || f.stage !== 6 || !f.ready || f.published) return;
    pubBusy = true; confirmClear = false; refresh();
    WORKER.publish(f, function (err, r) {
      pubBusy = false;
      var g = flow();
      if (g.stage !== 6 || g.published) { refresh(); return; }
      if (err) {
        g.err = {stage: 6, msg: err, date: today()};
        saveFlow(g); refresh(); return;
      }
      g.err = null;
      g.published = {plat: "youtube", id: r.id, url: r.url, privacy: r.privacy || "unlisted", time: nowTime(), date: today()};
      g.stage = 7;
      saveFlow(g); refresh();
    });
  }
  /* تعديل بالكلام: الملاحظة بتروح للمكاتب مع المادة الأصلية، والشغل بيتعمل تاني. */
  function redoWithInstruction() {
    var f = flow(), el = document.getElementById("editnote");
    var note = el ? String(el.value || "").replace(/^\s+|\s+$/g, "") : "";
    if (!note) { if (el) el.focus(); return; }
    if (pubBusy || !f.topic || f.published) return;
    var g = flow();
    g.edit = note;
    g.stage = 1; g.deliv = {}; g.verdict = {}; g.time = {};
    g.ready = null; g.redo = false; g.err = null; g.auto = true; g.videoStale = true;
    saveFlow(g);
    closeCard();
    show("company");
    step();
  }
  /* مسح المقال من الصفحة بس. مفيش أي نداء ليوتيوب هنا ومفيش حاجة بتتمسح من القناة. */
  function clearArticle() {
    if (pubBusy) return;
    if (!confirmClear) { confirmClear = true; refresh(); return; }
    confirmClear = false;
    var f = flow();
    saveFlow({stage: 0, round: (f.round || 0) + 1, topic: null, deliv: {}, verdict: {}, time: {}, published: null, ready: null, redo: false, auto: false, err: null});
    TC.state = "idle"; TC.items = []; TC.err = "";
    show("company");
    maybeLoadTopics();
  }

  /* معاينة الفيديو: نفس الملف بالظبط اللي زرار النشر بيبعته. لو مفيش ملف، بنقولها. */
  function loadPreview() {
    var box = document.getElementById("pvbox");
    if (!box) return;
    var f = flow(), t = f.topic || {};
    if (!t.angle) { box.innerHTML = '<p class="hint">مفيش مقال جاهز</p>'; return; }
    var q = "?angle=" + encodeURIComponent(t.angle);
    xhr("GET", API.routes.videoMeta + q, null, function (err, d) {
      var b = document.getElementById("pvbox");
      if (!b) return;
      if (err || !d || d.ok !== true) {
        b.innerHTML = '<p class="vd bad">مفيش فيديو جاهز للمقال ده، فمفيش حاجة تتعرض ولا تتنشر.</p>';
        return;
      }
      b.innerHTML = '<video class="pvv" controls playsinline webkit-playsinline preload="metadata" src="' + esc(API.routes.video + q) + '"></video>' +
        '<p class="hint c">ده نفس الملف اللي زرار النشر هيبعته.</p>';
    }, 15000);
  }

  /* ---------- الرسم ---------- */
  function desk(id, mgr, st) {
    var p = PEOPLE[id - 1], c = COLORS[id], skin = SKINS[id % 4];
    var status = st.status;
    var STG = {1: 0, 2: 1, 3: 2, 4: 3, 7: 4, 5: 5};
    var tmEl = "";
    if (STG[id] !== undefined) {
      var trec = (flow().time || {})[STG[id]];
      if (trec && trec.start && !trec.end && status === "busy") {
        tmEl = '<span class="tm live" data-tm="' + STG[id] + '">' + fmtLive(Date.now() - trec.start) + '</span>';
      }
    }
    var glow = status === "busy" ? "#f0c75e" : status === "done" ? "#5fd0a0" : "#2b3646";
    var w = mgr ? 150 : 120;
    var typing = status === "busy" ?
      '<circle class="td" cx="' + (w - 41) + '" cy="51" r="2.4" fill="#0b0e13"/>' +
      '<circle class="td t2" cx="' + (w - 34) + '" cy="51" r="2.4" fill="#0b0e13"/>' +
      '<circle class="td t3" cx="' + (w - 27) + '" cy="51" r="2.4" fill="#0b0e13"/>' : "";
    var s = '<svg viewBox="0 0 ' + w + ' 96" width="100%" aria-hidden="true">' +
      '<ellipse cx="' + (w / 2) + '" cy="90" rx="' + (w / 2 - 6) + '" ry="5" fill="#0b0e13"/>' +
      '<rect x="' + (w / 2 - 20) + '" y="30" width="40" height="30" rx="12" fill="#222a36"/>' +
      '<path d="M' + (w / 2 - 22) + ' 66 Q' + (w / 2 - 22) + ' 40 ' + (w / 2) + ' 40 Q' + (w / 2 + 22) + ' 40 ' + (w / 2 + 22) + ' 66 Z" fill="' + c + '"/>' +
      '<circle cx="' + (w / 2) + '" cy="26" r="11" fill="' + skin + '"/>' +
      '<path d="M' + (w / 2 - 11) + ' 24 Q' + (w / 2) + ' 8 ' + (w / 2 + 11) + ' 24 Q' + (w / 2) + ' 17 ' + (w / 2 - 11) + ' 24 Z" fill="#2a2018"/>' +
      (mgr ? '<rect x="' + (w / 2 - 3) + '" y="42" width="6" height="14" fill="#fff" opacity=".85"/>' : '') +
      '<rect x="6" y="62" width="' + (w - 12) + '" height="9" rx="3" fill="#6b4f3a"/>' +
      '<rect x="12" y="71" width="5" height="17" fill="#4a3727"/><rect x="' + (w - 17) + '" y="71" width="5" height="17" fill="#4a3727"/>' +
      '<rect x="' + (w - 50) + '" y="40" width="34" height="22" rx="3" fill="#1a1f27" stroke="#3a4556" stroke-width="2"/>' +
      '<rect x="' + (w - 47) + '" y="43" width="28" height="16" rx="1" fill="' + glow + '" opacity=".9"/>' +
      typing +
      '<rect x="' + (w - 36) + '" y="62" width="12" height="3" fill="#3a4556"/>' +
      '<rect x="18" y="56" width="10" height="7" rx="2" fill="#e8ecf2" opacity=".8"/>' +
      '</svg>';
    return '<button type="button" class="desk' + (mgr ? " mgr" : "") + '" data-p="' + id + '">' +
      '<span class="dot ' + status + '">' + STAT[status] + '</span>' + (mgr ? '<span class="mtag">مدير</span>' : "") +
      '<span class="art">' + s + '</span><span class="nm" style="color:' + c + '">' + esc(p.name) + '</span>' +
      (st.chip ? '<span class="chip' + (st.bad ? " bad" : "") + '">' + esc(st.chip) + '</span>' : "") + tmEl +
      (st.last ? '<span class="lst">' + esc(st.last) + '</span>' : "") + '</button>';
  }

  function runStateLine(f) {
    var txt = f.auto ? "الدورة شغالة لوحدها" : f.stage === 0 ? "الدورة لسه مبتديتش" : "الدورة واقفة مؤقتًا";
    return '<p class="runstate">' + esc(txt) + " · المكتب بيحرك الشغل مكتب ورا مكتب</p>";
  }

  function guideCard() {
    if (store.get(GUIDEKEY, 0)) return "";
    return '<section class="guide"><b>ابدأ من هنا</b><ol>' +
      "<li>اختر موضوع من مدير التخطيط</li>" +
      "<li>شوف الشغل بيمشي بين المكاتب</li>" +
      "<li>شوف النتيجة في التقرير</li></ol>" +
      '<button type="button" class="gbtn" id="guideok">فهمت</button></section>';
  }

  function pipe(f) {
    var names = ["اختيار", "سكريبت", "تصميم", "مراجعة", "حماية", "نشر"];
    var h = '<div class="pipe">';
    if (f.topic) h += '<p class="pt"><span class="pl">' + esc(f.topic.plat) + "</span>" + esc(f.topic.angle) + "</p>";
    else h += '<p class="pt muted">لسه مفيش موضوع شغال. اختار واحد من لوحة التخطيط في المكتب.</p>';
    h += '<div class="pdots">';
    for (var i = 0; i < 6; i++) {
      var ok = i < f.stage || (i === 5 && f.stage === 7);
      var on = !ok && ((i === f.stage) || (i === 5 && (f.stage === 5 || f.stage === 6)));
      h += '<span class="pdot ' + (ok ? "ok" : on ? "on" : "") + '">' + ar(i + 1) + " " + esc(names[i]) + "</span>";
    }
    return h + "</div></div>";
  }

  function verdictLine(label, v) {
    if (!v) return "";
    return '<p class="vd ' + (v.ok ? "ok" : "bad") + '"><b>' + esc(label) + ":</b> " + (v.ok ? "قبل" : "وقف") + " — " + esc(v.reason) + "</p>";
  }

  var TOPIC_AT = {};
  function topicCard(t, i, archived) {
    TOPIC_AT[archived ? "a" + i : String(i)] = t;
    return '<div class="tpc' + (archived ? " arch" : "") + '">' +
      (t.plat ? '<span class="pl">' + esc(t.plat) + "</span>" : "") +
      '<span class="tan">' + esc(t.angle) + "</span>" +
      (t.why ? '<span class="twhy">' + esc(t.why) + "</span>" : "") +
      (t.src ? '<span class="tsrc">المصدر: ' + esc(t.src) + "</span>" : "") +
      '<button type="button" class="apv" data-topic="' + i + '"' + (archived ? ' data-arch="1"' : "") + '>اعتماد</button></div>';
  }
  function archCard() {
    var batch = (typeof TOPIC_BATCHES !== "undefined" && TOPIC_BATCHES.length) ? TOPIC_BATCHES[(flow().round || 0) % TOPIC_BATCHES.length] : [];
    var h = "";
    for (var k = 0; k < batch.length; k++) h += topicCard(batch[k], k, true);
    return h;
  }
  function board(f) {
    if (f.stage === 0) {
      var h = '<div class="board"><div class="bhead">مواضيع مدير التخطيط</div>';
      if (TC.state === "ready" && TC.items.length) {
        for (var i = 0; i < TC.items.length; i++) h += topicCard(TC.items[i], i, false);
        h += '<button type="button" class="more" id="moretopics">مواضيع تانية</button>';
        h += '<p class="bnote">المواضيع دي جاية من السيرفر دلوقتي، وكل واحد معاه مصدره.</p>';
      } else if (TC.state === "err") {
        h += '<p class="vd bad">' + esc(TC.err || "السيرفر مش راد، بجرب تاني") + "</p>" +
          '<button type="button" class="more" id="topicretry">جرب تاني</button>' +
          '<button type="button" class="more" id="archtoggle">' + (TC.arch ? "اقفل المواضيع المحفوظة" : "شوف مواضيع محفوظة من قبل") + "</button>";
        if (TC.arch) {
          h += '<p class="bnote">دي مواضيع محفوظة من قبل، مش من السيرفر دلوقتي.</p>' + archCard();
        }
      } else {
        h += '<p class="vd wait">السيرفر بيجهّز المواضيع…</p>';
      }
      return h + "</div>";
    }
    var h2 = '<div class="board"><div class="bhead">الموضوع المعتمد</div>' +
      '<p class="pt">' + (f.topic.plat ? '<span class="pl">' + esc(f.topic.plat) + "</span>" : "") + esc(f.topic.angle) + "</p>" +
      (f.topic.why ? '<p class="twhy">' + esc(f.topic.why) + "</p>" : "") +
      (f.topic.src ? '<p class="tsrc">المصدر: ' + esc(f.topic.src) + "</p>" : "") +
      verdictLine("المراجعة", vd(f, 4)) + verdictLine("الحماية", vd(f, 7));
    if (f.stage === 7 && f.published) {
      h2 += '<p class="vd ok"><b>اتنشر:</b> ' + esc(f.published.plat) + " الساعة " + esc(fmtTime(f.published.time)) + " (نشر متأكد)" +
        (f.published.url ? ' — <a class="plink" href="' + esc(f.published.url) + '" target="_blank" rel="noopener">رابط الفيديو</a>' : "") + "</p>" +
        '<button type="button" class="del' + (confirmClear ? " sure" : "") + '" id="cleararticle">' + (confirmClear ? "متأكد؟ دوس تاني تمسح المقال" : "امسح المقال") + "</button>" +
        '<button type="button" class="more" id="newtopic">موضوع جديد</button>';
    } else if (f.stage === 6) {
      if (f.ready) {
        h2 += '<p class="vd wait"><b>جاهز للنشر على ' + esc(f.ready.plat) + '.</b> السيرفر رد الساعة ' + esc(fmtTime(f.ready.time)) + ' إن شغل صاعد تمام. <b>مفيش نشر اتعمل.</b></p>' +
          (f.videoStale ? '<p class="vd bad">الفيديو اتعمل قبل آخر تعديل. افتح مكتب المصمم والمونتير تشوف الفيديو وتعدّل عليه.</p>' : "") +
          '<button type="button" class="pub" id="publish"' + (pubBusy ? ' disabled="disabled"' : "") + ">" + (pubBusy ? "بينشر على يوتيوب…" : "انشر على يوتيوب") + "</button>" +
          '<p class="hint c">الفيديو هيتنشر على يوتيوب بشكل عام (public)، والنشر بيحصل مرة واحدة للمقال ده.</p>';
      } else {
        h2 += '<p class="vd wait"><b>جاهز للنشر.</b> مستني رد السيرفر على الجاهزية. الصفحة مبتنشرش حاجة بنفسها.</p>';
      }
      if (f.err && f.err.stage === 6) h2 += '<p class="vd bad">' + esc(f.err.msg) + " — الشغل واقف هنا ومفيش حاجة اتنشرت.</p>";
      h2 += '<button type="button" class="del' + (confirmClear ? " sure" : "") + '" id="cleararticle">' + (confirmClear ? "متأكد؟ دوس تاني تمسح المقال" : "امسح المقال") + "</button>" +
        '<button type="button" class="more" id="changetopic">تغيير الموضوع</button>';
    } else {
      h2 += '<button type="button" class="more" id="changetopic">تغيير الموضوع</button>';
    }
    return h2 + "</div>";
  }

  function company() {
    var f = flow(), D = deskStates();
    var h = guideCard();
    h += '<section><h2>المكتب</h2>' + runStateLine(f) + '<div class="office">';
    ZONES.forEach(function (z, zi) {
      var mgr = z.team[0];
      h += '<div class="zone z' + zi + '"><div class="zname">قسم ' + esc(z.name) + "</div>" + desk(mgr, true, D[mgr]);
      if (z.team.length === 1) h += board(f);
      h += '<div class="team">';
      for (var i = 1; i < z.team.length; i++) h += desk(z.team[i], false, D[z.team[i]]);
      h += "</div></div>";
    });
    h += '</div><p class="hint c">دوس على أي مكتب تشوف صاحبه وتديله مهمة</p></section>';
    h += '<section><h2>خط الشغل</h2>' + pipe(f) + "</section>";
    h += '<section><h2>القواعد الأربعة</h2><ul class="rules">';
    COMPANY.rules.forEach(function (r) { h += "<li>" + esc(r) + "</li>"; });
    h += "</ul></section>";
    h += '<section><details class="stg"><summary>مراحل الشغل (٨)</summary><ol class="stages">';
    COMPANY.stages.forEach(function (s) { h += "<li><b>" + esc(s[1]) + "</b><span>" + esc(s[2]) + "</span></li>"; });
    return h + "</ol></details></section>";
  }

  var JOB = {
    2: "اكتب سكريبت فيديو قصير عن الموضوع المعتمد، من المادة الأصلية بس.",
    3: "صمّم غلاف الفيديو والنص اللي على الشاشة للسكريبت المعتمد.",
    4: "راجع السكريبت والوصف قبل النشر، وارفض أي حاجة مش موجودة في المادة.",
    5: "اكتب وصف الفيديو والهاشتاجات.",
    7: "افحص السكريبت والوصف على قواعد نشر يوتيوب."
  };
  function openCard(id) {
    var p = PEOPLE[id - 1], z = "", f = flow(), D = deskStates();
    ZONES.forEach(function (q) { var k = q.team.indexOf(id); if (k > -1) z = "قسم " + q.name + (k === 0 ? " (مدير القسم)" : ""); });
    var st = D[id], d = f.deliv[id];
    var m = document.getElementById("modal");
    var h = '<div class="sheet"><button type="button" class="x" id="close">إغلاق</button>' +
      '<div class="who" style="border-color:' + COLORS[id] + '"><h3 style="color:' + COLORS[id] + '">' + esc(p.name) + '</h3><p class="muted">' + z + "</p></div>" +
      '<p class="k">بيشيل</p><p>' + esc(p.carry) + "</p>" +
      '<p class="k">دلوقتي</p><p><span class="pill ' + st.status + '">' + STAT[st.status] + "</span>" +
      (st.chip ? ' <span class="muted">' + esc(st.chip) + "</span>" : "") + "</p>" +
      '<p class="k">آخر تسليم</p><p class="deliv">' + (d ? esc(d.text) + ' <span class="muted">(' + esc(d.date) + ')</span>' : "لسه مفيش") + "</p>";
    if (JOB[id]) {
      h += '<p class="k">مهمته في الدورة دي</p><p>' + esc(JOB[id]) +
        (f.topic ? ' <span class="muted">الموضوع: ' + esc(f.topic.angle) + '</span>' : ' <span class="muted">لسه مفيش موضوع معتمد</span>') + "</p>";
      if (f.edit) h += '<p class="k">ملاحظة إلزامية على الشغل</p><p>' + esc(f.edit) + "</p>";
      if ((id === 4 || id === 7) && f.deliv[2]) h += '<p class="k">النص اللي بيحكم عليه</p><p class="deliv">' + esc(f.deliv[2].text) + "</p>";
      if (id === 5 && f.deliv[5]) h += '<p class="k">الوصف اللي كتبه</p><p class="deliv">' + esc(f.deliv[5].text) + "</p>";
    }
    if (id === 4 || id === 7) {
      var v = vd(f, id);
      h += '<p class="k">الحكم</p><p>' + (v ? (v.ok ? "قبل: " : "وقف: ") + esc(v.reason) + " (" + esc(v.date) + ")" : "لسه محكمش على حاجة") + "</p>";
    }
    if (id === 3) {
      h += '<p class="k">مراجعة الفيديو</p>' +
        '<div class="pv" id="pvbox"><p class="hint">بجيب الفيديو…</p></div>' +
        (f.videoStale ? '<p class="vd bad">الفيديو ده اتعمل قبل آخر تعديل. النص اتغير بعده ولسه محتاج فيديو جديد.</p>' : "") +
        '<div class="ed"><textarea id="editnote" rows="2" placeholder="اكتب عايز تغيّر إيه في الفيديو أو النص (بالعربي)"></textarea>' +
        '<button type="button" class="edb" id="redo">نفّذ التعديل على الشغل</button></div>' +
        '<p class="hint">التعديل بيروح للمكاتب مع المادة الأصلية، والشغل بيتعمل تاني من الأول.</p>';
    }
    if (id === 5) {
      h += '<p class="k">حالة الشغل</p><p>' +
        (f.stage === 7 && f.published ? "اتنشر على " + esc(f.published.plat) + " الساعة " + esc(fmtTime(f.published.time)) + " (نشر متأكد)" + (f.published.url ? ' — <a class="plink" href="' + esc(f.published.url) + '" target="_blank" rel="noopener">رابط الفيديو</a>' : "")
          : f.stage === 6 ? (f.ready ? "جاهز للنشر. السيرفر رد الساعة " + esc(fmtTime(f.ready.time)) + " — مفيش نشر اتعمل" : "جاهز للنشر، مستني تأكيد الجاهزية من السيرفر")
          : "لسه مفيش حاجة جاهزة") + "</p>" +
        '<p class="warn">النشر مش بيحصل من الصفحة. مفيش زرار نشر هنا، ومفيش سطر في الصفحة بيقول اتنشر غير بعد نشر حقيقي متأكد.</p>';
    }
    h += '<p class="k">مهمة للموظف</p>' +
      '<label class="fl">اكتب المهمة أو الملاحظة<textarea id="w-task" rows="2" placeholder="مثال: راجع السكريبت تاني قبل النشر"></textarea></label>' +
      '<div class="flowb"><button type="button" class="ok" id="w-assign">كلّفه بمهمة</button>' +
      '<button type="button" class="no" id="w-back">رجّع الشغل له</button></div>' +
      '<p class="hint">التكليف بيتحفظ على الجهاز ده.</p>';
    m.innerHTML = h + "</div>";
    openId = id;
    if (id === 3) loadPreview();
    m.className = "modal on";
  }
  function closeCard() { document.getElementById("modal").className = "modal"; openId = null; }
  function workerAction(kind) {
    var id = openId, p = PEOPLE[id - 1], el = document.getElementById("w-task");
    var text = el ? el.value.replace(/^\s+|\s+$/g, "") : "";
    if (kind === "assign") {
      if (!text) { if (el) el.focus(); return; }
    } else {
      var f = flow();
      var from = f.stage === 1 ? "الكاتب" : f.stage === 2 ? "المصمم والمونتير" : f.stage === 3 ? "مراجع الجودة" : f.stage === 4 ? "الحامي والمراقب" : f.stage === 5 ? "مدير النشر" : "";
      if (from) {
        f.stage = id === 4 || id === 7 ? 3 : id === 5 ? 5 : id === 3 ? 2 : id === 2 ? 1 : f.stage;
        f.verdict = {}; f.redo = id === 3 || id === 7;
        saveFlow(f);
      }
    }
    closeCard();
    refresh();
  }

  var OWNER = {
    0: {who: "محمود", what: "مستني اختيارك للموضوع"},
    1: {who: "الكاتب", what: "بيكتب السكريبت"},
    2: {who: "المصمم والمونتير", what: "بيصمم"},
    3: {who: "مراجع الجودة", what: "بيراجع"},
    4: {who: "الحامي والمراقب", what: "بيفحص التحذيرات والحقوق"},
    5: {who: "مدير النشر", what: "بيجهّز الوصف والهاشتاج"},
    6: {who: "مدير النشر", what: "جاهز للنشر — مفيش نشر اتعمل"},
    7: {who: "مدير النشر", what: "اتنشر"}
  };
  function tasks() {
    var f = flow(), saved = store.get("tasks.v1", []);
    var rows = [];
    if (f.topic) {
      var o = OWNER[f.stage] || {who: "—", what: "—"};
      rows.push({text: f.topic.angle, plat: f.topic.plat, owner: o.who, stage: o.what,
        upd: today(), state: f.stage === 7 ? "done" : "doing"});
    } else if (f.stage === 0) {
      rows.push({text: "اختيار موضوع من الـ٣ اللي مدير التخطيط اقترحهم", plat: "", owner: "محمود",
        stage: "مستني اختيارك", upd: today(), state: "doing"});
    }
    saved.forEach(function (t) {
      rows.push({text: t.text, plat: "", owner: t.owner, stage: "مهمة مستلمة منك", upd: t.date || today(), state: t.state});
    });
    var h = "<section><h2>المهام (" + ar(rows.length) + ")</h2>";
    if (!rows.length) h += '<p class="empty">مفيش مهام شغالة، مدير التخطيط لسه مجابش مواضيع</p>';
    rows.forEach(function (r) {
      h += '<article class="card"><p class="tt">' + (r.plat ? '<span class="pl">' + esc(r.plat) + "</span>" : "") + esc(r.text) + "</p>" +
        '<p class="muted">المسؤول: ' + esc(r.owner) + "</p>" +
        '<div class="row between"><span class="muted">المرحلة: ' + esc(r.stage) + "</span>" +
        '<span class="pill ' + (r.state === "done" ? "done" : r.state === "doing" ? "busy" : "idle") + '">' +
        (r.state === "done" ? "خلص" : r.state === "doing" ? "شغال" : "لسه") + "</span></div>" +
        '<p class="muted">آخر تحديث: ' + esc(r.upd) + "</p></article>";
    });
    h += '<button type="button" class="lnk2" id="toggleadd">' + (openAdd ? "إلغاء" : "+ مهمة يدوية") + "</button>";
    if (openAdd) {
      h += '<div class="card addbox"><textarea id="newtask" rows="3" placeholder="اكتب المهمة هنا"></textarea>' +
        '<button type="button" id="send" class="btn">ابعتها لي في رسالة</button>' +
        '<p class="hint">بيفتح تطبيق الرسائل والمهمة مكتوبة، وانت تدوس إرسال.</p></div>';
    }
    return h + "</section>";
  }

  var PLATS = ["يوتيوب", "فيسبوك", "تيك توك", "موقع", "غيرها"];
  var confirmDel = null;
  function seedLeft() {
    var del = store.get("seeddel.v1", []);
    var seeds = (typeof SEED_ACCOUNTS === "undefined") ? [] : SEED_ACCOUNTS;
    return seeds.filter(function (a) { return del.indexOf(a.id) < 0; });
  }
  function accounts() {
    var all = seedLeft().concat(store.get("accounts.v1", []));
    var h = '<section><button type="button" class="btn" id="addacc">أضف حساب</button>';
    h += "<h2>الحسابات المستلمة (" + ar(all.length) + ")</h2>";
    if (!all.length) h += '<p class="empty">لسه مفيش حسابات مضافة</p>';
    all.forEach(function (a) {
      h += '<article class="card"><div class="row between"><h3>' + esc(a.platform) + '</h3><span class="muted">' + esc(a.date || "") + "</span></div>" +
        (a.name ? '<p class="nmlink">' + esc(a.name) + "</p>" : "") +
        (a.link ? '<p class="lnk">' + esc(a.link) + "</p>" : "") +
        '<p class="muted">الإيميل: ' + esc(a.email || "لسه مفيش") + "</p>" +
        (a.note ? '<p class="muted">ملاحظة: ' + esc(a.note) + "</p>" : "") +
        '<p class="muted">الحالة: ' + esc(a.status || "مستلم، لسه مش متسلّم للفريق") + "</p>" +
        (a.pw ? '<p class="pwsaved">محفوظ، مش هيظهر تاني</p>' : "") +
        '<button type="button" class="del' + (confirmDel === a.id ? " sure" : "") + '" data-del="' + esc(a.id) + '">' + (confirmDel === a.id ? "دوس تاني للحذف" : "حذف") + "</button></article>";
    });
    h += "<h2>أرقام الحسابات</h2>";
    ACCOUNTS.forEach(function (a) {
      var has = a.value !== null;
      h += '<article class="card"><div class="row between"><h3>' + esc(a.name) + '</h3><span class="muted">المقياس: ' + esc(a.metric) + "</span></div>" +
        '<p class="big' + (has ? "" : " none") + '">' + (has ? esc(a.value) : "لسه مفيش أرقام") + "</p>" +
        '<p class="muted">آخر تحديث: ' + (a.updated ? esc(a.updated) : "لسه مفيش") + "</p>" +
        '<p class="muted">الحالة: ' + esc(a.status) + "</p></article>";
    });
    return h + "</section>";
  }
  var EYE_ON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M2.2 12s3.8-6 9.8-6 9.8 6 9.8 6-3.8 6-9.8 6-9.8-6-9.8-6z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.7" fill="currentColor"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M2.2 12s3.8-6 9.8-6 9.8 6 9.8 6-3.8 6-9.8 6-9.8-6-9.8-6z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.7" fill="currentColor"/><path d="M4 20 20 4" stroke="currentColor" stroke-width="1.8"/></svg>';
  function togglePass() {
    var el = document.getElementById("f-pass"), b = document.getElementById("f-eye");
    if (!el || !b) return;
    var show = el.type === "password";
    el.type = show ? "text" : "password";
    b.className = "eye" + (show ? " on" : "");
    b.innerHTML = show ? EYE_OFF : EYE_ON;
    b.setAttribute("aria-pressed", show ? "true" : "false");
    b.setAttribute("aria-label", show ? "خفي الباسورد" : "شوف الباسورد");
  }
  function openForm() {
    var opts = "";
    PLATS.forEach(function (p) { opts += "<option>" + p + "</option>"; });
    var m = document.getElementById("modal");
    m.innerHTML = '<div class="sheet"><button type="button" class="x" id="close">إلغاء</button><h3>أضف حساب</h3>' +
      '<label class="fl">المنصة<select id="f-plat">' + opts + "</select></label>" +
      '<label class="fl">اسم الحساب أو الرابط<input id="f-name" type="text" autocomplete="off"></label>' +
      '<label class="fl">الإيميل المستخدم على الحساب<input id="f-email" type="email" autocomplete="off" autocapitalize="off"></label>' +
      '<label class="fl">ملاحظة<textarea id="f-note" rows="2"></textarea></label>' +
      '<label class="fl">باسورد الحساب (لو عايز)<span class="pwrap">' +
        '<input id="f-pass" type="password" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="اكتبه مرة واحدة هنا">' +
        '<button type="button" class="eye" id="f-eye" aria-label="شوف الباسورد" aria-pressed="false">' + EYE_ON + "</button></span></label>" +
      '<p class="warn">الباسورد بيتبعت للسيرفر ومش بيتحفظ في الصفحة. يتكتب مرة واحدة، وبعد الحفظ مش هيظهر تاني ولا في كارت الحساب.</p>' +
      '<p class="err" id="f-err"></p><button type="button" class="btn" id="f-save">حفظ الحساب</button></div>';
    m.className = "modal on";
  }
  function saveForm() {
    var v = function (id) { var el = document.getElementById(id); return el ? el.value.replace(/^\s+|\s+$/g, "") : ""; };
    var errEl = document.getElementById("f-err");
    var name = v("f-name");
    if (!name) { if (errEl) errEl.textContent = "اكتب اسم الحساب أو الرابط"; return; }
    var rec = {platform: v("f-plat"), name: name, email: v("f-email"), note: v("f-note")};
    var passEl = document.getElementById("f-pass");
    var pass = passEl ? passEl.value : "";
    if (!pass) { saveAccount(rec, false); return; }
    var btn = document.getElementById("f-save");
    if (btn) { btn.disabled = true; btn.textContent = "بيحفظ…"; }
    if (errEl) errEl.textContent = "";
    call(API.routes.password, {account: rec.name, password: pass}, function (err) {
      if (btn) { btn.disabled = false; btn.textContent = "حفظ الحساب"; }
      if (err) {
        /* مفيش حفظ اتعمل. الخانة بتفضل زي ما هي والمكتوب فيها مبيتمسحش. */
        var e2 = document.getElementById("f-err");
        if (e2) e2.textContent = "الباسورد ماحفظش: " + err;
        return;
      }
      if (passEl) passEl.value = "";
      pass = "";
      saveAccount(rec, true);
    });
  }
  function saveAccount(rec, pwSaved) {
    var d = new Date();
    var list = store.get("accounts.v1", []);
    /* مفيش باسورد محفوظ في الصفحة: pw علامة بس إن السيرفر قال محفوظ. */
    list.unshift({id: "a" + d.getTime(), platform: rec.platform, name: rec.name, email: rec.email, note: rec.note,
      pw: !!pwSaved, status: "مستلم، لسه مش متسلّم للفريق",
      date: ar(d.toLocaleDateString("ar-EG", {day: "numeric", month: "long", year: "numeric"}))});
    store.set("accounts.v1", list);
    closeCard();
    show("accounts");
  }

  function report() {
    var h = "<section><h2>التقرير اليومي — صاعد</h2>";
    if (!REPORTS.length) {
      h += '<p class="empty">لسه مفيش تقارير. أول تقرير هييجي بالليل بعد ما يبدأ الشغل على أول حساب.</p>' +
        '<div class="card"><h3>شكل التقرير</h3><p class="muted">كل مدير في صاعد يبعت تقرير قسمه، والمحلل يجمعهم في تقرير واحد: كل قسم عمل إيه، الأرقام، والخطوة الجاية.</p></div>';
    }
    REPORTS.forEach(function (r) {
      h += '<article class="card"><h3>' + esc(r.date) + "</h3>";
      r.sections.forEach(function (s) { h += '<p class="sec"><b>' + esc(s[0]) + ":</b> " + esc(s[1]) + "</p>"; });
      h += "</article>";
    });
    var pub = store.get(PUBKEY, []);
    h += "<h2>اللي اتنشر</h2>";
    if (!pub.length) h += '<p class="empty">لسه مفيش حاجة اتنشرت. النشر مش بيحصل من الصفحة: الشغل بيقف عند "جاهز للنشر" لحد ما يكون في نشر حقيقي متأكد.</p>';
    pub.forEach(function (p) {
      h += '<article class="card"><div class="row between"><h3>' + esc(p.plat) + '</h3><span class="muted">' + esc(p.date) + " " + esc(p.time || "") + "</span></div>" +
        '<p class="tt">' + esc(p.angle) + "</p>" +
        '<p class="muted">المراجعة: ' + esc(p.review || "—") + "</p>" +
        '<p class="muted">الحماية: ' + esc(p.guard || "—") + "</p></article>";
    });
    return h + "</section>";
  }

  /* تصحيح حالة قديمة: نسخة قبل كده كانت بتخلي المرحلة ٧ (اتنشر) من رد
     /confirm، ومفيش نشر حقيقي حصل. بنرجّعها ٦ جاهز للنشر. */
  function migrate() {
    var f = store.get(FLOWKEY, null);
    /* إعادة تحميل في نص خطوة: الخطوة دي مش شغالة دلوقتي، فبنشيل وقتها
       الناقص عشان مفيش عدّاد ولا "شغال" بيدّعي شغل مش موجود. */
    if (f && f.time) {
      var cut = false;
      for (var k in f.time) {
        if (!f.time.hasOwnProperty(k)) continue;
        if (f.time[k] && f.time[k].start && !f.time[k].end) { delete f.time[k]; cut = true; }
      }
      if (cut) store.set(FLOWKEY, f);
    }
    if (f && f.stage === 7) {
      f.ready = {
        plat: (f.published && f.published.plat) || (f.topic ? f.topic.plat : ""),
        time: (f.published && f.published.time) || "",
        date: today()
      };
      f.stage = 6;
      f.published = null;
      if (f.deliv && f.deliv[5] && /^اتنشر/.test(String(f.deliv[5].text || ""))) f.deliv[5] = null;
      store.set(FLOWKEY, f);
    }
    var pub = store.get(PUBKEY, []);
    if (pub && pub.length) {
      store.set(PUBKEY, []);
    }
  }

  var pages = {company: company, tasks: tasks, accounts: accounts, report: report};
  function show(name) {
    if (!pages[name]) name = "company";
    view.innerHTML = pages[name]();
    var bs = tabs.getElementsByTagName("button");
    for (var i = 0; i < bs.length; i++) bs[i].className = bs[i].getAttribute("data-tab") === name ? "on" : "";
    closeCard();
    window.scrollTo(0, 0);
    current = name;
    runbar();
    if (name === "company") { maybeLoadTopics(); loadPreview(); }
    if (name === "tasks") bindTasks();
    try { history.replaceState(null, "", "#" + name); } catch (e) {}
  }
  function bindTasks() {
    document.getElementById("toggleadd").onclick = function () { openAdd = !openAdd; show("tasks"); };
    var sb = document.getElementById("send");
    if (!sb) return;
    sb.onclick = function () {
      var box = document.getElementById("newtask");
      var text = box.value.replace(/^\s+|\s+$/g, "");
      if (!text) { box.focus(); return; }
      var saved = store.get("tasks.v1", []);
      saved.push({id: "u" + Date.now(), text: text, owner: "لسه مش متوزعة", state: "todo", date: today()});
      store.set("tasks.v1", saved);
      window.location.href = "sms:" + SMS + "&body=" + encodeURIComponent("مهمة جديدة: " + text);
      setTimeout(function () { show("tasks"); }, 600);
    };
  }
  document.body.insertAdjacentHTML("beforeend", '<div class="modal" id="modal"></div>');
  view.onclick = function (e) {
    var t = e.target;
    if (t && t.closest) { var up = t.closest("button, [data-del]"); if (up) t = up; }
    if (t.id === "addacc") { openForm(); return; }
    if (t.id === "guideok") { store.set(GUIDEKEY, 1); show("company"); return; }
    if (t.id === "topicretry") { TC.state = "idle"; TC.items = []; TC.err = ""; maybeLoadTopics(); return; }
    if (t.id === "archtoggle") { TC.arch = !TC.arch; show("company"); return; }
    if (t.getAttribute && t.getAttribute("data-topic")) {
      var ai = parseInt(t.getAttribute("data-topic"), 10);
      if (t.getAttribute("data-arch")) {
        var bb = TOPIC_BATCHES[(flow().round || 0) % TOPIC_BATCHES.length] || [];
        TC.items = bb; TC.state = "ready";
      }
      approveTopic(ai, !!t.getAttribute("data-arch"));
      return;
    }
    if (t.id === "moretopics") { var g = flow(); g.round = (g.round || 0) + 1; saveFlow(g); show("company"); return; }
    if (t.id === "changetopic") { changeTopic(); return; }
    if (t.id === "newtopic") { newRound(); return; }
    if (t.id === "publish") { publishNow(); return; }
    if (t.id === "cleararticle") { clearArticle(); return; }
    if (t.id === "redo") { redoWithInstruction(); return; }
    if (t.getAttribute && t.getAttribute("data-del")) {
      var id = t.getAttribute("data-del");
      if (confirmDel === id) {
        if (id.charAt(0) === "s") {
          var dl = store.get("seeddel.v1", []);
          if (dl.indexOf(id) < 0) dl.push(id);
          store.set("seeddel.v1", dl);
        } else {
          store.set("accounts.v1", store.get("accounts.v1", []).filter(function (x) { return x.id !== id; }));
        }
        confirmDel = null;
      } else confirmDel = id;
      show("accounts");
      return;
    }
    while (t && t !== view) { if (t.getAttribute && t.getAttribute("data-p")) { openCard(parseInt(t.getAttribute("data-p"), 10)); return; } t = t.parentNode; }
  };
  document.getElementById("modal").onclick = function (e) {
    var t = e.target;
    while (t && t !== this && !(t.id === "f-eye")) t = t.parentNode;
    if (t && t.id === "f-eye") { togglePass(); return; }
    if (e.target.id === "modal" || e.target.id === "close") closeCard();
    if (e.target.id === "redo") { redoWithInstruction(); return; }
    if (e.target.id === "f-save") saveForm();
    if (e.target.id === "w-assign") workerAction("assign");
    if (e.target.id === "w-back") workerAction("back");
  };
  document.getElementById("runbar").onclick = function (e) {
    var id = e.target && e.target.id;
    if (id === "rb-ping") checkConn();
    else if (id === "rb-play") startRun();
    else if (id === "rb-pause") pauseRun();
    else if (id === "rb-step") oneStep();
    else if (id === "rb-stop") stopRun();
  };
  tabs.onclick = function (e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute("data-tab")) { confirmDel = null; confirmStop = false; show(t.getAttribute("data-tab")); }
  };
  migrate();
  var hh = (location.hash || "").replace("#", "").split("-p");
  show(hh[0] || "company");
  if (hh[1]) openCard(parseInt(hh[1], 10));
  checkConn();
  maybeLoadTopics();
  var f0 = flow();
  if (f0.stage >= 1 && f0.stage <= 5 && f0.auto) step();
  if (f0.stage === 6) awaitServer();
})();
