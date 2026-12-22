// Magic: a meadow, seen through the eyes of whoever is walking in it, staff in hand.
//   ?capture       no clock: window.lab.step(dt, n) advances it (for stills and films)
//   ?patch-test=1  as Patch's test opens it: it begins by itself once loaded, never pauses, and reads no controller;
//                  the rival walks about and never attacks, so whoever is walked by the test's keys is never down
//   ?nostaff       the staff is not drawn
//   ?marks         a burnt patch and a frozen one by the start
//   ?noruin        no ruin (the thing there is to break), and so no physics
//   ?sandbox       Bellwater, full sandbox spellbook and a practising wizard. Add &map=meadow for the original map.
//   ?bot=0..1      how well the other wizard fights (0.2)
//   ?calm          the other wizard begins calm: he moves and never attacks
//   ?asleep        he begins still: he stands where he is and does nothing (T goes round: fights, calm, still)
//   ?nowizard      no wizards: neither the one by the start nor your own
//   ?still         the wizard by the start stands still (for stills of him)
//   ?first         begins seen through your own eyes, not from behind your wizard (V changes the view)
import * as THREE from 'three';
import { createAir, SUN } from './air.js';
import './mobile-layout.css';
import './mobile-menu.css';
import './mobile-boss.css';
import './touch.css';
import { mobileDevice, touchBoss, savedSettings } from './mobile-device.js';
import { autoPerformance, autoScene, desktopPerformance, desktopPreference, performanceBoss, performanceDetail as performanceMode } from './vale/environment-quality.js';
import { forgetPerformance, rememberPerformance, slowStartup, watchLow } from './auto-performance.js';
import { createMobileSession } from './mobile-session.js';
import { installMobileApp } from './mobile-install.js';
import { createTouchMenu } from './touch-menu.js';
import { createFrameBudget } from './frame-budget.js';
import { SANDBOX, VALE } from './vale/layout.js';
import { warmPaint } from './vale/paint-cache.js';
import { createWorld } from './meadow/world.js';
import { createStaff } from './staff.js';
import { createPage } from './page.js';
import { CHOICES, GRADES, gradeNamed, preferLiveFrames, qualityChoices, qualityOf } from './quality.js';
import { Walker } from './player.js';
import { Input } from './input.js';
import { createFx } from './fx.js';
import { createFire } from './fire.js';
import { createFlames } from './flames.js';
import { createBeam } from './beam.js';
import { createRuin } from './ruin.js';
import { createBlast } from './blast.js';
import { createHole } from './hole.js';
import { createGather } from './gather.js';
import { createRed } from './red.js';
import { createRift } from './rift.js';
import { createPurple } from './purple.js';
import { RED_SANDBOX } from './spells.js';
import { createLodestar } from './lodestar.js';
import { createZenith } from './zenith.js';
import { createNadir } from './nadir.js';
import { createDoom } from './doom.js';
import { createDomain } from './domain.js';
import { createTwister } from './twister.js';
import { createSpells, SPELLS, BOSS_SPELLS, HAND_SPELLS, HAND_MOVES, COLOSSUS, KEYS, CODES, ARENA_SPELLS } from './spells.js';
import { ARENA } from './structures.js';
import { createSound } from './sound.js';
import { walkerShadow } from './vale/walker-shadow.js';
import { createTime } from './time.js';
import { spellBar } from './hud.js';
import { createBook } from './book.js';
import { loadWizard, rehearse } from './wizard.js';
import { createDuel, RULES } from './duel.js';
import { SEEN, WAYS } from './rival-mark.js';
import { KIT_RULES } from './duel-kit.js';
import { createAimLab } from './aim-lab.js';
import { createLoadoutPick } from './loadout-pick.js';
import { SLOTS, MADE, KEYS_MADE, keyWord } from './duel-loadout.js';
import { createVersus } from './versus.js';
import { createSlashes } from './slash.js';
import { createVersusNet } from './versus-net.js';
import { createNight } from './night.js';
import { createNightBoss, NIGHT_BOSS } from './night-boss.js';
import { loadTitan } from './titan.js';
import { createTitanBody } from './titan-body.js';
import { createTitanSkin } from './titan-skin.js';
import { loadMoves } from './titan-moves.js';
import { createAudition } from './titan-audition.js';
import { createWalkTrial } from './titan-walk.js';
import { createBossHud } from './boss-hud.js';
import { createFight } from './titan-fight.js';
import { createCrack } from './titan-crack.js';
import { createSlam } from './titan-slam.js';
import { createSunCut } from './titan-cut.js';
import { createShock } from './titan-shock.js';
import { createStarHole } from './titan-hole.js';
import { createTitanDev } from './titan-dev.js';
import { createWard } from './ward.js';
import { createEarth } from './earth.js';
import { createBind } from './bind.js';
import { createConstellation } from './constellation.js';
import { createVermilion } from './vermilion.js';
import { createNet, ROOM_KEPT } from './net.js';
import { CLASSIC, MODE, KEPT as MODE_KEPT, urlFor } from './mode.js';
/** A way into a duel to take once the page is open again in the other duel (takeWay). */
const GO_KEPT = 'small-magic.duel-go';
import { createGuest } from './guest.js';
import { createMenu } from './menu.js';
import { createBossSelect } from './boss-select.js';
import { timeOf as bossTime } from './boss-board.js';
import { createMeButton } from './me-button.js';
import { createStandings, timeOf, rankMoved } from './standings.js';
import { createDuelSelect } from './duel-select.js';
import { BACK_BUTTON } from './back-button.js';
import { emblem, PLACES, placesOf } from './badges.js';
import { track, topOf, secs } from './events.js';
import { createSpellUse } from './spell-use.js';
import { createSandboxEvents } from './sandbox-events.js';
import { createMusic, createHymn, createAnthem, createDirge, createChant, createGazeBeats, createBossTheme, createDescent, NIGHT } from './music.js';
import { glyph, kindOf, padNow, axis, KINDS } from './pads.js';
import { createCleave } from './cleave.js';
import { createGaze } from './gaze.js';
import { createSmite } from './smite.js';
import { createGiant } from './giant.js';

const q = new URLSearchParams(location.search);
// This is local to the renderer. Keep launch and map URLs clean.
if (!performanceMode && q.get('q') === 'performance') q.delete('q');
const automaticPerformance = performanceMode && !desktopPerformance && !q.has('q');
if (performanceMode) q.set('q', 'performance');
const touchMode = touchBoss || SANDBOX && q.get('touch') !== '0' && !q.has('capture') && !q.has('patch-test') &&
  (q.has('touch') || mobileDevice);
const menuBoot = !q.has('sandbox') && !q.has('nowizard');
const mobileTitle = mobileDevice && menuBoot;
const mobileUI = mobileTitle || touchMode;
const frameBudget = performanceMode ? createFrameBudget({
  desktop: desktopPerformance, boss: performanceBoss, favorMotion: performanceBoss || (VALE && touchMode),
}) : null;
if (mobileUI) {
  document.documentElement.classList.add('mobile-device');
  document.querySelector('meta[name=viewport]').content += ', viewport-fit=cover';
}
if (touchMode) {
  document.documentElement.classList.add('touch-mode');
  installMobileApp();
}
const mobileSession = touchMode ? createMobileSession() : null;
if (VALE && CHOICES.includes(q.get('quality'))) q.set('q', q.get('quality'));
const gradeKey = VALE ? 'small-magic.bellwater.grade' : 'small-magic.grade';
const lowDetail = () => grade.name.startsWith('low') || grade.name === 'performance';
const mapQuality = () => lowDetail() ? 'low' : grade.name.startsWith('medium') ? 'medium' : 'high';
// (how much of the meadow this machine is given: quality.js)
// (what Settings says of it, and what the game came to for itself last time, are read before anything is made)
const saved = savedSettings();
// Only explicit debug overrides may request the previous measurement.
let found = null;
if (q.has('qv')) try { found = localStorage.getItem(gradeKey); } catch { /* unavailable */ }
// Use Low for the title and unsupported modes, retaining the choice for the
// next Sandbox or boss load.
const liveQuality = name => name === 'performance' && !performanceMode ? 'low' : name;
const grade = qualityOf(q, liveQuality(saved.quality) ?? 'auto', found);
// The geometry is fixed for the scene even when Auto chose it.
if (autoPerformance) grade.auto = true;
// Four wider blades in each near patch. Keep flower and far-patch counts.
if (desktopPerformance && VALE && !q.has('qv')) Object.assign(grade, { grass: 0.15, grassWide: 1.8 });
const capture = q.has('capture'), testing = q.has('patch-test');
const lightStart = (SANDBOX || touchBoss || performanceBoss) && (touchMode || performanceMode) && !capture && !testing;
const mobileWizard = (lightStart || mobileTitle) && import.meta.env.VITE_MOBILE_WIZARD === '1';
// Overlap Bellwater's separate module graph and GLB download with terrain generation.
// Observe failures immediately even though startup awaits the module later.
const earlyVale = VALE && lightStart ? import('./vale/index.js') : null;
earlyVale?.catch(() => {});
if ((lightStart || mobileTitle) && !q.has('nowizard')) {
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'fetch';
  link.crossOrigin = 'anonymous';
  link.href = mobileWizard ? 'people/wizard-mobile.glb' : 'people/wizard.glb';
  document.head.append(link);
}
const sandboxEvents = SANDBOX && !capture && !testing
  ? createSandboxEvents({ map: VALE ? 'bellwater' : 'meadow', grade, mobile: mobileDevice, automaticPerformance }) : null;
// Start the selected title track before building scenery or fetching the SFX bank.
// Playback still respects the browser's user activation policy.
const titleAssets = menuBoot && !capture && !testing;
const savedLevel = (saved.volume >= 0 && saved.volume <= 1 ? saved.volume : 1) ** 2;
const wantsMusic = saved.music !== false && saved.sound !== false && savedLevel > 0;
// Sandbox builds a fresh world in a new document. Only an explicit trip from
// the title carries its score through loading. Direct visits and reloads stay quiet.
const scoreKey = 'small-magic.sandbox-score';
let arrival = null;
if (SANDBOX && !capture && !testing) try {
  const data = sessionStorage.getItem(scoreKey);
  sessionStorage.removeItem(scoreKey);
  const score = JSON.parse(data);
  if (score && score.until > Date.now() && score.piece === saved.piece && wantsMusic) arrival = score;
} catch { /* storage unavailable */ }
const earlyMusic = (titleAssets || arrival) && !q.has('nosound') && !q.has('nomusic')
  ? createMusic({ pieceId: saved.piece, preload: wantsMusic, offset: arrival?.at }) : null;
// A click on Sandbox should start music in the loading world, never a
// fraction of a second of music in the departing title.
function enteringSandbox(e) {
  if (!titleAssets) return false;
  const button = e.type === 'pointerdown' ? e.target.closest?.('button')
    : ['Enter','NumpadEnter','Space'].includes(e.code) ? document.querySelector('#lobby .list button.at') : null;
  return ['sandbox','meadow'].includes(button?.dataset.do);
}
if (earlyMusic) {
  earlyMusic.quiet = saved.sound === false;
  earlyMusic.off = saved.music === false;
  earlyMusic.master = savedLevel;
  earlyMusic.hidden = document.hidden;
  earlyMusic.on = true;
  for (const event of ['pointerdown', 'keydown']) addEventListener(event, e => { if (!enteringSandbox(e)) earlyMusic.wake(); }, {capture:true});
  document.addEventListener('visibilitychange', () => { earlyMusic.hidden = document.hidden; });
}
const vista = titleAssets ? new Image() : null;
if (vista) {
  vista.className = 'title-vista';
  vista.alt = '';
  vista.decoding = 'async';
  vista.fetchPriority = 'high';
  vista.src = 'vale/title.webp';
}
let autoStart = 'high', liveFrames = false, qualityRevision = 0;
const FULL_HIGH_PIXELS = 3840 * 2160;
let testedHighPixels = 0;
function drawRatio(highPixels = grade.auto ? testedHighPixels : FULL_HIGH_PIXELS) {
  if (capture) return 1;
  if (frameBudget) return frameBudget.ratio(innerWidth, innerHeight, devicePixelRatio);
  const base = Math.min(devicePixelRatio, grade.ratio) * grade.scale;
  if (!VALE || q.has('native')) return base;
  // Keep the interface sharp on high-DPI displays and budget the 3D scene separately.
  const area = Math.max(1, innerWidth * innerHeight);
  const budget = mapQuality() === 'high' ? 2560*1440 : mapQuality() === 'medium' ? 1920*1080 : 1600*900;
  const normal = Math.min(base, Math.sqrt(budget / area));
  if (grade.name !== 'high' || !highPixels) return normal;
  // Manual High can use the full panel. Auto only expands up to a size it
  // actually timed, even if the window is later moved to a larger monitor.
  return Math.max(normal, Math.min(devicePixelRatio, Math.sqrt(highPixels / area)));
}
if (VALE && !q.has('syncpaint')) warmPaint(q.has('bench'));
// ?dev: what is there for making the game, kept from players: the rule sets (a Rules page, the keys 5 to 0 and their name
// under the round), the rival calmed or stilled with T, and Settings' menu sounds and looking about.
const dev = q.has('dev');
if (dev) document.body.classList.add('dev');
// A duel, unless the sandbox is asked for: no buildings to break, and the duel's own spells in place of the sandbox's.
// (And unless there is no wizard to fight as: a copy of the repository has none, and is the sandbox. Said further down.)
let duelling = !q.has('sandbox') && !q.has('nowizard');
// What is missing from this copy, said where it is seen: one line at the foot of the page.
const lacking = [];
const lack = (text) => { lacking.push(text); const note = document.getElementById('note'); if (note) { note.textContent = lacking.join(' · '); note.hidden = false; } };
if (q.has('shot')) document.body.classList.add('shot');
const timings = {};
let mark = performance.now();
const lap = (name) => { const now = performance.now(); timings[name] = Math.round(now - mark); mark = now; };
const loading = document.getElementById('loading');
// The cover is over everything while the meadow is made, and until they begin.
const title = document.getElementById('title'), bar = document.getElementById('sigil');
if (capture) title?.remove();
let shown = true, loaded = false, told = 0.02, begun = capture, paused = false;
// (the title, where the game is a duel: the meadow is alive behind the menu, and seen from an eye that goes slowly by)
let titled = false, titleT = 0, leaveTitle = null, menuUp = false;
// (a menu over a game: what is typed and moved is the menu's, not the wizard's, whether or not the game has stopped)
let deaf = false;
const titleEye = { position: new THREE.Vector3(), target: new THREE.Vector3() };
const say = (text) => { told = Math.min(0.95, told + 0.1); if (loading) loading.textContent = text; bar?.style.setProperty('--p', told); };
const turn = () => new Promise((resolve) => setTimeout(resolve, 0));
// If making the game fails, they are told so, and are not left looking at a circle that will never close.
let ready = false;
// Once it has started, something gone wrong (in a frame, a key, a message) is let go and the game goes on; and it is told
// to the room, whose server writes it down (server/room.js), so it can be found when a player says the game broke.
const wrongs = new Set();
function wrong(e, where) {
  const msg = String(e?.message ?? e).slice(0, 300);
  if (wrongs.has(msg) || wrongs.size >= 8) return;
  if (mobileDevice) sandboxEvents?.failure(where);
  wrongs.add(msg); console.error(`${where}:`, e);
  try { net?.report?.({ k: 'E', where, msg, stack: String(e?.stack ?? '').slice(0, 800), round: duel?.game.round ?? 0, phase: duel?.game.phase ?? '' }); } catch { /* the room is not to be had */ }
}
const failed = (e) => { if (ready) { wrong(e?.error ?? e?.reason ?? e, e?.type ?? 'error'); return; } if (!loading?.isConnected) return; if (mobileDevice) sandboxEvents?.failure('load'); loading.textContent = 'Could not start: reload the page'; loading.classList.add('failed'); console.error('loading failed:', e?.reason ?? e?.error ?? e?.message ?? e); };
addEventListener('error', failed);
addEventListener('unhandledrejection', failed);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.domElement.addEventListener('webglcontextlost', () => wrong(new Error('the graphics card let the page go (webgl context lost)'), 'gpu'));
renderer.setPixelRatio(drawRatio());
renderer.setSize(innerWidth, innerHeight);
renderer.autoClear = false;
// A browser with its hardware acceleration off draws on the processor: a frame takes seconds, and loading minutes.
// They are told what to change, at once, and nothing more is made. (?slow: go on all the same.)
{
  const gl = renderer.getContext(), named = gl.getExtension('WEBGL_debug_renderer_info');
  const card = named ? String(gl.getParameter(named.UNMASKED_RENDERER_WEBGL)) : '';
  liveFrames = preferLiveFrames(card, navigator.deviceMemory);
  if (!capture && !testing &&
      (mobileTitle || navigator.deviceMemory <= 4 || /Intel\(R\).*(?:UHD|HD |Iris)|Radeon\(TM\) Graphics|Adreno|Mali/i.test(card))) {
    // On the phone the title is a full-resolution still over a live duel.
    // Avoid probing high-resolution targets for a world hidden by the menu.
    autoStart = mobileTitle || navigator.deviceMemory <= 2 ? 'low' : 'medium';
    if (grade.auto && !grade.fixed) {
      Object.assign(grade, gradeNamed(autoStart));
      renderer.setPixelRatio(drawRatio());
    }
  }
  if (!capture && !q.has('slow') && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) {
    if (loading) { loading.textContent = 'Turn on hardware acceleration in your browser'; loading.classList.add('failed'); }
    console.warn('drawn on the processor:', card);
    await new Promise(() => {});
  }
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// (the shadows made only every so many frames, where a machine is given less: asked for by hand, below, before each such frame)
renderer.shadowMap.autoUpdate = grade.shadowEvery <= 1;
let shadowIn = 0, riftPressure = 0, easingShadows = false;
document.getElementById('view').appendChild(renderer.domElement);
// Listened for from the start, not once loaded: the page may go fullscreen while the world is still being made.
const fitting = [];
let fitW = 0, fitH = 0;
function fitView() {
  fitW = innerWidth; fitH = innerHeight;
  if ((VALE || frameBudget) && renderer.getPixelRatio() !== drawRatio()) renderer.setPixelRatio(drawRatio());
  const now = renderer.getSize(new THREE.Vector2());
  if (now.x !== innerWidth || now.y !== innerHeight) renderer.setSize(innerWidth, innerHeight);
  for (const fit of fitting) fit();
}
addEventListener('resize', fitView);

const scene = new THREE.Scene();
lap('start');
const air = createAir();
air.rift = RED_SANDBOX;
const world = await createWorld({ air, renderer, scene, say, turn, grade, quality: mapQuality(), farMagic: RED_SANDBOX });
const camera = new THREE.PerspectiveCamera(world.fov, innerWidth / innerHeight, 0.12, world.far);
fitting.push(() => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
// ?marks: a burnt patch and a frozen one by the start, to see that the ground takes what magic will write to it
if (q.has('marks')) { world.mark(-5, 27, 4.5, 0, 1); world.mark(5.5, 26, 4.5, 1, 1); }
lap('world');

say('Taking up the staff');
await turn();
const walker = new Walker(world);
if (!VALE && RED_SANDBOX && q.get('hand')==='rift') walker.place(-16,55,Math.PI-.59);
const staff = q.has('nostaff') ? null : createStaff({ air, atlas: world.atlas });
if (staff) { staff.resize(innerWidth / innerHeight); fitting.push(() => staff.resize(innerWidth / innerHeight)); }
// Wizards: the figure every player is seen as. One is your own, seen only when the view is from behind him (V);
// the other stands for another player, and for now goes through what a player does by himself, a few paces along the way.
const wizards = q.has('nowizard') ? null : await loadWizard({ air, world, scene, mobile: mobileWizard }).catch((e) => { console.warn('no wizard:', e?.message ?? e); return null; });
// (no wizard in this copy: then there is no duel, and it is the sandbox whole, with its spells and its buildings)
if (duelling && !wizards) {
  duelling = false;
  if (earlyMusic) earlyMusic.on = false;
  lack('No duel here: the wizard is not in this copy (MISSING_ASSETS.md says how to get him)');
  console.info('Duel: none, since public/people/wizard.glb is not here. MISSING_ASSETS.md in the repo says what he is and how to get him. The sandbox plays as it is.');
}
// (against the boss there is no other wizard: only you and him. With &versus there is, for he is the fight's dummy)
// (but the night wizard is a boss of your own size: the other wizard is he. ?sandbox&boss=night, the dev link only: night-boss.js)
const nightBoss = q.get('boss') === 'night' && !q.has('versus');
// (and he wears a heavier body than yours, with the same moves: &body=wizard on the link gives him the wizard's)
const brutes = nightBoss && wizards && q.get('body') !== 'wizard' ? await loadWizard({ air, world, scene, url: './people/brute.glb' }).catch((e) => { console.warn('no heavy body:', e?.message ?? e); return null; }) : null;
const other = q.has('boss') && !q.has('versus') && !nightBoss ? null : (brutes ?? wizards)?.make() ?? null, me = wizards?.make() ?? null;
if (other) { const s = world.start; other.place(s.x + Math.sin(s.yaw) * 7, s.z + Math.cos(s.yaw) * 7, s.yaw + Math.PI); }
const drill = other && !q.has('still') && !duelling && !q.has('versus') && !nightBoss ? rehearse(other, world) : null;
if (me) me.body.visible = false;
const movingShadow = SANDBOX && me ? walkerShadow(renderer, me.body, SUN) : null;
air.walkerShadow = movingShadow;
movingShadow?.tier(grade.shadowEvery > 1);
let third = !q.has('first');
// (what the spell in hand is doing, as the staff is told it: your own wizard is told the same)
const spellNow = { colour: '#58d8ff', power: 1, circle: 0, kick: 0 };
if (staff) {
  const cast0 = staff.cast, tip0 = staff.tip;
  staff.cast = (colour, power, circle, kick, dt, sides) => { spellNow.colour = colour; spellNow.power = power; spellNow.circle = circle; spellNow.kick = kick; cast0(colour, power, circle, kick, dt, sides); };
  // (seen from behind, a spell leaves the staff he holds, not the one before the eye)
  staff.tip = (eye, out) => (third && me ? me.held.heart(out) : tip0(eye, out));
}
const input = new Input(renderer.domElement, { pads: !capture && !testing && !q.has('nopad') });
const post = createPage(renderer, grade.samples, VALE ? mapQuality() : null, performanceMode);
if (performanceMode && lightStart && !q.has('lateShaders') && !q.has('serialShaders')) {
  // Link terrain, wizard and post programs while the town is being built.
  // The second queue below adds the architecture and destruction materials.
  post.queue(scene, camera, staff);
  renderer.getContext().flush();
  lap('early queue');
}
/** The measure of quality is changed, now: by Settings, or by the game finding its frames long. */
function regrade(name) {
  if (grade.name === name) {
    // Auto (High) and manual High can have different drawing buffers.
    if (VALE && renderer.getPixelRatio() !== drawRatio()) fitView();
    return;
  }
  Object.assign(grade, gradeNamed(name));
  renderer.setPixelRatio(drawRatio());
  post.samples = grade.samples; world.less(grade);
  movingShadow?.tier(grade.shadowEvery > 1);
  if (SANDBOX) ruin?.regrade?.(name);
  renderer.shadowMap.autoUpdate = grade.shadowEvery <= 1; shadowIn = 0; renderer.shadowMap.needsUpdate = true;
  fitView();
  if (world.vale) {
    const ctx = world.vale;
    post.quality = ctx.quality = mapQuality();
    world.prepareView?.(camera);
    ctx.destruction.regrade();
    ctx.update(0, camera);
  }
}
world.less(grade);
// With Settings at `auto`, the measure is found by trying: the scene as it stands is drawn ten times at a measure,
// shadows and all, each drawing waited for until the card has done it (so that is what a frame costs, whatever rate
// the screen keeps), and the quickest of the last eight is taken: a machine that has only just loaded has other
// things to do, and its frames then are longer than they will be (on a fast card, twice as long: taken by their
// average it was given less than it could draw). Over the most that measure may cost, the next down is tried (or
// the lowest at once, if it is far over). It is done afresh each visit, from the same starting tier as Settings, so a machine is never left
// with less than it can draw. Under a second on a slow machine, a tenth on a fast one.
const MOST = { high: 11.5, medium: 15, low: 12, lowest: 15 }, LOW = GRADES.indexOf('low'), probes = [];
// (what the boss fight's first look came to, where it was less than low: the later look, which stops at low, comes back to it)
let leastFound = null;
// (the boss fight was raised with no buildings: quality.js, `lowest`)
let bare = false;
function costNow(count = 10) {
  const gl = renderer.getContext(), px = new Uint8Array(4);
  let least = Infinity;
  for (let i = 0; i < count; i++) {
    const t = performance.now();
    renderer.shadowMap.needsUpdate = true;
    post.render(scene, camera, null, SUN);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (i >= 2) least = Math.min(least, performance.now() - t);
  }
  return least;
}
// Check Low without synchronous pixel reads or any extra simulation ticks.
// Draw one shadow update per three frames, just as Low does in play.
async function checkLowAtLaunch() {
  if (!autoScene || !grade.auto || grade.fixed || !lowDetail() || loaded ||
      performance.getEntriesByType('navigation')[0]?.type === 'reload') return;
  const eligible = () => !loaded && !begun && !document.hidden && document.visibilityState === 'visible' &&
    grade.auto && !grade.fixed && lowDetail() && !renderer.getContext().isContextLost();
  const measure = async () => {
    await gpuDone();
    const start = performance.now();
    renderer.shadowMap.needsUpdate = true;
    for (let i = 0; i < 3; i++) post.render(scene, camera, null, SUN);
    await gpuDone();
    const cost = (performance.now() - start) / 3;
    (timings.lowCost ??= []).push(Math.round(cost * 10) / 10);
    return cost;
  };
  if (!await slowStartup(eligible, measure, () => new Promise(resolve => setTimeout(resolve, 160)))) return;
  const wanted = savedSettings().quality;
  if ((wanted && wanted !== 'auto') || !rememberPerformance(autoScene, 'startup')) return;
  // Only the initial, unplayed document may hand off automatically. A reload
  // cannot trigger another reload, even when the browser discards storage.
  if (arrival) try { sessionStorage.setItem(scoreKey, JSON.stringify({ ...arrival, until: Date.now() + 30000 })); } catch {}
  say('Preparing Performance mode');
  location.reload();
  // Let the old document finish if the embedding host cancels navigation.
  await new Promise(resolve => setTimeout(resolve, 1500));
}
// If a busy launch would cut detail, give queued work one chance to finish
// under the loading screen. No frame fences or expensive upgrade trials in play.
async function initialGrade() {
  if (!grade.auto || grade.fixed || capture || testing) return false;
  // Never time a throttled tab. Keep the game ready for the host and
  // measure when it's first visible, even if it loaded in the background.
  if (document.visibilityState !== 'visible') {
    document.addEventListener('visibilitychange', () => {
      initialGrade().catch(e => wrong(e, 'quality'));
    }, { once: true });
    return false;
  }
  let first = null;
  if (grade.name !== autoStart) regrade(autoStart);
  if (autoStart !== 'low' && !liveFrames) {
    first = costNow();
    if (first > MOST[autoStart]) {
      await gpuDone();
      // Let driver work and loading bursts drain before timing a second set.
      await new Promise(resolve => setTimeout(resolve, 140));
      if (!grade.auto) return false;
      if (document.visibilityState !== 'visible') return initialGrade();
      const retry = costNow(6);
      timings.qualityRetry = [first, retry].map(cost => Math.round(cost * 10) / 10);
      first = Math.min(first, retry);
    }
  }
  if (!findGrade(false, first)) return false;
  if (lab.menu?.page === 'settings') lab.menu.draw();
  // Auto stops at Low without measuring it. Allocate its new targets and
  // link its shaders under the cover, before the first interactive frame.
  if (autoStart !== 'low' && grade.name === 'low') {
    renderer.shadowMap.needsUpdate = true;
    post.render(scene, camera, staff, SUN);
    await gpuDone();
  }
  return true;
}
// Startup contention can last until the host removes its loading screen.
// Only reconsider a failed High start under a visible title or start cover.
// The short lower-tier sample avoids trying High again on a busy device.
// Explicit choices cancel the check. Never fence the GPU during gameplay.
function confirmStartupGrade() {
  if (autoStart !== 'high' || !timings.qualityRetry || grade.name === 'high') return;
  const revision = qualityRevision;
  const check = () => {
    if (begun || !grade.auto || grade.fixed || revision !== qualityRevision ||
        !shown || document.hidden || grade.name === 'high') return;
    const lower = costNow(4);
    timings.coverCost = Math.round(lower * 10) / 10;
    if (lower > (grade.name === 'low' ? 6.5 : 8.5)) return;
    findGrade();
    if (lab.menu?.page === 'settings') lab.menu.draw();
  };
  setTimeout(check, 650);
}
function findGrade(least = false, first = null) {
  if (!grade.auto || grade.fixed || capture || testing || document.visibilityState !== 'visible') return false;
  // On smaller devices test the budgeted map first. A manual selection always wins.
  testedHighPixels = 0;
  const initial = GRADES.indexOf(autoStart);
  regrade(GRADES[initial]);
  // (the least of them is only looked for where it is asked: by the boss fight, before its buildings are made)
  const last = least ? GRADES.length - 1 : LOW;
  // Low is timed separately under the cover, without synchronous readbacks.
  if (initial === last) return true;
  if (probes.length > 48) probes.splice(0, probes.length - 24);
  let c = 0;
  if (liveFrames) {
    // A cold readback cannot cancel High on a fast desktop. Only measure
    // the cost of going beyond Bellwater's normal pixel budget here.
    timings.liveQuality = true;
  } else {
    let i = initial;
    c = first ?? costNow();
    probes.push([GRADES[i], Math.round(c * 10) / 10]);
    while (i < last && c > MOST[GRADES[i]]) {
      i = i < LOW && c > MOST[GRADES[i]] * 2.6 ? LOW : i + 1;
      regrade(GRADES[i]);
      if (i < last) {
        c = costNow();
        probes.push([GRADES[i], Math.round(c * 10) / 10]);
      }
    }
  }
  if (VALE && grade.name === 'high') {
    const full = drawRatio(FULL_HIGH_PIXELS), factor = full / drawRatio();
    // Avoid allocating large targets on a struggling device. Only try the
    // larger buffer under the cover or on an explicit return to Auto.
    if (factor > 1.01 && c * factor * factor <= MOST.high) {
      testedHighPixels = Math.min(FULL_HIGH_PIXELS, Math.ceil(innerWidth * innerHeight * full * full));
      fitView();
      const cost = costNow(6);
      probes.push(['high-full', Math.round(cost * 10) / 10]);
      if (cost > MOST.high) {
        testedHighPixels = 0;
        fitView();
      }
    }
  }
  if (least && GRADES.indexOf(grade.name) > LOW) leastFound = grade.name;
  if (bare && grade.name === 'low') regrade(leastFound ?? 'lowest');
  try { localStorage.setItem(gradeKey, grade.name); } catch { /* nowhere to keep it */ }
  return true;
}
// What it chose is said once, small, under the spells, for four seconds as play first begins: only where it chose less
// than all of it, and only with Settings at `auto` (who chose for themselves knows).
const gradeNote = { el: document.getElementById('grade-note'), at: 0, done: false };
function sayGrade(now) {
  if (gradeNote.done || !gradeNote.el) return;
  if (!gradeNote.at) {
    if (!begun || capture || testing) return;
    if (!grade.auto || grade.name === GRADES[0]) { gradeNote.done = true; return; }
    gradeNote.at = now; gradeNote.el.textContent = `Quality: ${grade.says ?? grade.name} · change in Settings`; gradeNote.el.hidden = false;
    requestAnimationFrame(() => gradeNote.el.classList.add('on'));
  } else if (now - gradeNote.at > 5200) { gradeNote.el.hidden = true; gradeNote.done = true; }
  else if (now - gradeNote.at > 4000) gradeNote.el.classList.remove('on');
}
// The frame rate, where Settings has it shown: how many frames there were in the last half second, said twice a second.
const fps = { el: document.getElementById('fps'), on: false, n: 0, from: 0 };
function countFrame(now) {
  if (!fps.on || !fps.el) return;
  if (!fps.from) { fps.from = now; fps.n = 0; return; }
  fps.n++;
  if (now - fps.from >= 500) { fps.el.textContent = `${Math.round((fps.n * 1000) / (now - fps.from))} fps`; fps.from = now; fps.n = 0; }
}
function showFps(on) { fps.on = Boolean(on) && !capture; fps.from = 0; if (fps.el) { fps.el.hidden = !fps.on; if (!fps.on) fps.el.textContent = ''; } }
// Ignore launch, resume and preset allocation frames. A single slow attack
// cannot justify lowering the quality of everything that follows.
const auto = { frames: [], slow: 0, left: 0, told: false, settle: 0, low: watchLow(), queued: false, manualPending: false };
function settleAuto() {
  auto.low.reset();
  auto.settle = 2000;
  auto.frames.length = 0;
  auto.slow = 0;
}
// (what it came to is said once a visit, for the game's numbers, as the looking ends)
function autoFound() {
  if (auto.told || !grade.auto || (grade.fixed && !autoPerformance)) return;
  auto.told = true;
  track('quality_picked', { quality: grade.name, quality_level: grade.name, auto: true, sandbox_map: sandboxEvents?.map });
}
function suggestPerformance() {
  auto.queued = rememberPerformance(autoScene, 'play');
  if (!auto.queued) return;
  autoFound();
  const el = gradeNote.el;
  if (!el) return;
  gradeNote.done = false;
  gradeNote.at = performance.now();
  el.textContent = 'Performance mode next time · Pause to restart now';
  el.hidden = false;
  el.classList.add('on');
}
function autoGrade(ms) {
  if (titled || !grade.auto || grade.fixed || auto.queued || auto.manualPending) return;
  const checkLow = autoScene && lowDetail();
  if (auto.left <= 0 && !checkLow) return;
  if (menuUp || document.visibilityState !== 'visible' || !document.hasFocus() || ms > 500) { settleAuto(); return; }
  if (auto.settle > 0) { auto.settle -= ms; return; }
  if (checkLow) {
    // Keep watching Low after the usual Auto window. Don't mistake a
    // cinematic cast or its destruction burst for ordinary play.
    if (auto.left > 0 && --auto.left === 0) autoFound();
    if (book?.shown || bigEffects.some(inProgress)) { settleAuto(); return; }
    if (auto.low.sample(ms)) { auto.low.reset(); suggestPerformance(); }
    return;
  }
  auto.left--; auto.frames.push(ms);
  if (auto.left <= 0) autoFound();
  if (auto.frames.length < 50) return;
  const mid = auto.frames.sort((a, b) => a - b)[25]; auto.frames.length = 0;
  if (mid <= 24) { auto.slow = 0; return; }
  if (++auto.slow < (liveFrames ? 3 : 2)) return;
  auto.slow = 0;
  // If only the extra pixels were too expensive, retain High's lighting,
  // shadows, vegetation and destruction before trying a lower preset.
  if (testedHighPixels && grade.name === 'high') {
    testedHighPixels = 0;
    if (renderer.getPixelRatio() > drawRatio()) {
      fitView();
      auto.left = Math.max(auto.left, 400); settleAuto();
      return;
    }
  }
  const i = GRADES.indexOf(grade.name);
  if (i < 0 || i >= LOW) { auto.left = 0; autoFound(); return; }
  regrade(GRADES[i + 1]); settleAuto(); auto.left = Math.max(auto.left, 400);
  try { localStorage.setItem(gradeKey, grade.name); } catch { /* nowhere to keep it */ }
}

// magic: what is seen of it in the air, the fire that spreads by itself, and the spells
const fx = createFx(air, performanceMode ? () => frameBudget.level : null);
scene.add(fx.group);
// Finish the map plan before creating the native destruction solver. Its bodies and
// welds bind to these exact walls, floors and trees instead of a second set of buildings.
const quality = mapQuality();
const vale = VALE ? await (await (earlyVale ?? import('./vale/index.js'))).createVale({
  world, scene, air, renderer, camera, walker, fx, grade, quality, say, turn, lap, q, post,
}) : null;
// (They are raised before the fire is made: nothing grows through their paving, so nothing burns there.)
say('Raising the walls');
await turn();
// (the boss fight, on a machine with little to spare, has none: what he and the spells do to them is the most it is
// asked for there. Whether is found now, with the meadow as it stands seen from where they will begin.)
if (q.has('boss') && grade.auto && !grade.fixed && !q.has('noruin')) {
  const s = world.start, y = world.ground(s.x, s.z) + 1.66;
  camera.position.set(s.x, y, s.z);
  camera.lookAt(s.x + Math.sin(s.yaw) * 10, y, s.z + Math.cos(s.yaw) * 10);
  camera.updateMatrixWorld();
  if (!liveFrames && !capture && !testing) { await post.compile(scene, camera); costNow(); await turn(); }
  findGrade(true);
  // Check the Low renderer before falling back to a building-free arena.
  if (autoScene && leastFound) {
    regrade('low');
    await checkLowAtLaunch();
    regrade(leastFound);
  }
}
bare = q.has('boss') && !grade.buildings;
// Start linking the landscape while the CPU constructs the destruction world.
// The final compile below still waits for all materials, including late effects.
if (SANDBOX && !q.has('lateShaders') && !capture && !testing) {
  post.queue(scene, camera, staff);
  renderer.getContext().flush();
  lap('shader queue');
}
let ruin = q.has('noruin') || (duelling && !ARENA) || bare ? null : await createRuin({ air, meadow: world, scene, fx, say, turn, slowCard: Number(q.get('slowcard')) || 1, share0: lowDetail() ? 0.6 : grade.name === 'medium' ? 1 : 2, rung0: lowDetail() ? 1 : 0, still: duelling }).catch((e) => { console.warn('Native destruction unavailable', e); return null; });
if (vale && !ruin && !q.has('noruin')) {
  ruin = (await import('./vale/sandbox-fallback.js')).createFallbackRuin(vale);
  lack('Simplified destruction. Use WebGPU for full building physics.');
}
if (vale) {
  vale.ruin = ruin;
  vale.players = [{ id: 0, w: walker, p: walker.feet, hp: 200, model: me }];
  if (other) vale.players.push({ id: 1, p: other.body.position, w: { feet: other.body.position, get grounded() { return !drill?.down; } }, hp: 200, model: other });
}
if (ruin) { world.blockers = (f) => { ruin.block(f); world.capBlock?.(f); }; world.stones = (f) => ruin.block(f); world.stoneRay = (o, d, max) => ruin.ray?.(o, d, max) ?? null; }
// (no WebGPU, or it failed: the meadow and the spells are all there, the buildings are not, and they are told why)
else if (!q.has('noruin') && !duelling) lack('No buildings here: this browser has no WebGPU');
lap('ruin');
const flames = createFlames(air);
scene.add(flames.mesh);
const fire = createFire({ world, air, fx, flames });
if (vale) vale.fire = fire;
const spellsBar = spellBar(document.getElementById('spells'), SPELLS);
const beam = createBeam(air);
scene.add(beam.mesh);
// (the ground is dug where there are no duels: in one, both would have to see the same holes)
world.digs = !duelling && !q.has('nodig');
const blast = createBlast({ air, world, fx, fire, ruin, scene });
const hole = createHole({ air, world, fx, fire, ruin, scene });
const twister = createTwister({ air, world, fx, fire, ruin, scene });
// (Gather is the sandbox's: what it does to the ground and the buildings is not something two could share in a duel)
const gather = !duelling ? createGather({ air, world, fx, ruin, scene, fire, quality: q.has('gq') ? Number(q.get('gq')) : null, heard: (what, o) => sound?.cue(what, o) }) : null;
const red = RED_SANDBOX ? createRed({ scene, camera, world, fx, ruin, drill, other, heard: (what,o)=>sound?.cue(what,o) }) : null;
const rift = RED_SANDBOX ? createRift({air,world,scene,camera,walker,me,ruin,fx,drill,heard:(k,o)=>sound?.cue(k,o)}) : null;
const purple = RED_SANDBOX ? createPurple({ scene, camera, world, air, fx, ruin, drill, heard: (what,o)=>sound?.cue(what,o) }) : null;
const lodestar = !duelling ? createLodestar({ air, world, fx, ruin, scene, heard: (what, o) => sound?.cue(what, o) }) : null;
// (and its music: fetched when the spell is first taken up, not before)
// (the sound of the sun thrown while a fight's time is stopped is kept until time is let go: it hangs until then)
const lateCues = [];
const zenith = !duelling ? createZenith({ air, world, fx, ruin, scene, fire, heard: (what, o) => sound?.cue(what, o) }) : null;
// (and Nadir: whoever casts it goes up, and is what comes down)
// (Nadir is seen from outside, by one eye that goes with them: up after them, at their shoulder in the sky, down after
// them, and into the hollow. ?nadircut=2: in shots, as a film is cut; 1: their own eyes, cut away from at its great
// moments; 0: their own eyes but for its landing.)
const nadir = !duelling ? createNadir({ air, world, fx, ruin, scene, fire, quality: () => (lowDetail() ? 0.45 : grade.name.startsWith('medium') ? 0.7 : 1), cuts: q.has('nadircut') ? Number(q.get('nadircut')) || 0 : 3, heard: (what, o) => sound?.cue(what, o) }) : null;
// (Doom: said once, and the meadow, the other wizard and whoever said it go up into a hole in the sky)
const doom = !duelling ? createDoom({ air, world, fx, ruin, rival: other, own: me, quality: () => (lowDetail() ? 0.45 : grade.name === 'medium' ? 0.7 : 1), heard: (what, o) => sound?.cue(what, o) }) : null;
// (what is said in it, over whoever says it; and the dark at the end of it, over everything)
const doomSaid = doom ? ['me', 'rival'].map((w) => { const e = document.createElement('div'); e.className = `said ${w}`; e.hidden = true; document.body.appendChild(e); return { w, e, text: '' }; }) : [];
const doomDark = doom ? (() => { const e = document.createElement('div'); e.id = 'doom-dark'; e.hidden = true; renderer.domElement.after(e); return e; })() : null;
const saidAt = new THREE.Vector3();
let doomHoled = false;
// (Zenith's music)
const anthem = zenith && !testing && !q.has('nosound') && !q.has('nomusic') ? createAnthem({ ctx: () => sound?.ctx }) : null;
// (Doom's music: the piece is cut so that its blow, 5 s into it, falls as the hole opens, 5 s after the word)
const dirge = doom && !testing && !q.has('nosound') && !q.has('nomusic') ? createDirge({ hit: 0, opens: 2.2, boost: 1.35, ctx: () => sound?.ctx }) : null;
const hymn = gather && !testing && !q.has('nosound') && !q.has('nomusic') ? createHymn({ ctx: () => sound?.ctx }) : null;
const time = createTime({ air, world, fx, fire, ruin, blast, hole, twister, scene });
fitting.push(() => time.resize(innerHeight * renderer.getPixelRatio()));
// (the Cleave draws its stroke in the scene and runs its own instant; its sounds go to the sound, which is made further down)
const cutTip = document.getElementById('cut-tip'), diveTip = document.getElementById('dive-tip');
// (what it says: how the Cleave is drawn; or, while the Shrine waits, how it is told which of its two)
let cutSay = 'Drag to cut', cutSayMore = 'Tap to cut', domainSay = '1 Slow &middot; 2 Fast', againSay = '<span class="pb pill">Space</span><span>Try again</span>';
// (Nadir's: what to do with the button, at each part of it)
let diveSay = { hold: 'Keep holding', 'let go': 'Look to aim &middot; let go to dive', again: 'Look to aim &middot; click to dive' };
const giant = staff && !duelling && COLOSSUS ? createGiant({ air, world, ruin, fx, scene, wizards, heard: (what, o) => sound?.cue(what, o) }) : null;
const cleave = staff && !duelling ? createCleave({ air, world, ruin, fx, scene, camera, heard: (what, o) => sound?.cue(what, o) }) : null;
// (the Gaze: a pair of eyes over a place, and the weight they lay on it. Its beats are heard as blasts of its own, where they are there: music.js)
// (what the Gaze and the Spear tell is also told to a fight, which takes it from the boss's life)
let gazeTold = null, smiteTold = null, weighK = 0;
const gaze = staff && !duelling ? createGaze({ air, world, fx, fire, ruin, scene, heard: (what, o) => { gazeTold?.(o); if (o && (o.what === 'pulse' || o.what === 'wake') && gazeBeats?.hit(o.what === 'wake' ? 0 : o.n ?? 1, sound ? sound.quiet : true)) o = { ...o, blast: true }; sound?.cue(what, o); } }) : null;
// (Smite: red lightning thrown as a spear, and what the sky answers it with)
const smite = staff && !duelling ? createSmite({ air, world, fx, fire, ruin, scene, heard: (what, o) => { smiteTold?.(o); sound?.cue(what, o); } }) : null;
const gazeBeats = staff && !duelling && !testing && !q.has('nosound') && !q.has('nomusic') ? createGazeBeats({ ctx: () => sound?.ctx, into: () => sound?.blastIn }) : null;
// The Shrine (pmar's): a dome in which the Cleave cuts by itself, over and over
const domain = cleave ? createDomain({ air, world, fx, ruin, scene, camera, cleave, heard: (what, o) => sound?.cue(what, o), thrift: lowDetail }) : null;
const chant = domain && !testing && !q.has('nosound') && !q.has('nomusic') ? createChant({ ctx: () => sound?.ctx }) : null;
// Which spells the staff carries, and on which keys (the bar), is the player's to choose, and is kept from one visit
// to the next, by the names the spells go by in the code.
const keptBar = !(RED_SANDBOX && q.get('hand')==='rift') && !capture && !testing && !q.has('versus') && !q.has('hands');
// (the boss's sandbox keeps a bar of its own, and begins with what is of most use against him)
const BAR_KEPT = q.get('boss') === 'night' ? 'small-magic.bar.night.6' : q.has('boss') ? 'small-magic.bar.boss.5' : 'small-magic.bar';
let carried = null;
// (a fight in the meadow, ?versus: the bar is the fight's own few spells, and is not kept)
if (q.has('versus')) carried = ARENA_SPELLS.map((id) => SPELLS.findIndex((sp) => sp.key === id));
// (Hands, ?sandbox&hands: only what a hand can cast, and not kept)
else if (q.has('hands') && !q.has('boss')) carried = HAND_SPELLS.map((id) => SPELLS.findIndex((sp) => sp.key === id)).filter((i) => i >= 0);
else if (q.has('boss')) carried = BOSS_SPELLS.map((id) => SPELLS.findIndex((sp) => sp.key === id)).filter((i) => i >= 0);
try { const kept = keptBar ? JSON.parse(localStorage.getItem(BAR_KEPT) ?? 'null') : null; if (Array.isArray(kept)) carried = kept.map((id) => SPELLS.findIndex((s) => s.key === id)).filter((i) => i >= 0); } catch { /* nothing kept */ }
const onBar = (bar) => { spellsBar.set(bar); book?.set(bar); if (keptBar) try { localStorage.setItem(BAR_KEPT, JSON.stringify(bar.map((i) => SPELLS[i].key))); } catch { /* nowhere to keep it */ } };
// The book of spells (book.js): the wizard's notebook, with his list of every spell there is, his study of the one
// pointed at, and those carried hanging from it on ribbons. Held up by Tab, or by a shoulder of a pad held on; its
// sounds are a menu's. It is the sandbox's, as the spell bar is. While it is up the number keys and the wheel are
// its own, not the spells' (`own`).
let bookSounds = 'paper', book = null, wheelHeld = false;
// (the keys spells are on, as they are said in a line; and the key one spell is on now, or its name if it is on none)
const keysSaid = () => { const n = spells?.bar.length ?? 0; return n > 11 ? '1 to 0, - and =' : n > 10 ? '1 to 0 and -' : n > 9 ? '1 to 0' : `1 to ${n}`; };
const hasSpell = (key) => SPELLS.some((sp) => sp.key === key);
const keyOf = (key) => { const i = SPELLS.findIndex((s) => s.key === key), slot = spells?.bar.indexOf(i) ?? -1; return slot >= 0 ? KEYS[slot] : SPELLS[i]?.name ?? ''; };
const descent = nadir && !testing && !q.has('nosound') && !q.has('nomusic') ? createDescent({ ctx: () => sound?.ctx }) : null;
// (in a fight the Cleave stops nothing, is drawn at once and for half a second at the least, and is quick; and the rival has one of his own)
if (q.has('versus') && cleave) cleave.fight = { least: 0.5, pace: 2.5 };
const foeCleave = q.has('versus') && cleave ? createCleave({ air, world, ruin, fx, scene, camera, heard: (what, o) => sound?.cue(what, o) }) : null;
// (a fight's ward, drawn in the air: ward.js)
// (a fight's Earth, pmar's: circles written on the ground, a pillar of rock out of each that goes after the rival)
// (Earth: pillars in a fight with another wizard, dragons against a boss, and in the sandbox Erebus's dragons; `&dragons=N` on the link: how big, 1 as against Hyperion; `&plain`: Hyperion's kind)
const earth = staff && !duelling ? createEarth({ scene, world, ruin, fx, camera, heard: (what, o) => sound?.cue(what, o), dragons: (q.has('boss') || !q.has('versus')) && !q.has('pillars'), size: q.has('boss') && q.get('boss') !== 'night' || q.has('versus') ? 1 : Math.min(1.5, Math.max(0.2, Number(q.get('dragons')) || 0.45)), lit: (q.get('boss') === 'night' || (!q.has('boss') && !q.has('versus'))) && !q.has('plain') }) : null;
const ward = q.has('versus') && staff && !duelling ? createWard({ scene, camera, fx, heard: (what, o) => sound?.cue(what, o) }) : null;
// (a fight's Constellation: constellation.js)
const constellation = staff && !duelling ? createConstellation({ scene, camera, world, ruin, fx, heard: (what, o) => sound?.cue(what, o) }) : null;
// (the fight with the boss: Vermilion, pmar's small red shot: vermilion.js)
const vermilion = staff && !duelling ? createVermilion({ air, world, fx, ruin, scene, heard: (what, o) => sound?.cue(what, o) }) : null;
const spells = staff && !duelling ? createSpells({ world, air, fx, fire, staff, beam, ruin, blast, hole, twister, time, cleave, giant, gather, lodestar, red, purple, rift, zenith, nadir, doom, domain, gaze, smite, ward, constellation: constellation, earth, vermilion, camera, walker, dom: renderer.domElement, carried, only: q.has('versus') || (q.has('hands') && !q.has('boss')), onBar, own: () => !book?.shown, onSelect: (i) => { spellsBar.select(i); book?.show(i); if (SPELLS[i]?.key === 'gather') hymn?.ready(); if (SPELLS[i]?.key === 'domain') chant?.ready(); if (SPELLS[i]?.key === 'zenith') anthem?.ready(); if (SPELLS[i]?.key === 'nadir') descent?.ready(); if (SPELLS[i]?.key === 'doom') dirge?.ready(); if (SPELLS[i]?.key === 'gaze') gazeBeats?.ready(); } }) : null;
// The sandbox's Constellation and Vermilion are aimed: neither goes after the wizard who rehearses. Each that passes
// through him is a blow to him (wizard.js, rehearse).
if (drill && (constellation || vermilion)) {
  const chest = new THREE.Vector3(), seg = new THREE.Vector3(), near = new THREE.Vector3(), look = new THREE.Vector3();
  const his = () => chest.copy(other.body.position).setY(other.body.position.y + (drill.down ? 0.3 : 1.15));
  // (the nearest this stretch of a shot's way came to him)
  const by = (a, b) => { his(); seg.copy(b).sub(a); const t = Math.min(1, Math.max(0, near.copy(chest).sub(a).dot(seg) / Math.max(1e-6, seg.lengthSq()))); return near.copy(a).addScaledVector(seg, t); };
  if (constellation) {
    // (its shots meet where the middle of the look rests: on him, while the look itself is on him, and not on the land behind him)
    constellation.target = () => { camera.getWorldDirection(look); const t = seg.copy(his()).sub(camera.position).dot(look); return t > 0 && near.copy(camera.position).addScaledVector(look, t).distanceTo(chest) < 1 ? chest : null; };
    constellation.passed = (a, b, great, shot) => { if (shot?.hit || by(a, b).distanceTo(chest) > (great ? 1.5 : 1.15)) return; if (shot) shot.hit = true; drill.hit(great ? 9 : 1); };
  }
  if (vermilion) {
    vermilion.spare = true;
    vermilion.hits = (a, b) => (by(a, b).distanceTo(chest) < 0.9 ? near : null);
    vermilion.impact = (p, onHim) => { if (onHim) drill.hit(1); };
  }
}
// The sandbox's Earth is aimed too: let go with the look on the wizard who rehearses, its dragons go after him; else they
// go to where the look was last. One that lands on him or by him lays him flat.
if (drill && earth) {
  const look = new THREE.Vector3(), to = new THREE.Vector3(), feet = other.body.position; let onHim = false;
  earth.rival = { get present() { return onHim; }, feet, knock() {}, warded() {} };
  earth.loosed = () => { camera.getWorldDirection(look); to.copy(feet).setY(feet.y + 1.15).sub(camera.position); const t = to.dot(look); onHim = t > 0 && to.addScaledVector(look, -t).length() < 1.5; };
  earth.impact = () => drill.hit(6);
  earth.landed = (p) => { if (Math.hypot(p.x - feet.x, p.z - feet.z) < 4 && Math.abs(p.y - feet.y) < 6) drill.hit(6); };
}
// The sandbox's Chains take the wizard who rehearses (bind.js).
const bind = drill && spells ? createBind({ scene, fx, camera, world, wizard: other, heard: (what, o) => sound?.cue(what, o) }) : null;
if (bind) spells.chains = (look) => bind.take(look);
if (spells) { spellsBar.set(spells.bar); book = createBook({ box: document.getElementById('book'), spells: SPELLS, bar: spells.bar, keys: KEYS, per: Number(q.get('leaf')) || undefined, runes: world.atlas?.image, tie: (slot, i) => spells.carry(slot, i), heard: (what) => sound?.cue('menu', { what: what === 'open' ? 'move' : what, set: bookSounds }) }); }
spellsBar.select(spells?.selected ?? 0);
// (?hand=nadir: that spell is in hand from the start, on the key of what was there. For trying one out; not for players.)
{ const i = SPELLS.findIndex((s) => s.key === q.get('hand')); if (spells && i >= 0) spells.select(i); }
// (what the book gives back is taken up, if it is not in hand already: -1 is nothing chosen)
const takeUp = (i) => { if (spells && i >= 0 && i !== spells.selected) spells.select(i); };
fitting.push(() => post.resize());
fitting.push(() => book?.resize());
lap('staff');

// Sound. A film of the game is made with no clock and no sound card: then the sound is worked out alongside, frame by
// frame, only when it is asked for (?capture&sound=<seconds>).
// (If a browser will not make it, the game is played without: it is never a reason not to load.)
let afterMusic = null, afterOn = false, afterWas = null;
const sound = q.has('nosound') || (capture && !q.get('sound')) ? null : (() => { try { return createSound({ mobileTitle, streaming: lightStart, loadout: lightStart ? spells?.bar.slice(0, 3).map(i => SPELLS[i]?.key) : undefined, purpleMusic: RED_SANDBOX && !q.has('nomusic'), offline: capture ? Number(q.get('sound')) : 0 }); } catch (e) { console.warn('no sound:', e); return null; } })();
if (sound && !capture) {
  sound.quiet = saved.sound === false;
  sound.master = savedLevel;
  for (const what of ['pointerdown', 'keydown']) addEventListener(what, e => { if (!enteringSandbox(e)) sound.wake(); });
}

if (sound && spells) spells.hear = (what, o) => sound.cue(what, o);

// (against the boss the dash is not endless, nor in the arena: so many to spend, had back after a short rest; the boss
// fight's bar is long and fills fast on the ground, the arena's is three, so that a dash spent is a dash missed)
// (most: how many dashes a full bar is; fill: seconds for the whole bar to come back, on the ground; air: the same, in the air; rest: seconds after a dash before any does)
const DASHES = q.has('versus') ? { most: 3, fill: 3.6, air: 7.2, rest: 0.6 } : { most: 6, fill: 2.2, air: 4.8, rest: 0.6 };
// Versus (?sandbox&versus): a fight in the sandbox's own meadow, with its own spells, against the game's rival (versus.js).
// (the Cleave's other button in a fight: flying slashes, pmar's; the rival throws them too)
const slashes = q.has('versus') && spells && cleave ? createSlashes({ scene, ruin, world, fx, heard: (what, o) => sound?.cue(what, o) }) : null;
if (slashes) spells.slashes = slashes;
const versus = q.has('versus') && spells && other ? createVersus({ air, fire, vermilion, smite, gaze, world, fx, scene, camera, walker, spells, ruin, other, ward, cleave, foeCleave, constellation, blast, zenith, heard: (what, o) => sound?.cue(what, o), skill: q.has('bot') ? Math.min(1, Math.max(0, Number(q.get('bot')))) : 1, dashes: DASHES, dash: () => hop, mode: q.get('mode') ?? 'fight', pads: !testing && !q.has('nopad') && !q.has('boss'), slashes, earth, restore: () => resetMeadow(true), more: q.has('night') && smite ? [{ k: 'smite', art: 'smite', c: '#3a9cff', key: '7', state: (sel, all) => ({ left: all, sel, on: sel && smite.phase === 'charge', g: smite.heat ?? 0 }) }] : [] }) : null;
// (another player to fight, where the game is played on Patch: versus-net.js)
let onVersusNet = null;
const versusNet = versus && !testing && !capture && !q.has('night') ? createVersusNet({ versus, onChange: (st) => onVersusNet?.(st) }) : null;
// (the night wizard, ?sandbox&versus&night: the rival with a kit of the night's own spells, night.js. The dev link only.)
const night = versus && q.has('night') ? createNight({ renderer, scene, camera, world, air, fx, hole, zenith, blast, smite, spells, walker, other, heard: (what, o) => sound?.cue(what, o), versus }) : null;
if (night && smite) smiteTold = (o) => night.spear(o);
// The boss (?sandbox&boss): the Titan, in the sandbox as it is played, every spell and the book (titan.js). He
// stands across the stream from where you begin. (With &versus he is in the fight instead: its six spells, its dummy.)
const titan = spells && q.has('boss') && !nightBoss ? await loadTitan({ air, world, scene, tall: Number(q.get('tall')) || undefined }).catch((e) => { console.warn('no titan:', e?.message ?? e); return null; }) : null;
// (his body, as something to aim at and to plant things in: titan-body.js)
const titanBody = titan ? createTitanBody(titan) : null;
const titanSkin = titan ? createTitanSkin({ titan, fx, air, scene, world }) : null;
// (his wounds' brushes are made ready now, not by the first cut)
titan?.wounds.warm(renderer);
if (titan) { const s0 = world.start, far = Number(q.get('far') ?? 52); titan.place(s0.x + Math.sin(s0.yaw) * far, s0.z + Math.cos(s0.yaw) * far, s0.yaw + Math.PI); spells.titan = titan; }
// (in his sandbox you move as in a fight: a jump as high as it is held and one more in the air; and Constellation's shots
// and Earth's pillars go after him: the shots for his chest, on the side you are, the pillars for his shins. Where
// they reach him he is lit for a moment. In a fight they are the rival's to be told about: versus.js.)
// What your spells take from him (a first guess at each), and how much life he has. (`shrine`: each great Cleave of
// the Shrine's, of which a dozen or so reach him. 4 December: the bolts halved, the Cleave 50 to 20, the Shrine's 50 to 10; the Spear takes 5 to 25 as it goes into him, and the sky's answer 10 to 40 where it was 15 to 60.)
const BOSS = { name: 'Hyperion', kicker: 'The Sun That Walks', health: 1000, shot: 2, great: 45, pillar: 12, vermilion: 4, cleave: 20, shrine: 20, blast: [90, 30, 16], sun: [70, 14, 220], gaze: [10, 20], gazeSlows: 0.55, inNova: 0.5, spear: [10, 40], spearIn: [5, 25] };
// (your life is the fight's: the spells you carry are in its sockets, each with the key it is on; a spell waits as the sandbox has it wait)
// (against him the dash is not endless: so many to spend, and all of them had back in so long, but only with your feet on the ground)
// (most: how many dashes a full bar is; fill: seconds for the whole bar to come back, on the ground; air: the same, in the air; rest: seconds after a dash before any does)
let woundLife = 1;
// (his day: the heat rises as he is worn down: parched when a third of his life is gone, burnt out by his last third.
// `&heat=0..1` holds it at one place)
let heatAt = q.has('heat') ? Math.min(1, Math.max(0, Number(q.get('heat')) || 0)) : null, heat = heatAt ?? 0;
// (how hard the fight is: what his blows take from you (`his`), and what yours take from him (`yours`), are so many
// times what they are in the hardest, which is the fight as it was made. `?level=`; else the one last chosen on the
// boss fights' page; else the middle one. 5 December: in its first hour one fight in two hundred was won.)
const LEVELS = { easy: { his: 0.3, yours: 2.5 }, normal: { his: 0.6, yours: 1.5 }, hard: { his: 1, yours: 1 } }, LEVEL_KEPT = 'small-magic.boss.level';
// (the night fight's own: the numbers are blendi's to set)
const NIGHT_LEVELS = { easy: { his: 0.18, yours: 3.5, pace: 0.9 }, normal: { his: 0.3, yours: 2.5, pace: 1 }, hard: { his: 0.6, yours: 1.5, pace: 1 } };
const level = (() => { let l = q.get('level'); if (!LEVELS[l]) try { l = localStorage.getItem(LEVEL_KEPT); } catch { /* nothing kept */ } return LEVELS[l] ? l : 'normal'; })();
const bossHud = (titan || (nightBoss && other && spells)) && !versus ? createBossHud({ camera, name: nightBoss ? NIGHT_BOSS.name : BOSS.name, kicker: nightBoss ? NIGHT_BOSS.kicker : BOSS.kicker, health: nightBoss ? NIGHT_BOSS.health : BOSS.health, look: nightBoss ? NIGHT_BOSS.look : null, yours: Number(q.get('yours')) || (nightBoss ? NIGHT_LEVELS : LEVELS)[level].yours, his: Number(q.get('his')) || (nightBoss ? NIGHT_LEVELS : LEVELS)[level].his, dashes: DASHES.most, dash: () => hop,
  carried: () => [...spells.bar.map((i, slot) => ({ k: SPELLS[i].key, art: SPELLS[i].art ?? String(i + 1), c: SPELLS[i].colour, key: KEYS[slot] })), ...(nightBoss ? [{ k: 'shield', art: 'shield', c: '#ffc45a', key: 'R', pad: 'l2' }] : [])],
  state: (k) => { if (k === 'shield') { const g = window.lab?.nightFight?.guard; return g ? { left: g.up ? 0 : g.wait, total: g.every, sel: false, on: g.up, g: g.up ? g.n / g.layers : 0 } : { left: 0, sel: false, on: false, g: 0 }; }
    const sel = SPELLS[spells.selected]?.key === k; if (k === 'time' && time.only && time.phase === 'still') return { left: 0, sel, on: true, g: time.stopLeft }; return { left: spells.waitOf(k), sel, on: sel && Boolean(spells.cast?.holding), g: sel ? spells.cast?.charge ?? 0 : 0 }; } }) : null;
if (bossHud) {
  walker.kit = RULES.move;
  // (each spell waits on itself; and a blow of his breaks what you are casting: it is lost, and nothing can be begun for a moment)
  spells.apart = true;
  // (time here is a stop of so long, let go by itself, and never wound back)
  time.only = 4;
  // (for trying his end: ?life=30 gives him only so much)
  if (bossHud && q.has('life')) bossHud.life = q.get('life');
  if (bossHud) {
    const hurt = bossHud.hurt, BROKEN = 0.6;
    bossHud.hurt = (amount, where, by) => {
      const was = bossHud.you;
      hurt(amount, where);
      if (was > 0 && bossHud.you <= 0) boutEnds('fell', by);
      if (!spells.casting) return;
      spells.broken(BROKEN);
      // (seen from within: it is written before you, a little under where you look)
      const up = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(4).add(camera.position); up.y -= 1.5;
      bossHud.hud.word('Broken', up); up.y += 0.9;
      for (let i = 0; i < 26; i++) fx.spawn({ kind: 5, x: up.x + fx.rnd(0.3), y: up.y - 0.5 + fx.rnd(0.4), z: up.z + fx.rnd(0.3), vx: fx.rnd(5), vy: 1 + 4 * Math.random(), vz: fx.rnd(5), life: 0.35 + 0.3 * Math.random(), size: [0.03, 0.03], colour: [1, 0.9, 0.6], grav: -9, drag: 1.5 });
    };
  }
}
if (titan && !versus) {
  const aim = new THREE.Vector3(), from = new THREE.Vector3(), near = new THREE.Vector3(), seg = new THREE.Vector3(), mid = new THREE.Vector3(), at = new THREE.Vector3();
  // (the places on him his cracks run through, each going as he goes: what embers leave. The newest are kept)
  const scars = [], out = new THREE.Vector3(), lies = new THREE.Vector3(); let owed = 0;
  const ember = (f, quick) => {
    f.pin.at(out); f.pin.way(lies.set(0, 1, 0)); const k = titan.tall / 19, hot = Math.random();
    fx.spawn({ kind: 1, x: out.x + lies.x * 0.25 * k + fx.rnd(0.12), y: out.y + lies.y * 0.25 * k + fx.rnd(0.12), z: out.z + lies.z * 0.25 * k + fx.rnd(0.12),
      vx: lies.x * (quick ? 4 + 5 * Math.random() : 0.7 + 0.9 * Math.random()) + fx.rnd(quick ? 2.2 : 0.5), vy: lies.y * (quick ? 4 : 0.8) + (quick ? 1.5 + 3 * Math.random() : 0.5 + 0.8 * Math.random()), vz: lies.z * (quick ? 4 + 5 * Math.random() : 0.7 + 0.9 * Math.random()) + fx.rnd(quick ? 2.2 : 0.5),
      life: quick ? 0.5 + 0.7 * Math.random() : 0.9 + 1.5 * Math.random(), size: quick ? [0.09, 0.03] : [0.06 + 0.05 * Math.random(), 0.03], colour: [1, 0.4 + 0.5 * hot, 0.1 + 0.4 * hot * hot], grav: quick ? -6 : 0.5, drag: quick ? 0.6 : 0.7, wind: 0.5 });
  };
  /** A frame of them: the front passing a place throws sparks from it; after, embers rise from the cracks, more the more of them there are. */
  titan.embers = (dt) => {
    if (bossHud.boss >= BOSS.health && !titan.wounds.count) scars.length = 0;
    if (!scars.length || dt <= 0) return;
    let open = 0;
    // (a place that has mended gives none)
    for (const f of scars) { f.left -= dt; if (f.wait > 0) { f.wait -= dt; if (f.wait <= 0) for (let n = 0; n < 3; n++) ember(f, true); } else if (f.left > 0) open++; }
    while (scars.length && scars[0].left <= 0) scars.shift();
    if (!scars.length) return;
    owed += dt * Math.min(46, open * 0.22);
    for (; owed >= 1; owed -= 1) { const f = scars[Math.floor(Math.random() * scars.length)]; if (f.wait <= 0 && f.left > 0) ember(f, false); }
  };
  // (what each kind of spell took from him, for the game's numbers: `bout`)
  const hit = bossHud.hit;
  bossHud.hit = function (amount, kind, where) { const was = this.boss, slain = hit.call(this, amount, kind, where); if (bout.on && was > this.boss) bout.by[kind] = (bout.by[kind] ?? 0) + was - this.boss; return slain; };
  /** A blow reaches him: he is lit, and it is taken from his life and written there. */
  // (while time is stopped what a spell takes from him is kept, and he is given it, one blow after another, as time is let go)
  const kept = []; let keptIn = 0;
  const harm = (amount, kind, where, light) => { if (titanFight?.state === 'nova') amount = Math.max(1, Math.round(amount * BOSS.inNova)); if (time.phase !== 'idle') { kept.push([amount, kind, where.clone(), light]); return; } titan.strike(light); bossHud.hit(amount, kind, where); };
  titan.given = (dt) => { if (!kept.length || time.phase !== 'idle') return; keptIn -= dt; while (kept.length && keptIn <= 0) { const [amount, kind, where, light] = kept.shift(); titan.strike(light); bossHud.hit(amount, kind, where); keptIn += 0.08; } if (!kept.length) keptIn = 0; };
  /** The side of his chest that faces a place (where a blow from there is written). */
  const facing = (p) => at.copy(titan.chest).addScaledVector(from.copy(p).sub(titan.chest).setY(0).normalize(), 3 * titan.tall / 26);
  if (titanBody) spells.foeBody = titanBody;
  /** How far a place on the ground is from him, less how thick he is (m). */
  const off = (p) => Math.max(0, Math.hypot(p.x - titan.at.x, p.z - titan.at.z) - 0.16 * titan.tall);
  if (constellation) {
    constellation.target = () => aim.copy(titan.chest).addScaledVector(from.copy(camera.position).sub(titan.chest).setY(0).normalize(), 3.4 * titan.tall / 26);
    constellation.passed = (a, b, great, shot) => {
      if (shot?.hit) return;
      // (how near this stretch of it came to the middle of him)
      seg.copy(b).sub(a); const t = Math.min(1, Math.max(0, near.copy(titan.chest).sub(a).dot(seg) / Math.max(1e-6, seg.lengthSq())));
      if (near.copy(a).addScaledVector(seg, t).distanceTo(titan.chest) >= (great ? 6 : 4.4) * titan.tall / 26) return;
      if (shot) shot.hit = true;
      harm(great ? BOSS.great : BOSS.shot, 'constellation', facing(a), great ? 0.9 : 0.4);
    };
  }
  if (vermilion) {
    vermilion.target = () => aim.copy(titan.chest).addScaledVector(from.copy(camera.position).sub(titan.chest).setY(0).normalize(), 3.4 * titan.tall / 26);
    // (it has struck him where it comes within his thickness, between his feet and his crown)
    vermilion.hits = (a, b) => {
      const y0 = world.ground(titan.at.x, titan.at.z);
      for (const p of [mid.copy(a).lerp(b, 0.5), b]) if (p.y > y0 - 1 && p.y < y0 + titan.tall * 1.02 && Math.hypot(p.x - titan.at.x, p.z - titan.at.z) < 0.16 * titan.tall) return p;
      // (or to the middle of him, wherever he is holding it)
      seg.copy(b).sub(a); const t = Math.min(1, Math.max(0, near.copy(titan.chest).sub(a).dot(seg) / Math.max(1e-6, seg.lengthSq())));
      return near.copy(a).addScaledVector(seg, t).distanceTo(titan.chest) < 4.4 * titan.tall / 26 ? near : null;
    };
    // (how wide of him a look is: of the nearest of him to it, from his feet to his crown)
    vermilion.wide = (o, v) => {
      const y0 = world.ground(titan.at.x, titan.at.z); let least = v.angleTo(seg.copy(titan.chest).sub(o));
      for (let k = 0; k <= 6; k++) least = Math.min(least, v.angleTo(seg.set(titan.at.x, y0 + titan.tall * k / 6, titan.at.z).sub(o)));
      return least;
    };
    vermilion.impact = (p, onHim) => { if (onHim) harm(BOSS.vermilion, 'red', p.clone(), 0.5); };
  }
  if (earth) {
    const shin = { x: 0, y: 0, z: 0 };
    earth.rival = { get present() { shin.x = titan.shin.x; shin.y = titan.shin.y - 1.1; shin.z = titan.shin.z; return true; }, feet: shin, knock() {}, warded() {} };
    earth.impact = (p) => harm(BOSS.pillar, 'earth', p, 0.6);
  }
  // (the Explosion and the sun: by how near their middle is to him; most at the middle, least at their edge)
  blast.onImpact = (c, might = 1) => { const d = off(c), [most, least, wide] = BOSS.blast; if (d < wide) harm((most + (least - most) * d / wide) * (0.4 + 0.6 * might), 'blast', facing(c), 1); };
  if (zenith) zenith.onLand = ({ at: g, might, reach }) => { const d = off(g), wide = reach * 1.1; if (d < wide) harm(Math.min(BOSS.sun[2], BOSS.sun[0] + BOSS.sun[1] * might) * (1 - 0.7 * d / wide), 'sun', facing(g), 1); };
  // (the Cleave: if its sheet passes through him anywhere from his shins to his shoulders)
  // (the Gaze: its opening blow, and each beat after it, while he stands under the eyes)
  if (gaze) gazeTold = (o) => { if ((o?.what === 'wake' || o?.what === 'pulse') && off(o.p) < gaze.foot) { harm(BOSS.gaze[o.what === 'wake' ? 0 : 1], 'gaze', facing(camera.position), 0.6); titanFight?.press?.(); } };
  // (Zeus's Spear: what the sky brings down it, by how far it was gathered and how near him it stands)
  // (planted in him, it lights him as a blow does; and what the sky brings down it is all his, as if it stood at his very feet)
  if (smite) smiteTold = (o) => { if (o?.what === 'plant' && o.onHim) { const [least, most] = BOSS.spearIn; harm(least + (most - least) * Math.min(1, Math.max(0, (o.might - 0.2) / 0.8)), 'spear', at.copy(o.p), 0.45); return; } if (o?.what !== 'strike') return; const d = o.onHim ? 0 : off(o.p), wide = 3 + 9 * o.might, [least, most] = BOSS.spear; if (d < wide) harm((least + (most - least) * Math.max(0, o.might - 0.2) / 0.8) * (1 - 0.6 * d / wide), 'spear', o.onHim ? at.copy(o.p) : facing(o.p), 1); };
  if (cleave) cleave.onCut = (c) => {
    // (his thrown sun, if the line went through it as it flew: it is cut as the line went, and the throw is over)
    titanFight?.cutSun(c);
    // (what it does to his skin is his skin's to say: wherever its sheet meets him, it is cut into him, and stays.
    //  Where along the stroke he is met is found here, on his rounded parts: the crack's front sets off from the first
    //  of them, and each is kept as a place on him that embers leave from once the front has passed it)
    const a0 = Math.min(0, c.theta), a1 = Math.max(0, c.theta), found = []; let met = null;
    for (let i = 0; i <= 56; i++) {
      const a = a0 + (a1 - a0) * i / 56, h = titanBody.ray(c.eye, seg.copy(c.e1).multiplyScalar(Math.cos(a)).addScaledVector(c.e2, Math.sin(a)).normalize(), c.reach);
      if (!h || h.part.sun) continue;
      if (met === null) met = a;
      const pin = titanBody.pin(h); pin.keep(h.normal); found.push({ pin, wait: 0.001, left: 2.4 + 1.6 * Math.random() });
    }
    titan.wounds.cut(renderer, c);
    for (const f of found) scars.push(f);
    while (scars.length > 260) scars.shift();
    const thick = 0.16 * titan.tall, lo = Math.min(0, c.theta) - 0.05, hi = Math.max(0, c.theta) + 0.05, y0 = titan.body.position.y;
    for (let k = 1; k <= 9; k++) {
      mid.set(titan.at.x, y0 + titan.tall * k / 10, titan.at.z).sub(c.eye);
      const away = mid.dot(c.n);
      if (Math.abs(away) > thick || mid.length() > c.reach + thick) continue;
      seg.copy(mid).addScaledVector(c.n, -away);
      const ang = Math.atan2(seg.dot(c.e2), seg.dot(c.e1));
      if (ang < lo - thick / Math.max(1, seg.length()) || ang > hi + thick / Math.max(1, seg.length())) continue;
      harm(c.shrine ? BOSS.shrine : BOSS.cleave, 'cleave', facing(c.eye).setY(y0 + titan.tall * k / 10), 1); return;
    }
  };
}
// (his audition: his recorded moves, one at a time, each at a speed of its own, chosen by watching: titan-audition.js)
const titanMoves = titan && !q.has('still') ? await loadMoves(titan, undefined, { world }).catch((e) => { console.warn('no titan moves:', e?.message ?? e); return null; }) : null;
// (first his standing, walking and turning alone: titan-walk.js; `&moves` is the whole audition, every move he might have)
const audition = titanMoves ? (q.has('moves') ? createAudition : createWalkTrial)({ titan, moves: titanMoves, walker, pads: !testing && !q.has('nopad'), bench: q.has('dev') || q.has('moves') }) : null;
// (his fight: so far one blow, the slam: titan-fight.js)
const titanSlam = audition && bossHud && !q.has('moves') ? createSlam({ air, scene, fx, fire }) : null;
const titanHole = titanSlam ? createStarHole({ air, scene }) : null, starDir = new THREE.Vector3();
let starOn = false, starKept = false, starFar = 1;
const titanShock = titanSlam || nightBoss ? createShock({ air, scene, fx, world, heard: (what, o) => sound?.cue(what, o) }) : null;
const titanFight = audition && bossHud && !q.has('moves') ? createFight({ titan, moves: titanMoves, trial: audition, bench: q.has('dev'), walker, hud: bossHud, fx, world, fire, ruin, crack: createCrack({ scene, air, world, fx, fire, ruin, slam: titanSlam }), slam: titanSlam, shock: titanShock, sunCut: createSunCut({ scene, air, fx, slam: titanSlam, camera }), heard: (what, o) => sound?.cue(what, o) }) : null;
if (titanFight && titanSkin) titanFight.printed = (x, y, z, yaw) => titanSkin.print(x, y, z, yaw);
// (the night wizard, as a boss: he and his fight are one thing, night-boss.js. What your spells take from him is his to say.)
const nightFight = nightBoss && other && bossHud ? createNightBoss({ renderer, scene, camera, world, air, fx, walker, other, mine: me, hud: bossHud, spells, zenith, blast, hole, smite, cleave, constellation, vermilion, earth, gaze, time, fire, ruin, shock: titanShock, levelPace: NIGHT_LEVELS[level].pace, thrift: lowDetail, touchGuard: () => touch?.guarding, heard: (what, o) => sound?.cue(what, o), begun: () => begun && !menuUp }) : null;
if (nightFight) {
  smiteTold = (o) => nightFight.spear(o); gazeTold = (o) => nightFight.gazed(o);
  const hit = bossHud.hit;
  bossHud.hit = function (amount, kind, where, floor) { const was = this.boss, slain = hit.call(this, amount, kind, where, floor); if (bout.on && was > this.boss) bout.by[kind] = (bout.by[kind] ?? 0) + was - this.boss; return slain; };
}
const nightOf = night ?? nightFight;
// (his bench: any attack again at once, him at rest, slowed, looked at from elsewhere: titan-dev.js. Only with `&dev`: its panel and its keys are not for players.)
// (his music: one piece that builds as the fight goes: music.js)
const bossTheme = (titanFight || nightFight) && !testing && !q.has('nosound') && !q.has('nomusic') ? createBossTheme(nightFight ? { ctx: () => sound?.ctx, piece: NIGHT, boost: 1.0 * (Number(q.get('music')) || 1) } : { ctx: () => sound?.ctx }) : null;
let themeOn = false, themeLife = 1;
/** After he is ended: when his theme leaves (s), when the gentle piece comes (s), and which of the title's it is. */
const AFTER = { theme: 9.5, music: 11, piece: 'evening' };
/** You have fallen: after how long the fight can be asked for again (s); how much further back and higher the eye goes (m), turned down to where you lie; how long the dark takes to come over it all, and to lift (s). */
const FELL = { again: 2.4, back: 3.4, up: 1.5, veil: 0.45, lift: 0.7 };
const fellWas = new THREE.Quaternion();
const fell = { t: -1, view: null, first: false, yaw: 0, going: -1, k: 0 };
// (where he last broke what stood in his way, and how far he has walked since)
const trodAt = new THREE.Vector3(); let trodFar = -1;
// (how loud a spell's own music is under his: a quarter of itself)
const UNDER = 0.25;
const titanDev = titanFight && q.has('dev') ? createTitanDev({ titan, fight: titanFight, hud: bossHud, walker, camera, trial: audition, pads: !testing && !q.has('nopad'), THREE }) : null;
if (titanDev) audition.pads = false;
// (a fight shows its spells in the sockets of your life: the sandbox's bar is put away)
if (versus) document.getElementById('spells').style.display = 'none';
// (the Spear thrown at the other wizard sticks in him, as in the boss; what the Gaze and the Spear tell is the fight's to judge)
if (versus) { spells.foeBody = versus.foeBody; gazeTold = (o) => versus.gazeSaid(o); smiteTold = (o) => versus.smiteSaid(o); if (gaze) gaze.last = versus.rules.gaze.last; }
// (each round begins with the bar of dashes full)
if (versus) versus.onStand = () => { hop.left = hop.most; hop.no = 0; };
if (versus) spells.versus = versus.fight;
// (in a fight neither the Explosion nor Zenith stops or slows time)
if (versus) { blast.fight = true; if (zenith) zenith.fight = true; }
// (and Zenith lets go of whoever cast it as the sun is thrown: they glide from there, as a dash ends)
if (versus && zenith) zenith.onFreed = (w) => { if (w === walker) { hop.way = [0, 0]; hop.up = 0; hop.glide = GLIDE; walker.hang = false; } else versus.freed(w); };
// (against the boss too: thrown, you are let go where you hang and glide from there, free to move, dash and cast)
if ((titanFight || nightFight) && zenith && !versus) { zenith.frees = true; zenith.onFreed = (w) => { if (w === walker) { hop.way = [0, 0]; hop.up = 0; hop.glide = GLIDE; walker.hang = false; } }; }
// The duel: you and the other wizard, by the same rules.
const duel = duelling && me && other ? createDuel({ world, air, fx, fire, scene, camera, walker, staff, me, other, sound, dom: capture ? null : renderer.domElement, view: () => third, skill: q.has('bot') ? Math.min(1, Math.max(0, Number(q.get('bot')))) : 0.2, calm: q.has('calm') || testing, asleep: q.has('asleep'), dev, set: q.get('rules') ?? 'duel' }) : null;
// (the aim playground: L in Practise. What it sets is this device's own aim help, so it is made with the duel, shut)
const aimLab = duel && !capture ? createAimLab({ rules: KIT_RULES, camera, dom: renderer.domElement, mind: () => (net?.playing ? null : duel.mind) }) : null;
// (which spells you take into a duel, on which key: the profile's Spells tab, standings.js)
const loadoutPick = duel && !capture ? createLoadoutPick({ set: (l) => { duel.loadout = l; duelHint(); }, setKeys: (k) => { duel.keys = k; duelHint(); } }) : null;
// Another player to fight, where the game is played on Patch (net.js); what the page does about it is said further down.
let onNet = null, onKept = null, afterDuel = null;
// (whether this player is signed in to Patch: null until Patch says. A guest plays every duel, and is asked to sign in,
// as guest.js tries it; a match's numbers say which way they were asked)
let signedIn = null, onSignedIn = null;
const guest = createGuest({ onSigned: () => { signedIn = true; onSignedIn?.(); } });
Promise.resolve(window.patch?.getPlayer?.()).then((p) => { signedIn = window.patch ? Boolean(p) : null; }, () => { signedIn = false; });
const net = duel ? createNet({ duel, onChange: (s) => onNet?.(s), onKept: (m, room) => onKept?.(m, room),
  // (how the match went, and in which duel: nothing about who played it, events.js)
  about: () => ({ duel_mode: MODE }),
  onEnded: () => { if (signedIn === false && !CLASSIC) guest.counted(); } }) : null;
// Which spells are cast, for the game's numbers (spell-use.js: spells_used), in each mode but Hand casting (whose
// hands_ended says it): seconds of play are counted while a game is begun, not paused, and in sight.
const spellUse = createSpellUse({
  onCast: sandboxEvents?.cast,
  mode: () => {
    if (!begun || paused || menuUp || capture || document.visibilityState === 'hidden') return null;
    if (duel) return net?.playing ? net.state.mode ?? 'friend' : 'practise';
    if (q.has('hands') || !spells) return null;
    return q.has('boss') ? 'boss' : q.has('versus') ? 'versus' : 'sandbox';
  },
});
let mobileCasts = 0, mobileFrames = 0, mobileFps = 0, mobileSample = 0, mobileFrom = 0;
if (spells) spells.used = (k) => { spellUse.cast(k); mobileCasts++; };
if (duel) duel.used = (k) => spellUse.cast(k);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') spellUse.said('hidden'); });
addEventListener('pagehide', () => spellUse.said('left'));
if (sandboxEvents) addEventListener('pagehide', e => { if (!e.persisted) sandboxEvents.end('pagehide'); });
/** A way in chosen on the title: said; and the first of the tab's, with how long after the page began (first_play). */
function modeChosen(mode, sandbox_map) {
  const phone = mobileDevice && (mode === 'sandbox' || mode === 'boss') ? { mobile: true } : {};
  track('mode_chosen', { mode, sandbox_map, ...phone });
  try { if (sessionStorage.getItem('small-magic.played')) return; sessionStorage.setItem('small-magic.played', '1'); } catch { return; }
  track('first_play', { seconds: secs(performance.now() / 1000), mode, sandbox_map, ...phone });
}
// (what the keys do in a duel, as your loadout has them: as made, the words it always had)
const SLOT_WORDS = { spear: (k) => `hold ${k}: leap with Zeus's Spear, let go to throw`, chains: (k) => `${k}: Chains, at the rival you look at`, gaze: (k) => `hold ${k}: the Gaze, where you look`, shield: (k) => `hold ${k}: the Great Shield, let go to throw it`, earth: (k) => `hold ${k}: Earth, look over the ground; let go for its dragons`, ward: (k) => `${k}: ward`, singularity: (k) => `hold ${k}: a Singularity where you look, let go to burst it`, blue: (k) => `hold ${k}: Blue, lead it, let go to burst it`, fire: (k) => `hold ${k}: a fireball, let go to throw`, blast: (k) => `${k}: an explosion where you look`, frost: (k) => `hold ${k}: frost where you look`, wall: (k) => `${k}: a wall` };
const SLOT_ROWS = { spear: (k) => [`${k}${k === 'Q' ? ' or the wheel' : ''}, held`, "Zeus's Spear: you leap; let go to throw"], chains: (k) => [k, 'Chains, at the rival you look at'], cleave: (k) => [`${k}, then left button`, 'Cleave: click, move, click to cut (or drag)'], con: (k) => [`${k}, then left button`, 'Constellation: click, circle, click to fire (or drag)'], gaze: (k) => [`${k}, held`, 'Gaze: eyes open where you look'], shield: (k) => [`${k}, held`, 'Great Shield: let go to throw it back'], earth: (k) => [`${k}, held`, 'Earth: look over the ground, let go for dragons'], ward: (k) => [k, 'Ward'], singularity: (k) => [`${k}, held`, 'Singularity: it pulls him in; let go to burst it'], blue: (k) => [`${k}, held`, 'Blue: lead the star; let go to burst it'], fire: (k) => [`${k}, held`, 'Fireball: let go to throw'], blast: (k) => [k, 'Explosion, where you look'], frost: (k) => [`${k}, held`, 'Frost, where you look'], wall: (k) => [k, 'Wall'] };
const RIGHT_SLOT = SLOTS.findIndex((s) => s.mouse === 2), ORDER = [RIGHT_SLOT, ...SLOTS.map((_, i) => i).filter((i) => i !== RIGHT_SLOT)];
// (each slot by the key the player has it on: duel-loadout.js `keyWord`)
const slotKey = (i) => keyWord((duel?.keys ?? KEYS_MADE)[i]);
const duelRows = () => { const l = duel?.loadout ?? MADE; return ORDER.map((i) => SLOT_ROWS[l[i]](slotKey(i))); };
function duelHint() {
  if (!duel) return;
  document.getElementById('spells').hidden = true; const h = document.getElementById('hint'); if (!h) return;
  // (Classic: its own spells, always the same)
  if (CLASSIC) { h.innerHTML = `WASD move &middot; Space jumps, again in the air &middot; Shift dashes, upward with Space<br>Left button: tap for lightning, hold for fire &middot; Right button: ward &middot; Q: an explosion &middot; hold E: frost &middot; F: a wall${dev ? ' &middot; T calms or stills the rival' : ''} &middot; V changes the view &middot; P pauses &middot; H hides this`; return; }
  const l = duel.loadout, made = l.join() === MADE.join() && duel.keys.join() === KEYS_MADE.join(), held = ORDER.map((i) => [l[i], slotKey(i)]);
  const taken = held.filter(([k]) => k === 'cleave' || k === 'con').map(([k, key]) => `${key} ${k === 'cleave' ? 'a Cleave' : 'a Constellation'}`), rest = held.filter(([k]) => SLOT_WORDS[k]).map(([k, key]) => SLOT_WORDS[k](key));
  if (made) h.innerHTML = `WASD move &middot; Space jumps, again in the air &middot; Shift dashes, upward with Space<br>Left button: Vermilion &middot; Right button: ward &middot; hold Q: leap with Zeus's Spear, let go to throw &middot; E: Chains, at the rival you look at<br>1 takes up a Cleave, 2 a Constellation: click to begin it and click to cast, or drag it${dev ? ' &middot; T calms or stills the rival' : ''} &middot; V changes the view &middot; P pauses &middot; H hides this${dev ? '<br>5 6 7 8 9 0 change the rules' : ''}`;
  else h.innerHTML = `WASD move &middot; Space jumps, again in the air &middot; Shift dashes, upward with Space<br>Left button: Vermilion${rest.map((r) => ` &middot; ${r}`).join('')}${taken.length ? `<br>${taken.join(', ')} taken up: click to begin it and click to cast, or drag it` : ''}${dev ? ' &middot; T calms or stills the rival' : ''} &middot; V changes the view &middot; P pauses &middot; H hides this`;
  // (in an Arena practice, Tab is the Duel loadout: said where the rest is)
  if (loadoutPick && !duel.net) h.innerHTML = h.innerHTML.replace('V changes the view', 'Tab: Duel loadout &middot; V changes the view');
}
duelHint();

// The one clock. Everything that moves is a function of it; `pace` is how fast it runs (1 as a rule).
const clock = { pace: 1 };
let touchActive = touchMode, device = mobileUI ? 'touch' : 'keys';
let padCast = false, touch = null, touchMenu = null, chargeProgress = 0;
function syncTouch() {
  if (!touch) return;
  const visible = touchActive && begun && !paused && !titled && !menuUp && !deaf && !book?.shown && !document.hidden;
  mobileSession?.setPlaying(begun && !paused && !titled && !menuUp && !document.hidden);
  const result = visible && bossHud ? touchOutcome() : '';
  touchMenu.update(visible, chargeProgress, result);
  touch.setActive(visible && !result && !touchMenu.open);
  touch.setCharge(chargeProgress);
}
const stared = { base: null, rise: 0, view: null }, gazeFocus = new THREE.Vector3(), smiteTip = new THREE.Vector3(), smiteGrip = new THREE.Vector3();
let free = null;
let shaking = 0;
let cine = false;
// (how much of what is done to the whole view is kept, for those who find it a lot: Settings' Screen shake and
// Flashes. `shake`: so many times the eye's shaking, 0 none. `soft`: the view goes less white, blazes less, and
// its instants of ink are laid half over the picture and not in its place. `?shake=`, `?flashes=soft`: for trying.)
const SHAKES = { full: 1, less: 0.4, off: 0 }, SOFT = { white: 0.3, blaze: 0.5, ink: 0.55 };
const feel = { shake: q.has('shake') ? Math.max(0, Math.min(1, Number(q.get('shake')) || 0)) : 1, soft: q.get('flashes') === 'soft' };
const blastAt = new THREE.Vector3(), behind = new THREE.Vector3(), anchor = new THREE.Vector3(), eyeAt = { position: new THREE.Vector3() };
// The sandbox put back as it was: the buildings raised again, every tree standing, the ground unburnt and unfrozen,
// the earth untorn, no fire anywhere, nothing in the air. Whoever plays stays where they stand. (R, or the top button held.)
const state0 = world.state.data.slice(), woods0 = world.trees.map((t) => (t ? [t.burnt ?? 0, t.frost ?? 0] : null));
const resetTip = document.getElementById('reset-tip');
if (resetTip) resetTip.hidden = Boolean(duel) || !spells || capture || (Boolean(bossHud) && !dev);
// (and under it, what holds the book of spells open; where there is neither, the frame rate stands in their place)
const mapTip = document.getElementById('map-tip');
if (mapTip) mapTip.hidden = !SANDBOX || !spells || capture || testing;
const bookTip = document.getElementById('book-tip');
// (cast by hand the book stays shut, and its line and its key are the page of controls': `handsControls`)
if (bookTip) bookTip.hidden = Boolean(duel) || !spells || capture || q.has('versus');
// (in the Arena, practising: the same corner says Tab opens the Duel loadout; not against another player, nor in Classic)
const loadoutTip = () => Boolean(duel) && !CLASSIC && !capture && Boolean(loadoutPick);
if (bookTip && loadoutTip()) { bookTip.style.top = '15vh'; bookTip.querySelector('.w').textContent = 'Duel loadout'; bookTip.querySelector('.k').innerHTML = '<span class="pb pill">Tab</span>'; let tipNet = false; setInterval(() => { const on = Boolean(duel.net); bookTip.hidden = on || !loadoutTip(); if (on !== tipNet) { tipNet = on; duelHint(); } }, 300); }
let handsControls = null, handsShutAt = -1e9;
if (fps.el && (duel || !spells)) fps.el.style.top = '3.6vh';
const wideQ = new THREE.Quaternion(), wideM = new THREE.Matrix4();
let boomRoom = 1;
function resetMeadow(asked = false) {
  if (!spells || duel) return;
  // (with another player the meadow is put back only as a round begins, on both pages: never by hand)
  if (versusNet?.playing && asked !== true) return;
  if (resetTip) { resetTip.classList.add('done'); setTimeout(() => resetTip.classList.remove('done'), 450); }
  // Bellwater restores its geometry immediately. Establish the new baseline
  // within the spell book's 0.4 s reset cooldown. A 2.5 s blank here used to
  // absorb a quick Cleave into the baseline, leaving it impossible to rewind.
  if (vale) { time.forget(.25, true); bind?.clear(); }
  spells.reset();
  versus?.reset();
  if (!vale) time.forget();
  // (the ground first, filled where it was dug: then what stands on it is put back)
  world.unbare(0);
  world.woods?.reset();
  rift?.restore();
  world.hills?.reset();
  world.unboil?.();
  ruin?.reset();
  vale?.reset();
  fire.reset();
  world.state.data.set(state0); world.state.touch();
  world.trees.forEach((t, i) => { if (!t || !woods0[i]) return; t.burnt = woods0[i][0]; t.frost = woods0[i][1]; t.burning = 0; t.warm = 0; t.shake = 0; world.treeChanged(t); });
  if (vale) { fx.clear(); vale.restoreTarget?.(); }
}
/** He is beaten: when how long it took is written (s after), when what can be done next is; and where the best is kept. */
const WON = { time: 4.4, ask: 7, kept: 'small-magic.boss.sun' };
// Match the keyboard and controller retry windows, including the fade back in.
function touchOutcome() {
  if (fell.going >= 0) return 'waiting';
  if (bossHud.you <= 0) return fell.t > FELL.again ? 'fell' : 'waiting';
  if (bossHud.boss <= 0) return (titanFight ?? nightFight)?.ending > WON.ask ? 'won' : 'waiting';
  return '';
}
/** Where the best time at a level is kept (the hardest's is where the only one was, for it was won in that fight). */
const keptAt = (l) => (nightBoss ? NIGHT_BOSS.kept : WON.kept) + (l === 'hard' ? '' : `.${l}`);
/**
 * A fair win's time, to Patch (stats.json: `boss-<level>` for Hyperion and `boss-night-<level>` for Erebus, and its `-week` and `-day`): each keeps the quickest, for the
 * boards of today, this week and all time. Signed out, or away from Patch, it is kept on this device alone.
 */
function keepTime(l, t) {
  const p = window.patch, v = Math.round(t * 10) / 10, B = nightBoss ? `boss-${NIGHT_BOSS.id}` : 'boss';
  if (!p?.score || !(v > 0)) return;
  Promise.all(['', '-week', '-day'].map((w) => p.score(`${B}-${l}${w}`, v)))
    .then(async ([best]) => {
      onTimeKept?.(WON.time + 3.5);
      // (what is written under the time, once Patch has it: a best of all yours, or your best, and where today's board
      // has this one. A board's page can be some seconds old, so the place is counted from it, leaving you out of it)
      const day = await p.leaderboard(`${B}-${l}-day`, { limit: 100 }).catch(() => null), me = await p.getPlayer().catch(() => null);
      const ahead = (day?.entries ?? []).filter((e) => e.player?.id !== me?.id && e.value < v).length;
      if (wonIn < 0 || Math.round(wonIn * 10) / 10 !== v) return;
      wonSay = `${timeOf(v)}<small>${best >= v ? 'New best' : `Best ${timeOf(best)}`} &middot; #${ahead + 1} today</small>${ahead < 3 ? `<span class="crown">${emblem('dayCrown', { place: ahead + 1 })}<span>Today's ${PLACES[ahead + 1][0].toLowerCase()} crown is yours</span></span>` : ''}`;
    })
    .catch(() => { /* a guest, or Patch away: what the device keeps is said */ });
}
/** Told when a time has been kept by Patch (with how long until its end has had its say), so the Stats page reads again. */
let onTimeKept = null;
let fought = 0, wonIn = -1, wonSay = '', wonAsk = '<span class="pb pill">R</span><span>Fight again</span><i></i><span class="pb pill">Esc</span><span>Leave</span>';
/** The meadow is asked for again: over a beaten boss, that is the fight again, once it is offered (so a key still held from the fight does not take the win's time away); while he stands it is not to be had (but with ?dev). */
function askReset() { if (bossHud && bossHud.boss <= 0) { if (fell.going < 0 && ((titanFight ?? nightFight)?.ending ?? Infinity) > WON.ask) fell.going = 0; } else if (!bossHud || dev) resetMeadow(); }
// A boss fight, for the game's numbers (events.js): said as it begins, and once as it ends, with what it came to. It
// begins as play does, and again with each fight had again; it ends as he is beaten, as you fall, or as it is left
// (to the title, or the page shut) with neither.
const bout = { on: false, by: {} };
const bossDevice = () => touchBoss && mobileDevice
  ? { mobile: true, controls: device, quality_level: grade.name }
  : desktopPerformance ? { quality_level: grade.name } : {};
function boutBegins() {
  if (!bossHud || bout.on) return;
  bout.on = true; bout.by = {};
  track('boss_started', { ...bossDevice(), boss: nightBoss ? 'night' : 'hyperion', level, practice: bossHud.practice });
}
function boutEnds(result, by = null) {
  if (!bout.on) return;
  bout.on = false;
  const pc = (v) => Math.round(100 * Math.min(1, Math.max(0, v)));
  track('boss_ended', { ...bossDevice(), boss: nightBoss ? 'night' : 'hyperion', level, practice: bossHud.practice, result, seconds: secs(fought), boss_life_left: pc(bossHud.boss / (nightBoss ? NIGHT_BOSS.health : BOSS.health)), your_life_left: pc(bossHud.you / 100), killed_by: result === 'fell' ? by ?? 'unknown' : null, top_spells: topOf(bout.by), stage: (nightBoss ? nightFight : titanFight)?.reached ?? null });
}
if (bossHud) addEventListener('pagehide', () => boutEnds('left'));
/** The boss's fight from its beginning: the meadow as it was, both whole, you where you began and he where he stood. */
function fightAgain() {
  boutEnds('left');
  // (every spell is ready again, and none of the fight before is still in the air)
  spells.rested(); constellation?.clear();
  resetMeadow(true); fought = 0; wonIn = -1; wonSay = '';
  bossHud.reset();
  const s = world.start, far = Number(q.get('far') ?? 52);
  walker.place(s.x, s.z, s.yaw); walker.aloft = null; walker.hang = false; hop.way = [0, 0]; hop.up = 0; hop.left = hop.most;
  titan?.place(s.x + Math.sin(s.yaw) * far, s.z + Math.cos(s.yaw) * far, s.yaw + Math.PI); nightFight?.reset();
  heat = heatAt ?? 0; world.heat?.(heat);
  if (begun) boutBegins();
}
// The sandbox has the duel's dash: the same bound on a gust, as far and as fast (duel.js, RULES.dash), upward with a
// jump held, and one to spend at a time. Shift, or the right one of a pad's four. It has no medallion: it is not a spell.
// (In a fight it is pmar's: no wait, and it lets him go into a glide: as it sets him down he is lifted a little and
// comes down slowly, carried on along the way it went, for GLIDE seconds or until he lands.)
const hop = { t: 0, way: [0, 0], up: 0, far: 0, wait: 0, since: 9, glide: 0, left: DASHES.most, most: DASHES.most, rest: 0, no: 0, asked: false }, HOP_COLOUR = [0.75, 0.95, 1], GLIDE = 1.4;
// The drop: in the air, Q (or a pad's left stick pressed in) is a dash straight down: as far and as fast as the dash
// straight up, with its runes, its ribbon and its sound. It spends one of the bar's dashes, where there is a bar: with
// none left the bar says so, and the sun's caster is let go all the same, to fall. Where it runs out above the
// ground he goes on down from there, and does not glide. Out of a glide, out of the fall after a leap, and out of the
// hang after the sun is thrown. Not while a spell holds him up to be cast.
// (keep: it does not ease below this, m/s, and leaves him going down this fast: the dash upward's speed, taken evenly)
const DROP = { keep: RULES.dash.up / RULES.dash.takes }; let dropping = false;
function dropOn(dt, inp) {
  // (the boss's fight: Space in the air, or a pad's jump, is the dash upward, with the stick's way if it is held; it
  // is not also the jump in the air, which that fight no longer has)
  inp.rise = false;
  if ((titan || nightFight) && bossHud && inp.jump && !walker.grounded && walker.aloft == null) { inp.rise = true; inp.jump = false; }
  // (another dash taken out of it: it is that dash's now)
  if (dropping && hop.t > 0 && hop.up >= 0) dropping = false;
  if (dropping && hop.t <= 0 && (walker.grounded || walker.aloft != null || inp.jump)) {
    // (down: the dust of it, out over the ground)
    if (walker.grounded) { const f = walker.feet; for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283 + fx.rnd(0.2), sp = 4 + 5 * Math.random(); fx.spawn({ kind: 2, x: f.x + Math.cos(a) * 0.5, y: f.y + 0.25, z: f.z + Math.sin(a) * 0.5, vx: Math.cos(a) * sp, vy: 0.6 + 1.4 * Math.random(), vz: Math.sin(a) * sp, life: 0.7 + 0.6 * Math.random(), size: [0.6, 2.6], colour: [0.5, 0.52, 0.56], alpha: 0.28, drag: 1.6 }); } }
    dropping = false;
  }
  const casting = Boolean(gaze?.lifts) || Boolean(smite?.lifts) || ['form', 'rise', 'aloft'].includes(zenith?.phase) || Boolean(doom?.locked) || Boolean(giant?.locked) || Boolean(cleave?.locked);
  if (inp.drop && !walker.grounded && !casting && !paused && hop.t <= 0) {
    zenith?.letDown?.();
    const barred = Boolean(bossHud) || Boolean(versus);
    if (barred && hop.left < 1) hop.no = 0.35;
    else if (walker.aloft == null) {
      if (barred) { hop.left -= 1; hop.rest = DASHES.rest; }
      dropping = true; hop.up = -1; hop.way = [0, 0]; hop.far = RULES.dash.up; hop.t = RULES.dash.takes; hop.glide = 0;
      // (where he left: the dash's ring of runes, in the air)
      const f = walker.feet;
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; fx.spawn({ kind: 7, x: f.x + Math.cos(a) * 0.7, y: f.y + 0.25, z: f.z + Math.sin(a) * 0.7, vx: Math.cos(a) * 1.5, vy: 0.8, vz: Math.sin(a) * 1.5, life: 0.5, size: [0.2, 0.3], colour: HOP_COLOUR }); }
      sound?.cue('windThrow', { charge: 0 });
    }
  }
}
// (the fight's dash is the boss's sandbox's too: he is so big that the air is the only way round him)
const flying = () => Boolean(versus) || Boolean(titan) || nightBoss;
// (but against the boss it does not end in the fight's glide: along the ground it does not ease below the speed he
// keeps from it, so that it hands him on without a check, and in the air he falls from it at once. To stay up is
// another dash, out of the bar.)
const falls = () => (Boolean(titan) || nightBoss) && !versus;
function gustOn(dt, inp) {
  const D = RULES.dash, barred = Boolean(bossHud) || Boolean(versus);
  hop.wait = Math.max(0, hop.wait - dt);
  // (the boss's bar of dashes: it comes back after a short rest from the last one, on the ground and, slower, in the air; asked for with none left, it is shown that there is none)
  if (barred) {
    hop.rest = Math.max(0, hop.rest - dt);
    if (hop.t <= 0 && hop.rest <= 0) hop.left = Math.min(DASHES.most, hop.left + (DASHES.most / (walker.grounded ? DASHES.fill : DASHES.air)) * dt);
    hop.no = Math.max(0, hop.no - dt);
    if ((inp.dash || inp.rise) && !hop.asked && hop.t <= 0 && hop.left < 1 && !paused) hop.no = 0.35;
    hop.asked = Boolean(inp.dash || inp.rise);
  }
  if ((inp.dash || inp.rise) && hop.t <= 0 && hop.wait <= 0 && !paused && (!barred || hop.left >= 1)) {
    if (barred) { hop.left -= 1; hop.rest = DASHES.rest; }
    const sy = Math.sin(walker.yaw), cy = Math.cos(walker.yaw), x = inp.move.y * sy - inp.move.x * cy, z = inp.move.y * cy + inp.move.x * sy, l = Math.hypot(x, z);
    if (inp.jumpHeld || inp.rise) { hop.up = l > 0.1 ? 0.87 : 1; hop.way = l > 0.1 ? [(x / l) * 0.5, (z / l) * 0.5] : [0, 0]; hop.far = D.up; }
    else { hop.up = 0; hop.way = l > 0.1 ? [x / l, z / l] : [sy, cy]; hop.far = D.far; }
    hop.t = D.takes; hop.wait = flying() ? 0 : D.every; hop.glide = 0;
    // (where he left: a ring of runes, and the grass's leaves thrown up)
    const f = walker.feet;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; fx.spawn({ kind: 7, x: f.x + Math.cos(a) * 0.7, y: f.y + 0.25, z: f.z + Math.sin(a) * 0.7, vx: Math.cos(a) * 1.5, vy: 0.8, vz: Math.sin(a) * 1.5, life: 0.5, size: [0.2, 0.3], colour: HOP_COLOUR }); }
    for (let i = 0; i < 14; i++) fx.spawn({ kind: 4, x: f.x + fx.rnd(0.5), y: f.y + 0.2, z: f.z + fx.rnd(0.5), vx: -hop.way[0] * 3 + fx.rnd(2), vy: 2 + 2 * Math.random(), vz: -hop.way[1] * 3 + fx.rnd(2), life: 0.9 + 0.6 * Math.random(), size: [0.07, 0.07], colour: [0.36, 0.7, 0.24], grav: -6, drag: 1, spin: fx.rnd(8) });
    sound?.cue('windThrow', { charge: 0 });
  }
  if (hop.t > 0) {
    // (fastest as it takes him, easing as it sets him down; he does not fall while it has him)
    const down = hop.up < 0, eased = (hop.far / D.takes) * 3 * (hop.t / D.takes) ** 2, sp = down ? Math.max(eased, DROP.keep) : falls() && hop.up === 0 ? Math.max(eased, D.carry) : eased, f = walker.feet;
    walker.shove(hop.way[0] * sp * dt, hop.way[1] * sp * dt);
    const roof = vale && hop.up > 0 ? (world.ceiling(f.x, f.z, f.y) ?? Infinity) : Infinity;
    f.y += Math.min(hop.up * sp * dt, Math.max(0, roof - 1.82 - f.y)); walker.vel.y = 0; walker.hang = true;
    if (hop.up > 0) walker.grounded = false;
    // (the gust he rides is seen: a ribbon of light and moving air where he has just been)
    for (let q = Math.max(2, sp * dt * 7); q > 0; q--) {
      const back = Math.random() * sp * dt, x = f.x - hop.way[0] * back, z = f.z - hop.way[1] * back, y = f.y + 0.25 + 1.5 * Math.random() + (down ? back : 0);
      fx.spawn({ kind: 3, x: x + fx.rnd(0.25), y, z: z + fx.rnd(0.25), vx: hop.way[0] * 2 + fx.rnd(0.6), vy: fx.rnd(0.6) - (down ? 2 : 0), vz: hop.way[1] * 2 + fx.rnd(0.6), life: 0.45 + 0.4 * Math.random(), size: [0.14, 0.03], colour: HOP_COLOUR });
      if (q % 2 < 1) fx.spawn({ kind: 5, x: down ? x + fx.rnd(0.3) : x, y, z: down ? z + fx.rnd(0.3) : z, vx: hop.way[0] * 20, vy: down ? -20 : 0, vz: hop.way[1] * 20, life: 0.22 + 0.15 * Math.random(), size: [0.016, 0.016], colour: [0.92, 1, 0.96], alpha: 0.6, rot: 30 + 30 * Math.random() });
    }
    fx.spawn({ kind: 6, x: f.x, y: f.y + 1.0, z: f.z, life: 0.32, size: [1.5, 0.5], colour: HOP_COLOUR, alpha: 0.22 });
    // (downward, the ground is the end of it: he is set on it there, whatever is left of the dash)
    if (down) { const g = (world.walk ?? world.ground)(f.x, f.z, f.y + sp * dt); if (f.y <= g) { f.y = g; walker.grounded = true; walker.landed = 1; walker.hang = false; hop.t = 0; } }
  }
  const rode = hop.t; hop.t = Math.max(0, hop.t - dt);
  // (as it sets him down he keeps some of its speed: a jump made then goes far)
  if (rode > 0 && hop.t <= 0 && hop.up < 0) { walker.vel.y = -DROP.keep; walker.grounded = false; walker.hang = false; }
  else if (rode > 0 && hop.t <= 0) { walker.vel.x += hop.way[0] * D.carry; walker.vel.z += hop.way[1] * D.carry; if (flying() && !falls()) { walker.vel.y = hop.up > 0 ? 2.2 : 1.8; walker.grounded = false; hop.glide = GLIDE; } else if (hop.up > 0) walker.vel.y = 2; walker.hang = false; }
  // the glide: down slowly, on along the way the dash went, the push dying away; it ends as he lands
  if (hop.glide > 0) {
    hop.glide = Math.max(0, hop.glide - dt);
    if (walker.grounded && hop.glide < GLIDE - 0.15) hop.glide = 0;
    else {
      const k = hop.glide / GLIDE, f = walker.feet;
      walker.vel.y = Math.max(walker.vel.y, -1.4 - 1.2 * (1 - k));
      walker.shove(hop.way[0] * 7 * k * dt, hop.way[1] * 7 * k * dt);
      if (Math.random() < 30 * dt) fx.spawn({ kind: 5, x: f.x + fx.rnd(0.4), y: f.y + 0.4 + 1.2 * Math.random(), z: f.z + fx.rnd(0.4), vx: -hop.way[0] * 6, vy: 0.4, vz: -hop.way[1] * 6, life: 0.4, size: [0.014, 0.014], colour: [0.92, 1, 0.96], alpha: 0.5, rot: 30 + 30 * Math.random() });
    }
  }
  hop.since = hop.t > 0 ? 0 : hop.since + dt;
}
// Hand casting (hands.js): spells cast with a hand held up to the camera. It is the title's Hands, which is the
// sandbox with ?hands in the address (?hands=fake has no camera, for trying the rest): a camera never comes on by
// itself anywhere else.
// From the sandbox's cover it begins: the cover says what it is, and the camera is asked for when they begin.
const handsFirst = q.has('hands') && q.get('hands') !== 'fake' && q.has('sandbox') && !testing;
let hands = null, handsComing = false, handArm = null;
/** Turns it on or off. Turning it on gives a promise of why it could not be (`refused`, `none`, `busy`, `tracker`, `failed`), or of nothing when it is on. */
function handCasting(on) {
  if (!on) { handsSaid('left'); hands?.stop(); hands = lab.hands = null; if (spells) spellsBar.select(spells.selected); return; }
  if (hands || handsComing || !spells || duelling) return Promise.resolve(hands ? null : 'failed');
  handsComing = true;
  const asked = performance.now();
  if (!q.has('plainhand') && wizards?.arm) handArm ??= wizards.arm();
  return import('./hands.js').then((m) => m.createHands({ camera, spells, cleave, scene, air, first: () => { third = false; }, limb: handArm, cleaveAt: SPELLS.findIndex((sp) => sp.key === 'cleave'), smiteAt: SPELLS.findIndex((sp) => sp.key === 'smite'), blastAt: SPELLS.findIndex((sp) => sp.key === 'explosion'), sunAt: SPELLS.findIndex((sp) => sp.key === 'zenith'), redAt: SPELLS.findIndex((sp) => sp.key === 'vermilion'), gazeAt: SPELLS.findIndex((sp) => sp.key === 'gaze'), gaze, walker, ground: world.ground, behind: () => { if (me) third = true; }, fake: q.get('hands') === 'fake', cpu: q.has('handscpu'), cam: q.get('cam') ?? '', log: q.has('handslog') }))
    .then((h) => { hands = lab.hands = h; return null; }).catch((e) => { console.warn('no hands:', e); return e?.hands ?? 'failed'; })
    .then((why) => { track('hands_started', { result: why ?? 'on', seconds: secs((performance.now() - asked) / 1000), gpu: why ? null : hands?.gpu }); return why; })
    .finally(() => { handsComing = false; });
}
// What was cast by hand since it was last said. Patch's play page sends what it has heard when its tab goes out of
// sight or is closed, and what the game says while the tab is closing comes too late to be sent: so it is said as
// it goes. While the hands are on (`still`): after a minute of them with anything cast or put away in it, or after
// two minutes of them with nothing; no more than HANDS_STILLS of those a page (Patch keeps 200 events a play). When
// the page goes out of sight (`hidden`). When the hands are put away or the game is left (`left`), and, last, when
// the page is left with any of it still unsaid (`left`). Each says only its own span, so that they add up; one with
// nothing in it is not said; and but for the last, they are a minute apart at least.
const HANDS_STILLS = 120;
let handsSaidAt = -1e9, handsStills = 0;
function handsSaid(why) {
  if (!hands) return;
  const now = performance.now();
  if (why !== 'left' && now - handsSaidAt < 60000) return;
  if (why === 'still' && handsStills >= HANDS_STILLS) return;
  const was = hands.sent ?? { seconds: 0, tally: {} }, tally = {};
  const on = hands.seconds - was.seconds;
  if (why === 'still' && on < 60) return;
  for (const k of Object.keys(hands.tally)) tally[k] = hands.tally[k] - (was.tally[k] ?? 0);
  const any = Object.values(tally).some((n) => n > 0), seconds = secs(on);
  if (why === 'still' && !any && on < 120) return;
  if (!seconds && !any) return;
  if (why === 'still') handsStills++;
  hands.sent = { seconds: hands.seconds, tally: { ...hands.tally } };
  handsSaidAt = now;
  const { put_away, ...cast } = tally;
  track('hands_ended', { seconds, ...cast, put_away, top_spells: topOf(cast), why });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') handsSaid('hidden'); });
addEventListener('pagehide', () => handsSaid('left'));
const inkFwd = new THREE.Vector3(), inkTo = new THREE.Vector3();
if (vale) {
  const { setupSandbox } = await import('./vale/sandbox.js');
  setupSandbox(vale, { drill, other, onTravel() {
    free = null;
    Object.assign(hop, { t: 0, up: 0, far: 0, wait: 0, since: 9, glide: 0, left: hop.most, rest: 0, no: 0, asked: false });
    spells?.release(true);
    padCast = false;
    input.pressed.clear();
  } });
}
function tick(dt, primeView = false) {
  vale?.perf.begin();
  dt = Math.min(dt, 1 / 20);
  // (a blast all but stops time for the instant it lands)
  // (and the spell of time stops it, and winds it back)
  // (and the Cleave stops it for its instant)
  // (and the book of spells all but stops it for as long as it is up)
  // (in the arena nothing a spell does slows the world: the other player's page would not be slowed with it)
  const pace = versus ? clock.pace * time.pace * (book?.pace ?? 1) : clock.pace * blast.pace * hole.pace * time.pace * (cleave?.pace ?? 1) * (giant?.pace ?? 1) * (gather?.pace ?? 1) * (lodestar?.pace ?? 1) * (zenith?.pace ?? 1) * (nadir?.pace ?? 1) * (doom?.pace ?? 1) * (gaze?.pace ?? 1) * (smite?.pace ?? 1) * (book?.pace ?? 1) * (titanSlam?.pace ?? 1) * (nightFight?.pace ?? 1), back = time.back;
  // (a singularity opens the eye wider)
  const fovNow = world.fov + (rift?.fov??0) + hole.fov + (gaze?.fov ?? 0) + (smite?.fov ?? 0) + (gather?.fov ?? 0) + (red?.fov ?? 0) + (purple?.fov ?? 0) + (lodestar?.fov ?? 0) + (zenith?.fov ?? 0) + (nadir?.fov ?? 0) + (titanShock?.fov ?? 0) + (titanFight?.zoom ?? 0) + (nightFight?.zoom ?? 0) + (doom?.fov ?? 0) + (domain?.fov ?? 0) + (duel?.fov ?? 0) + (cleave?.fov ?? 0) + (giant?.fov ?? 0) + (constellation?.fov ?? 0) + (duel ? 0 : 9 * Math.sin(Math.PI * Math.min(1, hop.t / RULES.dash.takes)));
  if (Math.abs(camera.fov - fovNow) > 0.01) { camera.fov = fovNow; camera.updateProjectionMatrix(); }
  air.uniforms.uNow.value += dt * pace - dt * back;
  input.airborne = !walker.grounded && Boolean(spells) && !duel && !versus;
  syncTouch();
  const inp = input.read(dt);
  hands?.update(dt);
  spellUse.tick();
  if (hands) handsSaid('still');
  // (Hands: no spell is chosen but by what the hand does)
  // (cast by hand: the pad's trigger casts nothing, and the book of spells stays shut)
  if (hands) { if (inp.bookHit && handsControls) setTimeout(handsControls, 0); inp.spell = 0; inp.cast = null; inp.book = inp.bookHit = false; }
  if (deaf) { inp.move.x = inp.move.y = 0; inp.look.x = inp.look.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.cast = null; inp.spell = 0; inp.zoom = 0; inp.duel = null; inp.view = false; inp.book = inp.bookHit = false; }
  if (inp.view && me) third = !third;
  // (a Cleave or a Constellation being drawn in a duel: the mouse moves its brush, and the view holds)
  if (duel?.steer(inp.look.x, inp.look.y)) { inp.look.x = 0; inp.look.y = 0; }
  duel?.shape(inp);
  // (the book of spells: while it is up the mouse moves its point of light and the view holds still, and nothing is
  // cast under it. It does not break in on a spell that has the look to itself. What it gives back is in hand.)
  if (book && spells) {
    const kept = Boolean(cleave?.locked || giant?.locked || (zenith?.locked && versus?.fight.sunBy() !== 'foe') || nadir?.locked || doom?.locked), up = book.shown;
    takeUp(book.hold(false, Boolean(inp.bookHit) && !kept, spells.selected, dt));
    // (its wheel of keys: held up by the right button of the mouse)
    if (!book.shown) wheelHeld = false;
    takeUp(book.wheel(wheelHeld));
    // (and a pad: steps through it, takes up, asks which key, shuts it; the shoulders turn its leaves. Not in the
    // frame it was opened in: what opened it is not also a step in it)
    if (up && book.shown) takeUp(book.pad({ nav: inp.nav, ok: inp.ok, back: inp.back, alt: inp.alt, leaf: inp.cast !== null ? inp.spell : 0 }));
    // (The frame it is put away in is the book's still: nothing is jumped, dashed or cast by what put it away. And
    // a button of a pad still down then is nothing until it has been let go.)
    if (up && !book.shown) { inp.jump = false; inp.dash = false; if (inp.cast !== null) inp.cast = false; if (inp.ok || inp.back || inp.alt) input.hush = true; }
    if (book.steer(inp.mouse?.x ?? 0, inp.mouse?.y ?? 0, null, dt)) { inp.look.x = 0; inp.look.y = 0; inp.jump = false; inp.dash = false; inp.strafe = false; inp.spell = 0; inp.zoom = 0; if (inp.cast !== null) { inp.cast = false; inp.move.x = 0; inp.move.y = 0; } spells.release(); }
    book.update(dt, touchBoss && touchMenu?.open);
  }
  if (inp.cast !== null && spells) { if (inp.cast !== padCast) { padCast = inp.cast; if (padCast) spells.press(); else spells.release(); } if (inp.pick && domain?.phase === 'choose') domain.choose(inp.pick < 0 ? 0 : 1); if (inp.spell) { if (domain?.phase === 'choose') domain.choose(inp.spell < 0 ? 0 : 1); else spells.step(inp.spell); } }
  if (inp.any) sound?.wake();
  if (inp.reset && !deaf) askReset();
  if (resetTip && !resetTip.hidden) resetTip.style.setProperty('--g', inp.resetHold ?? 0);
  // (while the Cleave is drawn the look moves its brush, and the view holds still)
  // (and while its brush is out he stands where he is; the right button, or a pad's left trigger, puts it away)
  if (cleave?.locked && inp.strafe) cleave.cancel();
  // (and the Gaze's mark the same)
  if (spells?.spotting && inp.strafe) spells.cancelSpot();
  if (cleave?.steer(inp.look.x, inp.look.y)) { inp.look.x = 0; inp.look.y = 0; inp.move.x = 0; inp.move.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.dash = false; inp.spell = 0; }
  if (diveTip) { const ask = nadir?.ask ?? null; diveTip.hidden = !ask; if (ask && diveTip.dataset.say !== diveSay[ask]) { diveTip.dataset.say = diveSay[ask]; diveTip.innerHTML = diveSay[ask]; } }
  if (cutTip) { const waiting = domain?.phase === 'choose' && !titanFight && !nightFight, say = waiting ? domainSay : cleave?.laid ? cutSayMore : cutSay; cutTip.hidden = !(cleave?.phase === 'aim' || waiting); if (cutTip.dataset.say !== say) { cutTip.dataset.say = say; cutTip.innerHTML = say; } }
  // (while the giant stands they stand where they are, and turn: he turns with them)
  if (ward?.steer(inp.look.x, inp.look.y)) { inp.look.x = 0; inp.look.y = 0; inp.spell = 0; }
  if (constellation?.steer(inp.look.x, inp.look.y)) { inp.look.x = 0; inp.look.y = 0; inp.spell = 0; }
  if ((versus || titan) && spells) spells.alt = inp.strafe;
  if (giant?.locked) { inp.move.x = 0; inp.move.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.dash = false; inp.spell = 0; }
  // (and while Zenith holds them in the sky they hang where they are, and look about)
  if ((zenith?.locked && versus?.fight.sunBy() !== 'foe') || nadir?.locked) { inp.move.x = 0; inp.move.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.dash = false; inp.spell = 0; }
  // (and from the word Doom until the meadow is back they do nothing at all: it is out of their hands)
  // (you have fallen: you lie where you fell, seen from further back, and can only look; after a moment the fight can be had again)
  const youDown = Boolean(bossHud) && bossHud.you <= 0;
  if (youDown) {
    // (fallen, no spell goes on: what was begun is put away, the Cleave's stopped time with it, and nothing new is cast)
    if (fell.t < 0) { fell.t = 0; fell.view = third; fell.first = !third; fell.yaw = walker.yaw; spells?.reset(); padCast = false; }
    spells?.release(); if (cleave?.locked) cleave.cancel(); domain?.cancel();
    fell.t += dt; if (me) third = true;
    if (inp.jump && fell.t > FELL.again && fell.going < 0) fell.going = 0;
    inp.move.x = 0; inp.move.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.dash = false; inp.cast = null; inp.spell = 0; inp.zoom = 0; inp.view = false; inp.book = inp.bookHit = false;
  } else if (fell.t >= 0) { fell.t = -1; if (fell.view !== null) third = fell.view; fell.view = null; }
  if (fell.going >= 0) {
    const was = fell.going; fell.going += dt;
    if (was < FELL.veil && fell.going >= FELL.veil) fightAgain();
    if (fell.going > FELL.veil + FELL.lift) fell.going = -1;
  }
  { const u = fell.t < 0 ? 0 : Math.min(1, fell.t / 1.4); fell.k = u * u * (3 - 2 * u); }
  // (the fight is timed from when he is met to when he is ended; the best is kept, but not of a fight made easy)
  if (bossHud) {
    if (bossHud.met && bossHud.you > 0 && bossHud.boss > 0 && begun && !menuUp) fought += dt;
    if (bossHud.boss <= 0 && wonIn < 0) {
      wonIn = fought; let best = NaN; boutEnds('won');
      try { best = Number(localStorage.getItem(keptAt(level)) ?? NaN); } catch { /* nothing kept */ }
      // (Erebus's fight has many dials on the link, for trying it: a time is fair only from a link that has none of them)
      const fair = !q.has('life') && !q.has('his') && !q.has('yours') && !bossHud.practice && (!nightBoss || [...q.keys()].every((k) => ['sandbox', 'boss', 'level', 'q', 'nopad', 'nomusic', 'nosound', 'test'].includes(k))), better = !(best > 0) || wonIn < best;
      if (fair && better) try { localStorage.setItem(keptAt(level), wonIn.toFixed(1)); } catch { /* nowhere to keep it */ }
      if (fair) keepTime(level, wonIn);
      wonSay = bossTime(wonIn) + (best > 0 ? `<small>${better ? 'New best' : `Best ${bossTime(best)}`}</small>` : '');
    }
  }
  const wonT = bossHud && bossHud.boss <= 0 && fell.going < 0 ? (titanFight ?? nightFight)?.ending ?? -1 : -1;
  if (bossHud) bossHud.took = wonT > WON.time ? wonSay : '';
  if (bossHud) { bossHud.again = touchActive ? '' : youDown && fell.t > FELL.again && fell.going < 0 ? againSay : wonT > WON.ask ? wonAsk : ''; bossHud.veil = fell.going < 0 ? 0 : fell.going < FELL.veil ? fell.going / FELL.veil : 1 - (fell.going - FELL.veil) / FELL.lift; }
  if (doom?.locked) { inp.move.x = 0; inp.move.y = 0; inp.look.x = 0; inp.look.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.dash = false; inp.spell = 0; inp.zoom = 0; if (inp.view) inp.view = false; }
  // (the Cleave's stopped and slowed time is his as well: he walks, jumps and falls as slowly as the world goes, and
  // only his look is his own. Otherwise he ran about at full speed among things hanging in the air.)
  // (the Gaze: called in the air, he hangs there for as long as it is held; and it is seen from behind him, his
  // arms out before him, where there is a wizard to see)
  // (in a duel, the Spear and the Gaze are the duel's own (duel-kit.js), and do to him all that the sandbox's do: he is
  // carried up, and seen from behind as he casts them. Missing that, the duel's were cast with no body to them.)
  const gazeK = gaze ?? duel?.kit.you.gaze ?? null, smiteK = smite ?? duel?.kit.you.smite ?? null;
  { const busy = Boolean(gazeK?.busy) || Boolean(smiteK?.busy && smiteK.phase !== 'after');
    // (held open, it carries him up: five metres over where he stood, or over where he was in the air; he hangs
    // there, rising and sinking a hand's breadth, and comes down when it is let go)
    // (and Smite: he leaps as it gathers, hangs at the top of the leap with the spear over his shoulder, and throws it from there)
    // (in a duel, the Spear carries him up less high: duel-kit.js KIT_RULES.spear.leap)
    if (gazeK?.lifts || smiteK?.lifts) {
      const leap = !gazeK?.lifts;
      // (another spear begun before he has come down from the last: he goes back up to where he hung for that one, not
      // as far again over where he has fallen to)
      if (stared.base === null) { stared.base = leap && !walker.grounded && stared.last != null ? stared.last : walker.feet.y; stared.last = stared.base; stared.from = walker.feet.y; stared.rise = 0; }
      stared.rise = Math.min(1, stared.rise + dt / (leap ? 0.55 : 0.7));
      const e = 1 - (1 - stared.rise) ** 3;
      walker.aloft = stared.from + (stared.base + (leap ? (smite ? smite.leap : KIT_RULES.spear.leap) : 5) - stared.from) * e + 0.07 * Math.sin(air.uniforms.uNow.value * 1.3) * e;
      // (hung there for the Gaze he does not move; with a spear in hand he can still dash, through the air, at the height he hangs at)
      walker.vel.x *= Math.exp(-dt * 5); walker.vel.z *= Math.exp(-dt * 5); inp.jump = false; if (!leap) inp.dash = false; else inp.jumpHeld = false;
    } else if (stared.base !== null) { stared.base = null; stared.rise = 0; walker.aloft = null; }
    if (walker.grounded && stared.base === null) stared.last = null;
    if (busy && me && stared.view === null) { stared.view = third; third = true; }
    if (!busy && stared.view !== null) { third = stared.view; stared.view = null; } }
  // (and the Gaze's mark stops him as the Cleave's brush does: in the air, he hangs)
  const own = (cleave?.pace ?? 1) * (book?.pace ?? 1) * (gaze?.stopping ? 0.08 : 1) * (nightFight?.pace ?? 1);
  if (spells && !duel && !versus && !rift?.locked) dropOn(dt * own, inp);
  // (under the other wizard's Gaze you are borne down, and go slower)
  if (versus?.slowYou < 1) { inp.move.x *= versus.slowYou; inp.move.y *= versus.slowYou; }
  if (rift?.locked) { rift.steer(inp.look.x,inp.look.y,dt*own); walker.vel.set(0,0,0); walker.speed=0; } else walker.update(dt * own, inp);
  if (spells && !duel && !rift?.locked) gustOn(dt * own, inp);
  // (the title's eye: behind your own wizard and to his left, a little above his shoulder, swaying slowly. It looks
  // along the way he faces and a little to the left of it, so that he stands large in the right of the view with
  // his rival beyond him, and the menu has the left.)
  if (titled && duel) {
    titleT += dt;
    const a = duel.you.feet, b = duel.foe.feet, far = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / far, dz = (b.z - a.z) / far, lx = dz, lz = -dx;
    const back = 4.3 + 0.35 * Math.sin(titleT * 0.05), side = 2.5 + 0.45 * Math.sin(titleT * 0.071 + 1), ex = a.x - dx * back + lx * side, ez = a.z - dz * back + lz * side;
    titleEye.position.set(ex, Math.max(world.ground(ex, ez) + 0.9, a.y + 1.75 + 0.12 * Math.sin(titleT * 0.09)), ez);
    titleEye.target.set(a.x + dx * 10 + lx * 4.2, a.y + 1.45, a.z + dz * 10 + lz * 4.2);
  }
  if (free) { camera.position.copy(free.position); camera.lookAt(free.target); } else walker.look(camera);
  eyeAt.position.copy(walker.feet).setY(walker.feet.y + 1.66);
  // (from behind your own wizard: back along the way you look, a little over his right shoulder, never under the ground)
  let closeCamera = false;
  if (third && me && !free) {
    // (in a dash the eye is left behind a moment and comes after, so that he is seen to go)
    const keep = duel?.follow ?? (hop.since > 0.7 ? 0 : 6 + 39 * (hop.since / 0.7));
    if (keep > 0) camera.position.copy(anchor.lerp(camera.position, 1 - Math.exp(-dt * keep))); else anchor.copy(camera.position);
    camera.updateMatrixWorld(true);
    // (fallen, the eye draws back and up from him and is turned down to him: you can still go round him; from within his head, if that is where it was)
    const fb = fell.t >= 0 && fell.first ? fell.k : 1;
    // In a narrow portrait view the landscape shoulder offset clips the wizard.
    // Ease in before the usual obstruction test, keeping the reticle centred.
    const portrait = touchActive && (vale || bossHud) ? THREE.MathUtils.smoothstep(1 - camera.aspect, 0, .55) : 0;
    const shoulder = (vale?.boom.side ?? .62) * (1 - .37 * portrait);
    const retreat = (vale?.boom.back ?? 3.3) + .56 * portrait;
    camera.position.addScaledVector(behind.setFromMatrixColumn(camera.matrixWorld, 2), retreat * fb + FELL.back * fell.k)
      .addScaledVector(behind.setFromMatrixColumn(camera.matrixWorld, 0), shoulder * fb);
    camera.position.y = Math.max(camera.position.y + (vale?.boom.lift ?? 0.22) * fb + FELL.up * fell.k, world.ground(camera.position.x, camera.position.z) + 0.35);
    if (vale && !rift?.locked) closeCamera = vale.follow(eyeAt.position, dt);
    if (fell.k > 0) { fellWas.copy(camera.quaternion); camera.lookAt(walker.feet.x, walker.feet.y + 0.9, walker.feet.z); camera.quaternion.slerpQuaternions(fellWas, camera.quaternion.clone(), fell.k); }
  }
  // (the Gaze, held: the eye is drawn further back from him and a little up, and no more than that: it is still
  // turned as you turn it, round him, to look at whatever you like)
  if (gazeK && gazeK.view.k > 0 && third && me && !free) {
    camera.updateMatrixWorld(true);
    const bz = behind.setFromMatrixColumn(camera.matrixWorld, 2).clone(), bx = behind.setFromMatrixColumn(camera.matrixWorld, 0).clone(), from = camera.position.clone();
    // (never in a tree: it is drawn back only as far as there is room, and comes forward again as you turn it into one)
    const inTree = (x, y, z) => { for (let k = 1; k < world.trees.length; k++) { const tr = world.trees[k]; if (!tr) continue; if (Math.hypot(tr.x - x, tr.z - z) > 14) continue; for (const [cx, cy, cz, cr] of tr.clumps) if (Math.hypot(cx - x, cy - y, cz - z) < cr + 1.6) return true; if (Math.hypot(tr.x - x, tr.z - z) < 1.6) return true; } return false; };
    let room = 0;
    for (const f of [1, 0.8, 0.6, 0.4, 0.2]) { if (!inTree(from.x + bz.x * 7.5 * f + bx.x * 1.1 * f, from.y + bz.y * 7.5 * f + 1.4 * f, from.z + bz.z * 7.5 * f + bx.z * 1.1 * f)) { room = f; break; } }
    boomRoom += (room - boomRoom) * Math.min(1, dt * (room < boomRoom ? 14 : 3));
    const k = gazeK.view.k * boomRoom;
    camera.position.addScaledVector(bz, 7.5 * k).addScaledVector(bx, 1.1 * k);
    camera.position.y = Math.max(camera.position.y + 1.4 * k, world.ground(camera.position.x, camera.position.z) + 0.5);
  } else boomRoom = 1;
  // (Smite: the eye stands back from him and well to his right, so that he is to one side of what he aims at, not over it)
  if (smiteK && smiteK.view > 0.01 && third && me && !free) {
    camera.updateMatrixWorld(true);
    const k = smiteK.view, bz = behind.setFromMatrixColumn(camera.matrixWorld, 2).clone(), bx = behind.setFromMatrixColumn(camera.matrixWorld, 0).clone();
    camera.position.addScaledVector(bz, 5 * k).addScaledVector(bx, 2.6 * k);
    camera.position.y = Math.max(camera.position.y + 1.2 * k, world.ground(camera.position.x, camera.position.z) + 0.5);
  }
  // (the giant: the eye is taken back and up behind him, so that he, they and what he strikes are all in it)
  // (and Zenith: back behind whoever hangs in the sky under their sun)
  const farView = titanDev && titanDev.view.k > 0 ? titanDev.view : giant && giant.view.k > 0 ? giant.view : zenith && zenith.view.k > 0 && !versus ? zenith.view : nadir && nadir.view.k > 0 ? nadir.view : doom && doom.view.k > 0 ? doom.view : null, wide = !free && farView ? farView.k : 0;
  // (while Nadir is seen as a film is cut, the spells are not shown over it)
  if (nadir?.cuts) { const away = nadir.staged; if (away !== cine) { cine = away; const e = document.getElementById('spells'); if (e) e.style.visibility = away ? 'hidden' : ''; } }
  if (wide > 0) { camera.updateMatrixWorld(true); wideQ.setFromRotationMatrix(wideM.lookAt(farView.eye, farView.target, camera.up)); camera.position.lerp(farView.eye, wide); camera.quaternion.slerp(wideQ, wide); }
  // (and shakes the eye)
  if (!free) rift?.frame(feel.shake);
  if (blast.shake + hole.shake + twister.shake + (gather?.shake ?? 0) + (red?.shake ?? 0) + (purple?.shake ?? 0) + (lodestar?.shake ?? 0) + (zenith?.shake ?? 0) + (nadir?.shake ?? 0) + (titanShock?.shake ?? 0) + (nightFight?.shake ?? 0) + (vermilion?.shake ?? 0) * 0.5 + (doom?.shake ?? 0) + (domain?.shake ?? 0) + (gaze?.shake ?? 0) + (smite?.shake ?? 0) + (duel?.shake ?? versus?.shake ?? 0) + (cleave?.shake ?? 0) + (giant?.shake ?? 0) + (titanFight?.shake ?? 0) > 0.002) { const s = blast.shake + hole.shake + (gather?.shake ?? 0) + (red?.shake ?? 0) + (purple?.shake ?? 0) + (lodestar?.shake ?? 0) + (zenith?.shake ?? 0) + (nadir?.shake ?? 0) + (titanShock?.shake ?? 0) + (nightFight?.shake ?? 0) + (vermilion?.shake ?? 0) * 0.5 + (doom?.shake ?? 0) + (domain?.shake ?? 0) + (gaze?.shake ?? 0) + (smite?.shake ?? 0) + twister.shake * 0.5 + (duel?.shake ?? versus?.shake ?? 0) + (cleave?.shake ?? 0) * 0.8 + (giant?.shake ?? 0) * 0.6 + (titanFight?.shake ?? 0) * 0.9; shaking += dt; camera.rotateX(Math.sin(shaking * 61) * Math.sin(shaking * 37 + 1) * 0.03 * s * feel.shake); camera.rotateY(Math.sin(shaking * 53 + 2) * Math.sin(shaking * 29) * 0.03 * s * feel.shake); camera.rotateZ(Math.sin(shaking * 47 + 4) * 0.018 * s * feel.shake); }
  // (and the Cleave's blows)
  if (cleave && (cleave.jolt.x || cleave.jolt.y || cleave.jolt.z)) { camera.rotateX(cleave.jolt.x * feel.shake); camera.rotateY(cleave.jolt.y * feel.shake); camera.rotateZ(cleave.jolt.z * feel.shake); }
  // (and the night wizard's blows: your head goes the way of them, and after his smash you are on the ground)
  if (nightFight) { const j = nightFight.jolt; if (j.jx || j.jy || j.jz) { camera.rotateX(j.jx * feel.shake); camera.rotateY(j.jy * feel.shake); camera.rotateZ(j.jz * feel.shake); } camera.position.y -= nightFight.low; }
  camera.updateMatrixWorld(true);
  world.update(dt, walker.feet, camera, walker.speed);
  staff?.update(dt, walker, camera, world.sunAt?.(camera.position) ?? 1);
  if (me && !duel) {
    // (Hands: the sun is seen from as far off as ever, but with no figure under it: it is their own hand that holds it)
    me.body.visible = (rift?.locked || (third && !closeCamera) || (wide > 0.03 && !(hands && zenith && farView === zenith.view))) && !doom?.bodyGone;
    if (me.body.visible) {
      // (a spell that is poured is neither gathered nor thrown: his arms are not raised for it)
      const pours = Boolean(SPELLS[spells?.selected ?? 0]?.pour);
      // (Doom carries their figure off, and tips it as it goes)
      const at = doom?.body ?? walker.feet;
      me.drive({ x: at.x, y: at.y, z: at.z, levitating: RED_SANDBOX && walker.aloft != null && !doom?.body, dead: youDown, yaw: youDown ? fell.yaw : gaze?.phase === 'open' ? Math.atan2(gaze.centre.x - walker.feet.x, gaze.centre.z - walker.feet.z) : walker.yaw, vx: walker.vel.x, vz: walker.vel.z, grounded: doom?.body ? false : walker.grounded, lean: nadir?.aiming ? nadir.lean : smite && Math.abs(smite.tilt) > 0.002 ? [(doom?.lean?.[0] ?? 0) + smite.tilt, doom?.lean?.[1] ?? 0] : doom ? doom.lean : undefined, reach: gaze?.phase === 'open', push: 0, hurl: smite?.hurl ?? null, focus: gaze?.phase === 'open' ? gazeFocus.copy(gaze.centre).setY(gaze.centre.y + 1.2) : gaze?.marking ? gazeFocus.copy(gaze.markAt).setY(gaze.markAt.y + 1.2) : null, circle: pours ? 0 : spellNow.circle, kick: pours || nadir?.phase === 'form' ? 0 : spellNow.kick, pour: Boolean(spells?.cast.pour) || Boolean(doom?.holds), colour: spellNow.colour, power: spellNow.power, crouch: rift?.brace || (nadir?.crouch ?? 0), charge: nadir?.glow ?? 0 });
      me.update(dt * (time.phase !== 'idle' ? own : pace), camera);
      // (the Gaze is told where he stands: its far eye stands behind him)
      if (gaze?.busy) gaze.who(walker.feet);
      if (smite?.busy) smite.who(walker.feet, me.held.heart(smiteTip), me.held.group.getWorldPosition(smiteGrip));
    }
  }
  // (Hands: the Spear is in the fist that holds it, and is seen through their own eyes, where his figure is not)
  { const ph = smite?.phase, fist = ph === 'charge' || ph === 'throw' ? hands?.grip(smiteGrip) : null; if (fist) smite.who(walker.feet, smiteTip.copy(fist), fist, true); }
  // (the other wizard, under the Gaze: stopped where he stands, staggered by each beat, laid flat at the full weight)
  { const a = drill?.at, under = gaze && a && gaze.phase === 'open' && gaze.foot > 1 && Math.hypot(a.x - gaze.ground.x, a.z - gaze.ground.z) < gaze.foot;
    if (doom?.takes && bind?.on) bind.clear();
    bind?.update(dt * pace, dt);
    if (!doom?.takes) drill?.update(dt * pace, eyeAt, under ? { beats: gaze.beats, full: gaze.strength > 0.98 } : null, bind?.holding ? bind : null); }
  ward?.update(dt * pace, dt);
  earth?.update(dt * pace, dt);
  // (in a fight's stop of time they fly on: every spell goes on as it does with time running)
  constellation?.update(dt, dt);
  vermilion?.update(dt, dt, camera.position);
  versus?.update(dt * pace, dt);
  titanDev?.update(dt);
  // (the Gaze over him: he is weighed on by as much as it has opened, and all he does is slower for it)
  if (titan && titanFight) { const under = gaze && gaze.phase === 'open' && gaze.foot > 1 && Math.hypot(titan.at.x - gaze.ground.x, titan.at.z - gaze.ground.z) - 0.16 * titan.tall < gaze.foot, want = under ? Math.min(1, gaze.strength * 1.15) : 0; weighK += (want - weighK) * Math.min(1, dt * (want > weighK ? 4 : 2.5)); titanFight.weight = weighK; }
  const dev = titanDev?.rate ?? 1, his = dev * (1 - BOSS.gazeSlows * weighK);
  audition?.update(dt);
  titanFight?.update(dt * pace * his);
  nightFight?.update(dt * pace * dev, dt);
  // (his end: he stops, and what he gives off goes with him)
  const hisEnd = titanFight?.ending ?? -1, hisStill = titanFight?.still ?? 1, hisAlive = hisEnd < 0 ? 1 : Math.max(0, 1 - hisEnd / 1.8);
  titanSlam?.update(dt * pace * dev, dt, camera);
  titanShock?.update(dt * pace * dev, dt, camera);
  // (he is met once he is near enough to be looked at: his name and his life come)
  if (bossHud) { if (titan && !bossHud.met && begun && Math.hypot(walker.feet.x - titan.at.x, walker.feet.z - titan.at.z) < 80) bossHud.meet(); bossHud.update(dt); }
  titan?.update(dt * pace * his * hisStill, camera, walker.feet); titan?.given?.(dt); titanBody?.update(); titan?.embers?.(dt * pace * his * hisStill); titanSkin?.update(dt * pace * his * hisStill, heat, camera);
  if (hisEnd >= 0 && titanSkin) { const d = titanFight.dust; titanSkin.crumble(dt * pace, d.y, d.band, d.k); }
  if (titan && bossHud) { const life = bossHud.boss / BOSS.health; if (life >= 1 && woundLife < 1) titan.wounds.heal(); woundLife = life; titan.wounds.hot = (1 + Math.min(1, Math.max(0, 1 - life))) * hisAlive;
    if (!versus && world.heat) { heat += ((hisEnd >= 0 ? 0 : heatAt ?? Math.min(1, Math.max(0, (1 - life) * 1.5))) - heat) * Math.min(1, dt * 0.5); world.heat(Math.round(heat * 400) / 400); } }
  if (titan && bossHud) {
    // (he keeps inside the meadow, the whole breadth of him)
    const R = 0.16 * titan.tall, hx = titan.at.x - world.home[0], hz = titan.at.z - world.home[1], hd = Math.hypot(hx, hz), most = world.edge - R - 1;
    if (hd > most) { titan.at.x = world.home[0] + (hx / hd) * most; titan.at.z = world.home[1] + (hz / hd) * most; }
    // (he is solid: you are put outside him, unless you are over his head)
    const f = walker.feet, g = world.ground(titan.at.x, titan.at.z);
    if (f.y < g + 0.95 * titan.tall) {
      const ex = f.x - titan.at.x, ez = f.z - titan.at.z, d = Math.hypot(ex, ez), min = R + 0.4;
      if (d < min) { const ux = d > 1e-3 ? ex / d : Math.sin(titan.at.yaw), uz = d > 1e-3 ? ez / d : Math.cos(titan.at.yaw); walker.shove(ux * (min - d), uz * (min - d)); }
    }
    // (what is built gives way where he walks, and a tree he walks into goes down: every stride or so of his way)
    if (trodFar < 0) { trodAt.set(titan.at.x, 0, titan.at.z); trodFar = 0; }
    const sx = titan.at.x - trodAt.x, sz = titan.at.z - trodAt.z, went = Math.hypot(sx, sz);
    if (went > 1.5 && ruin) {
      trodAt.set(titan.at.x, 0, titan.at.z);
      const wx = sx / went, wz = sz / went;
      for (const up of [0.12, 0.42]) { inkTo.set(titan.at.x + wx * R * 0.5, g + up * titan.tall, titan.at.z + wz * R * 0.5); if (ruin.touches?.(inkTo, R * 1.25)) ruin.blast(inkTo, R * 1.5, 2.6); }
      ruin.gust?.(titan.at.x + wx * R, titan.at.z + wz * R, wx, wz, R * 0.9, 1);
    }
  }
  if (bossTheme && nightFight) {
    // (Erebus's: the voice alone until he comes; then a part for each of his sizes; the voice alone again at his last stand; the piece's own end at his)
    const st = nightFight.state, end = nightFight.ending;
    bossTheme.stage = end >= 0 ? 5 : st === 'last' ? 4 : st === 'away' || (st === 'enter' && !nightFight.met) ? 0 : nightFight.part;
    bossTheme.live = begun && !menuUp && bossHud.you > 0 && end < AFTER.theme && !nightFight.silent; bossTheme.quiet = sound ? sound.quiet : true;
    bossTheme.bend = time.phase !== 'idle' ? 'still' : nightFight.rayBurns && /[?&]beamsound=1/.test(location.search) ? 'ray' : 'none'; bossTheme.duck = nightFight.roaring ?? 0;
  } else if (bossTheme) {
    // (asleep until the first blow, his or yours; then on as his life falls by thirds; his end as he is ended. A spell's own music is the one made quiet here: UNDER)
    const life = bossHud.boss / BOSS.health;
    if (life < 1 || titanFight.state !== 'walk') themeOn = true; else if (themeLife < 1) themeOn = false;
    themeLife = life;
    bossTheme.stage = life <= 0 ? 4 : !themeOn ? 0 : life > 2 / 3 ? 1 : life > 1 / 3 ? 2 : 3;
    bossTheme.live = begun && !menuUp && bossHud.you > 0 && hisEnd < AFTER.theme; bossTheme.quiet = sound ? sound.quiet : true;
    // (it swells while Zenith's sun is over you: half as it forms, all of it from the leap to the landing, and down over some seconds after)
    const zp = zenith?.phase ?? 'idle';
    bossTheme.swell = zp === 'idle' ? 0 : zp === 'form' ? 0.5 : zp === 'after' ? Math.min(1, Math.max(0, (6 - zenith.landed) / 4)) : 1;
    // (and it is bent with the world: ground down and dulled while time is stopped, and dragged far down while his sun is a black hole)
    bossTheme.bend = (titanFight.lens.power ?? 0) > 0.05 ? 'hole' : time.phase !== 'idle' ? 'still' : 'none';
  }
  // (he is gone: his theme's end is let play as he goes to dust, and leaves; then a gentle piece of the title's comes in under the night)
  if (afterMusic && (titanFight || nightFight) && begun && !menuUp) {
    const after = (titanFight ? hisEnd : nightFight.ending) > AFTER.music;
    if (after && !afterOn) { afterWas = afterMusic.piece; afterMusic.piece = AFTER.piece; } else if (!after && afterOn && afterWas) afterMusic.piece = afterWas;
    afterOn = after; afterMusic.on = after;
  }
  versusNet?.update(dt);
  slashes?.update(dt * pace);
  if (!duel) other?.update(dt * pace, camera);
  bind?.pose();
  time.before(dt);
  if (lateCues.length && time.phase === 'idle') for (const [what, o] of lateCues.splice(0)) sound?.cue(what, o);
  ruin?.update(dt * pace * (rift?.pace ?? 1));
  if (vale) {
    // The solver publishes new poses in ruin.update. Cull the decorated
    // geometry from the new camera even on frames with no moving pieces.
    // Time can move a wall backwards or pause mid-fall with pace at zero.
    // Refresh contact shadows in real time without advancing the debris.
    if (!ruin?.fallback) vale.destruction.update(dt * pace, camera, dt);
    vale.update(dt * pace, camera, time.went);
  }
  // (what the Cleave cut off the land: hung by the clock on the wall, slid by the world's)
  world.slide?.(dt * pace, dt, fx, ruin?.heave);
  if (spells) spells.update(dt * pace, dt); else { blast.update(dt * pace, dt, camera.position); hole.update(dt * pace, dt, camera.position); twister.update(dt * pace, dt, camera.position); }
  // (Doom's end: the meadow is put back in the dark)
  if (doom?.wants) { doom.took(); resetMeadow(); }
  fire.step(dt * pace, camera.position);
  // (what the Cleave's blast throws is not slowed by the Cleave's own slowing of the world: by everything else, it is)
  { const cp = cleave?.pace ?? 1; fx.update(dt * pace - time.went, cp > 0.02 ? (dt * pace) / cp - time.went : dt * pace - time.went); }
  time.after(dt * pace);
  duel?.update(dt * pace);
  aimLab?.update(net?.playing);
  afterDuel?.();
  sound?.update(dt, { blast, hole, twister, time, ruin, camera, fire, cast: duel ? duel.cast : spells?.cast, theirs: duel?.theirs, world, walker, gather, lodestar, zenith, nadir, gaze, titanSun: hisEnd > 1.8 ? null : titanFight?.voice ?? null, titanBody: titanSkin && (!bossHud || bossHud.boss > 0) ? titanSkin.voice : null });
  hymn?.drive(gather, sound ? sound.quiet : true, dt);
  if (domain) chant?.drive(domain, sound ? sound.quiet : true, dt);
  anthem?.drive(zenith, sound ? sound.quiet : true, dt);
  if (nadir) descent?.drive(nadir, sound ? sound.quiet : true, dt);
  gazeBeats?.drive(gaze, sound ? sound.quiet : true, dt);
  if (doom) dirge?.drive(doom, sound ? sound.quiet : true, dt);
  // (the rim of the spell in hand fills as it is gathered, and stands full while it is poured or held open)
  if (hands && spells) spellsBar.select(hands.showing ? spells.selected : -1);
  if (spells) { const c = spells.cast; chargeProgress = time.phase !== 'idle' ? time.left : c.holding ? c.charge : blast.charge > 0 ? blast.charge : cleave?.charge > 0 ? cleave.charge : gaze?.busy ? gaze.strength : smite?.heat > 0 ? smite.heat : giant?.charge > 0 ? giant.charge : domain?.charge > 0 ? domain.charge : doom?.heat > 0 ? doom.heat : zenith?.heat > 0 ? zenith.heat : nadir?.heat > 0 ? nadir.heat : gather?.heat > 0 ? gather.heat : c.pour || hole.phase === 'open' || twister.phase === 'gather' || twister.phase === 'live' ? 1 : 0; spellsBar.charge(chargeProgress); }
  // (the day goes dark red for a blast being gathered, and violet for a singularity)
  // (and the grey of a storm for a whirlwind)
  // (and the cold silver of stopped time, gold while it is wound back)
  post.doomWarm = time.dark > Math.max(twister.dark, hole.dark, blast.dark) ? 1 : 0;
  // (in a duel, the four it took from the meadow are its own: duel-kit.js. What this page's own wizard casts is seen as it is there)
  const smiteP = smite ?? duel?.kit.you.smite, gazeP = gaze ?? duel?.kit.you.gaze, cleaveP = cleave ?? duel?.kit.you.cleave, conP = constellation ?? duel?.kit.you.con; const verP = vermilion ?? (duel ? (duel.kit.foe.ver.ink ? duel.kit.foe.ver : duel.kit.you.ver) : null);
  // (and a dull red under the Gaze)
  // (and for the instant it is cast, red and black and nothing else)
  if ((smiteP?.dark ?? 0) > Math.max(gazeP?.dark ?? 0, time.dark, twister.dark, hole.dark, blast.dark)) { post.doom = smiteP.dark; post.doomTint(0.04, 0.16, 0.9, 0.12); }
  else if ((gazeP?.dark ?? 0) > Math.max(time.dark, twister.dark, hole.dark, blast.dark)) { post.doom = gazeP.dark; if (gazeP.duo) post.doomTint(1.5, 0.03, 0.05, 0); else post.doomTint(0.7, 0.02, 0.05, 0.1); }
  else if (time.dark > Math.max(twister.dark, hole.dark, blast.dark)) { post.doom = time.dark; const c = time.tint; post.doomTint(c[0], c[1], c[2], c[3]); }
  else if (twister.dark > hole.dark && twister.dark > blast.dark) { post.doom = twister.dark; post.doomTint(0.2 + 0.3 * twister.fire, 0.25 - 0.08 * twister.fire, 0.34 - 0.24 * twister.fire, 0.3); }
  else if (hole.dark > blast.dark) { post.doom = hole.dark; const g = hole.gone; post.doomTint(0.07 * (1 - g), 0.035 * (1 - g), 0.3 * (1 - 0.9 * g), 0.22 * (1 - g)); } else { post.doom = blast.dark; post.doomTint(0.5, 0.06, 0.05); }
  // (and a deep gold for Gather, while something stands before the sun)
  if (gather && gather.dark > Math.max(time.dark, twister.dark, hole.dark, blast.dark)) { post.doomWarm = 1; post.doom = gather.dark; post.doomTint(0.3, 0.23, 0.13, 0.55); }
  // (and one deep blue for the Lodestar, for as long as it is out)
  if (purple?.dark > Math.max(time.dark,twister.dark,hole.dark,blast.dark)) { post.doomWarm=0; post.doom=purple.dark; post.doomTint(.08,.008,.19,.075); }
  if (red?.dark > Math.max(time.dark,twister.dark,hole.dark,blast.dark)) { post.doomWarm=0; post.doom=red.dark; post.doomTint(.22,.001,.014,.075); }
  if (lodestar && lodestar.dark > Math.max(time.dark, twister.dark, hole.dark, blast.dark, gather?.dark ?? 0)) { post.doomWarm = 0; post.doom = lodestar.dark; post.doomTint(0.006, 0.035, 0.22, 0.03); }
  // (and a deep blue for Nadir, the higher they are)
  if (nadir && nadir.dark > Math.max(time.dark, twister.dark, hole.dark, blast.dark, gather?.dark ?? 0)) { post.doomWarm = 0; post.doom = nadir.dark; post.doomTint(0.06, 0.12, 0.5, 0.2); }
  // (and red and black under the Shrine)
  // (before it rises the world goes out altogether: `black`)
  if (domain && (domain.black > 0 || domain.dark > Math.max(time.dark, twister.dark, hole.dark, blast.dark, gather?.dark ?? 0))) { const b = domain.black; post.doomWarm = 0; post.doom = Math.max(domain.dark, 0.985 * b); post.doomTint(0.5 * (1 - b), 0.03 * (1 - b), 0.035 * (1 - b), 0.14 * (1 - b)); }
  // (and to blood for Doom, all of it)
  if (doom && doom.dark > 0) { post.doomWarm = 0; post.doom = 0.62 * doom.dark; post.doomTint(1.0, 0.07, 0.19, 0.45); }
  // (his last: the sky and the light of the day under his star, and the disc of the black hole it becomes)
  if (titanFight && world.star) {
    const S = titanFight.sky, L = titanFight.lens;
    if (S.k > 0 || S.night > 0) {
      // (once he is ended the night is the sky's own: it no longer turns about where his sun was as you walk)
      if (hisEnd < 0 || !starKept) { starDir.copy(titanFight.sun.at).sub(camera.position); starFar = starDir.length(); starDir.normalize(); starKept = hisEnd >= 0; }
      world.star(S.k, starDir, S.col, S.night, S.spin, Math.atan((L.radius * 1.3) / Math.max(1, starFar))); starOn = true;
    }
    else if (starOn) { world.star(0); starOn = false; }
    titanHole.update(titanFight.sun.at, L.power > 0 ? L.radius : 0, S.disc, S.spin, camera);
  }
  post.sunDim = (hisEnd >= 0 ? 1 - titanFight.sky.night : 1) * (1 - 0.8 * (gather?.cover ?? 0)) * (1 - 0.8 * (titanFight?.gloom ?? 0)) * (1 - 0.85 * (doom?.dark ?? 0)) * (1 - (domain?.grade ?? 0)) * (1 - 0.5 * Math.max(0, heat * 2 - 1)) * (1 - (nightOf?.sunless ?? 0));
  if (titan) { post.sunHeat = heat; post.swelter(heat, (world.giantWide ?? 0) / (2 * Math.tan(camera.fov * Math.PI / 360)), air.uniforms.uNow.value); }
  if (doom?.ink) post.inkTint(1, 0.05, 0.14); else if (domain?.ink) post.inkTint(1, 0.09, 0.06); else post.inkTint();
  // (the Gaze's instant is drawn in its own two colours: red on black, then black on red; and the game's circle is written round the view)
  { const gz = !doom?.ink && !domain?.ink && blast.ink === 0 && !(gather && gather.ink !== 0) && (gazeP?.ink || smiteP?.ink); if (gz) post.inkPair([0.015, 0, 0.02], [1.7, 0.06, 0.05]); else post.inkPair([0, 0, 0], [1, 1, 1]); }
  if (purple?.ink) post.inkPair([.009,.001,.022],purple.ink<0?[1.45,1.18,1.72]:[1.12,.06,2]);
  else if (red?.ink) post.inkPair([.011,0,.004],red.ink<0?[1.7,1.33,1.19]:[2,.045,.04]);
  else if (lodestar?.ink) post.inkPair([0, 0.012, 0.09], [0.55, 1.45, 2.1]);
  if (gazeP) post.runeRing(gazeP.rune.on, gazeP.rune.written, gazeP.rune.turn, gazeP.ink ? [1.9, 1.5, 0.75] : [2.4, 1.3, 0.45]);
  // (the great Constellation's instant, theirs or the rival's: ink, and rays from where it ended)
  const zInk = conP?.ink || versus?.foeConstellation?.ink || 0, zAt = conP?.ink ? conP.struck : versus?.foeConstellation?.struck;
  post.inkMix = feel.soft ? SOFT.ink : 1;
  post.ink = purple?.ink ? purple.ink : red?.ink ? red.ink : nightFight?.ink ? nightFight.ink : doom?.ink ? doom.ink : domain?.ink ? domain.ink : blast.ink !== 0 ? blast.ink : lodestar?.ink ? lodestar.ink : gather && gather.ink !== 0 ? gather.ink : gazeP?.ink ? gazeP.ink : smiteP?.ink ? smiteP.ink : zInk !== 0 ? zInk : verP?.ink ? verP.ink : time.ink; post.wave = time.wave; post.rewind = time.streak; post.white = (feel.soft ? SOFT.white : 1) * Math.max(purple?.white ?? 0,red?.white ?? 0, blast.white, hole.white, twister.white, time.white, gather?.white ?? 0, zenith?.white ?? 0, nadir?.white ?? 0, titanShock?.white ?? 0, (gazeP?.white ?? 0) * 0.7, (smiteP?.white ?? 0) * 0.85, duel?.white ?? 0, conP?.white ?? 0, verP?.white ?? 0, versus?.foeConstellation?.white ?? 0, nightOf?.white ?? 0); post.blaze = (feel.soft ? SOFT.blaze : 1) * Math.max(blast.blaze * (1 - 0.88 * time.on), gather?.blaze ?? 0, zenith?.blaze ?? 0, nadir?.blaze ?? 0, titanFight?.blaze ?? 0);
  // (the night wizard's sky, and what of his has just gone off: after everything else has had its say)
  nightOf?.sky(post);
  // (Vermilion's, the eighth of them: round where it struck; and its turned half is in red on black)
  const redInk = Boolean(verP?.ink) && zInk === 0 && blast.ink === 0 && !doom?.ink && !domain?.ink && !gazeP?.ink && !smiteP?.ink && !(gather && gather.ink !== 0);
  if (redInk && verP.ink < 0) post.inkPair([0.03, 0, 0.006], [1.9, 0.11, 0.06]);
  // (the night wizard's own instants: black and deep red)
  if (nightFight?.ink) post.inkPair([0.02, 0, 0.004], [1.75, 0.07, 0.045]);
  // (against the boss, he is the dark shape of Vermilion's picture)
  if (redInk && titan) { camera.getWorldDirection(inkFwd); post.inkBand(camera, inkFwd.dot(inkTo.copy(titan.chest).sub(camera.position)), 0.55 * titan.tall); } else post.inkBand(camera);
  rift?.draw(post,feel.soft);
  post.purpleLens(camera, purple, feel.soft);
  if (zInk !== 0 && blast.ink === 0 && !doom?.ink && !domain?.ink) post.shock(camera, zAt, 0, 0);
  else if (purple?.shockP || purple?.ink) post.shock(camera,purple.centre,purple.shockR,purple.shockP);
  else if (red?.shockP || red?.ink) post.shock(camera, red.centre,red.shockR,red.shockP);
  else if (redInk) post.shock(camera, verP.struck, 0, 0);
  else if (doom?.shockP > 0) post.shock(camera, doom.shockAt, doom.shockR, doom.shockP);
  else if (zenith?.shockP > 0) post.shock(camera, zenith.shockAt, zenith.shockR, zenith.shockP);
  else if (nadir?.shockP > 0) post.shock(camera, nadir.shockAt, nadir.shockR, nadir.shockP);
  else if ((titanShock?.shockP ?? 0) > 0) post.shock(camera, titanShock.at, titanShock.shockR, titanShock.shockP);
  else if (gather?.shockP > 0) post.shock(camera, gather.shockAt, gather.shockR, gather.shockP);
  else if (time.shockP > 0) post.shock(camera, time.centre, time.shockR, time.shockP);
  else if (hole.shockP > 0) post.shock(camera, hole.centre, hole.shockR, hole.shockP); else if ((smiteP?.shockP ?? 0) > 0) post.shock(camera, smiteP.shockAt, smiteP.shockR, smiteP.shockP); else if ((gazeP?.shockP ?? 0) > 0) post.shock(camera, gazeP.ground, gazeP.shockR, gazeP.shockP); else post.shock(camera, blastAt.copy(blast.centre).setY(blast.centre.y + 3), blast.shockR, blast.shockP);
  post.holeLook(doom?.look ?? titanFight?.look ?? null);
  if (doom && doom.power > 0) post.hole(camera, doom.centre, doom.radius, doom.power, doom.blur, 0, 0, doom.deep, [0, 0, 0], [0, 0, 0]);
  else if ((titanFight?.lens.power ?? 0) > 0) post.hole(camera, titanFight.lens.at, titanFight.lens.radius, titanFight.lens.power, titanFight.lens.pull, 0, 0, 0, [1.0, 0.5, 0.16], null);
  else if (lodestar && lodestar.lens > 0 && hole.phase === 'idle') post.hole(camera, lodestar.centre, lodestar.radius * 0.75, lodestar.lens, 0, 0, lodestar.radius * 3); else if (gather && gather.lens > 0 && hole.phase === 'idle') post.hole(camera, gather.centre, gather.radius * 0.75, gather.lens, gather.lensPull, 0, gather.radius * 3); else post.hole(camera, hole.centre, hole.radius, hole.power, hole.blur, hole.reach * 1.05, 0, 0, nightFight?.holeMine ? [1.0, 0.06, 0.04] : null, nightFight?.holeMine ? [3.4, 0.5, 0.2] : null);
  { const cp = gather?.post.on ? gather.post : cleaveP?.post; if (cp) post.cleave(cp); }
  post.dust(camera, nadir?.dust.on ? nadir.dust : titanShock?.dust.on ? titanShock.dust : zenith?.dust.on ? zenith.dust : smiteP?.dust.on ? smiteP.dust : gazeP?.dust.on ? gazeP.dust : gather?.dust);
  // (and the clouds stand back from over the Gaze)
  if (gazeP && gazeP.sky.k > 0.01 && !(gather && gather.phase !== 'idle')) world.blow?.(gazeP.sky.dir, gazeP.sky.wide, gazeP.sky.k);
  post.shrine(camera, domain && domain.grade > 0.003 ? { k: domain.grade, C: domain.centre, R: domain.radius, wet: domain.wet, now: domain.clock } : null);
  post.nova(lodestar?.nova.on ? lodestar.nova : nadir?.nova.on ? nadir.nova : zenith?.nova.on ? zenith.nova : titanSlam?.nova ?? zenith?.nova);
  post.sear(camera, nadir?.sear.on ? nadir.sear : zenith?.sear, air.uniforms.uNow.value);
  // (the heat he is shrouded in as he rises; or, under the Gaze, the weight of the air on him: the same, red, and falling)
  if ((titanFight?.aura ?? 0) > 0.01) post.aura(camera, titan.chest, titan.tall, titanFight.aura, titanFight.auraCol, air.uniforms.uNow.value);
  else if (weighK > 0.02) post.aura(camera, titan.chest, titan.tall, 0.95 * weighK, [1, 0.17, 0.1], -air.uniforms.uNow.value);
  else if (titan) post.aura(camera, titan.chest, titan.tall, (0.6 + 0.5 * heat + 1.1 * (titanSkin?.third ?? 0)) * hisAlive, null, air.uniforms.uNow.value, true);
  else post.aura(camera, null, 0, 0, null, 0);
  // (and his sun is hot, from the first: the air round it boils, and more as the fight goes on)
  post.haze(camera, titanSkin?.haze ?? null, titanSkin ? hisAlive * (0.85 + 0.35 * heat) * (1 - 0.5 * Math.max(titanFight?.aura ?? 0, weighK)) : 0, air.uniforms.uNow.value);
  // (in stopped time the eye has all the time it wants to get used to a glare: the blaze over the whole view and the closing of the eye for fire ease off)
  post.heat = Math.min(1, fire.glare * 0.85 + (spells?.glare ?? 0) * 0.6) * (1 - 0.6 * time.on);
  hands?.late();
  // Keep full shadow detail. Only relax refresh cadence under sustained load
  // in Auto or a lighter preset. Restore immediately on reset or end of cast.
  const adapt = rift && rift.phase !== 'idle' && !capture && !testing && (grade.auto || grade.shadowEvery > 1);
  riftPressure = adapt ? Math.min(12, Math.max(0, riftPressure + (dt > 0.021 ? 2 : -1))) : 0;
  const ease = riftPressure >= (easingShadows ? 2 : 9);
  if (ease !== easingShadows) {
    easingShadows = ease;
    shadowIn = 0;
    renderer.shadowMap.needsUpdate = true;
  }
  const cadence = grade.shadowEvery + (ease ? 1 : 0);
  if (renderer.shadowMap.autoUpdate !== (cadence <= 1)) renderer.shadowMap.autoUpdate = cadence <= 1;
  if (cadence > 1 && --shadowIn <= 0) { shadowIn = cadence; renderer.shadowMap.needsUpdate = true; }
  // Purple clears its temporary meshes in update(). Warm them after that
  // reset so the driver actually sees the draw before the first cast.
  if (primeView) purple?.warm(ahead);
  vale?.perf.render();
  movingShadow?.draw(camera);
  if (!titled || !vista?.classList.contains('ready')) post.render(scene, camera, free || hands || rift?.locked || (third && me) || (giant?.view.k ?? 0) > 0.03 || (zenith?.view.k ?? 0) > 0.03 || (nadir?.view.k ?? 0) > 0.03 || (doom?.view.k ?? 0) > 0.03 || (gazeK?.view.k ?? 0) > 0.03 ? null : staff, SUN);
  vale?.perf.end();
  // (Doom: what is said stands over whoever says it, kept inside the view; and its dark)
  if (doom) {
    const b = doom.black, ir = doom.iris;
    if (doomDark.hidden !== !(b > 0)) doomDark.hidden = !(b > 0);
    if (b > 0) doomDark.style.opacity = b.toFixed(3);
    // (the hole in its dark, below them: painted as the one in the sky was, a band of cream and a band of red at its edge)
    if (ir > 0) { const r = ir.toFixed(2), r1 = (ir * 1.07 + 0.3).toFixed(2), r2 = (ir * 1.2 + 0.9).toFixed(2); doomDark.style.background = `radial-gradient(circle at 50% 50%, transparent ${r}vh, #fff1d6 ${r}vh, #fff1d6 ${r1}vh, #ff1838 ${r1}vh, #ff1838 ${r2}vh, #000 ${r2}vh)`; doomHoled = true; }
    else if (doomHoled) { doomDark.style.background = ''; doomHoled = false; }
    for (const s of doomSaid) {
      const l = doom.lines[s.w];
      if (l.k <= 0.004) { if (!s.e.hidden) s.e.hidden = true; continue; }
      if (s.text !== l.text) { s.text = l.text; s.e.textContent = l.text; s.e.dataset.loud = l.loud; }
      let x = 0.5, y = 0.5;
      if (!l.mid) { saidAt.copy(l.at).project(camera); const off = saidAt.z > 1 || saidAt.z < -1; x = off ? 0.5 : saidAt.x * 0.5 + 0.5; y = off ? 0.84 : 0.5 - saidAt.y * 0.5; x = Math.min(0.86, Math.max(0.14, x)); y = Math.min(0.86, Math.max(0.12, y)); }
      s.e.style.transform = l.punch > 0.01 ? `translate(-50%, -100%) scale(${(1 + 0.4 * l.punch).toFixed(3)})` : '';
      s.e.hidden = false; s.e.style.opacity = l.k.toFixed(3); s.e.style.left = `${(x * 100).toFixed(2)}%`; s.e.style.top = `${(y * 100).toFixed(2)}%`;
    }
  }
}

// (the measuring tools were written for a figure seen from behind: these are the same handles on one seen from within)
const head = new THREE.Vector3();
const lab = window.lab = {
  bossTheme, vale,
  titan, titanBody, titanSkin, titanMoves, audition, bossHud, titanFight, nightFight, titanDev, hop, get fought() { return fought; }, set fought(v) { fought = v; }, get wonIn() { return wonIn; }, get dropping() { return dropping; }, cleave,
  grade, regrade, probes, aimLab, red, purple, rift, loadoutPick, get bare() { return bare; }, giant, gather, lodestar, zenith, nadir, doom, gaze, smite, gazeBeats, descent, dirge, chant, hymn, anthem, book, THREE, camera, input, post, renderer, scene, timings, world, walker, clock, air, fx, fire, flames, spells, ruin, blast, hole, twister, time, wizard: other, me, drill, bind, duel, versus, versusNet, night, ward, constellation, earth, vermilion, net, set third(v) { third = Boolean(v); }, set heat(v) { heatAt = v; if (v != null) heat = v; }, get heat() { return heat; }, get third() { return third; }, way: world.way, heightAt: world.ground, ground: world.ground, counts: world.counts,
  player: walker,
  follow: { get yaw() { return walker.yaw; }, set yaw(v) { walker.yaw = v; }, get pitch() { return walker.pitch; }, set pitch(v) { walker.pitch = v; }, want: 0, distance: 0, pivot: new THREE.Vector3() },
  doll: { man: { bones: { Head: { getWorldPosition: (v) => v.copy(walker.feet).setY(walker.feet.y + 1.66) } } } },
  step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) tick(dt); },
  sound,
  /** One frame, and the sound of it worked out before the next (films with sound). */
  async stepSound(dt = 1 / 60) { tick(dt); await sound.advance(dt); },
  setInput(fn) { input.override = fn; },
  /** Puts them at (x, z), facing (fx, fz). */
  teleport(x, z, fx, fz) { walker.place(x, z, Math.atan2(fx - x, fz - z)); tick(1 / 60); },
  /** A fixed view for stills: eye and what it looks at. Call with nothing to see through their eyes again. */
  view(eye, target) { free = eye ? { position: new THREE.Vector3(...eye), target: new THREE.Vector3(...target) } : null; },
};
void head;

say('Letting the light in');
await turn();
if (!capture) await post.compile(scene, camera, staff, q.has('ask') ? null : gpuDone); // (`&ask` on the link: the old way, asking the card at once)
// compileAsync links the programs but Three asks for their attributes and
// uniforms on first use. A spell can reveal a distant waterfall mid-flight,
// which otherwise synchronizes the whole render queue during the cast.
if (SANDBOX && !capture && !testing && !q.has('lazyUniforms')) {
  let start = performance.now();
  for (const program of renderer.info.programs ?? []) {
    program.getUniforms?.();
    if (performance.now() - start > 14) { await turn(); start = performance.now(); }
  }
}
lap('shaders');
// The first frames are drawn before Patch is told the demo is ready, and each is waited for: the card builds a
// good deal the first time it draws a thing, after JavaScript has gone on, and that must not land after ready.
function gpuDone() {
  const gl = renderer.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return new Promise((resolve) => {
    const poll = () => {
      if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) return void setTimeout(poll, 4);
      gl.deleteSync(sync);
      resolve();
    };
    poll();
  });
}
// Everything magic draws is drawn in these frames too, small, a few metres ahead and gone again at once: a card
// builds a thing the first time it is really drawn, and that must not be the first time a spell is cast.
const ahead = new THREE.Vector3();
function warmMagic() {
  camera.getWorldDirection(ahead).multiplyScalar(7).add(camera.position);
  for (let kind = 0; kind <= 7; kind++) fx.spawn({ kind, x: ahead.x + (kind - 3) * 0.2, y: ahead.y, z: ahead.z, vx: 0.1, life: 0.04, size: 0.05, alpha: 0.03 });
  flames.extra = [ahead.x, world.ground(ahead.x, ahead.z), ahead.z];
  beam.warm(ahead.clone().setY(ahead.y - 0.6), ahead);
  blast.warm(ahead.clone().setY(world.ground(ahead.x, ahead.z)));
  hole.warm(ahead.clone());
  gaze?.warm(ahead.clone());
  twister.warm(ahead.clone().setY(world.ground(ahead.x, ahead.z)));
  earth?.warm?.(ahead.clone().setY(world.ground(ahead.x, ahead.z)));
  time.warm();
  gather?.warm(ahead.clone());
  red?.warm(ahead); rift?.warm(true);
  lodestar?.warm(ahead.clone());
  nadir?.warm(ahead.clone());
  cleave?.warm();
  titanFight?.sunCut?.warm(ahead);
  titanSlam?.warm(ahead);
  nightFight?.warm?.();
  world.warm?.(true);
  // A zero-instance shadow draw links the Earth and cut-face depth program.
  const overlay = ruin?.memory?.native?.overlay;
  if (overlay && !overlay.count && !overlay.visible) {
    overlay.visible = true;
    renderer.shadowMap.needsUpdate = true;
  }
}
timings.warm = [];
timings.warmNight = []; const NIGHT_SHARES = Number(q.get('shares')) || 6; // (6: the longest of them is the first whatever their number, and each more is a frame more of loading)
// (and the book of spells, under the cover: laid out and drawn now, not when it is first held up. It is left there
// until they begin: these few frames are too busy for the page to finish painting it, and whoever is reading the
// cover is giving it all the time it wants)
if (!touchActive) book?.warm(true);
// Leave the last frames free of the temporary spell meshes. Their three-frame
// counters need to expire before Auto measures what the player will actually see.
const settleMagic = SANDBOX && !capture && !testing;
function drawFirstView() {
  // Purple widens the field of view on launch. Some drivers defer work
  // until a linked program is drawn with its real mesh and render target.
  // Include just these off-camera materials in one existing loading frame.
  const prime = [];
  if (vale) scene.traverse(o => {
    if (o.userData.primeOnLoad && o.frustumCulled) prime.push(o);
  });
  for (const mesh of prime) mesh.frustumCulled = false;
  try { tick(1 / 60, true); }
  finally { for (const mesh of prime) mesh.frustumCulled = true; }
}
function endWarmMagic() {
  const overlay = ruin?.memory?.native?.overlay;
  if (overlay && !overlay.count) overlay.visible = false;
  world.warm?.(false); rift?.warm(false); nadir?.unwarm();
}
for (let i = 0; i < (capture ? 3 : settleMagic ? 7 : 6); i++) {
  // (Erebus's own first: a share of it a frame, the page let breathe between them. All of it in the one frame with
  // the rest held the page for 1.4 s: `NIGHT_SHARES`; `&shares=1` on the link is the old way)
  if (i === 1 && nightFight?.warm && !capture) for (let k = 0; k < NIGHT_SHARES; k++) { const t = performance.now(); nightFight.warm(1, [k, NIGHT_SHARES]); tick(1 / 60); await gpuDone(); say('Letting the light in'); await turn(); timings.warmNight.push(Math.round(performance.now() - t)); }
  const t = performance.now();
  if (i > 0 && (!settleMagic || i <= 2)) warmMagic();
  if (settleMagic && i === 3) endWarmMagic();
  if (settleMagic && i === 1) drawFirstView();
  else tick(1 / 60);
  if (!capture) { await gpuDone(); say('Letting the light in'); await turn(); }
  timings.warm.push(Math.round(performance.now() - t));
}
if (!settleMagic) endWarmMagic();
if (capture || testing) book?.warm(false);
lap('first frames');
await initialGrade();
if (!timings.lowCost) await checkLowAtLaunch();
if (vale && !capture && !testing) vale.water.live();
lap('its measure');

const bigEffects = [purple, rift, doom, zenith, nadir, gaze, gather, time, blast, hole].filter(Boolean);
const inProgress = effect => effect.phase && effect.phase !== 'idle';
let last = performance.now();
function run() {
  if (autoScene && grade.auto && !grade.fixed && lowDetail()) settleAuto();
  last = performance.now();
  mobileSample = mobileFrames; mobileFrom = 0; mobileFps = 0;
  // (every frame also looks at the window's size itself, in case a resize was ever missed)
  syncTouch();
  const going = shown && (begun || titled) && !paused && !capture;
  // (stopped with a menu over it, sound goes on: the menu has sounds of its own, and the world is turned down under it)
  if (sound && !capture) { if (going || (shown && (menuUp || (arrival && !begun)))) sound.wake(); else sound.sleep(); }
  renderer.setAnimationLoop(going ? () => {
    if (innerWidth !== fitW || innerHeight !== fitH) fitView();
    const now = performance.now();
    if (sandboxEvents && !menuUp && !document.hidden) sandboxEvents.frame(now - last);
    if (frameBudget?.sample(now - last, !menuUp && !document.hidden && !touchMenu?.open) && renderer.getPixelRatio() !== drawRatio()) fitView();
    if (window.__mobileTest && !document.hidden && !menuUp) {
      mobileFrames++;
      if (!mobileFrom) mobileFrom = now;
      if (now - mobileFrom >= 1000) {
        mobileFps = Math.round((mobileFrames - mobileSample) * 1000 / (now - mobileFrom));
        mobileSample = mobileFrames;
        mobileFrom = now;
      }
    }
    autoGrade(now - last); sayGrade(now); countFrame(now);
    try { tick((now - last) / 1000); } catch (e) { wrong(e, 'frame'); }
    last = now;
  } : null);
}
fitView();
loaded = true;
run();
const hint = document.getElementById('hint');
if (capture) hint?.remove();
if (sound && capture) await sound.ready;
if (!capture) {
  // Stopped: when the window is left, when the mouse is let go (Esc is Patch's, and lets it go), on P, or on a pad's
  // Start. Never while Patch tests it: its window cannot hold the mouse.
  const pauseEl = document.getElementById('pause'), resume = document.getElementById('resume'), begin = document.getElementById('begin');
  const dom = renderer.domElement;
  let byPad = false, locked = false;
  const touchPrefs = () => touchActive || (mobileTitle && titled && device === 'touch');
  // what they are told follows what they last used: a pad left plugged in changes nothing for someone on the keys
  // (and a pad is shown as the kind it is: a PlayStation pad's shapes, or another's letters; `SET.pad` can say which)
  let padKind = 'xbox';
  const kind = () => (SET.pad === 'ps' || SET.pad === 'xbox' ? SET.pad : padKind);
  const G = (b) => glyph(kind(), b), dot = ' &middot; ';
  // (cast by hand, the line of controls has no casting, no changing of spells and no book in it)
  const handsTold = q.has('hands') && !duel;
  const keysTold = handsTold ? `WASD move${dot}Shift dashes, hold to sprint${dot}Space jump${dot}Your hand casts<br>P pauses${dot}H hides this` : hint.innerHTML;
  if (handsTold) hint.innerHTML = keysTold;
  const padTold = () => (handsTold
    ? `${G('ls')} moves${dot}${G('rs')} looks${dot}your hand casts<br>${G('south')} jumps${dot}${G('east')} dashes${dot}press ${G('l3')} to sprint, or in the air to drop${dot}${G('start')} pauses`
    : duel
    ? `${G('ls')} moves${dot}${G('rs')} aims${dot}${G('south')} jumps, again in the air${dot}${G('r2')} dashes, upward with ${G('south')}<br>${G('r1')} looses Vermilion${dot}${G('l2')} wards${dot}hold ${G('north')} for Zeus's Spear${dot}${G('l1')} for the Chains<br>the cross takes up ◀ a Cleave or ▲ a Constellation: then ${G('r1')} draws it<br>${G('r3')} changes the view${dot}${G('start')} pauses`
    : `${G('ls')} moves${dot}${G('rs')} looks${dot}${G('r2')} casts, hold for more${dot}${G('l1')} ${G('r1')} change spell${dot}${G('book')} opens the book of spells<br>${G('south')} jumps${titan ? ', and in the air dashes up' : ''}${dot}${G('east')} dashes${dot}press ${G('l3')} to sprint, or in the air to drop${dot}${G('r3')} changes the view${dot}${G('start')} pauses`);
  let shownAs = '';
  const showDevice = () => {
    const as = device === 'pad' ? kind() : 'keys';
    if (as === shownAs) return;
    shownAs = as;
    hint.innerHTML = as === 'keys' ? keysTold : padTold();
    if (mapTip) mapTip.querySelector('.k').innerHTML = as === 'keys' ? '<span class="pb pill">M</span>' : G('west');
    if (bookTip && !duel) { bookTip.querySelector('.k').innerHTML = as === 'keys' ? '<span class="pb pill">Tab</span>' : G('book'); bookTip.querySelector('.w').textContent = handsTold ? 'Controls' : 'Spellbook'; }
    if (resetTip) { resetTip.querySelector('.k').innerHTML = as === 'keys' ? '<span class="pb pill">R</span>' : G('north'); resetTip.querySelector('.w').textContent = as === 'keys' ? 'Reset' : 'Hold to reset'; }
    resume.textContent = as === 'keys' ? 'Click to carry on' : 'Press Start to carry on';
    cutSay = as === 'keys' ? 'Drag to cut' : `Hold ${G('r2')}, sweep ${G('rs')}`;
    againSay = as === 'keys' ? '<span class="pb pill">Space</span><span>Try again</span>' : `${G('south')}<span>Try again</span>`;
    wonAsk = as === 'keys' ? '<span class="pb pill">R</span><span>Fight again</span><i></i><span class="pb pill">Esc</span><span>Leave</span>' : `${G('north')}<span>Fight again</span><i></i>${G('start')}<span>Leave</span>`;
    cutSayMore = as === 'keys' ? 'Tap to cut' : `Tap ${G('r2')} to cut`;
    domainSay = as === 'keys' ? '1 Slow &middot; 2 Fast' : `${G('l1')} Slow${dot}${G('r1')} Fast`;
    diveSay = as === 'keys' ? { hold: 'Keep holding', 'let go': 'Look to aim &middot; let go to dive', again: 'Look to aim &middot; click to dive' } : { hold: `Keep holding ${G('r2')}`, 'let go': `${G('rs')} aims${dot}let go of ${G('r2')} to dive`, again: `${G('rs')} aims${dot}press ${G('r2')} to dive` };
    if (diveTip) diveTip.dataset.say = '';
    // (how the book is chosen from; and how its page is turned, where it has more than the one)
    { const many = (book?.leaves ?? 1) > 1, keys = as === 'keys';
      // (by the mouse: a click takes it up, the right button held is the wheel of keys. By a pad: stepped through, and the four on the right)
      const stay = keys ? `Click to take it up${dot}hold the right button on a spell to tie it to a key${many ? `${dot}the wheel turns the page` : ''}${dot}Tab shuts it`
        : `${G('south')} takes it up${dot}${G('west')} puts it on a key${dot}${G('east')} shuts the book${many ? `${dot}${G('l1')} ${G('r1')} turn the page` : ''}`;
      book?.told(keys ? 'keys' : 'pad', stay, stay, `Flick to a key, and let go${dot}or press that key`, keys ? `Click a key on the wheel, or press it${dot}click away to leave it` : `${G('south')} is yes${dot}${G('east')} leaves it`, `Left and right for the key${dot}${G('south')} yes${dot}${G('east')} never mind`); }
    if (duel) duel.device = as;
    if (versus) versus.device = as;
    menu?.foot(as === 'keys' ? `Arrows move${dot}Enter chooses${dot}Esc goes back` : `${G('dpad')} moves${dot}${G('south')} chooses${dot}${G('east')} goes back`);
    if (menu?.shown) menu.draw();
    told();
  };
  const useDevice = (d) => {
    if (d !== device) {
      device = d;
      if (mobileUI) document.documentElement.classList.toggle('mobile-pad', d === 'pad');
      if (touch) {
        touchActive = d === 'touch';
        if (touchActive) {
          if (book?.shown) book.drop();
          if (padCast) { spells.release(true); spells.broken(0); padCast = false; }
        }
        input.lockable = !touchActive;
        document.documentElement.classList.toggle('touch-mode', touchActive);
        if (!touchActive && !spells.bar.includes(spells.selected)) spells.select(spells.bar[0]);
        syncTouch();
      }
    }
    showDevice();
  };
  // (never while another player is being fought: their page goes on, and so must this)
  // (stopped, the menu is over it: to carry on, to see the controls, to change a setting, or to leave)
  // (Hand casting: the game stopped on its page of controls, straight from play)
  if (q.has('hands') && !duel) handsControls = () => { if (!menu || !begun || paused || net?.playing || performance.now() - handsShutAt < 400) return; setPaused(true); if (paused) page('controls'); };
  const setPaused = (v) => {
    if (!begun || testing || v === paused || (v && (net?.playing || versusNet?.playing))) return;
    paused = v;
    if (SANDBOX) {
      if (v && document.pointerLockElement === dom) document.exitPointerLock?.();
      if (!v && device === 'keys' && !document.pointerLockElement) dom.requestPointerLock?.()?.catch?.(() => {});
    }
    if (menu) { menuUp = v; sound?.dull(v); if (v) page('pause'); else shut(); } else pauseEl.hidden = !v;
    if (v) { spells?.release(true); padCast = false; }
    run();
  };
  // Keep the duel ready underneath the Bellbridge vista. If it fails to load,
  // the original moving title scene remains available.
  if (vista && duel) {
    document.getElementById('view').append(vista);
    vista.decode().then(() => { vista.classList.add('ready'); }).catch(() => vista.remove());
  }
  const titleOn = Boolean(duel) && !testing, online = Boolean(net?.available);
  const toTitle = (page = 'main') => {
    titled = true; free = titleEye; titleT = 0;
    document.body.classList.add('titled'); document.body.classList.remove('menued', 'ending'); document.body.classList.toggle('blurred', page !== 'main');
    duel.held = true; duel.again(rulesKey);
    menuUp = true; deaf = true; duel.deaf = true; if (music) music.on = true; menu.show(page); run();
  };
  const fromTitle = () => {
    if (!titled) return;
    titled = false; free = null;
    if (mobileTitle) sound?.prepareDuel?.();
    document.body.classList.remove('titled', 'blurred');
    duel.held = false; menuUp = false; deaf = false; duel.deaf = false; if (music) music.on = false; menu?.hide();
  };
  leaveTitle = fromTitle;
  // Hands, from the cover. Under the cover's words: what Hands is, the move that begins each spell, and where the
  // camera's picture goes. The tracker is fetched and run once meanwhile (hands.js, warmHands). To begin is to be
  // asked for the camera: play begins once it is on, and with it refused, missing or in use the cover says so,
  // and the next click goes back to the menu.
  const HANDS_OFF = { refused: 'Camera not allowed', none: 'No camera found', busy: 'Camera in use', tracker: 'Hands could not start', failed: 'Camera could not start' };
  let handsAsking = false, handsWhy = null, handsWhyAt = 0;
  if (handsFirst) {
    const el = document.createElement('div'); el.id = 'hands-first';
    el.innerHTML = '<style>#hands-first{margin:4.4vh 0 0 0.6vh;font-size:1.6vh;letter-spacing:0.2em;text-transform:uppercase;text-shadow:0 0.2vh 1.2vh rgba(10,7,22,0.9)}#hands-first p{margin:0 0 1.8vh;opacity:0.8}#hands-first ul{list-style:none;margin:0 0 2.2vh;padding:0;display:grid;grid-template-columns:max-content max-content;gap:0.9vh 3.4vh}#hands-first li{display:contents}#hands-first b{font-weight:normal;color:#fff6de}#hands-first span{opacity:0.88}#hands-first p.small{font-size:1.3vh;opacity:0.8;margin:0}#title.off #hands-first{display:none}#title.off #begin{animation:none;white-space:nowrap}</style>'
      + '<p>Cast with a hand held up to your camera</p><ul>' + HAND_SPELLS.map((k) => `<li><b>${HAND_MOVES[k]}</b><span>${SPELLS.find((sp) => sp.key === k)?.name ?? k}</span></li>`).join('') + '</ul>'
      + '<p class="small">The camera\u2019s picture stays on this computer</p>';
    document.getElementById('front')?.append(el);
    document.body.classList.add('waiting');
    lab.handsWarm = import('./hands.js').then((m) => m.warmHands(undefined, q.has('handscpu'))).catch((e) => { console.warn('hands: not ready', e); return null; });
  }
  const handsBegin = (pad) => {
    if (handsWhy) { if (performance.now() - handsWhyAt > 1000) { const u = new URL(location.href); u.searchParams.delete('sandbox'); u.searchParams.delete('hands'); location.href = u.toString(); } return; }
    if (handsAsking) return;
    handsAsking = true; begin.textContent = 'Asking for the camera';
    handCasting(true).then((why) => {
      handsAsking = false;
      if (why) { handsWhy = why; handsWhyAt = performance.now(); title.classList.add('off'); begin.textContent = `${HANDS_OFF[why] ?? HANDS_OFF.failed} \u00b7 click to go back`; return; }
      // (the mouse can be taken only on a click: one that was long ago, before the browser asked, is asked for again)
      if (pad || navigator.userActivation?.isActive) start(pad); else begin.textContent = 'Click to begin';
    });
  };
  lab.handsBegin = handsBegin;
  const start = (pad) => {
    if (begun) return;
    if (handsFirst && !titleOn && !hands) { handsBegin(pad); return; }
    document.body.classList.remove('waiting');
    if (titled) { fromTitle(); duel.again(rulesKey); duel.forget(); }
    input.hush = true;
    book?.warm(false);
    begun = true; byPad = pad;
    sandboxEvents?.start(pad, touchActive);
    boutBegins();
    title.classList.add('gone'); setTimeout(() => { if (begun) title.hidden = true; }, 1400);
    if (!pad && !testing && !touchActive) dom.requestPointerLock?.()?.catch?.(() => {});
    setTimeout(() => hint.classList.add('faded'), 12000);
    run();
  };
  // The ways in, and the rest of what the title's menu holds. A duel with a friend (a room of your own, and a link to
  // send them) and a quick match with whoever else is looking are there where another player can be fought (the game
  // is on Patch); practice against the rival the game makes, and the sandbox, are there anywhere.
  const lobby = document.getElementById('lobby'), grab = document.getElementById('grab');
  const WHY = { left: 'Your rival left', lost: 'The connection was lost', lost_match: 'The connection was lost', bye: 'You left the match', away: 'You left a ranked match', room_full: 'That duel is full', room_not_found: 'That duel is over', room_needs_update: 'Reload the page to play' };
  const mmss = (ms) => { const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const signed = (n) => `${n >= 0 ? '+' : '\u2212'}${Math.abs(n)}`;
  // (what the title says of how the last duel ended: a rival who left or lost their connection, this player leaving, or
  // Quick match still shut after leaving one)
  function whySaid(why) {
    const small = (t) => `<p class="small">${t}</p>`, away = net?.away;
    if (why === 'left' && forfeitWon) return `<p><b>${forfeitWon.why === 'lost' ? 'Your rival lost their connection. You win' : 'Your rival left. You win'}</b></p>${forfeitWon.change != null ? small(`Rating ${forfeitWon.value.toLocaleString('en')} (${signed(forfeitWon.change)})`) : ''}`;
    // (what leaving cost was shown as it was left, counting down: here, only how long Quick match stays locked)
    if (why === 'bye' || why === 'away') return away ? `<p><b>Quick match locked</b></p>${small(`Open again in <span data-awayleft>${mmss(away.left)}</span>`)}` : '';
    if (why === 'lost_match') return `<p><b>${WHY[why]}</b></p>${small('The match counts as a loss')}`;
    return `<p><b>${WHY[why] ?? 'Could not connect'}</b></p>`;
  }
  let copied = null;
  // (in a game with the mouse let go and no menu up, they are told how to take it up again)
  const told = () => { if (grab) grab.hidden = !(begun && !paused && !locked && !menu?.shown && !testing && device === 'keys'); };
  // (what is kept from one visit to the next)
  // (`volume`: how loud all of it is, 0 to 1 along its slider, 1 as made. `mouse`: how fast the mouse turns the view,
  // as a part of how it was made, 1 as made)
  const AS_MADE = { ...(mobileUI ? { touchLook: 1, touchLeft: false, touchSize: 1 } : {}), sound: true, music: true, piece: 'achaidh', menu: 'paper', behind: true, look: 2, pad: 'auto', volume: 1, mouse: 1, stick: 1, quality: 'auto', fps: false, shake: 'full', flashes: 'full', camera: 'large', rival: 'both' };
  const SET = { ...AS_MADE };
  // (Hands: how wide the camera's picture is)
  const CAMERAS = { large: '36vw', medium: '26vw', small: '18vw' };
  // The mouse's slider: from a tenth of how it was made to three times it, in steps that are finer below it (a
  // mouse that counts many dots to the inch wants far less; few want more). As made stands near its middle.
  const MOUSE = [...Array.from({ length: 19 }, (_, i) => 10 + 5 * i), ...Array.from({ length: 20 }, (_, i) => 110 + 10 * i)];
  const mouseAt = () => {
    const value = (touchPrefs() ? SET.touchLook : SET.mouse) * 100;
    let best = 0;
    MOUSE.forEach((v, i) => { if (Math.abs(v - value) < Math.abs(MOUSE[best] - value)) best = i; });
    return best;
  };
  // The controller's slider: how fast the right stick turns the view, as a part of how it is made (PAD_LOOK times
  // what input.js has: the stick was found far too slow), from under a third of it to three times it.
  const PAD_LOOK = 1.6, STICK = Array.from({ length: 28 }, (_, i) => 30 + 10 * i);
  const stickAt = () => { let best = 0; STICK.forEach((v, i) => { if (Math.abs(v - SET.stick * 100) < Math.abs(STICK[best] - SET.stick * 100)) best = i; }); return best; };
  const MENUS = [['paper', 'paper'], ['clicks', 'soft clicks'], ['balafon', 'a balafon'], ['off', 'none']];
  try { Object.assign(SET, JSON.parse(localStorage.getItem('small-magic.settings') ?? '{}')); } catch { /* nothing kept */ }
  if (!(SET.volume >= 0 && SET.volume <= 1)) SET.volume = 1;
  if (!(SET.mouse >= 0.1 && SET.mouse <= 3)) SET.mouse = 1;
  if (mobileUI && !(SET.touchLook >= 0.1 && SET.touchLook <= 3)) SET.touchLook = 1;
  if (!(SET.stick >= 0.3 && SET.stick <= 3)) SET.stick = 1;
  const LOOK = [0.6, 0.8, 1, 1.3, 1.7], LOOKS = ['slow', 'gentle', 'as made', 'quick', 'fast'], look0 = input.sensitivity;
  let qualityWas = null;
  // The lightweight meshes and shader variants are built at scene load.
  // Never reset a sandbox or fight just because a player cycled through them.
  const qualityLocked = grade.fixed && !(desktopPerformance && desktopPreference);
  const offersPerformance = () => desktopPreference || (titled && !mobileUI && !begun);
  const pendingQuality = () => {
    if (!desktopPreference) return false;
    const automatic = SET.quality === 'auto' && (auto.queued || (desktopPerformance && grade.auto));
    return (SET.quality === 'performance' || automatic) !== desktopPerformance;
  };
  let restartFrom = 'settings';
  const changeQuality = (reset = false) => {
    if (offersPerformance()) {
      if (auto.queued && gradeNote.el) { gradeNote.done = true; gradeNote.el.hidden = true; }
      auto.queued = false;
      auto.manualPending = SET.quality === 'performance';
      if (reset || SET.quality === 'auto') forgetPerformance(autoScene);
      if (desktopPerformance) grade.auto = false;
      auto.low.reset();
    }
  };
  const qualityLabel = () => {
    if (qualityLocked) return grade.name;
    if (pendingQuality()) return auto.queued ? 'auto (performance next start)' : `${SET.quality} (next start)`;
    if (SET.quality === 'performance') return offersPerformance() ? 'performance' : grade.name;
    if (GRADES.includes(SET.quality)) return SET.quality;
    return mobileTitle && titled ? 'auto' : `auto (${grade.says ?? grade.name})`;
  };
  // (the measure the player chose, for the game's numbers: said when it has stood a moment, for each press of
  // Quality steps it on, and one choice is often a few presses; or as the page goes, if it goes first)
  let pickedT = 0, pickedOwed = false;
  const qualitySaid = () => { clearTimeout(pickedT); if (!pickedOwed) return; pickedOwed = false; track('quality_picked', { quality: SET.quality, quality_level: SET.quality, auto: false, sandbox_map: sandboxEvents?.map }); };
  const qualityPicked = () => { pickedOwed = true; clearTimeout(pickedT); pickedT = setTimeout(qualitySaid, 3000); };
  addEventListener('pagehide', qualitySaid);
  const settle = () => {
    showFps(SET.fps);
    document.documentElement.style.setProperty('--hands-w', CAMERAS[SET.camera] ?? CAMERAS.large);
    if (!q.has('shake')) feel.shake = SHAKES[SET.shake] ?? 1;
    if (!q.has('flashes')) feel.soft = SET.flashes === 'soft';
    SEEN.way = WAYS[q.get('rival')] ? q.get('rival') : WAYS[SET.rival] ? SET.rival : 'both';
    // (the measure of quality: what Settings says; at `auto` the game finds it for itself, and chosen afresh it begins again from all of it)
    if (!grade.fixed && !pendingQuality() && SET.quality !== qualityWas) {
      const first = qualityWas === null; qualityWas = SET.quality;
      if (!first) qualityRevision++;
      const name = liveQuality(SET.quality);
      if (GRADES.includes(name)) { grade.auto = false; regrade(name); }
      else { grade.auto = true; if (!first) { regrade(autoStart); findGrade(); } auto.left = 600; settleAuto(); }
    }
    // (half way along its slider is about half as loud to the ear, which is a quarter of the signal)
    const loud = SET.volume * SET.volume;
    if (sound) { sound.quiet = !SET.sound; sound.master = loud; sound.purpleMusic = SET.music; }
    if (music) { music.quiet = !SET.sound; music.off = !SET.music; music.piece = SET.piece; music.master = loud; }
    const own = loud * (bossTheme ? UNDER : 1);
    if (hymn) { hymn.off = !SET.music; hymn.master = own; }
    if (chant) { chant.off = !SET.music; chant.master = own; }
    if (anthem) { anthem.off = !SET.music; anthem.master = own; }
    if (dirge) { dirge.off = !SET.music; dirge.master = own; }
    if (gazeBeats) { gazeBeats.off = !SET.music; gazeBeats.master = loud; }
    if (bossTheme) { bossTheme.off = !SET.music; bossTheme.master = loud; }
    if (descent) { descent.off = !SET.music; descent.master = own; }
    bookSounds = SET.menu;
    third = Boolean(SET.behind) && Boolean(me) && !q.has('first');
    touch?.configure({ sensitivity: SET.touchLook, leftHanded: !!SET.touchLeft, size: SET.touchSize });
    input.sensitivity = look0 * (LOOK[SET.look] ?? 1) * SET.mouse; input.padLook = (LOOK[SET.look] ?? 1) * PAD_LOOK * SET.stick;
    try { localStorage.setItem('small-magic.settings', JSON.stringify(SET)); } catch { /* nowhere to keep it */ }
  };
  // (what only ?dev can change is as made for everyone else, whatever was kept from a visit with ?dev)
  if (!dev) { SET.menu = 'paper'; SET.look = 2; }
  // The title's music (music.js): on while the title is up, and waiting for the first key or click as all sound must.
  const music = !testing && !q.has('nosound') && !q.has('nomusic') ? (earlyMusic ?? createMusic()) : null;
  afterMusic = music;
  if (music && !earlyMusic) for (const what of ['pointerdown', 'keydown']) addEventListener(what, () => music.wake(), { capture: true });
  lab.music = music; lab.sound = sound;
  if (!testing) settle();
  const BACK = { do: 'back', text: 'Back' };
  const key = (k, what) => `<i>${k}</i><span>${what}</span>`;
  /** The bosses, as the title's page of them has them: each one's card (its picture; the window in its frame, his sun in it and where his name stands, in shares of the picture), and sealed ones for those to come. */
  const BOSSES = [
    { id: 'sun', name: BOSS.name, kicker: BOSS.kicker, art: 'ui/boss-sun.webp', best: keptAt, win: [0.11, 0.12, 0.9, 0.84], sun: [0.54, 0.145, 0.22], plate: 0.874 },
    { id: 'night', name: NIGHT_BOSS.name, kicker: NIGHT_BOSS.kicker, art: 'ui/boss-night.webp', best: (l) => NIGHT_BOSS.kept + (l === 'hard' ? '' : `.${l}`), win: [0.11, 0.12, 0.9, 0.84], sun: [0.55, 0.18, 0.24], plate: 0.874, tint: 'red', fresh: 'New' },
    { sealed: true, art: 'ui/boss-sealed.webp', plate: 0.886 }, { sealed: true, art: 'ui/boss-sealed.webp', plate: 0.886 },
  ];
  let travelPage = null, bossSelect = null, duelSelect = null, mapFromPlay = false;
  function toggleMap() {
    if (!travelPage || !begun) return;
    if (menu.page === 'travel' && menu.shown) { setPaused(false); return; }
    if (menu.shown && menu.page !== 'pause') return;
    mapFromPlay = !paused;
    if (mapFromPlay) setPaused(true);
    if (paused) page('travel');
  }
  // What Patch keeps of you and the boards (src/standings.js): the Stats page draws itself, and is told when what it
  // shows has changed. The scorekeeper's word that a match was kept also says your rating as it moved, said under who won.
  let standings = null, forfeitWon = null;
  // (the Duel loadout as a page of the pause menu, over a practice: menu.js `own`)
  let loadoutHost = null;
  const loadoutPage = loadoutPick && {
    show() {
      loadoutHost?.remove();
      loadoutHost = document.createElement('div'); loadoutHost.id = 'loadout-page';
      loadoutHost.innerHTML = `${BACK_BUTTON}<div class="host"></div>`;
      lobby.appendChild(loadoutHost);
      loadoutHost.querySelector('.back-btn').addEventListener('click', (e) => { e.stopPropagation(); sound?.cue('menu', { set: SET.menu, what: 'back' }); page('pause'); });
      loadoutPick.mount(loadoutHost.querySelector('.host'), { go: { text: 'Back to practice', go: () => menu.run({ do: 'resume' }) } });
    },
    hide() { loadoutHost?.remove(); loadoutHost = null; },
    key(e) { if ((e.code === 'Escape' || e.code === 'Backspace') && !loadoutHost?.querySelector('.lo-big') && !loadoutPick.listening) { if (!e.repeat) page('pause'); return true; } loadoutPick.key(e); return true; },
  };
  onKept = (m, room) => {
    lab.kept = m;
    const mine = m?.rated?.[room?.me?.id];
    // (the rival left first, and the room has kept it as this side's win: said where the rival's leaving is said)
    forfeitWon = m?.forfeit && m.winner === room?.me?.id ? { value: mine?.[0] ?? null, change: mine?.[1] ?? null, why: m.why ?? 'left' } : null;
    if (mine && duel && ['over', 'done'].includes(duel.game.phase)) {
      const game = duel.game, rated = game.rated = { value: mine[0], change: mine[1] };
      rankMoved(mine[0] - mine[1], mine[0]).then((k) => { if (k && game.rated === rated) game.ranked = k; });
    }
    // (and any badge the match won lights over its end, once the rating has had its say)
    standings?.check(mine ? 4.2 : 1); duelSelect?.stale();
  };
  // Hand casting's page of controls: how to get about, and beside it each spell's moves of the hand, a drawing a stage
  const HAND_WAYS = { cleave: ['Point', 'Pinch, and draw', 'Let go'], smite: ['Fist by your head', 'Tilt to aim', 'Throw'], explosion: ['Fist at your chest', 'Open your hand'], zenith: ['Open hand by your head', 'Look, and throw'], vermilion: ['Finger under thumb', 'Flick'], gaze: ['Two fingers up', 'Move your hand to aim', 'Make a fist'] };
  const handsWays = () => `<style>#lobby .ways{position:absolute;left:74vh;top:-6.5vh;display:grid;grid-template-columns:repeat(5,var(--w));gap:0 2.4vh;--w:min(16.4vh,calc(20vw - 19.1vh));text-shadow:0 0.2vh 1.2vh rgba(10,7,22,0.9)}#lobby .way{position:relative}#lobby .way+.way::before{content:'';position:absolute;left:-1.2vh;top:0.4vh;bottom:0;width:0.12vh;min-width:1px;background:linear-gradient(rgba(244,220,166,0),rgba(244,220,166,0.42) 7%,rgba(244,220,166,0.42) 90%,rgba(244,220,166,0))}#lobby .way h3{margin:0 0 1vh;font-weight:normal;font-size:calc(var(--w)*0.105);letter-spacing:0.12em;text-transform:uppercase;color:#f4dca6;white-space:nowrap}#lobby .way figure{margin:0 0 1.2vh}#lobby .way img{display:block;width:var(--w);height:var(--w);object-fit:contain}#lobby .way figcaption{margin-top:0.3vh;min-height:4.3vh;font-size:min(1.7vh,0.95vw);letter-spacing:0.05em;line-height:1.25;opacity:0.92}#lobby .way figcaption b{font-weight:normal;color:#f4dca6;margin-right:0.6em}</style><div class="keys">${(device === 'pad'
    ? [[G('ls'), 'Move'], [G('rs'), 'Look'], [G('south'), 'Jump'], [G('east'), 'Dash'], [G('l3'), 'Sprint; in the air, drop'], [G('start'), 'Pause']]
    : [['W A S D', 'Move'], ['Mouse', 'Look'], ['Space', 'Jump'], ['Shift', 'Dash. Held on, sprint'], ['Q', 'Drop, in the air'], ['Your hand', 'Cast'], ['R', 'Reset the meadow'], ['P or Esc', 'Pause'], ['H', 'Hide the line of controls']]).map(([a, b]) => key(a, b)).join('')}</div>`
    + `<div class="ways">${HAND_SPELLS.map((k) => `<div class="way"><h3>${SPELLS.find((sp) => sp.key === k)?.name ?? k}</h3>${(HAND_WAYS[k] ?? []).map((t, i) => `<figure><img src="./hands/move-${k}-${i + 1}.webp" alt="" onerror="this.style.visibility='hidden'"><figcaption><b>${i + 1}</b>${t}</figcaption></figure>`).join('')}</div>`).join('')}</div>`;
  /** A name someone chose, as text. */
  const plain = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  /** Whether this player is signed in to Patch (null until Patch says): a guest plays every duel, and none moves a rating. */
  const pages = {
    // (the bosses: a page of cards, that draws itself)
    bosses: () => ({ own: bossSelect }),
    travel: () => ({ own: travelPage }),
    // (duels against other players: the Arena or Classic, the way into one, and the boards; a page that draws itself)
    duels: () => ({ own: duelSelect }),
    main: () => ({
      text: net?.state.why ? whySaid(net.state.why) : '',
      lines: [
        { do: 'sandbox', text: 'Sandbox', fresh: 'New map' },
        { do: 'duels', text: 'Duels' },
        { do: 'bosses', text: 'Boss fights', fresh: 'New boss' },
        { do: 'handmode', text: 'Hand casting', fresh: 'Webcam' },
        dev && { do: 'rules', text: 'Rules', value: duel.sets[rulesKey].name },
        { do: 'controls', text: 'Controls' },
        { do: 'settings', text: 'Settings' },
        { do: 'credits', text: 'Credits' },
      ],
    }),
    arena: () => ({ title: 'Arena', lines: [{ do: 'afriend', text: 'Play a friend', off: !online }, { do: 'aquick', text: 'Quick match', off: !online }, { do: 'apractise', text: 'Practise' }, BACK] }),
    friend: () => ({ title: 'Play a friend', text: `<p>Send your friend the link</p>${copied && !copied.copied ? `<p class="link">${copied.link}</p>` : ''}`, lines: [{ do: 'copy', text: copied?.copied ? 'Link copied' : 'Copy link' }, BACK] }),
    // (nobody may be looking just then: the wait can be spent against the game's own rival, and the match begins
    // over it when someone comes)
    // (a match against another player decided: another against the same rival, if both ask; or away. Laid over its end)
    ended: () => {
      const s = (net ?? versusNet)?.state ?? {};
      // (a guest keeps no rating: in a quick match the other player's still moves, Patch counting the guest as 1000)
      // (Play again puts this player back in the quick match queue, whoever the match was against)
      // (a rival who left before it was decided is said on the victory itself, duel-hud.js)
      const left = s.gone && !duel?.game.forfeit ? '<p><b>Your rival left</b></p>' : '';
      // (Classic isn't ranked: nothing to sign in for there)
      if (signedIn !== false || !guest.asks || CLASSIC) {
        // (a guest in the control way is shown the line, as ever: said too, so every guest's way is known from what it was shown)
        if (signedIn === false && !CLASSIC) { const won = Boolean(duel && (duel.game.forfeit || duel.game.won.you > duel.game.won.foe)); guest.shown(won ? 'after_win' : 'after_match', { won }); }
        const say = left + (signedIn === false ? '<p class="small">Sign in to play ranked</p>' : '');
        return { title: '', text: say, esc: 'leave', lines: [{ do: 'playagain', text: 'Play again' }, { do: 'leave', text: 'Leave' }] };
      }
      // (a guest asked first: after a win, that it can start their rank; past their third match in the gate, that another needs it)
      const won = Boolean(duel && (duel.game.forfeit || duel.game.won.you > duel.game.won.foe)), where = guest.gated ? 'ranked_gate' : won ? 'after_win' : 'after_match';
      guest.shown(where, { won });
      const say = left + (guest.gated ? '<p><b>Sign in to keep playing</b></p>' : won ? '<p><b>Sign in to start your rank</b></p>' : '<p><b>Sign in to play ranked</b></p>');
      return { title: '', text: say, esc: 'leave', lines: [{ do: 'signin', text: 'Sign in', where }, ...(guest.gated ? [] : [{ do: 'playagain', text: 'Play as guest', where }]), { do: 'leave', text: 'Leave' }] };
    },
    quick: () => ({ title: 'Quick match', text: '<p>Looking for a rival</p>', lines: [{ do: 'warmup', text: 'Practise while you wait' }, BACK] }),
    // (you and the boards, as Patch keeps them: a page that draws itself)
    stats: () => ({ own: standings }),
    // (the Duel loadout over a practice, from its pause: what is changed is his at once, and the button goes back to it)
    loadout: () => ({ own: loadoutPage }),
    joining: () => ({ title: 'Play a friend', text: '<p>Joining</p>', lines: [] }),
    rules: () => ({ title: 'Rules', text: '<p class="small">Which rules a duel is fought by, while they are being tried</p>', lines: [...Object.entries(duel.sets).map(([k, v]) => ({ do: 'pick', rules: k, text: v.name, on: k === rulesKey })), BACK] }),
    controls: () => ({
      title: 'Controls',
      text: touchPrefs() ? '<div class="keys">' + [
        [SET.touchLeft ? 'Right thumb' : 'Left thumb', 'Drag to move, push farther to sprint'],
        [SET.touchLeft ? 'Left thumb' : 'Right thumb', 'Swipe to look'],
        ['↑ Jump', 'Tap again in the air to dash up'],
        ['» Dash', 'Dash where you move, or forward when still'],
        ['↓ Drop', 'Dash straight down while airborne'],
        ['Cast', 'Hold and drag to aim, release to cast'],
        ['Spells', 'Tap a shortcut or open the book'],
        ...(bossHud ? [['Dashes', 'The blue bar shows how many are ready'],
          ...(nightFight ? [['Guard', 'Tap to parry, hold to shield. Drag to turn']] : [])]
          : [['Reset', 'Tap twice to restore the world']]),
      ].map(([k, v]) => key(k, v)).join('') + '</div>' : handsTold ? handsWays() : `<div class="keys">${(device === 'pad' ? (duel
        ? CLASSIC ? [[G('ls'), 'Move'], [G('rs'), 'Aim'], [G('south'), 'Jump, and again in the air'], [G('r2'), `Dash; upward with ${G('south')} held`], [G('r1'), 'Lightning, tapped; fire, held'], [G('l2'), 'Ward'], [G('north'), 'Explosion'], [`${G('l1')} held`, 'Frost'], ['◀ or ▲', 'Wall'], [G('r3'), 'Change the view'], [G('start'), 'Pause']]
        : [[G('ls'), 'Move'], [G('rs'), 'Aim'], [G('south'), 'Jump, and again in the air'], [G('r2'), `Dash; upward with ${G('south')} held`], [G('r1'), 'Vermilion, pressed or held'], ...ORDER.map((i) => [(duel?.loadout ?? MADE)[i], i]).map(([k, i]) => { const b = SLOTS[i].pad.length > 1 ? G(SLOTS[i].pad) : SLOTS[i].pad, PAD = { spear: [`${b} held`, "Zeus's Spear: you leap; let go to throw"], chains: [b, 'Chains, at the rival you look at'], cleave: [`${b}, then ${G('r1')}`, 'Cleave: the stick draws its line'], con: [`${b}, then ${G('r1')}`, 'Constellation: the stick writes its circles'], ward: [b, 'Ward'], singularity: [`${b} held`, 'Singularity: it pulls him in; let go to burst it'], blue: [`${b} held`, 'Blue: lead the star; let go to burst it'], gaze: [`${b} held`, 'Gaze: eyes open where you look'], shield: [`${b} held`, 'Great Shield: let go to throw it back'], earth: [`${b} held`, 'Earth: look over the ground, let go for dragons'], fire: [`${b} held`, 'Fireball: let go to throw'], blast: [b, 'Explosion, where you look'], frost: [`${b} held`, 'Frost, where you look'], wall: [b, 'Wall'] }; return PAD[k]; }), [G('r3'), 'Change the view'], [G('start'), 'Pause']]
        : [[G('ls'), 'Move'], [G('rs'), 'Look'], [G('l3'), 'Sprint; in the air, drop'], [G('south'), titan ? 'Jump; in the air, dash up' : 'Jump'], [G('east'), titan ? 'Dash' : `Dash; upward with ${G('south')} held`], [G('r2'), 'Cast; hold for more'], ...(COLOSSUS ? [[`${G('r2')}, with the eleventh spell`, 'The Colossus: hold, then let go']] : []), [`${G('l1')} ${G('r1')}`, 'Change spell'], ...(SANDBOX ? [[G('west'), 'Open or close the map']] : []), [G('book'), `The book of spells: ${G('ls')} or ${G('dpad')} steps through it, ${G('south')} takes a spell up, ${G('west')} puts it on a key, ${G('east')} shuts it`], ...(titan ? [] : [[`A spell with no key, taken up`, `The wheel of keys asks which key: push ${G('rs')} toward one and press ${G('south')}; ${G('east')} leaves it`]]), [`${G('l2')} or ${G('r2')} held, in the book`, `The wheel of keys: on a spell, push ${G('rs')} toward a key and let go to tie it there`], [`${G('r2')}, then ${G('r2')} held and ${G('rs')}`, 'Cleave: time stops; draw the line, let go to cut'], [G('l2'), 'Cleave: never mind'], ...(gather && hasSpell('gather') ? [[`${G('r2')} held, facing the sun`, 'Gather: let go to drop it']] : []), ...(zenith && hasSpell('zenith') ? [[titan ? `${G('r2')} held, with Zenith` : `${G('r2')} held, the eleventh spell`, 'Zenith: look where, let go to throw']] : []), ...(titan && !dev ? [] : [[`${G('north')}, held`, 'Reset the meadow']]), [G('r3'), 'Change the view'], [G('start'), 'Pause']])
        : duel && CLASSIC ? [['W A S D', 'Move'], ['Space', 'Jump, and again in the air'], ['Shift', 'Dash; upward with Space'], ['Left button', 'Lightning, tapped; fire, held'], ['Right button', 'Ward'], ['Q or the wheel', 'Explosion'], ['E, held', 'Frost'], ['F', 'Wall'], ['V', 'Change the view'], ['P or Esc', 'Pause']]
        : duel ? [['W A S D', 'Move'], ['Space', 'Jump, and again in the air'], ['Shift', 'Dash; upward with Space'], ['Left button', 'Vermilion, pressed or held'], ...duelRows(), ['Its key again', 'Put a Cleave or Constellation away'], ['Profile, Duel loadout', 'Your spells for Arena duels'], ['V', 'Change the view'], ['P or Esc', 'Pause'], ['M', 'Sound on or off']]
        : [['W A S D', 'Move'], ['Shift', titan ? 'Dash. Held on, sprint' : 'Dash; upward with Space. Held on, sprint'], ['Space', titan ? 'Jump; in the air, dash up' : 'Jump'], ['Q', 'Drop, in the air'], ['Left button', 'Cast; hold for more'], [`${keysSaid()}, or the wheel`, 'Change spell'], ["Zeus's Spear: hold, and let go", 'A spear of lightning grows over you; let go to throw it where you look. It plants, and the sky comes down it. Longer is worse'], ['The Gaze: hold, and let go', 'Its mark lies where you point; press and hold, and the eyes open there; let go, and they shut; a quick press is one blow'], ...(SANDBOX ? [['M', 'Open or close the map']] : []), ['Tab', 'The book of spells: a click takes a spell up; Tab again shuts it'], ...(titan ? [] : [['A spell with no key, taken up', 'The wheel of keys asks which key: click one']]), ['Right button held, in the book', 'The wheel of keys: on a spell, flick to a key and let go to tie it there'], [`${keysSaid()}, in the book`, 'Tie the spell pointed at to that key at once'], ['The wheel, in the book', 'Turn the page'], ...(COLOSSUS ? [['The eleventh: hold, then let go', 'The Colossus: a giant strikes where the circle is']] : []), [`${keyOf('cleave')}: click, then drag`, 'Cleave: time stops; draw the line, let go to cut'], ['Right button', 'Cleave: never mind'], ...(gather && hasSpell('gather') ? [[`${keyOf('gather')}: hold, facing the sun`, 'Gather: let go to drop it']] : []), ...(zenith && hasSpell('zenith') ? [[`${keyOf('zenith')}: hold`, 'Zenith: look where, let go to throw']] : []), ...(titan && !dev ? [] : [['R', 'Reset the meadow']]), ['V', 'Change the view'], ['P or Esc', 'Pause'], ['H', 'Hide the line of controls']]).map(([a, b]) => key(a, b)).join('')}</div>`,
      lines: [BACK],
    }),
    settings: () => ({
      title: 'Settings',
      lines: [
        { do: 'sound', text: 'Sound', value: SET.sound ? 'on' : 'off' },
        { do: 'volume', text: 'Volume', slide: SET.volume, home: 1, value: `${Math.round(SET.volume * 100)}%`, off: !SET.sound },
        dev && { do: 'menus', text: 'Menu sounds', value: MENUS.find(([k]) => k === SET.menu)?.[1] ?? 'paper', off: !SET.sound },
        music && { do: 'music', text: 'Music', value: SET.music ? 'on' : 'off' },
        music && !begun && { do: 'piece', text: 'Piece', value: music.pieces.find((p) => p.id === SET.piece)?.name ?? '', off: !SET.music || !SET.sound },
        { do: 'view', text: 'View', value: SET.behind ? 'from behind him' : 'through his eyes' },
        q.has('hands') && { do: 'camera', text: 'Camera view', value: CAMERAS[SET.camera] ? SET.camera : 'large' },
        { do: 'shake', text: 'Screen shake', value: SHAKES[SET.shake] === undefined ? 'full' : SET.shake },
        { do: 'flashes', text: 'Flashes', value: SET.flashes === 'soft' ? 'soft' : 'full' },
        duelling && !begun && { do: 'meadow', text: 'Classic Meadow', value: 'Sandbox' },
        duelling && { do: 'rival', text: 'Rival shown', value: WAYS[SEEN.way] },
        { do: 'quality', text: 'Quality', value: qualityLabel(), off: qualityLocked },
        pendingQuality() && { do: 'restartQuality', text: 'Restart to apply' },
        { do: 'fps', text: 'Frame rate', value: SET.fps ? 'shown' : 'hidden' },
        { do: 'mouse', text: touchPrefs() ? 'Touch sensitivity' : 'Mouse sensitivity', slide: mouseAt() / (MOUSE.length - 1), home: MOUSE.indexOf(100) / (MOUSE.length - 1), value: `${MOUSE[mouseAt()]}%` },
        touchPrefs() ? { do: 'touchLeft', text: 'Move with', value: SET.touchLeft ? 'right thumb' : 'left thumb' } : { do: 'stick', text: 'Controller sensitivity', slide: stickAt() / (STICK.length - 1), home: STICK.indexOf(100) / (STICK.length - 1), value: `${STICK[stickAt()]}%` },
        dev && { do: 'look', text: 'Looking about', value: LOOKS[SET.look] ?? 'as made' },
        touchPrefs() ? { do: 'touchSize', text: 'Button size', value: Math.round(SET.touchSize * 100) + '%' } : { do: 'padkind', text: 'Controller shown as', value: KINDS.find(([k]) => k === SET.pad)?.[1] ?? KINDS[0][1] },
        { do: 'defaults', text: 'Reset to defaults' },
        BACK,
      ],
    }),
    restartQuality: () => ({
      title: 'Change quality', esc: restartFrom,
      text: `<p>Restart the ${SANDBOX ? 'sandbox' : 'fight'}?</p><p class="small">${SANDBOX ? 'The world will reset.' : 'The fight will start over.'} You can also keep playing and use the new setting next time.</p>`,
      lines: [{ do: restartFrom, text: 'Back' }, { do: 'applyQuality', text: 'Restart now' }],
    }),
    // (in a game: stopped, or, against another player, only the mouse let go, for their page goes on)
    leaveask: () => ({ title: '', esc: 'resume', text: `<p><b>Leave the match?</b></p>${net?.stakes ? '<p class="small">It counts as a loss, and Quick match is locked for 2 minutes</p>' : ''}`, lines: [{ do: 'resume', text: 'Keep playing' }, { do: 'leave', text: 'Leave', sure: true }] }),
    pause: () => ({
      title: net?.playing ? '' : 'Paused', esc: 'resume',
      lines: bossHud && bossHud.boss <= 0
        ? [{ do: 'again', text: 'Fight again' }, { do: 'leave', text: 'Leave to the title' }, { do: 'controls', text: 'Controls' }, { do: 'settings', text: 'Settings' }, { do: 'resume', text: 'Resume' }]
        : [{ do: 'resume', text: 'Resume' }, auto.queued && { do: 'restartQuality', text: 'Restart in Performance mode' }, ...(travelPage ? [{ do: 'travel', text: 'Map' }] : []), { do: 'controls', text: 'Controls' }, { do: 'settings', text: 'Settings' }, { do: 'leave', text: net?.playing ? 'Leave the duel' : 'Leave to the title' }],
    }),
    credits: () => ({
      title: 'Credits',
      text: '<p><b>Small Magic</b> is made by blendi, with Patch.</p><p>The boss fight&rsquo;s board is laid out after oddava&rsquo;s Small Magic: Eclipse.</p><p>Music: "Achaidh Cheide", "Enchanted Valley" and "Evening Fall (Harp)" by Kevin MacLeod (incompetech.com), licensed Creative Commons: By Attribution 4.0, creativecommons.org/licenses/by/4.0</p><p>Gather\'s choir: "Agnus Dei X" by Kevin MacLeod, under the same licence. Zenith\'s music: "Fate and Fortune" by Scott Buckley, released under CC-BY 4.0, www.scottbuckley.com.au</p><p>The meadow, the staff, the spells and their circles are made in code. The medallions, the frame of a life and the boss cards are painted with image models. Hyperion\'s body is made with a 3D model, and his music, "The Last Warder", with a music model.</p><p>The wizard, his moves and Hyperion\'s are from Mixamo. The recordings are from the Sonniss GDC Game Audio Bundles. The announcer is Kenney\'s Voiceover Pack: Fighter (kenney.nl), CC0.</p><p>Built on three.js, and on three-avbd by Steven Bobyn for what breaks.</p>',
      lines: [BACK],
    }),
  };
  // Looking for a rival while practising: said on the page, and what it says when one comes.
  let warming = false, seekT = 0;
  const seek = document.getElementById('seek');
  const seekSay = (text, ms = 0) => { if (!seek) return; clearTimeout(seekT); seek.hidden = !text; seek.textContent = text ?? ''; seek.classList.toggle('here', ms > 0); if (ms) seekT = setTimeout(() => { seek.hidden = true; }, ms); };
  // (a menu over a game puts the book of spells away, with nothing taken)
  const page = (to) => { document.body.classList.toggle('blurred', to !== 'main' && !net?.playing); document.body.classList.toggle('menued', begun); document.body.classList.toggle('ending', to === 'ended'); if (begun) { deaf = true; if (duel) duel.deaf = true; spells?.release(); takeUp(book?.drop() ?? -1); } menu.show(to); told(); };
  // (the menu taken off a game that goes on: the keys are the wizard's again, and nothing typed meanwhile is cast)
  const shut = () => {
    if (SANDBOX) {
      input.pressed.clear();
      input.mouse.x = input.mouse.y = input.mouse.wheel = 0;
      input.mouse.right = false;
    }
    menu.hide(); document.body.classList.remove('blurred', 'menued', 'ending'); deaf = false; input.hush = true; if (duel) { duel.deaf = false; duel.forget(); } told(); };
  // Out of a game, back to the title. (The sandbox is a different loading of the page: it is left by loading the other.)
  const leave = () => {
    sandboxEvents?.end('title');
    spellUse.said('left');
    if (!duel) { boutEnds('left'); handsSaid('left'); const u = new URL(location.href); for (const k of ['sandbox', 'boss', 'level', 'life', 'heat', 'far', 'map', 'site', 'view']) u.searchParams.delete(k); location.href = u.toString(); return; }
    const byeNow = Boolean(net?.stakes);
    if (net?.playing || warming) net.leave();
    warming = false; if (duel) duel.unsaid = false; seekSay(null);
    begun = false; paused = false; menuUp = false; sound?.dull(false); document.exitPointerLock?.();
    if (net) net.state.why = byeNow ? 'bye' : null;
    if (byeNow && !testing) leftCost().then(() => toTitle('main')); else toTitle('main');
  };
  // Leaving a Quick match, what it cost is shown over the fight before the title: You left, and the rating counting
  // down to where the room has put it (read from Patch's word, `away.<id>`, once the room has kept the match; a guest,
  // or a word that doesn't come, is shown the loss alone).
  function leftCost() {
    return new Promise((done) => {
      const el = document.createElement('div'); el.id = 'leftcost';
      el.innerHTML = `<style>#leftcost{position:fixed;inset:0;z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.2vh;pointer-events:none;font-family:'Palatino Linotype','Book Antiqua',Palatino,Georgia,serif;background:radial-gradient(ellipse at center,rgba(10,7,22,.35),rgba(10,7,22,.78));opacity:0;transition:opacity .35s ease}#leftcost.on{opacity:1}#leftcost .big{font-size:clamp(56px,12.5vh,150px);font-weight:700;line-height:1;color:#f2dcd6;filter:drop-shadow(0 .035em 0 rgba(24,14,6,.55)) drop-shadow(0 .05em .3em rgba(6,4,16,.7));animation:lc-in .8s cubic-bezier(.2,.7,.2,1) .1s both}#leftcost .row{display:flex;align-items:baseline;gap:1.4vh;opacity:0;translate:0 1vh;transition:opacity .4s ease,translate .4s ease}#leftcost .row.on{opacity:1;translate:0}#leftcost small{font-size:clamp(11px,1.6vh,18px);letter-spacing:.34em;text-transform:uppercase;color:#f1d9a4;opacity:.75}#leftcost b{font-weight:400;font-size:clamp(30px,5.6vh,66px);font-variant-numeric:tabular-nums;background:linear-gradient(180deg,#fff8dc 0%,#f3d58c 40%,#c99a45 78%);-webkit-background-clip:text;background-clip:text;color:transparent}#leftcost em{font-style:normal;font-size:clamp(18px,3vh,36px);font-variant-numeric:tabular-nums;color:#ff8f7a;text-shadow:0 0 18px rgba(255,120,100,.4),0 2px 10px rgba(6,4,16,.9)}#leftcost .loss{font-size:clamp(14px,2.2vh,26px);letter-spacing:.2em;text-transform:uppercase;color:#f1d9a4}@keyframes lc-in{from{opacity:0;transform:translateX(-3.5%)}to{opacity:1;transform:none}}</style><div class="big">You left</div><div class="row rated"><small>Rating</small><b></b><em></em></div><div class="row loss">Counts as a loss</div>`;
      // (over the fight it was left, the title kept out of sight until it is done)
      lobby.style.visibility = 'hidden';
      document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on'));
      const rated = el.querySelector('.rated'), n = el.querySelector('b'), by = el.querySelector('em'), loss = el.querySelector('.loss');
      const from = performance.now(); let shownAt = 0;
      const finish = () => { el.classList.remove('on'); setTimeout(() => { el.remove(); lobby.style.visibility = ''; done(); }, 380); };
      const count = (value, change) => {
        by.textContent = signed(change); rated.classList.add('on'); const t0 = performance.now();
        const step = (t) => { const k = Math.min(1, (t - t0) / 1100), e = 1 - (1 - k) ** 3; n.textContent = Math.round(value - change * (1 - e)).toLocaleString('en'); if (k < 1) requestAnimationFrame(step); else setTimeout(finish, 1500); };
        requestAnimationFrame(step);
      };
      const ask = async () => {
        const a = await net?.readAway?.().catch?.(() => null) ?? null;
        if (a?.change != null && a?.value != null) { count(a.value, a.change); return; }
        // (a guest has no rating to lose: the loss is said at once)
        if (signedIn !== false && performance.now() - from < 4500) { setTimeout(ask, 500); return; }
        loss.classList.add('on'); shownAt = performance.now(); setTimeout(finish, 1600);
      };
      setTimeout(ask, 600);
      lab.leftCost = { el, get shownAt() { return shownAt; } };
    });
  }
  const menu = !testing ? createMenu({
    root: lobby, name: '<span class="logo" role="img" aria-label="Small Magic"></span>', under: duel ? 'a duel of wizards' : SANDBOX ? (vale ? 'Bellwater Vale' : 'Classic Meadow') : 'a meadow, and eleven spells', pages,
    hear: (what, l) => {
      // Don't queue a burst of old hover sounds on a suspended audio clock.
      if (titled && sound?.ctx.state === 'suspended') return;
      if (l?.do !== 'menus') sound?.cue('menu', { set: SET.menu, what: what === 'choose' && ['practise', 'friend', 'quick', 'sandbox', 'afriend', 'aquick', 'apractise'].includes(l?.do) ? 'start' : what });
    },
    act: function choose(l) {
      const act = l.do;
      if (act === 'resume') { if (!SANDBOX && !touchActive) dom.requestPointerLock?.()?.catch?.(() => {}); if (net?.playing) shut(); else setPaused(false); return; }
      if (act === 'again') { if (!touchActive) dom.requestPointerLock?.()?.catch?.(() => {}); setPaused(false); if (fell.going < 0) fell.going = 0; return; }
      // (a match being had, of either duel: asked first, for leaving it loses it; in the Arena it shuts Quick match a while)
      if (act === 'leave' && net?.fighting && !l.sure) { page('leaveask'); return; }
      if (act === 'leave') return leave();
      if (act === 'loadout') { page('loadout'); return; }
      // (a guest asked to sign in: Patch asks them; signed in, the page is drawn again as theirs)
      if (act === 'signin') { guest.ask(l.where ?? 'after_match').then(() => menu.draw()); return; }
      // (a guest in the gate, past their third match: another needs them signed in first; practice never does)
      if (signedIn === false && guest.gated && !CLASSIC && ['friend', 'quick', 'playagain', 'requeue'].includes(act)) {
        guest.shown('ranked_gate', { won: false });
        guest.ask('ranked_gate').then((p) => { if (p) choose(l); else menu.draw(); });
        return;
      }
      if (act === 'playagain' && l.where && signedIn === false) guest.passed(l.where);
      // (the other duel: kept for next time, and the page opened again in it, for the place is made for one)
      if (mobileTitle && ['duels', 'practise', 'friend', 'quick'].includes(act)) sound?.prepareDuel?.();
      if (['practise', 'friend', 'quick'].includes(act)) modeChosen(act);
      if (act === 'sandbox' || act === 'meadow') modeChosen('sandbox', act === 'meadow' ? 'meadow' : 'bellwater');
      if (act === 'practise') start(device === 'pad');
      // (another player is fought in the duel: the new fight in the meadow is not finished, and is not opened from here)
      else if (act === 'friend') { copied = null; net.friend(); }
      else if (act === 'quick') net.quick();
      else if (act === 'rematch') { (net ?? versusNet).rematch(); menu.draw(); }
      // (back in the queue at once, practising against the game's own rival while it looks)
      // (Classic has no Quick match: after its match, back to the Duels page, to play a friend again or practise)
      else if (act === 'playagain' && CLASSIC && net) { leave(); page('duels'); }
      else if (act === 'playagain') { if (!net && versusNet) { shut(); dom.requestPointerLock?.()?.catch?.(() => {}); versusNet.again(); } else { leave(); net.quick(); } }
      else if (act === 'requeue') { if (versusNet) { location.search = '?sandbox&versus&go=quick'; return; } leave(); net.quick(); }
      else if (act === 'afriend' || act === 'aquick' || act === 'apractise') { track('mode_chosen', { mode: `arena_${act.slice(1)}` }); location.search = `?sandbox&versus${act === 'apractise' ? '' : `&go=${act.slice(1)}`}`; }
      else if (act === 'warmup') { warming = true; if (duel) duel.unsaid = true; seekSay('Looking for a rival'); start(device === 'pad'); }
      else if (act === 'copy') net.invite().then((r) => { copied = r; menu.draw(); });
      else if (act === 'bosses') page('bosses');
      else if (act === 'handmode') { modeChosen('hands'); location.search = '?sandbox&hands'; }
      else if (act === 'sandbox' || act === 'meadow') {
        if (titled && music?.on && SET.sound && SET.music && SET.volume > 0) try {
          sessionStorage.setItem(scoreKey, JSON.stringify({ piece: SET.piece, at: music.state.at, until: Date.now() + 30000 }));
        } catch { /* navigation still works without storage */ }
        const u = new URL(location.href);
        for (const key of ['map','site','view']) u.searchParams.delete(key);
        u.searchParams.set('sandbox', '');
        if (act === 'meadow') u.searchParams.set('map', 'meadow');
        location.href = u.toString().replace('sandbox=', 'sandbox');
      }
      else if (act === 'pick') pickRules(l.rules);
      else if (act === 'sound') { SET.sound = !SET.sound; settle(); menu.draw(); }
      else if (act === 'fps') { SET.fps = !SET.fps; settle(); menu.draw(); }
      else if (act === 'quality') { const all = qualityChoices(offersPerformance()); SET.quality = all[(all.indexOf(SET.quality) + 1) % all.length]; changeQuality(); settle(); menu.draw(); qualityPicked(); }
      else if (act === 'restartQuality' && pendingQuality()) { restartFrom = menu.page; page('restartQuality'); }
      else if (act === 'applyQuality' && pendingQuality()) { qualitySaid(); location.reload(); }
      else if (act === 'music') { SET.music = !SET.music; settle(); menu.draw(); }
      else if (act === 'camera') { const all = Object.keys(CAMERAS); SET.camera = all[(Math.max(0, all.indexOf(SET.camera)) + 1) % all.length]; settle(); menu.draw(); }
      else if (act === 'shake') { const all = Object.keys(SHAKES); SET.shake = all[(Math.max(0, all.indexOf(SET.shake)) + 1) % all.length]; settle(); menu.draw(); }
      else if (act === 'rival') { const all = Object.keys(WAYS); SET.rival = all[(all.indexOf(SEEN.way) + 1) % all.length]; settle(); menu.draw(); }
      else if (act === 'flashes') { SET.flashes = SET.flashes === 'soft' ? 'full' : 'soft'; settle(); menu.draw(); }
      else if (act === 'volume') { const v = Math.min(1, Math.max(0, Math.round((l.to !== undefined ? l.to : SET.volume + 0.05 * l.by) * 20) / 20)); if (v !== SET.volume) { SET.volume = v; settle(); menu.draw(); } }
      else if (act === 'touchLeft') { SET.touchLeft = !SET.touchLeft; settle(); menu.draw(); }
      else if (act === 'touchSize') { SET.touchSize = SET.touchSize === 1 ? 1.1 : SET.touchSize === 1.1 ? .9 : 1; settle(); menu.draw(); }
      else if (act === 'mouse') { const n = MOUSE.length - 1, i = Math.min(n, Math.max(0, l.to !== undefined ? Math.round(l.to * n) : mouseAt() + l.by)); const setting = touchPrefs() ? 'touchLook' : 'mouse'; if (MOUSE[i] / 100 !== SET[setting]) { SET[setting] = MOUSE[i] / 100; settle(); menu.draw(); } }
      else if (act === 'stick') { const n = STICK.length - 1, i = Math.min(n, Math.max(0, l.to !== undefined ? Math.round(l.to * n) : stickAt() + l.by)); if (STICK[i] / 100 !== SET.stick) { SET.stick = STICK[i] / 100; settle(); menu.draw(); } }
      // (all of Settings as it was made; what only ?dev shows is left as it is)
      else if (act === 'defaults') { Object.assign(SET, AS_MADE, dev ? { menu: SET.menu, look: SET.look } : null); changeQuality(true); settle(); showDevice(); menu.draw(); }
      else if (act === 'menus') { const i = MENUS.findIndex(([k]) => k === SET.menu); SET.menu = MENUS[(i + 1) % MENUS.length][0]; settle(); menu.draw(); setTimeout(() => sound?.cue('menu', { what: 'choose', set: SET.menu }), 260); }
      else if (act === 'piece') { const all = music.pieces, i = all.findIndex((p) => p.id === SET.piece); SET.piece = all[(i + 1) % all.length].id; settle(); menu.draw(); }
      else if (act === 'view') { SET.behind = !SET.behind; settle(); menu.draw(); }
      else if (act === 'look') { SET.look = (SET.look + 1) % LOOK.length; settle(); menu.draw(); }
      else if (act === 'padkind') { const i = KINDS.findIndex(([k]) => k === SET.pad); SET.pad = KINDS[(i + 1) % KINDS.length][0]; settle(); showDevice(); menu.draw(); }
      else if (act === 'stats') page(act);
      else if (act === 'back') { if (!begun && (net?.state.phase === 'waiting' || net?.state.phase === 'joining')) net.leave(); else page(begun ? 'pause' : 'main'); }
      else if (act === 'travel') { mapFromPlay = false; page('travel'); }
      else if (pages[act]) page(act);
    },
  }) : null;
  onSignedIn = () => menu?.draw();
  lab.menu = menu;
  if (menu && SANDBOX) {
    const { createSandboxTravel } = await import('./vale/sandbox-travel.js');
    travelPage = createSandboxTravel({
      root: lobby, ctx: vale,
      onOpen: () => sandboxEvents?.open(mapFromPlay),
      onTravel: sandboxEvents?.travel,
      onSwitch: () => { sandboxEvents?.end('switch'); spellUse.said('left'); },
      back: () => mapFromPlay ? setPaused(false) : page('pause'),
      resume: () => setPaused(false),
      controls: () => device === 'pad' ? { choose: G('south'), back: G('east'), move: G('dpad') } : null,
      hear: what => sound?.cue('menu', { set: SET.menu, what }),
    });
  }
  // (the bosses' page: it lies in the menu, and is one of its pages)
  if (menu) bossSelect = createBossSelect({ root: lobby, bosses: mobileTitle ? BOSSES.filter(b => !b.sealed) : BOSSES, levels: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], level, board: true, kept: (l, id = 'sun') => { try { return Number(localStorage.getItem((id === NIGHT_BOSS.id ? NIGHT_BOSS.kept : WON.kept) + (l === 'hard' ? '' : `.${l}`)) ?? NaN); } catch { return NaN; } }, fight: (b, l = level) => { try { localStorage.setItem(LEVEL_KEPT, l); } catch { /* nowhere to keep it */ } modeChosen('boss'); location.search = `?sandbox&boss${b.id === NIGHT_BOSS.id ? '=night' : ''}&level=${l}`; }, back: () => page('main'), hear: (what) => sound?.cue('menu', { set: SET.menu, what: what === 'choose' ? 'start' : what === 'no' ? 'back' : what }) });
  lab.bossSelect = bossSelect;
  // (the duels' page: it lies in the menu too. A way into a duel taken there, in the duel chosen there: the page is made
  // for one (src/mode.js), so for the other it is opened again in it, and the way taken once it is ready)
  const takeWay = (way, mode = MODE) => {
    if (mode === MODE) return menu.run({ do: way });
    try { localStorage.setItem(MODE_KEPT, mode); sessionStorage.setItem(GO_KEPT, way); } catch { /* not kept: it opens, and waits */ }
    location.href = urlFor(mode);
  };
  if (menu) duelSelect = createDuelSelect({ root: lobby, online: () => online, away: () => net?.away ?? null, play: (way, mode) => takeWay(way, mode), chose: (mode) => track('duel_mode_chosen', { mode }), back: () => page('main'), hear: (what) => sound?.cue('menu', { set: SET.menu, what }) });
  lab.duelSelect = duelSelect;
  // (an empty board's way onto it: a quick match in the duel, or the boss at the level shown)
  const goFrom = (what, l) => {
    if (what === 'fight') { try { localStorage.setItem(LEVEL_KEPT, l); } catch { /* nowhere to keep it */ } modeChosen('boss'); location.search = `?sandbox&boss&level=${l}`; }
    else { modeChosen('quick'); if (net) net.quick(); else location.search = ''; }
  };
  // (the Duel loadout's way out: from the profile, into practice in the Arena with it)
  if (loadoutPick) loadoutPick.act = { text: 'Try in practice', go: () => takeWay('practise', 'arena') };
  if (menu) standings = createStandings({ root: lobby, go: goFrom, boss: BOSS.name, others: [{ id: NIGHT_BOSS.id, name: NIGHT_BOSS.name }], levels: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], level, spells: loadoutPick, back: () => page('main'), hear: (what) => sound?.cue('menu', { set: SET.menu, what: what === 'choose' ? 'start' : what }) });
  // (you, at the top right of the title, in place of a Stats line in its list: your profile, a click away)
  if (menu) {
    const me = createMeButton({ root: lobby, open: () => page('stats'), held: () => placesOf(['easy', 'normal', 'hard']) });
    const show = menu.show.bind(menu), hide = menu.hide.bind(menu);
    menu.show = (to) => { show(to); me.shown = to === 'main' && !begun; };
    menu.hide = () => { hide(); me.shown = false; };
    lab.me = me;
    // (Quick match locked after leaving one: how long, beside your picture, and in the title's word on it, every half
    // second; on opening the page too, from what this browser keeps and Patch's word, so a reload still shows it)
    const awayTick = () => {
      const a = net?.away; me.lock = a?.left ?? 0;
      for (const s of lobby.querySelectorAll('[data-awayleft]')) s.textContent = a ? mmss(a.left) : '0:00';
      if (!a && ['bye', 'away'].includes(net?.state.why) && menu.page === 'main' && !begun) { net.state.why = null; menu.draw(); }
    };
    setInterval(awayTick, 500); net?.readAway?.().then(awayTick, () => {});
  }
  lab.standings = standings; onTimeKept = (wait) => standings?.check(wait); standings?.prime();
  if (touchMode && spells) {
    const cancel = () => {
      spells.release(true);
      if (padCast || spells.gathering) spells.broken(0);
      padCast = false;
    };
    input.lockable = false;
    touch = input.enableTouch({ guard: nightFight?.guard, onCancel: cancel, dashState: () => hop, sensitivity: SET.touchLook, leftHanded: !!SET.touchLeft, size: SET.touchSize });
    touchMenu = createTouchMenu({
      spells, domain, cleave, nadir,
      locked: () => Boolean(cleave?.locked || giant?.locked || zenith?.locked || nadir?.locked || doom?.locked),
      onSelect: i => spells.select(i, false),
      onInterrupt: reason => { if (reason !== 'select' || touch.casting) touch.cancel(); },
      onCancelCast: () => {
        touch.cancel(); spells.cancelSpot(); cleave?.cancel(); domain?.cancel();
      },
      onView: () => { if (me) third = !third; },
      boss: bossHud ? (nightFight ? 'night' : 'sun') : null,
      guardHint: nightFight ? () => nightFight.state === 'enter' : null,
      onAgain: () => { if (['won', 'fell'].includes(touchOutcome())) fell.going = 0; },
      onLeave: leave,
      onReset: askReset, onMap: toggleMap, onPause: () => setPaused(true),
    });
  }
  if (mobileUI) {
    // Listen to real pointer sources before compatibility mouse events. A tap
    // that opens the world must not also launch the first spell.
    addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { useDevice('keys'); return; }
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (mobileTitle && !titled) return;
      if (document.pointerLockElement === dom) document.exitPointerLock?.();
      byPad = false;
      // A stick that is still tilted must not take the HUD straight back.
      if (device === 'pad') was.waitForNeutral = was.engaged;
      useDevice('touch');
    }, true);
  }
  // A desktop browser on a touchscreen keeps its desktop user agent, so it starts with keys.
  // Its first touch on the sandbox title (before anything has begun, so nothing is lost)
  // reloads once with touch controls. touch=0 still opts out.
  if (SANDBOX && !touchMode && !q.has('touch') && !capture && !testing) {
    addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch' || begun) return;
      const url = new URL(location.href);
      url.searchParams.set('touch', '1');
      location.replace(url.toString());
    }, { capture: true, once: true });
  }
  if (touchMode && spells) {
    addEventListener('pointerup', e => {
      if (touchActive && ready && !begun && !titleOn) {
        sound?.wake(); start(false);
        mobileSession?.enter(e);
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && touchActive && begun) setPaused(true);
    });
  }
  if (window.__phonePreview || q.has('mobtest')) window.__mobileTest = {
    audioStats: () => sound?.audioStats?.(),
    snapshot: () => ({
      level: frameBudget?.level,
      x: walker.feet.x, z: walker.feet.z, yaw: walker.yaw, pitch: walker.pitch,
      spell: SPELLS[spells?.selected]?.key, holding: !!spells?.cast.holding,
      begun, paused, menu: menu?.shown ? menu.page : null, travel: menu?.shown && menu.page === 'travel',
      book: !!touchMenu?.open, quality: grade.name, fps: mobileFps, totalFrames: mobileFrames,
      casts: mobileCasts, device, physics: ruin?.fallback ? 'fallback' : ruin ? 'native' : 'none'
    })
  };
  showDevice();
  // (what the menu shows follows what is going on with the other player)
  const draw = () => {
    if (!menu || !titled) return;
    const s = net.state, on = menu.page;
    const want = s.phase === 'joining' ? 'joining' : s.phase === 'waiting' ? (s.mode === 'quick' ? 'quick' : 'friend') : ['friend', 'quick', 'joining'].includes(on) ? (duelSelect ? 'duels' : 'main') : on;
    if (want !== on) page(want); else menu.draw();
  };
  // Which rules: kept from one visit to the next; in a duel, the keys 5 6 7 8 9 0 change them (the room's maker's do, for both).
  const KEYS = { Digit5: 'duel', Digit6: 'blast', Digit7: 'now', Digit8: 'ring', Digit9: 'fade', Digit0: 'spark' };
  let rulesKey = q.get('rules') ?? 'duel';
  try { if (dev && !q.has('rules')) rulesKey = localStorage.getItem('duel-rules-3') ?? 'duel'; } catch { /* nowhere to keep it */ }
  if (!duel?.sets[rulesKey]) rulesKey = 'duel';
  const pickRules = (key) => {
    rulesKey = key;
    try { localStorage.setItem('duel-rules-3', key); } catch { /* nowhere to keep it */ }
    if (net.playing) net.setRules(key); else { net.setRules(key); duel.again(key); }
    draw();
  };
  if (duel) { net.setRules(rulesKey); duel.use(rulesKey); }
  if (duel && q.has('chained')) duel.mind.drill = true;
  onNet = (s) => {
    if (s.phase === 'playing') forfeitWon = null;
    if (warming && s.phase === 'playing') {
      // a rival has come while the wait was being spent practising: the match begins over the practice, from its
      // first round, whatever was going on (a menu up, the game stopped)
      warming = false; if (duel) duel.unsaid = false;
      seekSay('Your rival is here', 3200);
      if (paused) setPaused(false);
      if (menu?.shown) shut();
      input.hush = true; duel.forget();
    } else if (warming && s.phase !== 'waiting' && s.phase !== 'joining') {
      // (the looking came to nothing: the practice goes on as plain practice)
      warming = false; if (duel) duel.unsaid = false; seekSay(null);
    } else if (s.phase === 'playing' && !begun) {
      // the other player is here: the title goes, and the page runs whatever the mouse is doing
      fromTitle(); input.hush = true;
      begun = true; paused = false; pauseEl.hidden = true;
      title.classList.add('gone'); setTimeout(() => { if (begun) title.hidden = true; }, 1400);
      dom.requestPointerLock?.()?.catch?.(() => {});
      run();
    } else if (begun && s.phase === 'idle' && s.why) {
      // the duel ended under them: back to the title, which says why
      begun = false; document.exitPointerLock?.();
      paused = false; menuUp = false; sound?.dull(false);
      if (titleOn) toTitle('main'); else { title.hidden = false; title.classList.remove('gone'); run(); }
    }
    draw(); told();
    if (menu?.page === 'ended') menu.draw();
  };
  // A match against another player decided: once who won has been said, the mouse is let go and its end offers a
  // rematch, or away; the next match begun (both asked) takes it off again, and the mouse is taken up if it can be.
  onVersusNet = () => { if (menu?.page === 'ended') menu.draw(); };
  afterDuel = () => {
    // (the arena's: a match against another player decided, or the rival gone after it)
    if (menu && versus && versusNet?.state.phase === 'playing' && versus.net) {
      const ended = versus.game.phase === 'done';
      if (ended && versus.game.t > 1.6 && menu.page !== 'ended' && !['controls', 'settings'].includes(menu.page)) { page('ended'); document.exitPointerLock?.(); }
      else if (!ended && menu.page === 'ended') { shut(); dom.requestPointerLock?.()?.catch?.(() => {}); }
      return;
    }
    if (!menu || !duel || !net?.playing || !begun) return;
    const ended = duel.game.phase === 'done';
    if (ended && duel.game.t > 1.6 && menu.page !== 'ended' && !['controls', 'settings'].includes(menu.page)) { page('ended'); document.exitPointerLock?.(); }
    else if (!ended && menu.page === 'ended') { shut(); dom.requestPointerLock?.()?.catch?.(() => {}); }
  };
  addEventListener('blur', () => setPaused(true));
  document.addEventListener('visibilitychange', () => { shown = !document.hidden; if (music) music.hidden = document.hidden; if (document.hidden) setPaused(true); else run(); });
  document.addEventListener('pointerlockchange', () => {
    const now = document.pointerLockElement === dom;
    // (the aim playground lets the mouse go for its sliders: the fight goes on under it)
    if (locked && !now && !byPad && !aimLab?.shown) setPaused(true);
    // (against another player nothing stops: the menu is only laid over the fight, and goes when the mouse is taken up)
    if (menu && begun && net?.playing) { if (locked && !now) { if (menu.page !== 'ended') page('pause'); } else if (now && menu.shown) shut(); }
    locked = now; if (now) byPad = false; told();
  });
  addEventListener('keydown', (e) => {
    useDevice('keys');
    if (e.code === 'KeyH') hint.classList.toggle('off');
    if (!begun) { if (titleOn) { if (menu.key(e)) e.preventDefault(); } else if (!['F11', 'F12'].includes(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) start(false); return; }
    if (e.code === 'KeyM' && travelPage && !e.altKey && !e.metaKey && !e.ctrlKey) {
      if (!e.repeat) toggleMap();
      e.preventDefault();
      return;
    }
    // (a menu over the game takes the keys; P carries on as it stopped)
    // (Tab, in an Arena practice: the Duel loadout, over the paused fight; Tab again, back to it)
    if (e.code === 'Tab' && loadoutPage && !CLASSIC && !net?.playing && !e.repeat) { e.preventDefault(); if (loadoutHost) setPaused(false); else if (!menu?.shown) { setPaused(true); if (paused) page('loadout'); } else if (paused) page('loadout'); return; }
    if (menu?.shown) { if ((e.code === 'KeyP' || (e.code === 'Tab' && handsControls)) && !e.repeat) { e.preventDefault(); if (e.code === 'Tab') handsShutAt = performance.now(); if (paused) setPaused(false); else if (net?.playing) shut(); } else if (menu.key(e)) e.preventDefault(); return; }
    // (P stops the game; against another player nothing can stop, and it only lets the mouse go and lays the menu over the fight)
    if (e.code === 'KeyP' && !e.repeat) { if (net?.playing) { document.exitPointerLock?.(); if (menu) page('pause'); } else setPaused(!paused); }
    if (e.code === 'KeyV' && me) third = !third;
    // (K, in Practise: the Chains drill, he casts the Chains at you again and again, for trying a struggle out of them)
    // (L, in Practise: the aim playground, how far off your look the Constellation and Vermilion still find him)
    if (e.code === 'KeyL' && aimLab && !net?.playing && !e.repeat) { const was = aimLab.press(); seekSay(was === 'shut' ? null : 'Aim help · L to close'); }
    if (e.code === 'KeyK' && duel && !net?.playing && !e.repeat) { duel.mind.drill = !duel.mind.drill; duel.mind.drillT = 1; seekSay(duel.mind.drill ? 'Chains drill · K to stop' : null); }
    if (e.code === 'KeyR' && !e.repeat && spells && begun && !paused) askReset();
    // (the book of spells up: a number key ties the spell pointed at to that key, or the one its wheel of keys is round)
    if (book?.shown && !e.repeat) { const n = CODES.indexOf(e.code); if (n >= 0) takeUp(book.key(n)); }
    // (which rules: against the game's own rival, anyone's keys; against a player, the room's maker's)
    if (dev && duel && KEYS[e.code] && !e.repeat && (!net.playing || net.state.maker)) pickRules(KEYS[e.code]);
  });
  // (the book of spells up: a click takes what is pointed at, or brings up the wheel of keys to ask which key if it
  // has none, and on that wheel chooses the key; the right button held on a spell holds that wheel up, is never mind
  // to one that is asking, and off any spell puts the book away; none of them is a cast)
  addEventListener('mousedown', (e) => { if (book?.shown && begun && !paused && !menu?.shown && e.button !== 1) { if (e.button !== 2) takeUp(book.take()); else if (book.asking) book.refuse(); else if (book.pointed >= 0 || book.wheeled) wheelHeld = true; else takeUp(book.drop()); spells.release(); } });
  addEventListener('mouseup', (e) => { if (e.button === 2) wheelHeld = false; else if (e.button === 0 && book?.shown && begun) takeUp(book.lift()); });
  addEventListener('blur', () => { wheelHeld = false; });
  // A touch also emits a compatibility mousedown. Real mouse input already
  // selected keys in the pointerdown listener above.
  addEventListener('mousedown', () => { if (touchPrefs()) return; useDevice('keys'); if (!begun) { if (!titleOn) start(false); } else if (paused) { if (!menu) { dom.requestPointerLock?.()?.catch?.(() => {}); setPaused(false); } } else if (!locked && !menu?.shown && !testing) dom.requestPointerLock?.()?.catch?.(() => {}); });
  // A pad, looked at every frame, even while the game is stopped: any of its buttons says it is what is in hand; in a
  // menu its d-pad or left stick moves, its bottom button chooses and its right one goes back; and Start stops the
  // game and starts it again (against another player, lays the menu over the fight and takes it off).
  const was = { start: false, south: false, east: false, way: 0, since: 0, side: 0, sideSince: 0, last: performance.now(), connected: false, engaged: false, waitForNeutral: false };
  const padWatch = () => {
    const pad = testing || q.has('nopad') ? null : padNow();
    const now = performance.now(), dt = (now - was.last) / 1000; was.last = now;
    const down = (i) => Boolean(pad?.buttons[i]?.pressed);
    const any = Boolean(pad?.buttons.some((b, i) => i !== 16 && (b.pressed || b.value > 0.4))), tilt = pad ? Math.max(...[0, 1, 2, 3].map((i) => Math.abs(axis(pad, i)))) : 0;
    if (mobileUI) {
      was.engaged = any || tilt > 0.5;
      if (!was.engaged) was.waitForNeutral = false;
      if (was.waitForNeutral && device === 'touch') {
        requestAnimationFrame(padWatch);
        return;
      }
    }
    if (mobileTitle && was.connected !== !!pad) {
      was.connected = !!pad;
      document.documentElement.classList.toggle('mobile-connected', was.connected);
    }
    // Some browsers lose the pad without dispatching gamepaddisconnected.
    if (mobileUI && !pad && device === 'pad' && (touch || titled)) {
      byPad = false;
      useDevice('touch');
      if (!begun && !titleOn && begin) begin.textContent = 'Tap to begin';
    }
    if (pad && (any || tilt > 0.5)) { padKind = kindOf(pad.id); useDevice('pad'); if (begun) byPad = true; }
    if (any && !begun && !titleOn) start(true);
    const startDown = down(9), south = down(0), east = down(1), west = down(2);
    if (begun && west && !was.west && travelPage && !book?.shown) toggleMap();
    was.west = west;
    if (menu?.shown) {
      // (held, a way goes on being stepped: after a moment, and then quickly)
      const ay = axis(pad, 1), way = down(12) || ay < -0.6 ? -1 : down(13) || ay > 0.6 ? 1 : 0;
      if (way !== was.way) { was.since = 0; if (way) menu.key({ code: way < 0 ? 'ArrowUp' : 'ArrowDown' }); }
      else if (way) { was.since += dt; if (was.since > 0.42) { was.since -= 0.13; menu.key({ code: way < 0 ? 'ArrowUp' : 'ArrowDown' }); } }
      was.way = way;
      // (and left or right moves a slider, a step at a time and then, held, quickly)
      const ax = axis(pad, 0), side = way ? 0 : down(14) || ax < -0.6 ? -1 : down(15) || ax > 0.6 ? 1 : 0;
      if (side !== was.side) { was.sideSince = 0; if (side) menu.key({ code: side < 0 ? 'ArrowLeft' : 'ArrowRight' }); }
      else if (side) { was.sideSince += dt; if (was.sideSince > 0.36) { was.sideSince -= 0.07; menu.key({ code: side < 0 ? 'ArrowLeft' : 'ArrowRight' }); } }
      was.side = side;
      if (south && !was.south) menu.key({ code: 'Enter' });
      else if (east && !was.east) menu.key({ code: 'Escape' });
      else if (startDown && !was.start && begun) { if (paused) setPaused(false); else if (net?.playing) shut(); }
    } else if (begun && startDown && !was.start) { byPad = true; if (net?.playing) page('pause'); else setPaused(true); }
    was.start = startDown; was.south = south; was.east = east;
    requestAnimationFrame(padWatch);
  };
  requestAnimationFrame(padWatch);
  // (with a pad plugged in, they are told it can begin the game too)
  addEventListener('gamepadconnected', () => { if (!testing && !handsAsking && !handsWhy) begin.textContent = touchMode ? 'Tap or press a button to begin' : 'Click, or press any button, to begin'; });
  // Patch may ask for less to be drawn on a PC that struggles: it lowers the pixel ratio the page sees, so the view is fitted again
  window.patch?.addEventListener?.('qualitychange', () => { renderer.setPixelRatio(drawRatio()); fitView(); });
  // ready: the bar is full, and they are asked to begin
  ready = true;
  bar?.style.setProperty('--p', 1);
  loading?.remove();
  if (begin) { begin.hidden = titleOn; if (touchActive) begin.textContent = 'Tap to begin'; }
  // Leave only the world ambience under "Click to begin".
  if (arrival && earlyMusic) earlyMusic.on = false;
  // (a duel: the cover goes, and there is the meadow with the menu over it)
  if (titleOn) { title.classList.add('gone'); setTimeout(() => { title.hidden = true; }, 1400); toTitle('main'); }
  if (testing) start(false);
  // (Patch's test holds the walking keys for a few seconds, several times over, and looks for the picture moving each
  // time: so once they have been let go a while, the duel is begun again, and he walks from his own end each time and
  // not into the ring's edge.)
  if (testing && duel) {
    const walk = new Set(); let idle = 0, from = null;
    addEventListener('keydown', (e) => { if (['KeyW', 'ArrowUp'].includes(e.code)) walk.add(e.code); });
    addEventListener('keyup', (e) => walk.delete(e.code));
    setInterval(() => {
      if (!begun || duel.game.phase !== 'fight') { from = null; idle = 0; return; }
      from ??= { x: walker.feet.x, z: walker.feet.z };
      idle = walk.size ? 0 : idle + 0.25;
      if (idle >= 2 && Math.hypot(walker.feet.x - from.x, walker.feet.z - from.z) > 3) { from = null; idle = 0; duel.again(rulesKey); }
    }, 250);
  }
  // (opened from a friend's link: straight into their room)
  // (or come back to a friend's room after the page was opened again in its mode: net.js)
  let kept = null;
  try { kept = sessionStorage.getItem(ROOM_KEPT); sessionStorage.removeItem(ROOM_KEPT); } catch { /* not kept */ }
  let go = null;
  try { go = sessionStorage.getItem(GO_KEPT); sessionStorage.removeItem(GO_KEPT); } catch { /* not kept */ }
  if (kept && net) net.join(kept);
  // (opened again in the duel chosen on the Duels page: the way taken there)
  else if (go && menu && ['quick', 'friend', 'practise'].includes(go)) menu.run({ do: go });
  else net?.launched().then((code) => { if (code) net.join(code); });
}
lab.reset = resetMeadow; lab.askReset = askReset; lab.fightAgain = fightAgain;
lab.ready = true;
if (autoPerformance) autoFound();
confirmStartupGrade();
// (for the game's numbers: the page is ready to use, so long after it began to load; whether it is the tab's first, and on a touch screen)
{
  let first = true;
  try { first = !sessionStorage.getItem('small-magic.ready'); sessionStorage.setItem('small-magic.ready', '1'); } catch { /* not kept */ }
  const page = duelling ? 'title' : q.has('boss') ? 'boss' : q.has('hands') ? 'hands' : q.has('versus') ? 'versus' : 'sandbox';
  if (!capture) track('game_ready', { seconds: secs(performance.now() / 1000), mode: page, sandbox_map: sandboxEvents?.map, quality: grade.name, quality_level: grade.name, first, touch: matchMedia('(pointer: coarse)').matches,
    ...(mobileDevice && (sandboxEvents || touchBoss) ? { mobile: true, physics: ruin?.fallback ? 'fallback' : ruin ? 'native' : 'none' } : {}) });
}
if (q.has('hands') && !handsFirst) handCasting(true);
// for the measuring tools
window.__block = { ready: true, timings, set() {} };
if (window.__mobileTest) window.__mobileTest.readyAt = performance.now();
// (the measuring tools go straight in)
lab.begin = () => { if (!begun) { leaveTitle?.(); book?.warm(false); begun = true; title?.remove(); run(); } };
