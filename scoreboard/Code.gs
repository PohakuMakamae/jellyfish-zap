/**
 * Jellyfish Zap class scoreboard (Google Apps Script).
 *
 * Paste this whole file into Extensions > Apps Script in a Google Sheet,
 * then deploy it as a web app (see the README, "Class ranking").
 *
 * The game sends each finished round here (nickname, animal, correct
 * answers, lives left), and this script saves it as a row in the "Scores"
 * tab. The ranking page asks for today's scores and gets each player's best
 * score for the current question bank, highest first.
 *
 * To clear the ranking, delete rows in the "Scores" tab (keep row 1).
 */

// Keep these the same as pointsPerCorrect and pointsPerLife in docs/config.js.
var POINTS_PER_CORRECT = 100;
var POINTS_PER_LIFE = 50;
var MAX_LIVES = 5;          // keep the same as maxLives in docs/engine.js
var MAX_LIST = 50;          // most players shown on the ranking
var SHEET_NAME = 'Scores';

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(['Time', 'Nickname', 'Animal', 'Correct', 'Out of', 'Lives left', 'Score', 'Bank']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Plain text only, limited length. A leading = + - @ would make the sheet
// treat the text as a formula, so those are dropped.
function clean_(value, maxLength) {
  var s = String(value == null ? '' : value)
    .replace(/[\u0000-\u001f<>]/g, '')
    .replace(/^[=+\-@\s]+/, '')
    .trim();
  return s.slice(0, maxLength);
}

function toInt_(value, min, max, fallback) {
  var n = parseInt(value, 10);
  if (isNaN(n)) n = fallback;
  return Math.min(max, Math.max(min, n));
}

// Saves one finished round.
function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var total = toInt_(d.total, 1, 100, 20);
    var correct = toInt_(d.correct, 0, total, 0);
    var lives = toInt_(d.lives, 0, MAX_LIVES, 0);
    var score = correct * POINTS_PER_CORRECT + lives * POINTS_PER_LIFE;
    var row = [new Date(), clean_(d.nickname, 12) || 'Anonymous', clean_(d.avatar, 20),
               correct, total, lives, score, clean_(d.bank, 60)];
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try { getSheet_().appendRow(row); } finally { lock.releaseLock(); }
    return json_({ ok: true, score: score });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

// Returns today's ranking for one question bank: each player's best score.
function doGet(e) {
  try {
    var bank = clean_(e && e.parameter && e.parameter.bank, 60);
    var tz = Session.getScriptTimeZone();
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var values = getSheet_().getDataRange().getValues().slice(1);
    var best = {};
    values.forEach(function (r) {
      if (!(r[0] instanceof Date)) return;
      if (Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') !== today) return;
      if (bank && String(r[7]) !== bank) return;
      var entry = { nickname: String(r[1]), avatar: String(r[2]), correct: Number(r[3]),
                    total: Number(r[4]), lives: Number(r[5]), score: Number(r[6]) };
      var key = entry.nickname.toLowerCase() + '|' + entry.avatar;
      if (!best[key] || entry.score > best[key].score) best[key] = entry;
    });
    var list = Object.keys(best).map(function (k) { return best[k]; });
    list.sort(function (a, b) { return b.score - a.score || b.correct - a.correct; });
    return json_({ ok: true, date: today, bank: bank, scores: list.slice(0, MAX_LIST) });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}
