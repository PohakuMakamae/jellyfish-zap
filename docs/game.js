// Jellyfish Zap: browser side (8-bit edition).
// The game logic (questions, answer checking, scoring) runs either on the
// Shiny server (app.R, when run from RStudio) or in the browser (engine.js,
// for the online classroom version). This file draws the pixel-art arena,
// runs the fuse timer and sends events to whichever one is present. Sprites are defined in sprites.js as pixel grids, so they
// look the same in every browser (no emoji needed).

(function () {
  "use strict";

  var SP = window.JZ_SPRITES;
  var ORGANISMS = Object.keys(SP.organisms);   // sponge, worm, snail, ...
  var RING_SLOTS = 8;
  var SVGNS = "http://www.w3.org/2000/svg";
  var CX = 200, CY = 192;                       // jellyfish centre
  var FUSE_BLOCKS = 32, FUSE_R = 82;
  var JELLY_PX = 6;                             // size of one jellyfish pixel
  var ORG_PX = 4;                               // size of one organism pixel (16x16 sprites)

  // Jellyfish colour by seconds left (as a share of the base time)
  var HEAT = [
    { above: 0.60, color: "#6fc3ff" },   // calm blue
    { above: 0.40, color: "#73eff7" },   // cyan
    { above: 0.25, color: "#ffcd75" },   // yellow
    { above: 0.10, color: "#f77f3c" },   // orange
    { above: -1,   color: "#ef3e36" }    // red: about to zap
  ];

  var me = { name: "", avatar: "octopus" };
  var round = { index: 0, fuse: 20, base: 20, startedAt: 0, running: false, raf: null, phase: "idle" };
  var maxLives = 2;
  var lastMax = 20;

  function $(id) { return document.getElementById(id); }
  function arr(x) { return x == null ? [] : (Array.isArray(x) ? x : [x]); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function send(type, extra) {
    var msg = Object.assign({ type: type, nonce: Math.random() }, extra || {});
    if (window.JZ_ENGINE) window.JZ_ENGINE.handle(msg);      // online version
    else Shiny.setInputValue("jz_event", msg, { priority: "event" });  // RStudio
  }

  // Teacher QR code: points students at this page's own address, wherever
  // the game is hosted (GitHub Pages, shinyapps.io, ...).
  function showQR() {
    var url = location.origin + location.pathname;
    var host = $("qr-code");
    host.innerHTML = "";
    var embedded = false;
    try { embedded = window.self !== window.top; } catch (e) { embedded = true; }
    if (embedded) {
      // Inside a preview frame (Claude, RStudio's viewer) the page's own
      // address isn't one students can open.
      host.innerHTML = "<p class='qr-note'>Open the game in its own browser tab (for example, your GitHub Pages link) to show a QR code students can scan.</p>";
      $("qr-url").textContent = "";
      $("qr-overlay").classList.remove("hidden");
      $("qr-close").focus();
      return;
    }
    if (window.qrcode) {
      var qr = window.qrcode(0, "M");
      qr.addData(url);
      qr.make();
      host.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true, alt: "QR code for " + url });
    }
    $("qr-url").textContent = url;
    $("qr-overlay").classList.remove("hidden");
    $("qr-close").focus();
  }
  function hideQR() { $("qr-overlay").classList.add("hidden"); $("qr-btn").focus(); }
  function show(screen) {
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.remove("active"); });
    $("screen-" + screen).classList.add("active");
  }
  function el(tag, attrs, parent) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function restart(node, cls) {
    node.classList.remove(cls);
    void node.getBoundingClientRect();
    node.classList.add(cls);
  }

  // Pixel sprites ---------------------------------------------------------
  // Draws a character grid as SVG rectangles (one per horizontal run).
  // classes: optional map from character to a CSS class (used for the
  // jellyfish body, whose colour changes with the fuse).
  function drawGrid(parent, grid, x0, y0, px, classes) {
    var g = el("g", { "shape-rendering": "crispEdges" }, parent);
    grid.forEach(function (row, y) {
      var x = 0;
      while (x < row.length) {
        var c = row[x];
        if (c === ".") { x++; continue; }
        var run = 1;
        while (x + run < row.length && row[x + run] === c) run++;
        var attrs = { x: x0 + x * px, y: y0 + y * px, width: run * px, height: px };
        if (classes && classes[c]) attrs["class"] = classes[c];
        else attrs.fill = SP.palette[c] || "#ff00ff";
        el("rect", attrs, g);
        x += run;
      }
    });
    return g;
  }

  function spriteSVG(grid, px) {
    var svg = el("svg", { width: grid[0].length * px, height: grid.length * px,
                          viewBox: "0 0 " + grid[0].length * px + " " + grid.length * px,
                          "aria-hidden": "true" });
    drawGrid(svg, grid, 0, 0, px);
    return svg;
  }

  // Arena ------------------------------------------------------------------
  function slotXY(i) {
    // slot 0 is at the bottom (the player); the rest go round the ring
    var a = Math.PI / 2 + (2 * Math.PI * i) / RING_SLOTS;
    return { x: Math.round(200 + 150 * Math.cos(a)), y: Math.round(200 + 150 * Math.sin(a)) };
  }

  function buildArena() {
    var host = $("arena");
    host.innerHTML = "";
    var svg = el("svg", { viewBox: "0 -8 400 424", id: "arena-svg", role: "img",
                          "shape-rendering": "crispEdges",
                          "aria-label": "A jellyfish surrounded by a ring of organisms" }, host);

    // dotted pixel ring
    for (var d = 0; d < 48; d++) {
      var a = (2 * Math.PI * d) / 48;
      el("rect", { x: Math.round(200 + 150 * Math.cos(a)) - 2, y: Math.round(200 + 150 * Math.sin(a)) - 2,
                   width: 4, height: 4, class: "ring-dot" }, svg);
    }

    // fuse: a ring of blocks that go out one by one
    var fuse = el("g", { id: "fuse" }, svg);
    for (var b = 0; b < FUSE_BLOCKS; b++) {
      var ang = -Math.PI / 2 + (2 * Math.PI * b) / FUSE_BLOCKS;
      el("rect", { x: Math.round(CX + FUSE_R * Math.cos(ang)) - 5, y: Math.round(CY + FUSE_R * Math.sin(ang)) - 5,
                   width: 10, height: 10, class: "fuse-block on", "data-i": b }, fuse);
    }

    // Organisms in the ring. Slot 0 is you; the rest are stand-ins for
    // classmates in the future multiplayer version.
    // a random selection of the other organisms fills the ring
    var others = ORGANISMS.filter(function (k) { return k !== me.avatar; });
    for (var s = others.length - 1; s > 0; s--) {
      var r = Math.floor(Math.random() * (s + 1)), tmp = others[s]; others[s] = others[r]; others[r] = tmp;
    }
    for (var i = 0; i < RING_SLOTS; i++) {
      var p = slotXY(i);
      var kind = i === 0 ? me.avatar : others[(i - 1) % others.length];
      var g = el("g", { class: "slot" + (i === 0 ? " me" : " npc"),
                        id: i === 0 ? "me-slot" : "slot-" + i,
                        transform: "translate(" + p.x + " " + p.y + ")" }, svg);
      var inner = el("g", { class: "slot-inner" }, g);
      el("rect", { x: -38, y: -38, width: 76, height: 76, class: "slot-bg" }, inner);
      drawGrid(inner, SP.organisms[kind], -32, -32, ORG_PX);
      if (i === 0) {
        var lbl = el("text", { class: "slot-name", y: 54, "text-anchor": "middle" }, g);
        lbl.textContent = (me.name || "You").toUpperCase();
      }
    }

    // Jellyfish: pixel bell + two animation frames of tentacles
    var w = SP.jellyBell[0].length * JELLY_PX;
    var x0 = CX - w / 2, y0 = CY - 8 * JELLY_PX;
    var jelly = el("g", { id: "jelly" }, svg);
    var bob = el("g", { class: "jelly-bob" }, jelly);
    var tentA = el("g", { class: "tentacles frame-a" }, bob);
    var tentB = el("g", { class: "tentacles frame-b" }, bob);
    // every tentacle sways the same way; the two frames alternate
    var wiggleA = [0, 0, 1, 1, 0, 0], wiggleB = [0, 1, 1, 0, 0, -1];
    [3, 6, 9, 12].forEach(function (col) {
      for (var r = 0; r < 6; r++) {
        var yy = y0 + (SP.jellyBell.length + r) * JELLY_PX;
        var flip = 1;
        el("rect", { x: x0 + (col + flip * wiggleA[r]) * JELLY_PX, y: yy, width: JELLY_PX, height: JELLY_PX, class: "tentacle" }, tentA);
        el("rect", { x: x0 + (col + flip * wiggleB[r]) * JELLY_PX, y: yy, width: JELLY_PX, height: JELLY_PX, class: "tentacle" }, tentB);
      }
    });
    drawGrid(bob, SP.jellyBell, x0, y0, JELLY_PX, { J: "jb", L: "jl" });

    var count = el("text", { x: 200, y: 304, id: "countdown", "text-anchor": "middle" }, svg);
    count.textContent = "";

    el("polyline", { id: "bolt", points: "", class: "bolt" }, svg);
  }

  function setJellyHeat(fracLeft) {
    var color = HEAT[HEAT.length - 1].color;
    for (var i = 0; i < HEAT.length; i++) if (fracLeft > HEAT[i].above) { color = HEAT[i].color; break; }
    var jelly = $("jelly");
    if (!jelly) return;
    jelly.style.setProperty("--jelly", color);
    jelly.classList.toggle("angry", fracLeft <= 0.25);
  }

  function setFuseBlocks(frac) {
    var lit = Math.ceil(frac * FUSE_BLOCKS);
    var blocks = document.querySelectorAll("#fuse .fuse-block");
    blocks.forEach(function (b, i) { b.classList.toggle("on", i < lit); });
  }

  function zapAnimation() {
    var target = slotXY(0);
    var pts = [[CX, CY + 50]];
    var steps = 5;
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      var jag = (i % 2 ? 1 : -1) * (10 + Math.round(Math.random() * 10));
      pts.push([Math.round(CX + (target.x - CX) * t + jag), Math.round(CY + 50 + (target.y - 38 - CY - 50) * t)]);
    }
    pts.push([target.x, target.y - 38]);
    var bolt = $("bolt");
    bolt.setAttribute("points", pts.map(function (p) { return p.join(","); }).join(" "));
    restart(bolt, "flash");
    var meSlot = $("me-slot");
    meSlot.classList.remove("happy");
    restart(meSlot, "zapped");
    document.body.classList.remove("screen-flash"); void document.body.offsetWidth;
    document.body.classList.add("screen-flash");
  }

  function floatText(text, cls, dy, dx) {
    var p = slotXY(0);
    var f = el("text", { x: p.x + (dx || 0), y: p.y - (dy || 44), class: cls, "text-anchor": !dx ? "middle" : (dx > 0 ? "start" : "end") }, $("arena-svg"));
    f.textContent = text;
    setTimeout(function () { f.remove(); }, 1500);
  }

  function happyAnimation(oneUp) {
    var meSlot = $("me-slot");
    meSlot.classList.remove("zapped");
    restart(meSlot, "happy");
    floatText("+1", "float-points", -6, -48);
    if (oneUp) {
      setTimeout(function () { floatText("1UP!", "float-1up", -6, 48); }, 250);
      restart($("hud-lives"), "pop");
    }
  }

  // Life bar: saved seconds fill it; a full bar gives a life.
  function setLifeBar(bar, barMax) {
    var pct = Math.max(0, Math.min(100, (100 * (bar || 0)) / (barMax || 60)));
    $("lifebar-fill").style.width = pct + "%";
    $("hud-lifebar").textContent = Math.floor(bar || 0) + "/" + (barMax || 60) + "s";
  }

  // Timer -----------------------------------------------------------------
  function startFuse(seconds, base) {
    round.fuse = seconds;
    round.base = base || seconds;
    round.startedAt = performance.now();
    round.running = true;
    tick();
  }
  function elapsed() { return (performance.now() - round.startedAt) / 1000; }
  function stopFuse() {
    round.running = false;
    if (round.raf) cancelAnimationFrame(round.raf);
  }
  function tick() {
    if (!round.running) return;
    var left = Math.max(0, round.fuse - elapsed());
    var frac = left / round.fuse;                    // share of this prompt's fuse left
    var heat = Math.min(1, left / round.base);       // colour depends on seconds left
    setFuseBlocks(frac);
    $("countdown").textContent = left >= 10 ? Math.ceil(left) + "s" : left.toFixed(1) + "s";
    $("countdown").classList.toggle("urgent", heat <= 0.25);
    setJellyHeat(heat);
    if (left <= 0) {
      stopFuse();
      round.phase = "waiting";
      $("answer").disabled = true;
      send("timeout", { index: round.index });
      return;
    }
    round.raf = requestAnimationFrame(tick);
  }

  // HUD -------------------------------------------------------------------
  function setLives(n, start) {
    var total = Math.max(start || 2, n);
    var host = $("hud-lives");
    host.innerHTML = "";
    for (var i = 0; i < total; i++) host.appendChild(spriteSVG(i < n ? SP.heart : SP.heartEmpty, 2));
    host.setAttribute("aria-label", n + " of " + total + " lives left");
  }
  function setScore(score, maxScore) {
    $("hud-score").textContent = score + "/" + maxScore;
    var pct = Math.min(100, (100 * score) / (maxScore || 20));
    $("meter-fill").style.width = pct + "%";
  }

  // Messages from the server ---------------------------------------------
  function onMessage(m) {
    switch (m.type) {
      case "prompt":
        if (m.index === 1) { buildArena(); maxLives = m.lives; show("game"); }
        round.index = m.index;
        round.phase = "answering";
        lastMax = m.maxScore;
        $("hud-progress").textContent = m.index + "/" + m.total;
        setLives(m.lives, maxLives);
        setScore(m.score, m.maxScore);
        setLifeBar(m.bar, m.barMax);
        $("prompt-tag").textContent = m.phylum + " - " + m.topic;
        $("prompt-text").textContent = m.prompt;
        $("feedback").classList.add("hidden");
        $("answer-form").classList.remove("hidden");
        var box = $("answer");
        box.disabled = false; box.value = ""; box.classList.remove("wrong");
        box.focus();
        $("answer-hint").classList.add("hidden");
        $("me-slot").classList.remove("zapped", "happy");
        startFuse(m.fuse, m.base);
        break;

      case "toolong":
        var hint = $("answer-hint");
        hint.textContent = "Too long - use " + m.max + " words or fewer.";
        hint.classList.remove("hidden");
        // falls through to the wrong-answer shake
      case "wrong":
        if (m.type === "wrong") $("answer-hint").classList.add("hidden");
        var b = $("answer");
        restart(b, "wrong");
        b.select();
        if (round.running) round.phase = "answering";
        break;

      case "correct":
        stopFuse();
        round.phase = "feedback";
        setScore(m.score, lastMax);
        setLives(m.lives, maxLives);
        setLifeBar(m.bar, m.barMax);
        happyAnimation(!!m.lifeGained);
        var lifeMsg = "";
        if (m.lifeGained === "back") lifeMsg = "<p class='oneup'>1UP! Your life bar filled and you got a life back.</p>";
        else if (m.lifeGained === "extra") lifeMsg = "<p class='oneup'>1UP! Your life bar filled: extra life!</p>";
        var barFullAtMax = m.maxedOut && !m.lifeGained && m.bar >= m.barMax;
        if (barFullAtMax) lifeMsg = "<p class='carry'>You have the most lives allowed, so your life bar stays full.</p>";
        showFeedback("good", "CORRECT!",
          "<p><strong>" + esc(m.answer) + "</strong> in " + m.elapsed + " s.</p>" +
          (m.saved > 0 && !barFullAtMax ? "<p class='carry'>+" + Number(m.saved).toFixed(1) + " s to your life bar.</p>" : "") +
          lifeMsg +
          "<p>" + esc(m.explanation) + "</p>",
          m.last);
        break;

      case "zapped":
        stopFuse();
        round.phase = "feedback";
        setLives(m.lives, maxLives);
        zapAnimation();
        setLifeBar(m.bar, m.barMax);
        showFeedback("bad", "ZAP! TIME'S UP",
          (m.bar > 0 ? "<p class='carry'>Your life bar keeps its " + Math.floor(m.bar) + " s.</p>" : "") +
          "<p>You could have said: <strong>" + arr(m.examples).map(esc).join(", ") + "</strong></p><p>" + esc(m.explanation) + "</p>",
          m.last);
        break;

      case "results":
        showResults(m);
        break;
    }
  }

  function showFeedback(kind, title, bodyHtml, last) {
    $("answer-form").classList.add("hidden");
    $("answer-hint").classList.add("hidden");
    var f = $("feedback");
    f.className = "panel " + kind;
    $("feedback-title").textContent = title;
    $("feedback-body").innerHTML = bodyHtml;
    $("next-btn").textContent = last ? "RESULTS >" : "NEXT >";
    setTimeout(function () { $("next-btn").focus(); }, 50);
  }

  function showResults(m) {
    var hist = arr(m.history);
    var correct = hist.filter(function (h) { return h.result === "correct"; });
    var avg = correct.length ? (correct.reduce(function (s, h) { return s + h.elapsed; }, 0) / correct.length).toFixed(1) + "s" : "-";
    $("results-title").textContent = m.survived ? "ROUND COMPLETE!" : "GAME OVER";
    $("results-summary").innerHTML =
      "<div class='stat panel'><span>" + m.score + "/" + m.maxScore + "</span>correct</div>" +
      "<div class='stat panel'><span>" + (m.livesEarned || 0) + "</span>lives earned</div>" +
      "<div class='stat panel'><span>" + avg + "</span>avg. answer time</div>";

    var rows = hist.map(function (h, i) {
      var tries = arr(h.attempts);
      var res = h.result === "correct"
        ? "<span class='ok'>OK</span> " + esc(h.answer) + "<small>" + h.elapsed + " s" + (h.saved > 0 ? " \u00B7 +" + Math.round(h.saved) + " s to life bar" : "") + "</small>"
        : "<span class='zap'>ZAP</span><small>e.g. " + arr(h.examples).slice(0, 3).map(esc).join(", ") + "</small>";
      var triesHtml = tries.length ? "<small class='tries'>Not accepted: " + tries.map(esc).join(", ") + "</small>" : "";
      return "<tr><td>" + (i + 1) + "</td><td><small>" + esc(h.phylum) + "</small>" + esc(h.prompt) + "</td><td>" + res + triesHtml + "</td></tr>";
    }).join("");
    $("results-table").innerHTML =
      "<table class='panel'><thead><tr><th>#</th><th>Prompt</th><th>Result</th></tr></thead><tbody>" + rows + "</tbody></table>" +
      "<p class='hint'>Think an answer under \"Not accepted\" should count? Tell your instructor so it can be added.</p>";
    show("results");
    $("again-btn").focus();
  }

  // Wiring ----------------------------------------------------------------
  document.addEventListener("DOMContentLoaded", function () {
    // one button per organism in sprites.js
    var row = $("avatar-row");
    if (!row.children.length) {
      ORGANISMS.forEach(function (kind) {
        var bt = document.createElement("button");
        bt.type = "button"; bt.className = "avatar-pick"; bt.dataset.avatar = kind;
        bt.title = SP.names[kind] || kind;
        row.appendChild(bt);
      });
    }
    var picks = document.querySelectorAll(".avatar-pick");
    picks.forEach(function (btn) {
      var kind = btn.dataset.avatar;
      btn.innerHTML = "";
      btn.appendChild(spriteSVG(SP.organisms[kind], 3));
      btn.setAttribute("aria-label", SP.names[kind] || kind);
      if (kind === me.avatar) btn.classList.add("selected");
      btn.addEventListener("click", function () {
        picks.forEach(function (b) { b.classList.remove("selected"); });
        btn.classList.add("selected");
        me.avatar = kind;
        $("avatar-name").textContent = (SP.names[kind] || kind).toUpperCase();
      });
    });
    $("avatar-name").textContent = (SP.names[me.avatar] || me.avatar).toUpperCase();
    $("title-jelly").appendChild(spriteSVG(SP.jellyBell.map(function (r) {
      return r.replace(/J/g, "c").replace(/L/g, "w");
    }), 5));

    function start() {
      me.name = ($("nickname").value || "").trim().slice(0, 12) || "You";
      send("start");
    }
    $("start-btn").addEventListener("click", start);
    $("nickname").addEventListener("keydown", function (e) { if (e.key === "Enter") start(); });

    function submitAnswer() {
      var text = $("answer").value.trim();
      if (!text || round.phase !== "answering") return;
      round.phase = "checking";
      send("answer", { index: round.index, text: text, elapsed: elapsed() });
    }
    $("go-btn").addEventListener("click", submitAnswer);
    $("answer").addEventListener("keydown", function (e) { if (e.key === "Enter") submitAnswer(); });

    $("next-btn").addEventListener("click", function () {
      if (round.phase !== "feedback") return;
      round.phase = "waiting";
      send("next");
    });
    $("again-btn").addEventListener("click", function () { show("start"); $("nickname").focus(); });

    if ($("qr-btn")) {
      $("qr-btn").addEventListener("click", showQR);
      $("qr-close").addEventListener("click", hideQR);
      $("qr-overlay").addEventListener("click", function (e) { if (e.target === $("qr-overlay")) hideQR(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("qr-overlay").classList.contains("hidden")) hideQR(); });
    }

    $("nickname").focus();
    if (window.JZ_ENGINE) window.JZ_ENGINE.onMessage = onMessage;
    else Shiny.addCustomMessageHandler("jz", onMessage);
  });
})();
