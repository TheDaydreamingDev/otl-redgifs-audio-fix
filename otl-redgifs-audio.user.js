// ==UserScript==
// @name         OTL RedGIFs Audio Fix
// @namespace    https://obeythelight.com/
// @version      2.0.2
// @description  Follow OTL Media volume on the current RedGIFs clip.
// @author       Obey The Light
// @match        https://www.redgifs.com/ifr/*
// @run-at       document-start
// @grant        none
// @updateURL    https://obeythelight.com/scripts/otl-redgifs-audio.user.js
// @downloadURL  https://obeythelight.com/scripts/otl-redgifs-audio.user.js
// ==/UserScript==

(() => {
  'use strict';
  if (window.parent === window) return;
  const origin = 'https://obeythelight.com';
  const send = (type, status) => window.parent.postMessage({type, status}, origin);
  const signal = status => send('otl:embed', status);
  const report = status => send('otl:audio-state', status);
  const manualOnly = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // A prepared frame may report readiness. Only the active OTL player receives
  // a volume request. Other embedding sites and Library grids stay untouched.
  signal('waiting');
  let finished = false;
  function finish(status) {
    if (finished) return;
    finished = true;
    clearTimeout(failure);
    existing?.removeEventListener('timeupdate', observeProgress);
    signal(status);
  }
  const failure = setTimeout(() => finish('failed'), 9000);
  for (const name of ['playing', 'error']) {
    document.addEventListener(name, event => {
      if (event.target.tagName === 'VIDEO') finish(name === 'playing' ? 'playing' : 'failed');
    }, true);
  }

  // A userscript manager can inject after the first playing event. Report
  // progress even in standby, where OTL has not requested audio yet.
  const existing = document.querySelector('video');
  const initialTime = existing?.currentTime;
  function moving(video, since) {
    return !video.paused && !video.ended && !video.seeking && video.readyState >= 2 &&
      video.currentTime > since + .015;
  }
  function observeProgress() {
    if (existing.isConnected && existing === document.querySelector('video') &&
        moving(existing, initialTime)) finish('playing');
  }
  if (existing && !existing.paused && !existing.seeking) {
    existing.addEventListener('timeupdate', observeProgress);
  }

  let volume = null, video, previousTime, poll, attempts, attempted = false;
  let manual = false, lastStatus;
  function status(value) {
    if (value === lastStatus) return;
    lastStatus = value;
    report(value);
  }
  function describe() {
    status(video.muted || video.volume === 0 ? 'muted' : 'unmuted');
  }
  function stop() {
    clearInterval(poll);
    poll = null;
  }
  // Manual speaker controls take priority for the rest of this clip.
  function userAction(event) {
    if (!event.isTrusted) return;
    if (event.type === 'keydown' || event.target.closest?.('button.SoundButton, video, input')) {
      manual = true;
      stop();
    }
  }
  for (const name of ['pointerdown','keydown','click']) document.addEventListener(name, userAction, true);

  function unmute(button) {
    attempted = true;
    stop();
    button.click();
    // Some players reset volume on unmute. Leave playback to the player.
    if (!manual && video.volume !== volume) video.volume = volume;
    describe();
  }
  function check() {
    const next = document.querySelector('video');
    if (++attempts > 100) { stop(); status('manual'); return; }
    if (!next) return;
    if (video !== next) {
      video?.removeEventListener('volumechange', describe);
      video = next;
      previousTime = video.currentTime;
      video.addEventListener('volumechange', describe);
    }
    if (video.volume !== volume) video.volume = volume;
    describe();
    if (!volume || !video.muted || attempted || manual) { stop(); return; }
    const progressing = moving(video, previousTime);
    previousTime = video.currentTime;
    const button = document.querySelector('button.SoundButton');
    if (progressing && !document.hidden && button && !button.disabled) unmute(button);
  }

  window.addEventListener('message', event => {
    const data = event.data;
    if (event.origin !== origin || event.source !== window.parent || data?.type !== 'otl:audio' ||
        !Number.isFinite(data.volume) || data.volume < 0 || data.volume > 1) return;
    if (manualOnly) { status('manual'); return; }
    if (volume === data.volume) return;
    volume = data.volume;
    attempts = 0;
    if (!poll) poll = setInterval(check, 200);
    check();
  });
  report('ready');
})();
