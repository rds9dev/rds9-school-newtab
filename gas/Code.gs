/**
 * rds9 school newtab — GAS shell + proxy
 *
 * - doGet serves a tiny HTML shell. The real UI (app.js / style.css) is loaded
 *   from jsDelivr, pinned to the latest commit of rds9dev/rds9-school-newtab
 *   (sha cached 10 min), so pushing to GitHub updates the page without a
 *   GAS redeploy.
 * - API calls from the page use google.script.run and land in the api*
 *   functions below, which relay to api.rds9.net via UrlFetchApp.
 *
 * Script Properties (Project Settings > Script properties):
 *   PAGE_PASSWORD        same value as the ai-bridge page password
 *   BRIDGE_BEARER        (optional) ai-bridge individual token for this
 *                        client; when set it is used upstream instead of
 *                        the page password. Never sent to the browser.
 *   SPOTIFY_CONTROL_KEY  Spotify control key (never sent to the browser)
 *
 * Deploy as a web app: execute as "Me", access "Anyone".
 * The password gate protects bridge + Spotify control; health / weather /
 * now-playing are read-only public data.
 */

var REPO = "rds9dev/rds9-school-newtab";
var API_BASE = "https://api.rds9.net";
var VERSION = "0.3.0";

function doGet() {
  var tpl = HtmlService.createTemplateFromFile("Index");
  tpl.assetBase = getAssetBase_();
  tpl.version = VERSION;
  return tpl.evaluate()
    .setTitle("新しいタブ")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** jsDelivr base URL pinned to the latest main commit (cached 10 min). */
function getAssetBase_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get("assetBase");
  if (cached) return cached;
  var base = "https://cdn.jsdelivr.net/gh/" + REPO + "@main/";
  try {
    var res = UrlFetchApp.fetch(
      "https://api.github.com/repos/" + REPO + "/commits/main",
      { headers: { Accept: "application/vnd.github+json", "User-Agent": "rds9-school-newtab-gas" }, muteHttpExceptions: true }
    );
    if (res.getResponseCode() === 200) {
      var sha = JSON.parse(res.getContentText()).sha;
      if (sha) base = "https://cdn.jsdelivr.net/gh/" + REPO + "@" + sha + "/";
    }
  } catch (e) { /* fall back to @main */ }
  cache.put("assetBase", base, 600);
  return base;
}

/* ---------------- helpers ---------------- */

function ok_(data) { return JSON.stringify({ ok: true, data: data }); }
function ng_(message) { return JSON.stringify({ ok: false, error: String(message) }); }

function fetchJson_(url, options) {
  options = options || {};
  options.muteHttpExceptions = true;
  var res = UrlFetchApp.fetch(url, options);
  var code = res.getResponseCode();
  var text = res.getContentText();
  var data = null;
  try { data = JSON.parse(text); } catch (e) { /* keep null */ }
  if (code < 200 || code >= 300) {
    throw new Error("upstream " + code + (data && data.error ? ": " + data.error : ""));
  }
  return data;
}

function checkPassword_(password) {
  var expected = PropertiesService.getScriptProperties().getProperty("PAGE_PASSWORD");
  if (!expected) throw new Error("PAGE_PASSWORD is not set in Script Properties");
  if (!password || password !== expected) throw new Error("password mismatch");
}

/* ---------------- api (called via google.script.run) ---------------- */

function apiHealth() {
  try { return ok_(fetchJson_(API_BASE + "/health")); }
  catch (e) { return ng_(e.message); }
}

function apiWeather() {
  try {
    return ok_(fetchJson_(
      "https://api.open-meteo.com/v1/forecast?latitude=34.31&longitude=134.07" +
      "&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min" +
      "&timezone=Asia%2FTokyo&forecast_days=1"
    ));
  } catch (e) { return ng_(e.message); }
}

function apiYoutube() {
  try { return ok_(fetchJson_(API_BASE + "/youtube/stats")); }
  catch (e) { return ng_(e.message); }
}

function bridgeHeaders_(password) {
  var bearer = PropertiesService.getScriptProperties().getProperty("BRIDGE_BEARER");
  if (bearer) return { Authorization: "Bearer " + bearer };
  return { "X-Bridge-Password": password };
}

function apiBridgeList(password, since, category) {
  try {
    checkPassword_(password);
    var s = Math.max(0, Number(since) || 0);
    var cats = ["memo", "important"]; // チャット=内部memo（2026-12-30統合、旧chat要求はmemoへ）
    var cat = cats.indexOf(category) >= 0 ? category : "memo";
    return ok_(fetchJson_(API_BASE + "/bridge/notes?category=" + cat + "&since=" + s + "&limit=100", {
      headers: bridgeHeaders_(password)
    }));
  } catch (e) { return ng_(e.message); }
}

function apiBridgeCounts(password) {
  try {
    checkPassword_(password);
    return ok_(fetchJson_(API_BASE + "/bridge/notes/counts", {
      headers: bridgeHeaders_(password)
    }));
  } catch (e) { return ng_(e.message); }
}

function apiBridgeAck(password, noteId) {
  try {
    checkPassword_(password);
    var id = Math.floor(Number(noteId));
    if (!id || id < 1) throw new Error("bad note id");
    return ok_(fetchJson_(API_BASE + "/bridge/notes/" + id + "/ack", {
      method: "post",
      contentType: "application/json",
      headers: bridgeHeaders_(password),
      payload: JSON.stringify({ ack_source: "school-newtab" })
    }));
  } catch (e) { return ng_(e.message); }
}

function apiBridgePost(password, payload) {
  try {
    checkPassword_(password);
    payload = payload || {};
    var text = String(payload.text || "").trim();
    if (!text) throw new Error("empty text");
    if (text.length > 2000) throw new Error("text too long");
    var kinds = ["note", "question", "decision", "action"];
    var mentions = ["muse", "pickle", "cue", "everyone"];
    var body = {
      text: text,
      kind: kinds.indexOf(payload.kind) >= 0 ? payload.kind : "note",
      category: "memo" // チャット固定
    };
    if (mentions.indexOf(payload.mention) >= 0) body.mention = payload.mention;
    return ok_(fetchJson_(API_BASE + "/bridge/notes", {
      method: "post",
      contentType: "application/json",
      headers: bridgeHeaders_(password),
      payload: JSON.stringify(body)
    }));
  } catch (e) { return ng_(e.message); }
}

function apiSpotifyNow() {
  try { return ok_(fetchJson_(API_BASE + "/spotify/now-playing")); }
  catch (e) { return ng_(e.message); }
}

function apiSpotifyControl(password, payload) {
  try {
    checkPassword_(password);
    var key = PropertiesService.getScriptProperties().getProperty("SPOTIFY_CONTROL_KEY");
    if (!key) throw new Error("SPOTIFY_CONTROL_KEY is not set in Script Properties");
    payload = payload || {};
    var actions = ["play", "pause", "next", "previous", "shuffle", "repeat", "save", "unsave", "seek", "volume"];
    if (actions.indexOf(payload.action) < 0) throw new Error("unknown action");
    var body = { action: payload.action };
    if (payload.state !== undefined) body.state = payload.state;
    if (payload.track_id) body.track_id = String(payload.track_id);
    if (payload.position_ms !== undefined) body.position_ms = Math.max(0, Number(payload.position_ms) || 0);
    if (payload.value !== undefined) body.value = Math.min(100, Math.max(0, Number(payload.value) || 0));
    return ok_(fetchJson_(API_BASE + "/spotify/control", {
      method: "post",
      contentType: "application/json",
      headers: { "X-Control-Key": key },
      payload: JSON.stringify(body)
    }));
  } catch (e) { return ng_(e.message); }
}
