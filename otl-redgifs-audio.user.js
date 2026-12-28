// ==UserScript==
// @name         OTL RedGIFs Audio Fix
// @namespace    https://obeythelight.com/
// @version      2.0.0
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
    signal(status);
  }
  const failure = setTimeout(() => finish('failed'), 9000);
  for (const name of ['playing', 'error']) {
    document.addEventListener(name, event => {
      if (event.target.tagName === 'VIDEO') finish(name === 'playing' ? 'playing' : 'failed');
    }, true);
  }

  let volume = null, video, previousTime, poll, attempts, attempted = false;
  let manual = false, recovery = null, lastStatus;
  function status(value) {
    if (value === lastStatus) return;
    lastStatus = value;
    report(value);
  }
  function describe() {
    // The volumechange from restoring mute can arrive after the recovery result.
    if (video.muted && (lastStatus === 'blocked' || lastStatus === 'paused')) return;
    status(video.muted || video.volume === 0 ? 'muted' : 'unmuted');
  }
  function stop() {
    clearInterval(poll);
    poll = null;
  }
  function cancelRecovery() {
    if (!recovery) return;
    video.removeEventListener('pause', recovery.onPause);
    clearTimeout(recovery.deadline);
    recovery = null;
  }
  // A tap or keyboard action in the player takes precedence, even if the
  // browser delivers the associated pause event after the click.
  function userAction(event) {
    if (!event.isTrusted) return;
    cancelRecovery();
    if (event.type === 'keydown' || event.target.closest?.('button.SoundButton, video, input')) {
      manual = true;
      stop();
    }
  }
  for (const name of ['pointerdown','keydown','click']) document.addEventListener(name, userAction, true);

  function unmute(button) {
    attempted = true;
    stop();
    const current = video;
    const watch = {onPause: () => setTimeout(recover, 0)};
    function recover() {
      if (recovery !== watch || !current.isConnected || !current.paused ||
          current.ended || current.seeking || manual || document.hidden) return;
      cancelRecovery();
      if (!current.muted && button.isConnected) button.click();
      current.muted = true;
      status('blocked');
      try {
        current.play()?.catch(() => status('paused'));
      } catch { status('paused'); }
    }
    recovery = watch;
    current.addEventListener('pause', watch.onPause);
    watch.deadline = setTimeout(() => {
      if (recovery === watch) cancelRecovery();
    }, 850);
    button.click();
    // Some players replace the button or reset volume on unmute.
    if (!manual && current.volume !== volume) current.volume = volume;
    describe();
  }
  function check() {
    const next = document.querySelector('video');
    if (++attempts > 100) { stop(); status('manual'); return; }
    if (!next) return;
    if (video !== next) {
      cancelRecovery();
      video?.removeEventListener('volumechange', describe);
      video = next;
      previousTime = video.currentTime;
      video.addEventListener('volumechange', describe);
    }
    if (video.volume !== volume) video.volume = volume;
    describe();
    if (!volume || !video.muted || attempted || manual) { stop(); return; }
    const moving = !video.paused && !video.ended && video.readyState >= 2 &&
      video.currentTime > previousTime + .015;
    previousTime = video.currentTime;
    const button = document.querySelector('button.SoundButton');
    if (moving && !document.hidden && button && !button.disabled) unmute(button);
  }

  window.addEventListener('message', event => {
    const data = event.data;
    if (event.origin !== origin || event.source !== window.parent || data?.type !== 'otl:audio' ||
        !Number.isFinite(data.volume) || data.volume < 0 || data.volume > 1) return;
    if (manualOnly) { status('manual'); return; }
    if (volume === data.volume) return;
    volume = data.volume;
    attempts = 0;
    if (volume === 0) cancelRecovery();
    if (!poll) poll = setInterval(check, 200);
    check();
  });
  report('ready');
})();
