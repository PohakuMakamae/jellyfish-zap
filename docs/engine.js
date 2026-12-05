// Jellyfish Zap: browser-only game engine (for the online classroom version)
//
// This file does in the browser what app.R and R/answer_check.R do on the
// Shiny server: it loads questions.csv, draws rounds, checks answers and
// keeps score. Because nothing runs on a server, the game can be hosted for
// free on GitHub Pages with no time limits.
//
// The answer rules match R/answer_check.R. If you change one, change both.

(function () {
  "use strict";

  // Game settings -----------------------------------------------------------
  var SETTINGS = {
    fuseSeconds: 20,          // time for each prompt
    lifeBarSeconds: 60,       // saved seconds needed to fill the life bar
    startingLives: 2,
    maxLives: 5,              // the life bar can't push lives above this
    promptsPerRound: 20,
    questionFile: "questions.csv",
    subtitle: "Animal diversity, Porifera to Chordata: answer before the fuse burns out.",
    maxAnswerWords: 3         // longer terms in the bank raise this per prompt
  };

  // Answer checking -----------------------------------------------------------
  var PHYLUM_ALIASES = {
    Porifera: ["Porifera", "poriferan", "poriferans", "sponges", "sponge", "sea sponges"],
    Cnidaria: ["Cnidaria", "cnidarian", "cnidarians", "Coelenterata", "coelenterates", "Coelenterate"],
    Ctenophora: ["Ctenophora", "ctenophore", "ctenophores", "comb jellies", "comb jelly"],
    Platyhelminthes: ["Platyhelminthes", "platyhelminth", "platyhelminths", "flatworms", "flatworm", "flat worms", "Platyhelminthe"],
    Nematoda: ["Nematoda", "nematode", "nematodes", "roundworms", "roundworm", "Nemata", "round worms"],
    Rotifera: ["Rotifera", "rotifer", "rotifers"],
    Nemertea: ["Nemertea", "nemertean", "nemerteans", "ribbon worms", "ribbon worm"],
    Mollusca: ["Mollusca", "mollusc", "molluscs", "mollusk", "mollusks", "molluscan", "molluscans"],
    Annelida: ["Annelida", "annelid", "annelids", "segmented worms", "segmented worm", "annelid worms"],
    Arthropoda: ["Arthropoda", "arthropod", "arthropods"],
    Tardigrada: ["Tardigrada", "tardigrade", "tardigrades", "water bears", "water bear"],
    Onychophora: ["Onychophora", "onychophoran", "velvet worms", "velvet worm"],
    Brachiopoda: ["Brachiopoda", "brachiopod", "brachiopods", "lamp shells"],
    Echinodermata: ["Echinodermata", "echinoderm", "echinoderms"],
    Hemichordata: ["Hemichordata", "hemichordate", "hemichordates", "acorn worms", "acorn worm"],
    Chordata: ["Chordata", "chordate", "chordates"],
    Bryozoa: ["Bryozoa", "bryozoan", "bryozoans", "Ectoprocta", "ectoprocts", "moss animals"],
    Phoronida: ["Phoronida", "phoronid", "phoronids", "horseshoe worms"],
    Chaetognatha: ["Chaetognatha", "chaetognath", "chaetognaths", "arrow worms", "arrow worm"],
    Nematomorpha: ["Nematomorpha", "nematomorph", "nematomorphs", "horsehair worms", "horsehair worm", "gordian worms"],
    Priapulida: ["Priapulida", "priapulid", "priapulids", "penis worms"],
    Kinorhyncha: ["Kinorhyncha", "kinorhynch", "kinorhynchs", "mud dragons"],
    Loricifera: ["Loricifera", "loriciferan", "loriciferans"],
    Acanthocephala: ["Acanthocephala", "acanthocephalan", "acanthocephalans", "thorny-headed worms", "spiny-headed worms"],
    Gastrotricha: ["Gastrotricha", "gastrotrich", "gastrotrichs"],
    Entoprocta: ["Entoprocta", "entoproct", "entoprocts", "Kamptozoa"]
  };

  var CONFUSABLE_TERMS = [
    "exoskeleton", "endoskeleton", "hydrostatic skeleton",
    "ectoderm", "endoderm", "mesoderm", "monoblastic",
    "protostome", "deuterostome", "coelomate", "eucoelomate",
    "radial", "biradial", "bilateral", "asymmetrical", "spherical",
    "open", "closed", "mouth", "anus",
    "polyp", "medusa", "nerve net", "nerve cord",
    "1", "2", "3", "4", "5", "one", "two", "three", "four", "five", "zero",
    "photosynthesis", "epipelagic", "mesopelagic", "bathypelagic", "abyssopelagic",
    "hadopelagic", "photic zone", "aphotic zone", "smaller", "smaller eggs",
    "rise", "rises", "decrease", "decreases", "low", "hot", "warm", "warmer",
    "nitrogen", "ammonia", "countershading", "counterillumination",
    "hydrothermal vent", "cold seep", "upwelling", "photosynthetic bacteria"
  ];

  var NEGATION_WORDS = ["not", "no", "never", "isnt", "arent", "dont", "doesnt", "without"];

  function cleanWords(x) {
    return String(x == null ? "" : x).toLowerCase()
      .replace(/[‘’'`]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  // Counts the words as typed (every word counts, including "the" or "they").
  function wordCount(answer) {
    var a = cleanWords(answer);
    return a ? a.split(" ").length : 0;
  }

  // Lower-case, turn punctuation into spaces, drop leading filler words.
  function normalizeAnswer(x) {
    var a = cleanWords(x).replace(/\s+/g, " ");
    a = a.replace(/^(they are|it is|because|theyre|since|they|its|so|to|it) /, "");   // longest first, like R
    a = a.replace(/^(a|an|the) /, "");
    return a;
  }

  // Crude singular form so "sponges" matches "sponge".
  function singular(x) { return x.replace(/^(.*[a-z]{3})s$/, "$1"); }

  function unique(xs) {
    var seen = {}, out = [];
    xs.forEach(function (x) { if (!seen.hasOwnProperty(x)) { seen[x] = 1; out.push(x); } });
    return out;
  }

  function splitAnswers(field) {
    return String(field || "").split("|").map(function (s) { return s.trim(); })
      .filter(function (s) { return s !== ""; });
  }

  // Split the pipe-separated answers column and expand @Phylum tokens.
  function expandAnswers(field) {
    var out = [];
    splitAnswers(field).forEach(function (p) {
      if (p.charAt(0) === "@") {
        var key = p.slice(1);
        if (!PHYLUM_ALIASES[key]) throw new Error("Unknown phylum token '" + p + "' in questions.csv.");
        out = out.concat(PHYLUM_ALIASES[key]);
      } else {
        out.push(p);
      }
    });
    return unique(out.map(function (s) { return singular(normalizeAnswer(s)); }));
  }

  function typoAllowance(n) { return n <= 4 ? 0 : (n <= 8 ? 1 : 2); }

  // Edit distance (same as R's adist)
  function levenshtein(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, prev = new Array(n + 1), cur = new Array(n + 1);
    for (var j = 0; j <= n; j++) prev[j] = j;
    for (var i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }
  function minDist(a, terms) {
    var best = Infinity;
    for (var i = 0; i < terms.length; i++) { var d = levenshtein(a, terms[i]); if (d < best) best = d; }
    return best;
  }

  function checkAnswer(answer, q) {
    if (wordCount(answer) > q.maxWords) return false;
    var a = singular(normalizeAnswer(answer));
    if (!a) return false;
    if (q.acceptedSet[a]) return true;
    if (q.rejectedSet[a]) return false;
    var allow = typoAllowance(a.length);
    if (allow > 0) {
      var dOk = minDist(a, q.accepted), dBad = minDist(a, q.rejected);
      if (dOk <= allow && dOk < dBad) return true;
    }
    return containsAcceptedPhrase(a, q);
  }

  // Accept a short phrase that contains a right answer, e.g. "they're
  // generalists". Fails if it also contains a wrong term or a negation.
  function containsAcceptedPhrase(a, q) {
    var words = a.split(" ");
    if (words.length < 2 || words.length > q.maxWords) return false;
    var padded = " " + a + " ";
    var paddedSing = " " + words.map(singular).join(" ") + " ";
    function has(t) { return padded.indexOf(" " + t + " ") >= 0 || paddedSing.indexOf(" " + t + " ") >= 0; }
    var hits = q.accepted.filter(function (t) { return t.length >= 4 && has(t); });
    if (!hits.length) return false;
    function insideHit(t) { return hits.some(function (h) { return (" " + h + " ").indexOf(" " + t + " ") >= 0; }); }
    if (q.rejected.some(function (t) { return has(t) && !insideHit(t); })) return false;
    return !NEGATION_WORDS.some(function (t) { return has(t) && !insideHit(t); });
  }

  // CSV ------------------------------------------------------------------------
  // Handles quoted fields, commas and line breaks inside quotes, and "" escapes.
  function parseCSV(text) {
    text = text.replace(/^﻿/, "");
    var rows = [], row = [], field = "", inQuotes = false;
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (inQuotes) {
        if (c === '"') {
          if (text.charAt(i + 1) === '"') { field += '"'; i++; } else inQuotes = false;
        } else field += c;
      } else if (c === '"') inQuotes = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text.charAt(i + 1) === "\n") i++;
        row.push(field); field = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else field += c;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    var header = rows.shift().map(function (h) { return h.trim(); });
    return rows.map(function (r) {
      var o = {};
      header.forEach(function (h, k) { o[h] = (r[k] || "").trim(); });
      return o;
    });
  }

  function buildBank(rows) {
    if (!rows.length) throw new Error("questions.csv has no questions.");
    var groupCol = rows[0].hasOwnProperty("group") ? "group" : "phylum";
    ["id", groupCol, "topic", "prompt", "answers", "explanation"].forEach(function (c) {
      if (!rows[0].hasOwnProperty(c)) throw new Error("questions.csv is missing the column '" + c + "'.");
    });
    var bank = rows.filter(function (r) { return r.prompt; }).map(function (r) {
      var literal = splitAnswers(r.answers).filter(function (p) { return p.charAt(0) !== "@"; });
      var longest = literal.reduce(function (m, p) { return Math.max(m, wordCount(p)); }, 0);
      return {
        id: r.id, group: r[groupCol], topic: r.topic, prompt: r.prompt,
        answers: r.answers, explanation: r.explanation,
        accepted: expandAnswers(r.answers),
        maxWords: Math.max(SETTINGS.maxAnswerWords, longest)
      };
    });
    var all = [];
    bank.forEach(function (q) { all = all.concat(q.accepted); });
    Object.keys(PHYLUM_ALIASES).forEach(function (k) {
      all = all.concat(PHYLUM_ALIASES[k].map(function (s) { return singular(normalizeAnswer(s)); }));
    });
    all = all.concat(CONFUSABLE_TERMS.map(function (s) { return singular(normalizeAnswer(s)); }));
    all = unique(all);
    bank.forEach(function (q) {
      q.acceptedSet = {};
      q.accepted.forEach(function (t) { q.acceptedSet[t] = 1; });
      q.rejected = all.filter(function (t) { return !q.acceptedSet[t]; });
      q.rejectedSet = {};
      q.rejected.forEach(function (t) { q.rejectedSet[t] = 1; });
    });
    return bank;
  }

  function exampleAnswers(field, n) {
    return unique(splitAnswers(field).map(function (p) { return p.charAt(0) === "@" ? p.slice(1) : p; })).slice(0, n || 4);
  }

  // Rounds ---------------------------------------------------------------------
  function shuffle(xs) {
    for (var i = xs.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = xs[i]; xs[i] = xs[j]; xs[j] = t;
    }
    return xs;
  }

  // One prompt from every group first, then random top-ups, then shuffled.
  function drawRound(bank, n) {
    var groups = {};
    bank.forEach(function (q, i) { (groups[q.group] = groups[q.group] || []).push(i); });
    var picks = shuffle(Object.keys(groups)).map(function (g) {
      var ix = groups[g]; return ix[Math.floor(Math.random() * ix.length)];
    }).slice(0, n);
    var rest = shuffle(bank.map(function (_, i) { return i; }).filter(function (i) { return picks.indexOf(i) < 0; }));
    picks = picks.concat(rest.slice(0, Math.max(0, n - picks.length)));
    return shuffle(picks);
  }

  function round1(x) { return Math.round(x * 10) / 10; }

  // Game state machine (same messages as the Shiny server) ---------------------
  var bank = null, loadError = null, pendingStart = false;
  var state = {};

  function emit(type, data) {
    var msg = Object.assign({ type: type }, data || {});
    setTimeout(function () { if (engine.onMessage) engine.onMessage(msg); }, 0);
  }

  function resetState() {
    state = {
      order: drawRound(bank, SETTINGS.promptsPerRound), idx: 0,
      lives: SETTINGS.startingLives, score: 0, resolved: true,
      attempts: [], history: [], bar: 0, livesEarned: 0, fuse: SETTINGS.fuseSeconds
    };
  }
  function currentQ() { return bank[state.order[state.idx - 1]]; }

  function sendPrompt() {
    state.idx += 1;
    state.resolved = false;
    state.attempts = [];
    var q = currentQ();
    state.fuse = SETTINGS.fuseSeconds;
    emit("prompt", {
      index: state.idx, total: state.order.length, prompt: q.prompt,
      phylum: q.group, topic: q.topic, lives: state.lives, score: state.score,
      maxScore: state.order.length, fuse: state.fuse, base: SETTINGS.fuseSeconds,
      bar: round1(state.bar), barMax: SETTINGS.lifeBarSeconds
    });
  }

  function record(result, answer, elapsed, saved) {
    var q = currentQ();
    state.history.push({
      prompt: q.prompt, phylum: q.group, result: result, answer: answer || null,
      elapsed: elapsed == null ? null : elapsed, fuse: round1(state.fuse), saved: saved || 0,
      attempts: state.attempts.slice(), examples: exampleAnswers(q.answers)
    });
  }

  function handle(ev) {
    if (ev.type === "start") {
      if (!bank) { pendingStart = !loadError; if (loadError) showLoadError(); return; }
      resetState(); sendPrompt(); return;
    }
    if (!bank) return;
    if (ev.type === "answer") {
      if (state.resolved || ev.index !== state.idx) return;
      var elapsed = Number(ev.elapsed);
      if (!isFinite(elapsed) || elapsed > state.fuse) return;   // the timeout will follow
      var text = String(ev.text || "").slice(0, 80);
      var q = currentQ();
      if (wordCount(text) > q.maxWords) { emit("toolong", { answer: text, max: q.maxWords }); return; }
      if (checkAnswer(text, q)) {
        state.score += 1;
        state.resolved = true;
        // Time left on the fuse goes into the life bar. A full bar gives a
        // life back (or an extra life) and starts filling again.
        var saved = round1(Math.max(0, state.fuse - elapsed));
        state.bar += saved;
        var lifeGained = null;
        while (state.bar >= SETTINGS.lifeBarSeconds && state.lives < SETTINGS.maxLives) {
          state.bar -= SETTINGS.lifeBarSeconds;
          lifeGained = state.lives < SETTINGS.startingLives ? "back" : "extra";
          state.lives += 1;
          state.livesEarned += 1;
        }
        if (state.lives >= SETTINGS.maxLives) state.bar = Math.min(state.bar, SETTINGS.lifeBarSeconds);
        state.bar = round1(state.bar);
        record("correct", text, round1(elapsed), saved);
        emit("correct", { answer: text, elapsed: round1(elapsed), saved: saved, bar: state.bar,
                          barMax: SETTINGS.lifeBarSeconds, lives: state.lives, lifeGained: lifeGained,
                          maxedOut: state.lives >= SETTINGS.maxLives, score: state.score,
                          explanation: q.explanation, last: state.idx >= state.order.length });
      } else {
        if (state.attempts.indexOf(text) < 0) state.attempts.push(text);
        emit("wrong", { answer: text });
      }
    } else if (ev.type === "timeout") {
      if (state.resolved || ev.index !== state.idx) return;
      var qz = currentQ();
      state.lives -= 1;
      state.resolved = true;
      record("zapped");     // the life bar keeps what it has
      emit("zapped", { lives: state.lives, bar: state.bar, barMax: SETTINGS.lifeBarSeconds, explanation: qz.explanation,
                       examples: exampleAnswers(qz.answers),
                       last: state.lives <= 0 || state.idx >= state.order.length });
    } else if (ev.type === "next") {
      if (!state.resolved) return;
      if (state.lives <= 0 || state.idx >= state.order.length) {
        emit("results", { lives: state.lives, score: state.score, maxScore: state.order.length,
                          survived: state.lives > 0, livesEarned: state.livesEarned, history: state.history });
      } else sendPrompt();
    }
  }

  function showLoadError() {
    var box = document.getElementById("load-error");
    if (!box) return;
    box.textContent = "Couldn't load the questions (" + loadError + "). " +
      (location.protocol === "file:" ?
        "Browsers block this when the page is opened as a file. Open it from GitHub Pages (or any web server) instead." :
        "Check that questions.csv is in the same folder as index.html.");
    box.classList.remove("hidden");
  }

  function fillRules() {
    var ul = document.getElementById("rules");
    if (!ul) return;
    var items = [
      SETTINGS.promptsPerRound + " prompts. Each one gives you " + SETTINGS.fuseSeconds + " seconds.",
      "Answer fast: the time you have left fills your life bar. Fill it (" + SETTINGS.lifeBarSeconds + " seconds) to get a life back or earn an extra one. Getting zapped doesn't empty it.",
      "Answer in 1-" + SETTINGS.maxAnswerWords + " words. Wrong answers don't cost anything, so keep trying until you get it, but the fuse keeps burning.",
      "If the fuse runs out, the jellyfish zaps you. You have " + SETTINGS.startingLives + " lives.",
      "Your score is how many of the " + SETTINGS.promptsPerRound + " prompts you get right."
    ];
    ul.innerHTML = "";
    items.forEach(function (t) { if (t) { var li = document.createElement("li"); li.textContent = t; ul.appendChild(li); } });
    var sub = document.getElementById("subtitle");
    if (sub) sub.textContent = SETTINGS.subtitle;
  }

  function load() {
    fetch(SETTINGS.questionFile, { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(function (text) {
        bank = buildBank(parseCSV(text));
        if (pendingStart) { pendingStart = false; handle({ type: "start" }); }
      })
      .catch(function (e) { loadError = e.message || String(e); showLoadError(); });
  }

  var engine = {
    handle: handle,
    onMessage: null,
    settings: SETTINGS,
    // exposed for testing
    _test: { parseCSV: parseCSV, buildBank: buildBank, checkAnswer: checkAnswer, wordCount: wordCount }
  };
  window.JZ_ENGINE = engine;

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () { fillRules(); load(); });
  }
})();
