/* rds9 school newtab
   - Served via jsDelivr from rds9dev/rds9-school-newtab (public, no secrets here).
   - GAS mode: API calls go through google.script.run to the GAS proxy
     (bridge password is checked server-side, Spotify control key never leaves GAS).
   - Direct mode (standalone preview): calls api.rds9.net directly.
   - The bridge password lives only in localStorage on this device. */
(function () {
  "use strict";
  var CFG = window.__SCHOOL_NT__ || {};
  var GAS_MODE = typeof google !== "undefined" && google.script && google.script.run;
  var API = "https://api.rds9.net";
  var VERSION = "0.2.1";

  /* ---------------- transport ---------------- */
  function gasCall(name, args) {
    return new Promise(function (resolve, reject) {
      var runner = google.script.run
        .withSuccessHandler(function (res) {
          try {
            var d = typeof res === "string" ? JSON.parse(res) : res;
            if (d && d.ok === false) reject(new Error(d.error || "error"));
            else resolve(d && d.data !== undefined ? d.data : d);
          } catch (e) { reject(e); }
        })
        .withFailureHandler(function (e) { reject(e); });
      runner[name].apply(runner, args || []);
    });
  }
  function directJson(url, opts) {
    return fetch(url, opts || {}).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    });
  }
  function rpc(name, args) {
    if (GAS_MODE) return gasCall(name, args);
    var pw = getPassword();
    switch (name) {
      case "apiHealth": return directJson(API + "/health");
      case "apiWeather":
        return directJson("https://api.open-meteo.com/v1/forecast?latitude=34.31&longitude=134.07&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FTokyo&forecast_days=1");
      case "apiBridgeList":
        return directJson(API + "/bridge/notes?since=" + (args[1] || 0) + "&limit=100", {
          headers: { "X-Bridge-Password": pw }, cache: "no-store"
        });
      case "apiBridgePost":
        return directJson(API + "/bridge/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Bridge-Password": pw },
          body: JSON.stringify(args[1])
        });
      case "apiSpotifyNow": return directJson(API + "/spotify/now-playing", { cache: "no-store" });
      case "apiSpotifyControl":
        return directJson(API + "/spotify/control", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Control-Key": getSpotifyKey() },
          body: JSON.stringify(args[1])
        });
      case "apiYoutube": return directJson(API + "/youtube/stats");
    }
    return Promise.reject(new Error("unknown rpc " + name));
  }

  /* ---------------- settings ---------------- */
  function getPassword() { try { return localStorage.getItem("schoolNtPassword") || ""; } catch (e) { return ""; } }
  function getSpotifyKey() { try { return localStorage.getItem("schoolNtSpotifyKey") || ""; } catch (e) { return ""; } }

  /* ---------------- dom helpers ---------------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }
  function fmtUptime(sec) {
    sec = sec || 0;
    var d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
    if (d) return d + "日" + h + "時間";
    if (h) return h + "時間" + m + "分";
    return m + "分";
  }

  /* ---------------- build ui ---------------- */
  var app = document.getElementById("app");
  app.innerHTML = "";

  var top = el("div", "top");
  var clockWrap = el("div", "clock-wrap");
  var clockEl = el("div", "clock", "--:--");
  var dateEl = el("div", "date", "");
  clockWrap.appendChild(clockEl); clockWrap.appendChild(dateEl);
  var topRight = el("div", "top-right");
  var weatherEl = el("div", "weather", "");
  var settingsBtn = el("button", "icon-btn", "設定");
  settingsBtn.type = "button";
  topRight.appendChild(weatherEl); topRight.appendChild(settingsBtn);
  top.appendChild(clockWrap); top.appendChild(topRight);
  app.appendChild(top);

  var searchWrap = el("div", "search");
  var searchForm = el("form");
  var searchInput = el("input");
  searchInput.type = "text"; searchInput.placeholder = "検索 / URL"; searchInput.autocomplete = "off";
  searchForm.appendChild(searchInput); searchWrap.appendChild(searchForm);
  app.appendChild(searchWrap);

  var grid = el("div", "grid");

  /* left column: health + links */
  var colL = el("div", "col");
  var healthPanel = el("section", "panel");
  var healthTitle = el("h2"); healthTitle.appendChild(el("span", null, "サーバー"));
  var healthSub = el("span", "sub", ""); healthTitle.appendChild(healthSub);
  var healthHead = el("div", "health-head", "確認中…");
  var healthDetail = el("div", "health-sub", "");
  var healthVps = el("div");
  var healthDots = el("div", "dots");
  healthPanel.appendChild(healthTitle); healthPanel.appendChild(healthHead);
  healthPanel.appendChild(healthDetail); healthPanel.appendChild(healthVps); healthPanel.appendChild(healthDots);
  colL.appendChild(healthPanel);

  var linksPanel = el("section", "panel grow");
  var linksTitle = el("h2"); linksTitle.appendChild(el("span", null, "リンク"));
  var ytSub = el("span", "sub", ""); linksTitle.appendChild(ytSub);
  var linksEl = el("div", "links");
  [["Linkord", "linkord.net", "https://linkord.net"],
   ["GitHub", "rds9dev", "https://github.com/rds9dev"],
   ["YouTube", "ASDFMC", "https://www.youtube.com/@asdfmc"],
   ["Classroom", "Google", "https://classroom.google.com"],
   ["Qiita", "rds9", "https://qiita.com/rds9"]].forEach(function (l) {
    var a = el("a"); a.href = l[2]; a.target = "_blank"; a.rel = "noopener";
    a.appendChild(el("span", null, l[0])); a.appendChild(el("span", null, l[1]));
    linksEl.appendChild(a);
  });
  linksPanel.appendChild(linksTitle); linksPanel.appendChild(linksEl);
  colL.appendChild(linksPanel);
  grid.appendChild(colL);

  /* center: bridge */
  var colC = el("div", "col");
  var bridgePanel = el("section", "panel grow");
  var bridgeTitle = el("h2"); bridgeTitle.appendChild(el("span", null, "ai-bridge"));
  var bridgeSub = el("span", "sub", ""); bridgeTitle.appendChild(bridgeSub);
  var bridgeList = el("div", "bridge-list");
  var bridgeCompose = el("div", "bridge-compose");
  var bridgeText = el("textarea"); bridgeText.rows = 2; bridgeText.placeholder = "yutoとして送信 (Ctrl+Enter)";
  var composeRow = el("div", "compose-row");
  var kindSel = el("select");
  [["note", "note"], ["question", "question"], ["decision", "decision"], ["action", "action"]].forEach(function (k) {
    var o = el("option", null, k[1]); o.value = k[0]; kindSel.appendChild(o);
  });
  var mentionSel = el("select");
  [["", "宛先なし"], ["muse", "muse"], ["pickle", "pickle"], ["cue", "cue"], ["gemini", "gemini"], ["antigravity", "antigravity"]].forEach(function (m) {
    var o = el("option", null, m[1]); o.value = m[0]; mentionSel.appendChild(o);
  });
  var sendBtn = el("button", "send-btn", "送信"); sendBtn.type = "button";
  composeRow.appendChild(kindSel); composeRow.appendChild(mentionSel); composeRow.appendChild(sendBtn);
  var bridgeErr = el("div", "err", "");
  bridgeCompose.appendChild(bridgeText); bridgeCompose.appendChild(composeRow); bridgeCompose.appendChild(bridgeErr);
  bridgePanel.appendChild(bridgeTitle); bridgePanel.appendChild(bridgeList); bridgePanel.appendChild(bridgeCompose);
  colC.appendChild(bridgePanel);
  grid.appendChild(colC);

  /* right: spotify + memo */
  var colR = el("div", "col");
  var spotPanel = el("section", "panel");
  var spotTitle = el("h2"); spotTitle.appendChild(el("span", null, "Spotify"));
  var spotSub = el("span", "sub", ""); spotTitle.appendChild(spotSub);
  var spotTrack = el("div", "spotify-track", "—");
  var spotArtist = el("div", "spotify-artist", "再生していません");
  var seekWrap = el("div", "seek");
  var seekBar = el("input"); seekBar.type = "range"; seekBar.min = "0"; seekBar.max = "1000"; seekBar.value = "0";
  var seekTimes = el("div", "seek-times");
  var seekCur = el("span", null, "0:00"), seekDur = el("span", null, "0:00");
  seekTimes.appendChild(seekCur); seekTimes.appendChild(seekDur);
  seekWrap.appendChild(seekBar); seekWrap.appendChild(seekTimes);
  var controls = el("div", "controls");
  function ctrlBtn(label, cls) { var b = el("button", "ctrl-btn" + (cls ? " " + cls : ""), label); b.type = "button"; controls.appendChild(b); return b; }
  var shuffleBtn = ctrlBtn("⇄"), prevBtn = ctrlBtn("⏮"), playBtn = ctrlBtn("▶", "main"), nextBtn = ctrlBtn("⏭"), repeatBtn = ctrlBtn("↻"), favBtn = ctrlBtn("♡");
  var volWrap = el("div", "vol");
  volWrap.appendChild(el("span", null, "音量"));
  var volBar = el("input"); volBar.type = "range"; volBar.min = "0"; volBar.max = "100"; volBar.value = "50";
  volWrap.appendChild(volBar);
  spotPanel.appendChild(spotTitle); spotPanel.appendChild(spotTrack); spotPanel.appendChild(spotArtist);
  spotPanel.appendChild(seekWrap); spotPanel.appendChild(controls); spotPanel.appendChild(volWrap);
  colR.appendChild(spotPanel);

  var timerPanel = el("section", "panel");
  var timerTitle = el("h2"); timerTitle.appendChild(el("span", null, "タイマー"));
  var timerSub = el("span", "sub", ""); timerTitle.appendChild(timerSub);
  var timerDisp = el("div", "timer-disp", "25:00");
  var timerRow = el("div", "timer-row");
  var timerPresets = [5, 10, 25].map(function (min) {
    var b = el("button", "timer-btn", min + "分"); b.type = "button"; b.dataset.min = min;
    timerRow.appendChild(b); return b;
  });
  var timerToggle = el("button", "timer-btn main", "開始"); timerToggle.type = "button";
  var timerReset = el("button", "timer-btn", "リセット"); timerReset.type = "button";
  timerRow.appendChild(timerToggle); timerRow.appendChild(timerReset);
  timerPanel.appendChild(timerTitle); timerPanel.appendChild(timerDisp); timerPanel.appendChild(timerRow);
  colR.appendChild(timerPanel);

  var memoPanel = el("section", "panel grow memo");
  var memoTitle = el("h2"); memoTitle.appendChild(el("span", null, "メモ"));
  var memoText = el("textarea"); memoText.placeholder = "メモ (自動保存、この端末のみ)";
  var memoStatus = el("div", "memo-status", "");
  memoPanel.appendChild(memoTitle); memoPanel.appendChild(memoText); memoPanel.appendChild(memoStatus);
  colR.appendChild(memoPanel);
  grid.appendChild(colR);
  app.appendChild(grid);

  var footer = el("div", "footer");
  var footL = el("span", null, "rds9 school newtab v" + VERSION + (GAS_MODE ? " · GAS" : " · direct"));
  var footR = el("a", null, "health"); footR.href = "https://health.rds9.net"; footR.target = "_blank"; footR.rel = "noopener";
  footer.appendChild(footL); footer.appendChild(footR);
  app.appendChild(footer);

  /* settings modal */
  var modalBack = el("div", "modal-back");
  var modal = el("div", "modal");
  modal.appendChild(el("h3", null, "設定"));
  modal.appendChild(el("p", null, "bridgeパスワードはこの端末のlocalStorageにだけ保存されます。GAS経由の場合はGAS側でも照合されます。"));
  modal.appendChild(el("label", null, "BRIDGE PASSWORD"));
  var pwInput = el("input"); pwInput.type = "password"; pwInput.autocomplete = "off";
  modal.appendChild(pwInput);
  var spotKeyLabel = el("label", null, "SPOTIFY CONTROL KEY (直接モードのみ)");
  var spotKeyInput = el("input"); spotKeyInput.type = "password"; spotKeyInput.autocomplete = "off";
  if (!GAS_MODE) { modal.appendChild(spotKeyLabel); modal.appendChild(spotKeyInput); }
  var modalRow = el("div", "modal-row");
  var cancelBtn = el("button", "ghost-btn", "閉じる"); cancelBtn.type = "button";
  var saveBtn = el("button", "send-btn", "保存"); saveBtn.type = "button";
  modalRow.appendChild(cancelBtn); modalRow.appendChild(saveBtn);
  modal.appendChild(modalRow);
  modalBack.appendChild(modal);
  document.body.appendChild(modalBack);

  function openSettings() {
    pwInput.value = getPassword();
    spotKeyInput.value = getSpotifyKey();
    modalBack.classList.add("open");
    pwInput.focus();
  }
  function closeSettings() { modalBack.classList.remove("open"); }
  settingsBtn.addEventListener("click", openSettings);
  cancelBtn.addEventListener("click", closeSettings);
  modalBack.addEventListener("click", function (e) { if (e.target === modalBack) closeSettings(); });
  saveBtn.addEventListener("click", function () {
    try {
      localStorage.setItem("schoolNtPassword", pwInput.value.trim());
      if (!GAS_MODE) localStorage.setItem("schoolNtSpotifyKey", spotKeyInput.value.trim());
    } catch (e) {}
    closeSettings();
    bridgeNotes = []; bridgeLastTs = 0;
    loadBridge(true);
  });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === ",") { e.preventDefault(); openSettings(); }
    if (e.key === "Escape") closeSettings();
    if (e.key === "/" && document.activeElement !== searchInput) {
      var t = document.activeElement && document.activeElement.tagName;
      if (t !== "TEXTAREA" && t !== "INPUT" && t !== "SELECT") { e.preventDefault(); searchInput.focus(); }
    }
  });

  /* ---------------- clock ---------------- */
  var DOW = ["日", "月", "火", "水", "木", "金", "土"];
  function tickClock() {
    var d = new Date();
    clockEl.textContent = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    dateEl.textContent = d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日 (" + DOW[d.getDay()] + ")";
  }
  tickClock(); setInterval(tickClock, 10000);

  /* ---------------- search ---------------- */
  function looksLikeUrl(q) {
    if (/\s/.test(q)) return false;
    if (/^https?:\/\//i.test(q)) return true;
    return /^[^\s.]+\.[a-z]{2,}([/?#].*)?$/i.test(q);
  }
  searchForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = searchInput.value.trim(); if (!q) return;
    var url = looksLikeUrl(q)
      ? (/^https?:\/\//i.test(q) ? q : "https://" + q)
      : "https://www.google.com/search?q=" + encodeURIComponent(q);
    // GAS sandbox iframe cannot navigate the top frame; open a new tab.
    window.open(url, "_blank", "noopener");
    searchInput.value = "";
  });
  searchInput.focus();

  /* ---------------- weather ---------------- */
  var WMO = { 0: "快晴", 1: "晴れ", 2: "晴れ時々曇り", 3: "曇り", 45: "霧", 48: "霧", 51: "小雨", 53: "雨", 55: "雨", 61: "雨", 63: "雨", 65: "大雨", 71: "雪", 73: "雪", 75: "大雪", 80: "にわか雨", 81: "にわか雨", 82: "豪雨", 95: "雷雨", 96: "雷雨", 99: "雷雨" };
  function loadWeather() {
    rpc("apiWeather", []).then(function (d) {
      var c = d.current || {}, daily = d.daily || {};
      var label = WMO[c.weather_code] || "";
      var max = daily.temperature_2m_max && daily.temperature_2m_max[0];
      var min = daily.temperature_2m_min && daily.temperature_2m_min[0];
      weatherEl.innerHTML = "";
      weatherEl.appendChild(el("b", null, Math.round(c.temperature_2m) + "°"));
      weatherEl.appendChild(el("div", null, "高松 · " + label + (max != null ? " · " + Math.round(max) + "° / " + Math.round(min) + "°" : "")));
    }).catch(function () { weatherEl.textContent = "天気を取得できませんでした"; });
  }
  loadWeather(); setInterval(function () { if (!document.hidden) loadWeather(); }, 30 * 60 * 1000);

  /* ---------------- health ---------------- */
  function barRow(label, pct, right) {
    var row = el("div", "bar-row");
    row.appendChild(el("span", null, label));
    var bar = el("div", "bar"); var fill = el("div", pct >= 85 ? "hot" : null);
    fill.style.width = Math.min(100, Math.max(0, pct || 0)) + "%";
    bar.appendChild(fill); row.appendChild(bar);
    row.appendChild(el("span", null, right));
    return row;
  }
  function fmtAge(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    if (sec < 90) return sec + "秒前";
    if (sec < 5400) return Math.round(sec / 60) + "分前";
    if (sec < 172800) return Math.round(sec / 3600) + "時間前";
    return Math.round(sec / 86400) + "日前";
  }
  function vpsBlock(name, host, extra) {
    var block = el("div", "vps-block");
    var head = el("div", "vps-head");
    head.appendChild(el("span", "vps-name", name));
    var online = host && host.status === "online";
    head.appendChild(el("span", "vps-state" + (online ? "" : " bad"), online ? "稼働中" : "停止 / 不明"));
    block.appendChild(head);
    if (!host || !host.memory) {
      block.appendChild(el("div", "health-sub", "状態を取得できていません"));
      return block;
    }
    if (host.cpu_percent != null) block.appendChild(barRow("CPU", host.cpu_percent, Math.round(host.cpu_percent) + "%"));
    if (host.memory.percent != null) {
      block.appendChild(barRow("MEM", host.memory.percent,
        Math.round(host.memory.percent) + "% " + (host.memory.used_mb / 1024).toFixed(1) + "/" + (host.memory.total_mb / 1024).toFixed(1) + "G"));
    }
    if (host.disk && host.disk.percent != null) {
      block.appendChild(barRow("DISK", host.disk.percent,
        Math.round(host.disk.percent) + "% " + host.disk.used_gb + "/" + host.disk.total_gb + "G"));
    }
    var meta = [];
    if (host.load) meta.push("load " + host.load.map(function (v) { return Number(v).toFixed(2); }).join(" / "));
    if (host.uptime_seconds) meta.push("稼働 " + fmtUptime(host.uptime_seconds));
    if (meta.length) block.appendChild(el("div", "health-sub", meta.join(" · ")));
    (extra || []).forEach(function (line) { block.appendChild(el("div", "health-sub", line)); });
    return block;
  }
  function loadHealth() {
    var started = Date.now();
    rpc("apiHealth", []).then(function (d) {
      var ms = Date.now() - started;
      var services = d.services || {};
      var host = services.vps_host || {};
      var kyo = services.kyousancraft || {};
      healthHead.textContent = d.operational ? "正常に稼働中" : "一部停止中";
      healthHead.className = "health-head" + (d.operational ? "" : " bad");
      healthSub.textContent = ms + " ms";
      var total = 0, online = 0;
      healthDots.innerHTML = "";
      Object.keys(services).forEach(function (k) {
        if (k === "vps_host" || k === "kyousancraft") return;
        var svc = services[k] || {};
        total++; if (svc.status === "online") online++;
        var dot = el("span", "dot" + (svc.status === "online" ? "" : " off"));
        dot.title = (svc.bot_name || k) + " — " + (svc.status || "unknown");
        healthDots.appendChild(dot);
      });
      var maki = services.makigumo || {};
      healthDetail.textContent = "Bot " + online + "/" + total +
        (maki.guilds ? " · まきぐも " + maki.guilds + "サーバー" : "");
      var kyoExtra = [];
      if (kyo.bds) {
        kyoExtra.push("マイクラ " + (kyo.bds.online ? "オンライン" : "オフライン") +
          " · " + (kyo.bds.players != null ? kyo.bds.players : "?") + "/" + (kyo.bds.max_players || 30) + "人" +
          (kyo.bds.version ? " · " + kyo.bds.version : ""));
      }
      if (kyo.push_age_seconds != null) {
        kyoExtra.push("状態更新 " + fmtAge(kyo.push_age_seconds) +
          (kyo.push_age_seconds > 180 ? "（古い）" : ""));
      }
      if (kyo.backup_latest) {
        kyoExtra.push("最新バックアップ " + fmtAge(Date.now() / 1000 - kyo.backup_latest));
      }
      healthVps.innerHTML = "";
      healthVps.appendChild(vpsBlock("rds9 VPS", host, []));
      healthVps.appendChild(vpsBlock("kyousancraft", kyo, kyoExtra));
    }).catch(function () {
      healthHead.textContent = "取得できませんでした";
      healthHead.className = "health-head bad";
      healthDetail.textContent = "";
      healthVps.innerHTML = "";
    });
  }
  loadHealth(); setInterval(function () { if (!document.hidden) loadHealth(); }, 60 * 1000);

  /* ---------------- youtube chip ---------------- */
  rpc("apiYoutube", []).then(function (d) {
    var subs = d.subscribers != null ? d.subscribers : (d.subscriber_count != null ? d.subscriber_count : null);
    if (subs != null) ytSub.textContent = "ASDFMC 登録者 " + Number(subs).toLocaleString();
  }).catch(function () {});

  /* ---------------- bridge ---------------- */
  var bridgeNotes = [], bridgeLastTs = 0, bridgeForceScroll = true;
  function renderBridge() {
    bridgeList.innerHTML = "";
    if (!getPassword()) {
      var b = el("button", "setup-btn", "認証を設定"); b.type = "button";
      b.addEventListener("click", openSettings);
      bridgeList.appendChild(b);
      bridgeCompose.style.display = "none";
      return;
    }
    bridgeCompose.style.display = "";
    var notes = bridgeNotes.slice(-60);
    notes.forEach(function (n) {
      var wrap = el("div", "note");
      var meta = el("div", "note-meta");
      meta.appendChild(el("span", "note-author" + (n.author === "yuto" ? " yuto" : ""), n.author || "?"));
      if (n.mention) meta.appendChild(el("span", null, "→ " + n.mention));
      if (n.kind && n.kind !== "note") meta.appendChild(el("span", null, n.kind));
      var t = new Date((n.ts || 0) * 1000);
      meta.appendChild(el("span", null, ("0" + t.getHours()).slice(-2) + ":" + ("0" + t.getMinutes()).slice(-2)));
      wrap.appendChild(meta);
      wrap.appendChild(el("div", "note-text", n.content || n.text || ""));
      bridgeList.appendChild(wrap);
    });
    bridgeSub.textContent = bridgeNotes.length ? "最新 #" + bridgeNotes[bridgeNotes.length - 1].id : "";
    if (bridgeForceScroll) { bridgeList.scrollTop = bridgeList.scrollHeight; bridgeForceScroll = false; }
  }
  function loadBridge(full) {
    if (!getPassword()) { renderBridge(); return; }
    var since = full || !bridgeLastTs ? 0 : Math.max(0, bridgeLastTs - 1);
    rpc("apiBridgeList", [getPassword(), since]).then(function (d) {
      var notes = Array.isArray(d) ? d : (d.notes || []);
      if (since === 0) bridgeNotes = notes;
      else {
        var seen = {}; bridgeNotes.forEach(function (n) { seen[n.id] = true; });
        var added = false;
        notes.forEach(function (n) { if (!seen[n.id]) { bridgeNotes.push(n); added = true; } });
        if (added) bridgeNotes.sort(function (a, b) { return a.id - b.id; });
        if (bridgeNotes.length > 200) bridgeNotes = bridgeNotes.slice(-200);
      }
      if (bridgeNotes.length) bridgeLastTs = bridgeNotes[bridgeNotes.length - 1].ts || bridgeLastTs;
      var nearBottom = bridgeList.scrollHeight - bridgeList.scrollTop - bridgeList.clientHeight < 80;
      if (nearBottom) bridgeForceScroll = true;
      renderBridge();
    }).catch(function () {
      if (!bridgeNotes.length) {
        bridgeList.innerHTML = "";
        bridgeList.appendChild(el("div", "err", "取得できませんでした (パスワードを確認)"));
      }
    });
  }
  function sendBridge() {
    var text = bridgeText.value.trim(); if (!text) return;
    if (!getPassword()) { openSettings(); return; }
    bridgeErr.textContent = "";
    var payload = { author: "yuto", text: text, kind: kindSel.value };
    if (mentionSel.value) payload.mention = mentionSel.value;
    rpc("apiBridgePost", [getPassword(), payload]).then(function () {
      bridgeText.value = ""; bridgeForceScroll = true; loadBridge(false);
    }).catch(function () { bridgeErr.textContent = "送信できませんでした"; });
  }
  sendBtn.addEventListener("click", sendBridge);
  bridgeText.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); sendBridge(); }
  });
  loadBridge(true);
  setInterval(function () { if (!document.hidden) loadBridge(false); }, 45 * 1000);

  /* ---------------- spotify ---------------- */
  var spot = null, spotAt = 0, spotTimer = null;
  function renderSpotify() {
    if (!spot || !spot.name) {
      spotTrack.textContent = "—";
      spotArtist.textContent = spot && spot.configured === false ? "未設定" : "再生していません";
      playBtn.textContent = "▶";
      seekBar.value = "0"; seekCur.textContent = "0:00"; seekDur.textContent = "0:00";
      spotSub.textContent = "";
      return;
    }
    spotTrack.textContent = spot.name;
    spotArtist.textContent = spot.artist || (spot.artists || []).join(", ") || "";
    playBtn.textContent = spot.playing ? "⏸" : "▶";
    shuffleBtn.className = "ctrl-btn" + (spot.shuffle ? " on" : "");
    repeatBtn.className = "ctrl-btn" + (spot.repeat && spot.repeat !== "off" ? " on" : "");
    favBtn.textContent = spot.saved ? "♥" : "♡";
    favBtn.className = "ctrl-btn" + (spot.saved ? " on" : "");
    spotSub.textContent = spot.playing ? "再生中" : "停止中";
    var vol = typeof spot.volume === "number" ? spot.volume
      : (spot.device && typeof spot.device === "object" ? spot.device.volume_percent : spot.volume_percent);
    if (vol != null && document.activeElement !== volBar) volBar.value = String(vol);
    tickSeek();
  }
  function tickSeek() {
    if (!spot || !spot.duration_ms) return;
    var progress = spot.progress_ms || 0;
    if (spot.playing) progress += Date.now() - spotAt;
    progress = Math.min(progress, spot.duration_ms);
    if (document.activeElement !== seekBar) seekBar.value = String(Math.round(progress / spot.duration_ms * 1000));
    seekCur.textContent = fmtTime(progress / 1000);
    seekDur.textContent = fmtTime(spot.duration_ms / 1000);
    if (spot.playing && progress >= spot.duration_ms) loadSpotify();
  }
  setInterval(tickSeek, 1000);
  function scheduleSpotify() {
    if (spotTimer) clearTimeout(spotTimer);
    spotTimer = setTimeout(loadSpotify, spot && spot.playing ? 15000 : 30000);
  }
  function loadSpotify() {
    if (document.hidden) { scheduleSpotify(); return; }
    rpc("apiSpotifyNow", []).then(function (d) {
      if (!d || d.error || !d.title) { spot = d && d.configured === false ? d : null; renderSpotify(); return; }
      if (typeof d.playing !== "boolean") d.playing = !!d.is_playing;
      if (typeof d.progress_ms !== "number" && typeof d.progressMs === "number") d.progress_ms = d.progressMs;
      d.name = d.title;
      spot = d;
      spotAt = Date.now();
      renderSpotify();
    }).catch(function () { spot = null; renderSpotify(); }).then(scheduleSpotify);
  }
  function spotControl(payload) {
    if (!getPassword()) { openSettings(); return; }
    rpc("apiSpotifyControl", [getPassword(), payload]).then(function () {
      setTimeout(loadSpotify, 600);
    }).catch(function () { spotSub.textContent = "操作できませんでした"; });
  }
  playBtn.addEventListener("click", function () {
    if (!spot) { spotControl({ action: "play" }); return; }
    spotControl({ action: spot.playing ? "pause" : "play" });
  });
  nextBtn.addEventListener("click", function () { spotControl({ action: "next" }); });
  prevBtn.addEventListener("click", function () { spotControl({ action: "previous" }); });
  shuffleBtn.addEventListener("click", function () { spotControl({ action: "shuffle", state: !(spot && spot.shuffle) }); });
  repeatBtn.addEventListener("click", function () {
    var cur = (spot && spot.repeat) || "off";
    spotControl({ action: "repeat", state: cur === "off" ? "context" : cur === "context" ? "track" : "off" });
  });
  favBtn.addEventListener("click", function () {
    if (spot && spot.id) spotControl({ action: spot.saved ? "unsave" : "save", track_id: spot.id });
  });
  seekBar.addEventListener("change", function () {
    if (spot && spot.duration_ms) spotControl({ action: "seek", position_ms: Math.round(Number(seekBar.value) / 1000 * spot.duration_ms) });
  });
  volBar.addEventListener("change", function () { spotControl({ action: "volume", value: parseInt(volBar.value, 10) }); });
  loadSpotify();

  /* ---------------- timer ---------------- */
  var timerTotal = 25 * 60, timerLeft = timerTotal, timerEndAt = 0, timerInt = null;
  function renderTimer() {
    timerDisp.textContent = fmtTime(timerLeft);
    timerToggle.textContent = timerInt ? "一時停止" : (timerLeft < timerTotal && timerLeft > 0 ? "再開" : "開始");
    timerSub.textContent = timerLeft === 0 ? "終了" : "";
  }
  function stopTimer() { if (timerInt) clearInterval(timerInt); timerInt = null; }
  function beep() {
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.25, 0.5].forEach(function (off) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.08;
        o.connect(g); g.connect(ctx.destination);
        o.start(ctx.currentTime + off); o.stop(ctx.currentTime + off + 0.18);
      });
    } catch (e) {}
  }
  timerPresets.forEach(function (b) {
    b.addEventListener("click", function () {
      stopTimer(); timerTotal = Number(b.dataset.min) * 60; timerLeft = timerTotal;
      document.title = "新しいタブ"; renderTimer();
    });
  });
  timerToggle.addEventListener("click", function () {
    if (timerInt) { stopTimer(); renderTimer(); return; }
    if (timerLeft <= 0) timerLeft = timerTotal;
    timerEndAt = Date.now() + timerLeft * 1000;
    timerInt = setInterval(function () {
      timerLeft = Math.max(0, Math.round((timerEndAt - Date.now()) / 1000));
      if (timerLeft <= 0) { stopTimer(); beep(); document.title = "タイマー終了"; }
      renderTimer();
    }, 250);
    renderTimer();
  });
  timerReset.addEventListener("click", function () {
    stopTimer(); timerLeft = timerTotal; document.title = "新しいタブ"; renderTimer();
  });
  renderTimer();

  /* ---------------- memo ---------------- */
  try { memoText.value = localStorage.getItem("schoolNtMemo") || ""; } catch (e) {}
  var memoTimer = null;
  memoText.addEventListener("input", function () {
    memoStatus.textContent = "保存中…";
    if (memoTimer) clearTimeout(memoTimer);
    memoTimer = setTimeout(function () {
      try { localStorage.setItem("schoolNtMemo", memoText.value); memoStatus.textContent = "保存済み"; }
      catch (e) { memoStatus.textContent = "保存できませんでした"; }
    }, 400);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") { loadBridge(false); loadSpotify(); loadHealth(); }
  });
})();
