/*
 * Planet Basketball — background music.
 *
 * An original ambient loop synthesized live with the Web Audio API. There
 * are no audio files, so nothing to license or download. To use a recorded
 * track instead, replace the body of this file and keep the PB.music API:
 *   PB.music.isOn()   -> boolean
 *   PB.music.toggle() -> turns music on or off (call from a click)
 *
 * Browsers only allow sound after the player interacts with the page, so
 * the music starts on the first click unless it was switched off before.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  var PREF_KEY = "pb-music";
  var VOLUME = 0.5;
  var BEAT = 0.5;            // seconds; 120 bpm
  var BEATS_PER_CHORD = 16;  // 8 seconds per chord, 32-second loop

  // MIDI notes. bass, then four pad voices.
  var CHORDS = [
    { bass: 45, pad: [57, 60, 64, 71] },  // A minor 9
    { bass: 41, pad: [53, 57, 60, 64] },  // F major 7
    { bass: 36, pad: [55, 59, 60, 64] },  // C major 7
    { bass: 43, pad: [55, 59, 62, 64] }   // G 6
  ];
  // Which pad voice the arpeggio plays on each eighth note; -1 is a rest.
  var ARP = [0, 2, 1, 3, -1, 2, 3, 1, 0, 3, 2, -1, 1, 3, 2, -1];

  var ctx = null;
  var master = null;
  var echo = null;
  var noise = null;
  var on = false;
  var timer = null;
  var nextChordAt = 0;
  var chordIndex = 0;

  function readPref() {
    try { return localStorage.getItem(PREF_KEY); } catch (e) { return null; }
  }
  function writePref(value) {
    try { localStorage.setItem(PREF_KEY, value); } catch (e) { /* not available */ }
  }

  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  function build() {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();

    master = ctx.createGain();
    master.gain.value = 0;
    var limiter = ctx.createDynamicsCompressor();
    master.connect(limiter);
    limiter.connect(ctx.destination);

    // Echo for a sense of space.
    echo = ctx.createDelay(1);
    echo.delayTime.value = BEAT * 0.75;
    var feedback = ctx.createGain();
    feedback.gain.value = 0.42;
    var damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 1800;
    echo.connect(damp);
    damp.connect(feedback);
    feedback.connect(echo);
    damp.connect(master);

    // One second of noise, reused for the soft hi-hat.
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var data = noise.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    nextChordAt = ctx.currentTime + 0.1;
    return true;
  }

  function pad(midi, at, length) {
    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(500, at);
    filter.frequency.linearRampToValueAtTime(1300, at + length * 0.5);
    filter.frequency.linearRampToValueAtTime(600, at + length + 2);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.05, at + 2.2);
    gain.gain.setValueAtTime(0.05, at + length - 0.5);
    gain.gain.linearRampToValueAtTime(0, at + length + 2.5);
    filter.connect(gain);
    gain.connect(master);
    [-7, 7].forEach(function (cents) {
      var osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = hz(midi);
      osc.detune.value = cents;
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + length + 2.6);
    });
  }

  function bass(midi, at, length) {
    var osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = hz(midi);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.22, at + 0.4);
    gain.gain.setValueAtTime(0.22, at + length - 0.6);
    gain.gain.linearRampToValueAtTime(0, at + length);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  function pluck(midi, at) {
    var osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = hz(midi);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.09, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.6);
    osc.connect(gain);
    gain.connect(master);
    gain.connect(echo);
    osc.start(at);
    osc.stop(at + 0.65);
  }

  function kick(at) {
    var osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(110, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.14);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + 0.32);
  }

  function hat(at) {
    var src = ctx.createBufferSource();
    src.buffer = noise;
    var filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 7000;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.035, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.06);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(at);
    src.stop(at + 0.08);
  }

  function scheduleChord(chord, at) {
    var length = BEAT * BEATS_PER_CHORD;
    bass(chord.bass, at, length);
    chord.pad.forEach(function (note) { pad(note, at, length); });
    for (var beat = 0; beat < BEATS_PER_CHORD; beat++) {
      var t = at + beat * BEAT;
      if (beat % 2 === 0) kick(t);
      hat(t + BEAT / 2);
      for (var half = 0; half < 2; half++) {
        var voice = ARP[(beat * 2 + half) % ARP.length];
        if (voice >= 0) pluck(chord.pad[voice] + 12, t + half * BEAT / 2);
      }
    }
  }

  // Keep a few seconds of music queued ahead of the clock.
  function fill() {
    if (!ctx || !on) return;
    if (nextChordAt < ctx.currentTime) nextChordAt = ctx.currentTime + 0.1;
    while (nextChordAt < ctx.currentTime + 3) {
      scheduleChord(CHORDS[chordIndex], nextChordAt);
      nextChordAt += BEAT * BEATS_PER_CHORD;
      chordIndex = (chordIndex + 1) % CHORDS.length;
    }
  }

  function fadeTo(value, seconds) {
    var now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(value, now + seconds);
  }

  function play() {
    if (!ctx && !build()) return;
    ctx.resume();
    fill();
    clearInterval(timer);
    timer = setInterval(fill, 500);
    fadeTo(VOLUME, 1.2);
  }

  function pause() {
    if (!ctx) return;
    clearInterval(timer);
    fadeTo(0, 0.3);
    var context = ctx;
    setTimeout(function () {
      // Suspending freezes the clock, so the queued notes resume in place.
      if (!on || document.hidden) context.suspend();
    }, 350);
  }

  function reflect() {
    document.body.classList.toggle("music-on", on);
    var buttons = document.querySelectorAll(".music-btn");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("aria-pressed", String(on));
    }
  }

  function set(value) {
    on = value;
    if (on) play(); else pause();
    reflect();
  }

  PB.music = {
    isOn: function () { return on; },
    toggle: function () {
      set(!on);
      writePref(on ? "on" : "off");
    }
  };

  // Start on the player's first click, unless they turned music off before
  // or that click is on the music button itself.
  document.addEventListener("click", function first(event) {
    document.removeEventListener("click", first, true);
    if (event.target.closest && event.target.closest(".music-btn")) return;
    if (readPref() !== "off") set(true);
  }, true);

  // Don't keep playing in a background tab.
  document.addEventListener("visibilitychange", function () {
    if (!on || !ctx) return;
    if (document.hidden) pause(); else play();
  });
})();
