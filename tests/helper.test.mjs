import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(
  new URL('../otl-redgifs-audio.user.js', import.meta.url),
  'utf8'
);

function harness({ initial = 1, alreadyPlaying = false, pauseOnUnmute = false, userAgent = 'Chrome', platform = 'MacIntel', maxTouchPoints = 0 } = {}) {
  let interval;
  let intervalActive = false;
  const timeouts = [];
  const listeners = new Set();
  let label = 'Sound Off';
  let clicks = 0;
  let resumes = 0;

  const events = {}, messages = [];
  let progress;
  const parent = {postMessage(data, origin) {
    assert.equal(origin, 'https://obeythelight.com');
    messages.push(data);
  }};
  function command(volume, origin = 'https://obeythelight.com', source = parent) {
    events.message({origin, source, data:{type:'otl:audio', volume}});
  }
  const video = {
    volume: 1,
    muted: true,
    paused: false,
    currentTime: alreadyPlaying ? 1 : 0,
    readyState: 4,
    isConnected: true,
    addEventListener(type, fn) { if (type === 'pause') listeners.add(fn); if (type === 'timeupdate') progress=fn; },
    removeEventListener(type, fn) { if (type === 'pause') listeners.delete(fn); if (type === 'timeupdate') progress=null; },
    play() { resumes++; this.paused = false; return Promise.resolve(); }
  };
  const button = {
    isConnected:true,
    getAttribute(name) { return name === 'aria-label' ? label : null; },
    click() {
      clicks++;
      label = label === 'Sound Off' ? 'Sound On' : 'Sound Off';
      video.muted = label === 'Sound Off';
      if (pauseOnUnmute && !video.muted) {
        video.paused = true;
        for (const fn of [...listeners]) fn();
      }
    }
  };

  runInNewContext(script, {
    window: { parent, addEventListener(name,fn){events[name]=fn;} },
    clearTimeout(id) { if(timeouts[id-1]) timeouts[id-1].fn=()=>{}; },
    navigator: { userAgent, platform, maxTouchPoints },
    document: { addEventListener(name,fn){events[name]=fn;}, querySelector: q => q === 'video' ? video : q === 'button.SoundButton' ? button : null },
    setInterval(fn) { interval = fn; intervalActive = true; return 1; },
    clearInterval() { intervalActive = false; },
    setTimeout(fn, ms) { timeouts.push({ fn, ms }); return timeouts.length; },
    console: { info() {}, warn() {} }
  }, { timeout: 2000 });

  if (initial !== null) command(initial);
  return {
    events, messages, command, progress: () => progress?.(),
    pause() { video.paused=true;for (const fn of [...listeners]) fn(); },
    video,
    button,
    tick() { if (intervalActive && interval) interval(); },
    advance(seconds) { video.currentTime += seconds; this.tick(); },
    flush(ms) {
      const pending = timeouts.filter(t => t.ms === ms);
      for (const t of pending) {
        timeouts.splice(timeouts.indexOf(t), 1);
        t.fn();
      }
    },
    get clicks() { return clicks; },
    get resumes() { return resumes; },
    get label() { return label; },
    get started() { return intervalActive; }
  };
}

test('waits for actual video time progression before unmuting', () => {
  const app = harness();
  app.tick();
  app.tick();
  assert.equal(app.clicks, 0);
  app.advance(0.2);
  assert.equal(app.clicks, 1);
  assert.equal(app.video.muted, false);
  assert.equal(app.label, 'Sound On');
});

test('leaves successful audible playback untouched', () => {
  const app = harness();
  app.tick();
  app.advance(0.2);
  app.flush(100);
  app.flush(350);
  app.flush(850);
  app.flush(1800);
  assert.equal(app.clicks, 1);
  assert.equal(app.resumes, 0);
  assert.equal(app.video.muted, false);
});

test('a pause during unmute stays paused without a second speaker click or a restart', () => {
  const app = harness({ pauseOnUnmute: true });
  app.advance(0.2);
  assert.equal(app.video.paused, true);
  app.flush(0);
  app.command(.25);
  app.flush(850);
  app.flush(2500);
  assert.equal(app.video.paused, true);
  assert.equal(app.video.muted, false);
  assert.equal(app.video.volume, .25);
  assert.equal(app.clicks, 1);
  assert.equal(app.resumes, 0);
});

test('seeking is not evidence of playback', () => {
  const app = harness();
  app.video.seeking = true;
  app.advance(12);
  assert.equal(app.clicks, 0);
  app.video.seeking = false;
  app.advance(.2);
  assert.equal(app.clicks, 1);
});

test('skips iOS without attempting to unmute', () => {
  const app = harness({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
  assert.equal(app.started, false);
  app.tick();
  assert.equal(app.clicks, 0);
});

test('only the OTL parent can start audio and only for valid volume settings',()=>{
  const app=harness({initial:null});
  app.command(1,'https://other.example');
  app.command(1,undefined,{});
  for(const volume of [-1,2,'1',null,NaN])app.command(volume);
  app.advance(1);
  assert.equal(app.started,false);
  assert.equal(app.clicks,0);
  app.command(0);
  app.advance(.3);
  assert.equal(app.video.volume,0);
  assert.equal(app.clicks,0);
  app.command(.45);
  app.advance(.3);
  assert.equal(app.video.volume,.45);
  assert.equal(app.clicks,1);
  assert.equal(app.messages.at(-1).status,'unmuted');
  app.command(0);
  assert.equal(app.video.volume,0);
  app.command(.2);
  assert.equal(app.video.volume,.2);
  assert.equal(app.clicks,1);
});

test('manual pause, seeking, ending or a retired player cannot trigger a restart',()=>{
  for(const action of ['pointerdown','keydown','ended','seeking','removed','late']){
    const a=harness();a.advance(.2);
    if(action==='pointerdown'||action==='keydown')a.events[action]({isTrusted:true,target:a.video});
    else if(action==='removed')a.video.isConnected=false;
    else if(action==='late')a.flush(850);
    else a.video[action]=true;
    a.pause();a.flush(0);
    assert.equal(a.resumes,0,action);
  }
});

test('a manual mute is not undone by a later volume update',()=>{
  const a=harness();
  a.advance(.2);
  a.events.click({isTrusted:true,target:{closest:()=>a.button}});
  a.button.click();
  a.command(.35);a.advance(.3);
  assert.equal(a.video.muted,true);
  assert.equal(a.clicks,2);
});

test('a localized speaker works, a no-op click never reports unmuted',()=>{
  const a=harness();a.button.getAttribute=()=> 'Son coupé';
  a.advance(.2);
  assert.equal(a.video.muted,false);
  const b=harness();b.button.click=()=>{};
  b.advance(.2);
  assert.equal(b.messages.at(-1).status,'muted');
});

test('iPad desktop mode only reports playback and leaves sound alone',()=>{
  const a=harness({maxTouchPoints:5,initial:.4});
  assert.equal(a.started,false);
  assert.equal(a.video.volume,1);
  assert.equal(a.messages.at(-1).status,'manual');
  a.events.playing({target:{tagName:'VIDEO'}});
  assert.equal(a.messages.at(-1).status,'playing');
});

test('standalone extension packages the same version and embed scope without extra permissions',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../manifest.json',import.meta.url),'utf8'));
  assert.equal(manifest.manifest_version,3);
  assert.equal(manifest.version_name,manifest.version.split('.').slice(0,2).join('.'));
  const heading=readFileSync(new URL('../README.md',import.meta.url),'utf8').split('\n')[0];
  assert.equal(heading,`# ${manifest.name} ${manifest.version_name}`);
  assert.equal(manifest.version,script.match(/@version\s+(\S+)/)[1]);
  assert.deepEqual(manifest.content_scripts,[{
    matches:[script.match(/@match\s+(\S+)/)[1]],all_frames:true,run_at:'document_start',js:['otl-redgifs-audio.user.js']
  }]);
  assert.equal(manifest.permissions,undefined);
  assert.equal(manifest.host_permissions,undefined);
});

test('a late userscript observes already playing video before the standby timeout', () => {
  const app = harness({initial:null, alreadyPlaying:true});
  app.advance(.2);
  app.progress();
  app.flush(9000);
  assert.deepEqual(app.messages.filter(m=>m.type==='otl:embed').map(m=>m.status), ['waiting','playing']);
  assert.equal(app.clicks,0);
  assert.equal(app.video.muted,true);
  assert.equal(app.video.volume,1);
});

test('a late userscript never confirms a paused, seeking, detached or stalled video', () => {
  for (const reason of ['paused','seeking','removed','stalled','ended','buffering']) {
    const app = harness({initial:null,alreadyPlaying:true});
    if (reason==='removed') app.video.isConnected=false;
    else if (reason==='buffering') app.video.readyState=1;
    else if (reason!=='stalled') app.video[reason]=true;
    if (reason!=='stalled') app.advance(.5);
    app.progress();
    app.flush(9000);
    assert.equal(app.messages.at(-1).status,'failed',reason);
    assert.equal(app.clicks,0);
  }
});
