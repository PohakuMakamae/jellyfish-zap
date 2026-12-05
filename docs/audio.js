// Jellyfish Zap: chiptune music and sound effects, made in code with the
// browser's Web Audio synthesizer (no audio files). Three original looping
// tracks (home, play, score) and three effects (correct, wrong, zap).
//
// Browsers only allow sound after the player taps or presses a key, so the
// sound starts with the first tap (for example PRESS START). Players can turn
// music and effects on or off with the buttons in the top corner; their choice
// is remembered on that device. Defaults are set in config.js.

(function () {
  "use strict";

  var CFG = Object.assign({ musicOnByDefault: false, sfxOnByDefault: true, volume: 0.5 }, window.JZ_CONFIG || {});

  // Note names to frequencies ("A4" = 440 Hz)
  var SEMI = { C: -9, "C#": -8, D: -7, "D#": -6, E: -5, F: -4, "F#": -3, G: -2, "G#": -1, A: 0, "A#": 1, B: 2 };
  function freq(note) {
    var m = /^([A-G]#?)(\d)$/.exec(note);
    return 440 * Math.pow(2, (SEMI[m[1]] + (Number(m[2]) - 4) * 12) / 12);
  }

  // Tracks: one entry per eighth note; null is a rest. Bass and drums loop
  // independently of the melody's length.
  var TRACKS = {
    home: {   // calm, C major
      bpm: 100,
      lead: ["E5", null, "G5", null, "A5", null, "G5", "E5", "D5", null, "E5", null, "C5", null, null, null,
             "E5", null, "G5", null, "A5", null, "C6", "A5", "G5", null, "E5", null, "D5", null, null, null],
      bass: ["C3", null, null, null, "G2", null, null, null, "A2", null, null, null, "F2", null, null, null],
      hats: [0, 0, 1, 0, 0, 0, 1, 0]
    },
    play: {   // upbeat, A minor; speeds up when the fuse is nearly out
      bpm: 150,
      lead: ["A4", "C5", "E5", "C5", "A4", "C5", "E5", "G5", "F5", "E5", "D5", "C5", "D5", "E5", null, null,
             "A4", "C5", "E5", "A5", "G5", "E5", "D5", "C5", "B4", "C5", "D5", "B4", "A4", null, null, null],
      bass: ["A2", null, "A2", null, "A2", null, "A2", null, "F2", null, "F2", null, "G2", null, "G2", null],
      hats: [1, 0, 1, 0, 1, 0, 1, 1]
    },
    score: {  // bright fanfare, C major
      bpm: 120,
      lead: ["C5", null, "E5", null, "G5", null, "C6", null, "B5", null, "G5", null, "A5", null, "F5", null,
             "G5", null, "E5", null, "F5", null, "D5", null, "C5", null, "G4", null, "C5", null, null, null],
      bass: ["C3", null, null, null, "E3", null, null, null, "F3", null, null, null, "G3", null, null, null,
             "A2", null, null, null, "F2", null, null, null, "G2", null, null, null, "C3", null, null, null],
      hats: [1, 0, 0, 0, 1, 0, 1, 0]
    }
  };

  var ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  var state = { music: load("jz_music", CFG.musicOnByDefault), sfx: load("jz_sfx", CFG.sfxOnByDefault) };
  var current = null, step = 0, nextTime = 0, timer = null, speed = 1;

  function load(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? !!fallback : v === "1"; } catch (e) { return !!fallback; }
  }
  function save(key, on) { try { localStorage.setItem(key, on ? "1" : "0"); } catch (e) { /* ignore */ } }

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = CFG.volume; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.35; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.6; sfxBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  // One synth note with a short attack and decay (a chiptune "blip").
  function tone(bus, type, f, t, dur, vol, slideTo) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(bus, t, dur, vol, filterFreq, sweepTo) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = "bandpass"; f.frequency.setValueAtTime(filterFreq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t); s.stop(t + dur + 0.02);
  }

  // Music: a small look-ahead scheduler keeps the beat steady.
  function schedule() {
    if (!current || !ctx) return;
    var tr = TRACKS[current];
    var stepDur = 60 / (tr.bpm * speed) / 2;              // eighth notes
    while (nextTime < ctx.currentTime + 0.12) {
      var lead = tr.lead[step % tr.lead.length], bass = tr.bass[step % tr.bass.length];
      if (lead) tone(musicBus, "square", freq(lead), nextTime, stepDur * 0.9, 0.12);
      if (bass) tone(musicBus, "triangle", freq(bass), nextTime, stepDur * 1.8, 0.28);
      if (tr.hats[step % tr.hats.length]) noise(musicBus, nextTime, 0.04, 0.06, 8000);
      nextTime += stepDur;
      step++;
    }
  }
  function startTrack(name) {
    if (!state.music || !ensure()) return;
    if (current === name && timer) return;
    stopTrack();
    current = name; step = 0; speed = 1;
    nextTime = ctx.currentTime + 0.05;
    timer = setInterval(schedule, 25);
    schedule();
  }
  function stopTrack() { clearInterval(timer); timer = null; }

  var wanted = "home";      // the track for the screen being shown
  function music(name) {
    wanted = name;
    if (state.music && ctx) startTrack(name);
  }

  var SFX = {
    correct: function (t) {                               // bright rising arpeggio
      ["C6", "E6", "G6", "C7"].forEach(function (n, i) { tone(sfxBus, "square", freq(n), t + i * 0.06, 0.09, 0.18); });
    },
    wrong: function (t) {                                 // short low "nope"
      tone(sfxBus, "square", freq("A3"), t, 0.09, 0.16);
      tone(sfxBus, "square", freq("F3"), t + 0.1, 0.14, 0.16);
    },
    zap: function (t) {                                   // crackle + falling buzz
      noise(sfxBus, t, 0.45, 0.5, 3000, 200);
      tone(sfxBus, "sawtooth", 900, t, 0.45, 0.22, 60);
      tone(sfxBus, "square", 1400, t + 0.05, 0.12, 0.08, 300);
    }
  };
  function sfx(name) {
    if (!state.sfx || !ensure() || !SFX[name]) return;
    SFX[name](ctx.currentTime + 0.01);
  }

  // Faster music when the fuse is nearly out.
  function setUrgent(on) { speed = on ? 1.3 : 1; }

  // Corner buttons
  function label(btn, name, on) {
    btn.textContent = name + (on ? " ON" : " OFF");
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.classList.toggle("off", !on);
  }
  function buildButtons() {
    var box = document.createElement("div");
    box.id = "sound-controls";
    var mb = document.createElement("button"), sb = document.createElement("button");
    mb.type = sb.type = "button";
    mb.id = "music-btn"; sb.id = "sfx-btn";
    label(mb, "MUSIC", state.music); label(sb, "SFX", state.sfx);
    mb.addEventListener("click", function () {
      state.music = !state.music; save("jz_music", state.music); label(mb, "MUSIC", state.music);
      if (state.music) { ensure(); startTrack(wanted); } else { stopTrack(); current = null; }
    });
    sb.addEventListener("click", function () {
      state.sfx = !state.sfx; save("jz_sfx", state.sfx); label(sb, "SFX", state.sfx);
      if (state.sfx) sfx("correct");
    });
    box.appendChild(mb); box.appendChild(sb);
    document.body.appendChild(box);
  }

  // The first tap or key press unlocks sound in the browser.
  function unlock() {
    if (!ensure()) return;
    if (state.music) startTrack(wanted);
    window.removeEventListener("pointerdown", unlock, true);
    window.removeEventListener("keydown", unlock, true);
  }

  document.addEventListener("DOMContentLoaded", function () {
    buildButtons();
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    document.addEventListener("visibilitychange", function () {
      if (!ctx) return;
      if (document.hidden) ctx.suspend(); else ctx.resume();
    });
  });

  window.JZ_AUDIO = { music: music, sfx: sfx, setUrgent: setUrgent, _state: state };
})();
