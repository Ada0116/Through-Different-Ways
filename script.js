'use strict';

const $ = (id) => document.getElementById(id);
const image = (name) => `assets/${name}.webp`;
const modes = ['Visual', 'Audio', 'Touch', 'Spatial'];
const cardSummaries = [
  'Notice patterns, gestures, and numbers.',
  'Listen for length, count, and order.',
  'Read clues hidden in raised dots.',
  'Look higher or lower to discover clues.'
];
const cardDescriptions = [
  'Look closely and explore American Sign Language (ASL).',
  'Listen for clues and use the Morse guide.',
  'Use the hand cursor to explore Braille.',
  'Use the up and down buttons to change your view.'
];
const correctFlags = ['moon', 'star', 'heart', 'sun'];
const numberSign = [3, 4, 5, 6];
const digits = [[2, 4, 5], [1], [1, 2], [1, 4], [1, 4, 5], [1, 5], [1, 2, 4], [1, 2, 4, 5], [1, 2, 5], [2, 4]];
const combination = [3, 1, 4];
const cakeCode = [4, 8, 2];
const cabinetCode = [5, 7, 8];
const morse = ['-----', '.----', '..---', '...--', '....-', '.....', '-....', '--...', '---..', '----.'];
const itemNames = {
  box: 'Box', balloons: 'Balloons', bunting: 'Pennant flags', hats: 'Birthday hats',
  poppers: 'Party poppers', candle: 'Candle', lighter: 'Lighter'
};
const closeupEntrances = { tv: 'room-tv', cabinet: 'room-cabinet', gramophone: 'room-gramophone', 'side-drawer': 'room-side-drawer' };
const gramophoneSequence = ['bell', 'cup', 'cup', 'cup', 'drum'];
const inventoryPageSize = 5;
const inventoryPageCount = 2;
const state = {
  started: false,
  intro: null,
  mode: 'Visual',
  view: 'normal',
  panel: null,
  setupSeen: false,
  tutorial: null,
  guide: null,
  finale: false,
  cake: { ready: false, seen: false, announced: false, page: 'setup', clue: null, collected: false, candles: false, lit: false, lighterSelected: false },
  balloons: 'pending',
  boxVisible: false,
  closeup: null,
  tv: { powered: false, replay: false },
  cabinet: { wheels: [0, 0, 0], unlocked: false },
  hatsPlaced: false,
  poppersPlaced: false,
  gramophone: { input: [], demo: false, demoAudible: false, wrong: false, unlocked: false },
  sideDrawerOpen: false,
  car: { step: 0, moving: false, arrived: false, introduced: false },
  box: { collected: false, wheels: [0, 0, 0], busy: false, unlatching: false, unlocked: false, settled: false },
  rewards: { balloons: false, bunting: false, hats: false, poppers: false, candle: false, lighter: false },
  inventory: Array(inventoryPageSize * inventoryPageCount).fill(null),
  inventoryPage: 0,
  flags: { order: ['heart', 'sun', 'moon', 'star'], hung: false, selected: null, swapping: [], complete: false }
};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, reducedMotion.matches ? 0 : ms));
let previousFocus;
let noticeTimer;
let currentNotice = '';
let drag;
let clueIndex = null;
let toolHint = '';

function position(element, left, top, width, height) {
  Object.assign(element.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
}
function art(element, name, version = '') {
  element.style.backgroundImage = `url("${image(name)}${version}")`;
}
function button(label, handler, className = '') {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.setAttribute('aria-label', label);
  element.addEventListener('click', handler);
  return element;
}
function picture(name, className = '') {
  const element = document.createElement('img');
  element.src = image(name);
  element.alt = '';
  element.className = className;
  element.draggable = false;
  return element;
}
function say(message) {
  if (currentNotice === message) return;
  clearTimeout(noticeTimer);
  currentNotice = message;
  renderCompanion();
  const words = message.split(/\s+/).length;
  noticeTimer = setTimeout(() => {
    currentNotice = '';
    renderCompanion();
  }, Math.max(4500, 1800 + words * 320));
}
const interactionSounds = {
  boxOpen: new Audio('assets/audio/213396__chewiesmissus__smalllatchclick.wav'),
  locked: new Audio('assets/audio/815493__xkeril__mechanical-switch-latch-02.wav'),
  pickup: new Audio('assets/audio/822565__qubodup__picking-up-a-small-item.wav'),
  placement: new Audio('assets/audio/878606__qvantor__task-complete-pop.wav'),
  cabinetOpen: new Audio('assets/audio/426765__cmilan__cabinet-open.wav'),
  carMove: new Audio('assets/audio/191173__cahen__roul02.wav'),
  cakeArrival: new Audio('assets/audio/878254__qvantor__ui-toast-notification.wav'),
  pennant: new Audio('assets/audio/cloth-first-flap.wav'),
  wheel: new Audio('assets/audio/sfxmint-ui-tick-17.mp3')
};
interactionSounds.locked.volume = 0.76;
interactionSounds.pickup.volume = 0.46;
interactionSounds.placement.volume = 0.86;
interactionSounds.pennant.volume = 0.8;
interactionSounds.wheel.volume = 0.6;
interactionSounds.pennant.preload = 'auto';
interactionSounds.wheel.preload = 'auto';

const tutorialCupTaps = new Audio('assets/audio/tutorial-cup-taps.wav');
tutorialCupTaps.preload = 'auto';
for (const event of ['play', 'pause', 'ended', 'error']) {
  tutorialCupTaps.addEventListener(event, updateBackgroundMusic);
}

const musicLevel = 0.16;
const duckedMusicLevel = 0.009;
const backgroundMusic = new Audio('assets/audio/relaxingtime-piano-music-no10-182822.mp3');
backgroundMusic.preload = 'auto';
backgroundMusic.loop = true;
backgroundMusic.volume = musicLevel;
let musicFadeFrame;
let musicTarget;

function startBackgroundMusic() {
  if (!backgroundMusic.paused) return;
  backgroundMusic.play().then(updateBackgroundMusic).catch(() => {
    // Keep the gesture handlers available if autoplay is blocked or playback is interrupted.
  });
}

function startMusicAfterInteraction(event) {
  if (event.isTrusted) startBackgroundMusic();
}

function updateBackgroundMusic() {
  if (backgroundMusic.paused) return;
  const cluePlaying = tvPlayback?.audible || state.gramophone.demoAudible || gramophoneSounds.size > 0 ||
    [...gramophoneRecordings.values()].some((recording) => !recording.paused && !recording.ended) ||
    (!pickupVoice.paused && !pickupVoice.ended) || (!tutorialCupTaps.paused && !tutorialCupTaps.ended);
  const target = cluePlaying ? duckedMusicLevel : musicLevel;
  if (target === musicTarget) return;
  const from = backgroundMusic.volume;
  const started = performance.now();
  musicTarget = target;
  cancelAnimationFrame(musicFadeFrame);
  if (target === from) return;
  const duration = target < from ? 125 : 550;
  const fade = (now) => {
    const progress = Math.min(1, Math.max(0, (now - started) / duration));
    const eased = progress * progress * (3 - 2 * progress);
    backgroundMusic.volume = from + (target - from) * eased;
    if (progress < 1) musicFadeFrame = requestAnimationFrame(fade);
  };
  musicFadeFrame = requestAnimationFrame(fade);
}

function playInteractionSound(sound) {
  sound.pause();
  sound.currentTime = 0;
  sound.play().catch(() => {});
}

function tryLocked(element) {
  say('It’s locked.');
  playInteractionSound(interactionSounds.locked);
  if (reducedMotion.matches || element.classList.contains('lock-shaking')) return;
  element.classList.add('lock-shaking');
  setTimeout(() => element.classList.remove('lock-shaking'), 260);
}
const silentGramophone = 'No sound. Try one of the four perspectives at the bottom.';

function partyProgress() {
  return {
    balloons: state.balloons === 'complete',
    bunting: state.flags.complete,
    hats: state.hatsPlaced,
    poppers: state.poppersPlaced,
    candles: state.cake.lit
  };
}
function partyCount(progress = partyProgress()) {
  return Object.values(progress).filter(Boolean).length;
}
function playFinalPlacementCue() {
  const sound = interactionSounds.placement;
  return new Promise((resolve) => {
    let deadline = setTimeout(finish, 1250);
    function finish() {
      clearTimeout(deadline);
      sound.removeEventListener('ended', finish);
      resolve();
    }
    sound.pause();
    sound.currentTime = 0;
    sound.addEventListener('ended', finish);
    sound.play().catch(() => {
      clearTimeout(deadline);
      deadline = setTimeout(finish, 718);
    });
  });
}

function sayPlacement(message) {
  const count = partyCount();
  say(`${message} (${count}/5)`);
  if (count < 4) return playInteractionSound(interactionSounds.placement);
  const finished = playFinalPlacementCue();
  if (count === 4) {
    finished.then(() => setTimeout(() => {
      state.cake.ready = true;
      render();
    }, 240));
  }
  return finished;
}

function announcePuzzleStart() {
  const announcement = $('puzzle-start');
  announcement.hidden = false;
  setTimeout(() => announcement.classList.add('leaving'), 3000);
  setTimeout(() => { announcement.hidden = true; }, 3650);
}
const edges = [...$('surround').children];
const edgeSides = ['top', 'bottom', 'left', 'right'];
function resize() {
  const scale = Math.min(innerWidth / 1672, innerHeight / 941);
  const surround = $('surround');
  const game = $('game');
  game.style.setProperty('--scale', scale);
  const boardScale = Math.max(scale, Math.min((innerWidth - 24) / 906, (innerHeight - 24) / 740));
  game.style.setProperty('--compact-board-zoom', boardScale / scale);
  game.style.setProperty('--cat-font', `${Math.max(27, 13 / scale)}px`);
  game.style.setProperty('--stage-label-size', `${Math.max(26, 12 / scale)}px`);
  game.style.setProperty('--board-reading-size', `${Math.max(24, 14 / boardScale)}px`);
  surround.style.setProperty('--gap-x', `${(innerWidth - 1672 * scale) / 2}px`);
  surround.style.setProperty('--gap-y', `${(innerHeight - 941 * scale) / 2}px`);
  surround.classList.toggle('horizontal', innerWidth / innerHeight > 1672 / 941);
  stopFlagDrag();
  if (state.started) positionTutorial();
}
addEventListener('resize', resize);
resize();

const introCards = modes.map((mode, index) => {
  const card = button(mode, () => {
    state.intro = mode;
    $('intro-help').textContent = cardDescriptions[index];
    introCards.forEach((element, cardIndex) => {
      element.setAttribute('aria-pressed', String(modes[cardIndex] === state.intro));
    });
  }, 'info-card art');
  const title = document.createElement('span');
  const summary = document.createElement('span');
  title.id = `intro-name-${index}`;
  title.className = 'card-name';
  title.textContent = mode;
  summary.id = `intro-summary-${index}`;
  summary.className = 'card-summary';
  summary.textContent = cardSummaries[index];
  card.removeAttribute('aria-label');
  card.setAttribute('aria-labelledby', title.id);
  card.setAttribute('aria-describedby', summary.id);
  card.setAttribute('aria-pressed', 'false');
  card.append(title, summary);
  art(card, `card-${index}`, '?v=6');
  $('cards').append(card);
  return card;
});
art($('start'), 'start', '?v=6');

const modePositions = [[445, 721, 180, 55], [642, 721, 184, 55], [843, 721, 184, 55], [1043, 721, 183, 55]];
const modeButtons = modes.map((mode, index) => {
  const element = button(mode, () => selectMode(mode), 'art mode');
  element.removeAttribute('aria-label');
  element.dataset.mode = mode;
  element.textContent = mode;
  position(element, ...modePositions[index]);
  $('modes').append(element);
  return element;
});
const inventoryEffects = new Map();
const inventoryIndex = (slot) => state.inventoryPage * inventoryPageSize + slot;
function visibleSlot(index) {
  return slots[index - inventoryIndex(0)];
}
const slots = Array.from({ length: inventoryPageSize }, (_, index) => {
  const element = button(`Slot ${index + 1}`, () => useSlot(inventoryIndex(index)), 'art slot');
  position(element, 502 + 136 * index, 804, 123, 117);
  art(element, 'slot');
  $('inventory-slots').append(element);
  return element;
});
$('inventory-page').addEventListener('click', () => {
  state.inventoryPage = (state.inventoryPage + 1) % inventoryPageCount;
  renderInventory();
});
position($('board-tool'), 120, 795, 171, 134);
position($('mode-tool'), 1380, 795, 171, 134);
art($('board-tool'), 'board-tool');

// Anchors sit on the painted cord. Each clip and its paper travel as one button.
const highAnchors = [[454, 249, 11], [728, 284, 3], [1002, 283, -4], [1267, 246, -12]];
// The wall cord is cropped by the top of the eye-level room view.
const normalAnchors = [[753, -6, 15], [912, 21, 4], [1064, 22, -5], [1218, -3, -15]];
const cordPoints = [highAnchors[0], [644, 278], highAnchors[1], [858, 288], highAnchors[2], [1189, 263], highAnchors[3]];
const flagButtons = new Map(correctFlags.map((name) => {
  const element = button(name, (event) => {
    if (event.detail === 0) selectFlag(name);
  }, 'pennant');
  element.addEventListener('pointerdown', (event) => startFlagDrag(event, name));
  element.addEventListener('pointermove', moveFlagDrag);
  element.addEventListener('pointerup', finishFlagDrag);
  element.addEventListener('pointercancel', () => stopFlagDrag(true));
  element.addEventListener('lostpointercapture', () => stopFlagDrag(true));
  element.append(picture(`flag-${name}`, 'pennant-paper'), picture('clip', 'pennant-clip'));
  $('flags').append(element);
  return [name, element];
}));

function slidePennant(element, from, to) {
  if (reducedMotion.matches) return;
  const [startX] = highAnchors[from];
  const [endX, endY] = highAnchors[to];
  const frames = Array.from({ length: 17 }, (_, index) => {
    const x = startX + (endX - startX) * index / 16;
    const right = cordPoints.findIndex(([pointX], point) => point > 0 && pointX >= x);
    const [leftX, leftY] = cordPoints[right - 1];
    const [rightX, rightY] = cordPoints[right];
    const y = leftY + (rightY - leftY) * (x - leftX) / (rightX - leftX);
    return { transform: `translate(${x - endX}px, ${y - endY}px)` };
  });
  element.animate(frames, { duration: 440, easing: 'ease-in-out' });
}

function cell(raised) {
  const element = document.createElement('span');
  element.className = 'cell';
  element.setAttribute('aria-hidden', 'true');
  for (const position of [1, 4, 2, 5, 3, 6]) {
    const dot = document.createElement('i');
    if (raised.includes(position)) dot.className = 'raised';
    element.append(dot);
  }
  return element;
}
const clueCells = [numberSign, ...combination.map((value) => digits[value])];
const clueLabels = ['Number sign', ...combination.map(String)];
const clueButtons = clueCells.map((dots, index) => {
  const element = button(`Feel cell ${index + 1}: ${clueLabels[index]}, dots ${dots.join(' ')}`,
    () => showClue(index), 'clue-cell');
  element.append(cell(dots));
  element.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') showClue(index);
  });
  element.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch' && clueIndex === index && !element.matches(':focus-visible')) showClue(null);
  });
  element.addEventListener('focus', () => showClue(index));
  element.addEventListener('blur', () => {
    if (clueIndex === index) showClue(null);
  });
  $('braille-clue').append(element);
  return element;
});
function showClue(index) {
  if (state.mode !== 'Touch' || !state.boxVisible || state.box.unlocked || state.panel) index = null;
  clueIndex = index;
  clueButtons.forEach((element, position) => element.classList.toggle('peek', index === position));
  const tooltip = $('clue-tip');
  tooltip.hidden = index === null;
  if (index === null) return;
  tooltip.style.left = `${191 + (index + .5) * (389 / 4)}px`;
  tooltip.replaceChildren(cell(clueCells[index]), document.createTextNode(clueLabels[index]));
}
function makeWheel(container, index, turn) {
  const group = document.createElement('div');
  group.className = 'wheel';
  const output = document.createElement('output');
  const digit = document.createElement('span');
  const increase = button('', () => turn(index, 1));
  const decrease = button('', () => turn(index, -1));
  output.setAttribute('aria-label', `Wheel ${index + 1}`);
  output.append(digit);
  group.append(increase, output, decrease);
  container.append(group);
  return { output, digit, increase, decrease };
}
const wheels = state.box.wheels.map((_, index) => makeWheel($('wheels'), index, turnWheel));
const cabinetWheels = state.cabinet.wheels.map((_, index) =>
  makeWheel($('cabinet-wheels'), index, turnCabinetWheel));

function renderWheel({ digit, increase, decrease }, index, lock) {
  digit.textContent = lock.wheels[index];
  increase.setAttribute('aria-label', `Increase wheel ${index + 1}, currently ${lock.wheels[index]}`);
  decrease.setAttribute('aria-label', `Decrease wheel ${index + 1}, currently ${lock.wheels[index]}`);
  for (const control of [increase, decrease]) {
    control.disabled = lock.unlocked;
    control.setAttribute('aria-disabled', String(Boolean(lock.busy || lock.unlocked)));
  }
}

function animateWheel(output, direction) {
  output.style.setProperty('--roll-from', direction > 0 ? '48px' : '-48px');
  output.classList.remove('roll');
  void output.offsetWidth;
  output.classList.add('roll');
}
for (const item of ['balloons', 'bunting']) {
  art($(`reward-${item}`), item);
  $(`reward-${item}`).addEventListener('click', (event) => collect(item, event.currentTarget));
}
// Each view projects the same two floor locations: under the sofa and at the rug.
const propPositions = {
  low: {
    parked: { car: [183, 448, 125, 81], box: [318, 449, 105, 72] },
    rug: { car: [176, 565, 189, 126], box: [309, 590, 174, 119] }
  },
  normal: {
    parked: { car: [377, 531, 79, 47], box: [463, 529, 56, 42] },
    rug: { car: [368, 612, 137, 92], box: [478, 632, 120, 83] }
  }
};

function renderProps(view, car, box) {
  const positionInView = propPositions[view]?.[car.arrived ? 'rug' : 'parked'];
  const carElement = $('car');
  const boxElement = $('ground-box');
  $('room').dataset.pushState = car.arrived ? 'at-rug' : 'under-sofa';
  carElement.hidden = !positionInView?.car;
  carElement.disabled = view !== 'low' || car.arrived;
  boxElement.hidden = !positionInView?.box || box.collected;
  boxElement.disabled = !car.arrived && view !== 'low';
  boxElement.setAttribute('aria-label', car.arrived ? 'Collect the box' : 'Move the locked box');
  if (positionInView?.car) position(carElement, ...positionInView.car);
  if (positionInView?.box) position(boxElement, ...positionInView.box);
}

const routeStops = [[267, 218], [626, 246], [893, 211]];
const checkpoints = routeStops.map(([x, y], index) => {
  const checkpoint = button(`Step ${index + 1}`, () => moveCar(index + 1), 'checkpoint');
  checkpoint.textContent = index + 1;
  position(checkpoint, x, y, 68, 68);
  $('checkpoints').append(checkpoint);
  return checkpoint;
});

function renderScene() {
  const { view, car, flags, box } = state;
  const low = view === 'low';
  const sceneView = state.closeup || view;
  $('scene').dataset.view = sceneView;
  const sceneryLock = $('scenery-lock');
  const lockViews = {
    normal: [[1216, 1238, 1261], 409, 17],
    low: [[1275, 1301, 1327], 277, 18],
    gramophone: [[24, 68, 112], 589, 32]
  };
  const lockView = lockViews[sceneView];
  sceneryLock.hidden = !lockView;
  if (lockView) {
    const [centers, centerY, size] = lockView;
    [...sceneryLock.children].forEach((digit, index) => {
      position(digit, centers[index] - 15, centerY - size / 2, 30, size);
      digit.style.fontSize = `${size}px`;
      digit.textContent = state.cabinet.wheels[index];
    });
  }
  $('room').dataset.view = view;
  $('room').dataset.mode = state.mode;
  $('room-balloons').hidden = state.balloons === 'pending';
  $('room-balloons').classList.toggle('placing', state.balloons === 'placing');
  const edge = state.started ? (view === 'normal' ? 'room' : view) : 'home';
  if ($('surround').dataset.view !== edge) {
    $('surround').dataset.view = edge;
    edges.forEach((element, index) => art(element, `edge-${edge}-${edgeSides[index]}`));
  }
  $('up').hidden = state.finale || state.mode !== 'Spatial' || view === 'high';
  $('down').hidden = state.finale || state.mode !== 'Spatial' || low;
  renderProps(view, car, box);
  $('scenery').hidden = Boolean(state.closeup);
  $('room-balloons').hidden ||= Boolean(state.closeup);
  const normal = view === 'normal' && !state.closeup;
  Object.values(closeupEntrances).forEach((id) => { $(id).hidden = !normal; });
  $('table-hats').hidden = !normal || !state.hatsPlaced;
  $('room-poppers').hidden = !normal || !state.poppersPlaced;
  $('cake-streamers').hidden = !normal;
  $('table-cake').hidden = !normal || !state.cake.collected;
  $('cake-candles').hidden = !state.cake.candles;
  $('cake-flames').hidden = !state.cake.lit;
  $('light-candles').hidden = !state.cake.candles || state.cake.lit;
  $('light-candles').classList.toggle('ready', state.cake.lighterSelected);
  $('flags').hidden = !flags.hung || low;
  const changedView = $('flags').dataset.view !== view;
  $('flags').dataset.view = view;
  flags.order.forEach((name, index) => {
    const element = flagButtons.get(name);
    if (changedView) element.getAnimations().forEach((animation) => animation.cancel());
    const [x, y, tilt] = (view === 'high' ? highAnchors : normalAnchors)[index];
    const [width, height] = view === 'high' ? [174, 174] : [117, 89];
    position(element, x - width / 2, y - height * .155, width, height);
    element.style.setProperty('--tilt', `${tilt}deg`);
    element.disabled = view !== 'high' || flags.complete;
    element.setAttribute('aria-disabled', String(element.disabled || Boolean(flags.swapping.length)));
    element.classList.toggle('gray', !flags.complete);
    element.classList.toggle('swap', flags.swapping.includes(name));
    element.setAttribute('aria-pressed', String(flags.selected === name));
    element.setAttribute('aria-label', `${name[0].toUpperCase() + name.slice(1)} pennant, position ${index + 1}`);
  });
  // Update tab order after each completed swap, preserving keyboard focus.
  if (!flags.swapping.length && $('flags').dataset.order !== flags.order.join()) {
    const active = document.activeElement;
    for (const name of flags.order) $('flags').append(flagButtons.get(name));
    $('flags').dataset.order = flags.order.join();
    if (active.classList.contains('pennant') && !active.disabled) active.focus({ preventScroll: true });
  }
}

function renderHud() {
  modeButtons.forEach((element, index) => {
    const mode = modes[index];
    const selected = mode === state.mode;
    element.setAttribute('aria-pressed', String(selected));
    const artwork = selected && mode !== 'Visual' ? `${mode.toLowerCase()}-on` : mode === 'Visual' && !selected ? 'visual-off' : mode.toLowerCase();
    art(element, artwork, '?v=6');
  });
  const tool = $('mode-tool');
  const configurations = {
    Visual: ['asl', 'ASL Guide', ''],
    Audio: ['slot', 'Morse Guide', ''],
    Touch: ['slot', 'Touch tool', 'Move the hand over the Braille.', 'touch-hand'],
    high: ['cane', 'Cane', 'A little extra reach.'],
    low: ['slot', 'Open hand', 'Look a little closer.', 'open-hand'],
    normal: ['slot', 'No tool', '']
  };
  const [toolArt, label, hint, icon] = configurations[state.mode === 'Spatial' ? state.view : state.mode];
  if (toolHint !== hint) setToolHint(false);
  toolHint = hint;
  art(tool, toolArt);
  $('morse-cover').hidden = state.mode !== 'Audio';
  if (state.mode === 'Visual' || state.mode === 'Audio') tool.setAttribute('aria-haspopup', 'dialog');
  else tool.removeAttribute('aria-haspopup');
  tool.disabled = label === 'No tool';
  tool.setAttribute('aria-label', label);
  if (hint) tool.setAttribute('aria-describedby', 'tool-tip');
  else tool.removeAttribute('aria-describedby');
  const toolIcon = $('tool-icon');
  toolIcon.hidden = !icon;
  if (icon) toolIcon.src = icon === 'open-hand' ? `${image(icon)}?v=4` : image(icon);
  $('tool-tip').textContent = hint;
  $('board-tool').setAttribute('aria-expanded', String(state.panel === 'board'));
  const arriving = cakeAvailable();
  const alert = $('cake-alert');
  alert.hidden = !arriving;
  if (!alert.hidden && !state.cake.announced) {
    state.cake.announced = true;
    $('board-tool').classList.add('cake-arrival-nudge');
    playInteractionSound(interactionSounds.cakeArrival);
  }
  $('cake-alert').classList.toggle('unread', !state.cake.seen);
  renderInventory();
}

function renderInventory() {
  const page = state.inventoryPage;
  const pager = $('inventory-page');
  pager.textContent = page === 0 ? '→' : '←';
  pager.classList.toggle('previous-page', page > 0);
  pager.setAttribute('aria-label', `Show inventory page ${page === 0 ? 2 : 1}`);
  $('inventory-slots').setAttribute('aria-label', `Inventory page ${page + 1} of ${inventoryPageCount}`);
  slots.forEach((slot, offset) => {
    const index = inventoryIndex(offset);
    const item = state.inventory[index];
    const effect = inventoryEffects.get(index);
    slot.classList.toggle('receiving', effect?.item === item && effect.phase === 'receiving');
    slot.classList.toggle('new-item', effect?.item === item && effect.phase === 'new-item');
    slot.disabled = !item || effect?.phase === 'receiving' || (item === 'balloons' && state.balloons === 'placing');
    slot.setAttribute('aria-label', `Slot ${offset + 1}: ${item ? itemNames[item] : 'Empty'}`);
    slot.setAttribute('aria-keyshortcuts', String(offset + 1));
    const selected = item === 'lighter' && state.cake.lighterSelected;
    slot.classList.toggle('lighter-selected', selected);
    slot.setAttribute('aria-pressed', String(selected || (item === 'box' && state.boxVisible)));
    const icon = item === 'box' ? (state.box.unlocked ? 'open-icon' : 'box-icon') : item;
    if (slot.dataset.icon === (icon || '')) return;
    slot.dataset.icon = icon || '';
    slot.replaceChildren(...(icon ? [picture(icon)] : []));
  });
}

function renderDetails() {
  const { box, boxVisible, rewards } = state;
  $('detail-shade').hidden = !boxVisible;
  if (!boxVisible || state.mode !== 'Touch' || box.unlocked) showClue(null);
  clueButtons.forEach((element) => {
    element.disabled = state.mode !== 'Touch';
    element.setAttribute('aria-hidden', String(element.disabled));
  });
  $('box').hidden = !boxVisible;
  $('box').classList.toggle('open', box.unlocked);
  $('box').setAttribute('aria-label', box.unlocked ? 'Open box close-up' : 'Locked box close-up');
  $('box-lid').hidden = !box.unlocked;
  $('box').classList.toggle('settled', box.settled);
  $('box').classList.toggle('unlocking', box.unlatching);
  $('braille-clue').hidden = box.unlocked;
  $('box-lock').hidden = box.unlocked || box.unlatching;
  $('wheels').classList.toggle('unlocked', box.unlocked);
  wheels.forEach((wheel, index) => renderWheel(wheel, index, box));
  for (const item of ['balloons', 'bunting']) $(`reward-${item}`).hidden = !box.settled || rewards[item];
}

function renderModal() {
  const { panel, setupSeen, flags, car } = state;
  const sideGuide = panel === 'guide' && state.closeup === 'tv';
  const modalBlocksRoom = Boolean(panel && !sideGuide);
  $('modal').hidden = !panel;
  $('modal').toggleAttribute('data-side-guide', sideGuide);
  $('tv-guide').setAttribute('aria-modal', String(!sideGuide));
  $('modal').dataset.panel = panel || '';
  $('board-layout').hidden = panel !== 'board';
  $('board').hidden = panel !== 'board';
  $('route').hidden = panel !== 'route';
  $('tv-guide').hidden = panel !== 'guide';
  if (panel === 'guide') renderTvGuide();
  $('scenery').inert = Boolean(modalBlocksRoom || state.boxVisible || state.finale || tutorialActive());
  $('box').inert = modalBlocksRoom;
  for (const id of ['tv-detail', 'cabinet-detail', 'gramophone-detail', 'side-drawer-detail', 'close-closeup']) $(id).inert = modalBlocksRoom;
  const pickupOpen = panel === 'board' && state.cake.page === 'pickup';
  const modeGroup = $('modes');
  const guideModes = panel === 'guide' && !sideGuide && !tutorialActive();
  const modeParent = $(pickupOpen ? 'board' : guideModes ? 'tv-guide' : 'hud');
  if (modeGroup.parentElement !== modeParent) {
    if (pickupOpen) modeParent.append(modeGroup);
    else modeParent.prepend(modeGroup);
  }
  modeGroup.inert = modalBlocksRoom && !pickupOpen && !guideModes;
  $('inventory').inert = modalBlocksRoom || tutorialActive();
  const spatialNavigation = panel && spatialCanClosePanel();
  const navigationParent = $(spatialNavigation ? 'modal' : 'hud');
  for (const id of ['up', 'down']) {
    const arrow = $(id);
    if (arrow.parentElement !== navigationParent) navigationParent.append(arrow);
    arrow.inert = modalBlocksRoom && !spatialNavigation;
  }
  $('mode-tool').inert = Boolean(panel);
  $('board-tool').inert = Boolean(panel);
  const cakePage = setupSeen && state.cake.page !== 'setup';
  $('board').dataset.page = cakePage ? state.cake.page : setupSeen ? 'setup' : 'invitation';
  $('board-title').hidden = cakePage;
  $('board').setAttribute('aria-labelledby', cakePage ? (state.cake.page === 'pickup' ? 'cake-pickup-title' : 'cake-collected-title') : 'board-title');
  $('cake-arrival').hidden = !setupSeen || cakePage || !cakeAvailable();
  $('cake-pickup').hidden = !cakePage || state.cake.page !== 'pickup';
  $('cake-collected').hidden = !cakePage || state.cake.page !== 'collected';
  $('setup-cake').hidden = !setupSeen || cakePage || !state.cake.collected;
  $('board').dataset.pennants = flags.complete ? 'complete' : 'pending';
  $('board-title').textContent = setupSeen ? 'Party Setup' : 'Birthday Invitation';
  $('invitation-text').hidden = setupSeen;
  $('setup-goal').hidden = !setupSeen || cakePage;
  $('board-layout').classList.toggle('with-goal', !$('setup-goal').hidden);
  if ($('setup-goal').hidden) $('board').removeAttribute('aria-describedby');
  else $('board').setAttribute('aria-describedby', 'setup-goal');
  const progress = partyProgress();
  const count = partyCount(progress);
  const countLabel = `${count} of 5 complete`;
  if ($('setup-count').textContent !== countLabel) $('setup-count').textContent = countLabel;
  const balloonsPlaced = progress.balloons;
  $('setup-balloons').hidden = !setupSeen || cakePage || !balloonsPlaced;
  $('setup-hats').hidden = !setupSeen || cakePage || !progress.hats;
  $('setup-poppers').hidden = !setupSeen || cakePage || !progress.poppers;
  $('view-setup').hidden = setupSeen;
  checkpoints.forEach((element, index) => {
    element.disabled = car.moving || index !== car.step;
    element.classList.toggle('done', index < car.step);
  });
  renderCompanion();
}
function render() {
  $('home').hidden = state.started;
  $('room').hidden = !state.started;
  $('room').toggleAttribute('data-finale', state.finale);
  $('finale').hidden = !state.finale;
  $('hud').hidden = state.finale;
  renderScene();
  renderHud();
  renderDetails();
  renderCloseup();
  renderModal();
  renderTutorial();
}
function openPanel(panel) {
  if (state.panel) return;
  if (state.closeup === 'gramophone') stopGramophone();
  stopFlagDrag();
  showClue(null);
  setToolHint(false);
  previousFocus = document.activeElement;
  state.panel = panel;
  if (panel === 'board' && state.tutorial === 'progress') state.tutorial = 'progress-open';
  if (panel === 'board' && cakeAvailable()) state.cake.seen = true;
  render();
  if (panel === 'route') {
    paintCar(state.car.step);
    if (!state.car.introduced) {
      state.car.introduced = true;
      say('Use the toy car to push the box out from under the sofa.');
    }
  }
  const target = {
    board: $('board-title'),
    route: checkpoints[state.car.step],
    guide: $('guide-close'),
  }[panel];
  target?.focus({ preventScroll: true });
}
function closePanel({ changingView = false } = {}) {
  if (state.panel === 'board' && !state.setupSeen) {
    showSetup();
    return;
  }
  const closedGuide = state.panel === 'guide' ? state.guide : null;
  state.guide = null;
  if (state.panel === 'route' && state.car.moving && !changingView) return;
  const wasRoute = state.panel === 'route';
  const retainPickup = changingView && state.panel === 'board' && state.cake.page === 'pickup';
  if (state.panel === 'board' && !retainPickup) {
    if (state.cake.page === 'collected') returnToCakeTable();
    state.cake.page = 'setup';
    setCakeClue(null);
  }
  if (retainPickup) stopPickupVoice();
  state.panel = null;
  if (changingView) return;
  if (!wasRoute && !closedGuide && state.tutorial === null) return teach('welcome', $('welcome-continue'));
  if (state.tutorial === 'progress-open') return teach('visual-mode', modeButtons[0]);
  if (closedGuide === 'Visual' && state.tutorial === 'visual-guide') return teach('audio-mode', modeButtons[1]);
  if (closedGuide === 'Audio' && state.tutorial === 'audio-guide') return teach('touch-mode', modeButtons[2]);
  render();
  const target = wasRoute && state.car.arrived ? $('ground-box') : previousFocus;
  if (target instanceof HTMLElement && !target.closest('[hidden]')) target.focus({ preventScroll: true });
  else $('board-tool').focus({ preventScroll: true });
}
async function showSetup() {
  const next = $('view-setup');
  if (state.setupSeen) return;
  state.setupSeen = true;
  next.classList.add('turning');
  await delay(115);
  next.classList.remove('turning');
  if (state.panel !== 'board') return;
  renderModal();
  $('board-title').focus({ preventScroll: true });
}
function closeDetail() {
  if (state.closeup) {
    if (state.panel === 'guide') closePanel();
    const previous = state.closeup;
    leaveCloseup();
    render();
    $(closeupEntrances[previous]).focus({ preventScroll: true });
    return;
  }
  if (!state.boxVisible) return;
  state.boxVisible = false;
  render();
  (visibleSlot(state.inventory.indexOf('box')) || $('inventory-page')).focus({ preventScroll: true });
}
function selectMode(mode) {
  const step = tutorialModes[state.tutorial];
  if (tutorialActive() && (!step || mode !== step.mode)) return;
  if (state.mode !== mode) {
    if (state.panel === 'guide') closePanel();
    stopFlagDrag();
    if (state.closeup === 'gramophone') {
      state.gramophone.demoAudible = false;
      stopGramophoneSound();
    }
    if (state.mode === 'Audio') {
      muteTvPlayback();
      tutorialCupTaps.pause();
    }
    if (mode === 'Audio' && state.tv.powered) state.tv.replay = true;
    showClue(null);
    state.mode = mode;
    if (mode !== 'Audio') stopPickupVoice();
    showPickupCell(null);
    renderPickupMode();
    state.view = 'normal';
    state.flags.selected = null;
    render();
  }
  if (step) {
    teach(step.next, $(step.target));
    if (step.next === 'audio-guide') tutorialCupTaps.play().catch(updateBackgroundMusic);
  }
}
function spatialCanClosePanel() {
  return state.mode === 'Spatial' && !tutorialActive() && ['board', 'route'].includes(state.panel);
}

function look(direction) {
  const order = ['low', 'normal', 'high'];
  const active = document.activeElement;
  const next = order[order.indexOf(state.view) + direction];
  if (!next || (state.panel && !spatialCanClosePanel())) return;
  const closedDetail = Boolean(state.panel || state.closeup || state.boxVisible);
  if (state.panel) closePanel({ changingView: true });
  leaveCloseup({ keepTvPower: true });
  state.boxVisible = false;
  showClue(null);
  showPickupCell(null);
  stopFlagDrag();
  state.view = next;
  state.flags.selected = null;
  if (state.tutorial === 'spatial-look' && next !== 'normal') tutorialViews.add(next);
  render();
  if (state.tutorial === 'spatial-look' && tutorialViews.size === 2 && next === 'normal') {
    state.mode = 'Visual';
    teach('complete', modeButtons[0]);
    announcePuzzleStart();
    return;
  }
  if (closedDetail || active.hidden || active.inert) {
    const arrow = $(direction > 0 ? 'up' : 'down');
    (arrow.hidden || arrow.inert ? $(direction > 0 ? 'down' : 'up') : arrow).focus({ preventScroll: true });
  }
}
function setToolHint(visible) {
  $('tool-tip').hidden = tutorialActive() || !visible || !toolHint || Boolean(state.panel);
}

let gameAudio;
function resumeGameAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  gameAudio ||= new Audio();
  gameAudio.resume().catch(() => {});
}
let knockBuffer;
let tvPlayback;
const tvWave = $('tv-wave');
for (const height of [8, 15, 26, 17, 40, 25, 48, 31, 19, 11, 6]) {
  const bar = document.createElement('i');
  bar.style.height = `${height}px`;
  tvWave.append(bar);
}

function openCloseup(name) {
  if (state.panel || state.boxVisible || state.view !== 'normal' || tutorialActive()) return;
  stopFlagDrag();
  state.closeup = name;
  render();
  const targets = {
    tv: $('tv-power'),
    cabinet: state.cabinet.unlocked
      ? $(state.rewards.hats ? 'close-closeup' : 'collect-blue-hat') : cabinetWheels[0].increase,
    gramophone: $('tonearm'),
    'side-drawer': $(state.sideDrawerOpen
      ? (!state.rewards.candle ? 'collect-candle' : !state.rewards.lighter ? 'collect-lighter' : 'close-closeup')
      : 'side-drawer-front')
  };
  const target = targets[name];
  target.focus({ preventScroll: true });
  if (name === 'tv' && state.tv.powered) playTvClue();
}

function leaveCloseup({ keepTvPower = false } = {}) {
  if (!state.closeup) return;
  stopTvPlayback();
  if (state.closeup === 'gramophone') stopGramophone();
  if (state.closeup === 'tv' && !keepTvPower) state.tv.powered = false;
  state.closeup = null;
}

function renderCloseup() {
  const tv = state.closeup === 'tv';
  const cabinet = state.closeup === 'cabinet';
  $('tv-detail').hidden = !tv;
  $('tv-balloons').hidden = !tv || state.balloons !== 'complete';
  $('cabinet-detail').hidden = !cabinet;
  $('gramophone-detail').hidden = state.closeup !== 'gramophone';
  $('side-drawer-detail').hidden = state.closeup !== 'side-drawer';
  renderGramophone();
  $('side-drawer-detail').classList.toggle('open', state.sideDrawerOpen);
  $('side-drawer-front').hidden = state.sideDrawerOpen;
  $('side-drawer-front').setAttribute('aria-expanded', String(state.sideDrawerOpen));
  for (const item of ['candle', 'lighter']) {
    $(`collect-${item}`).hidden = !state.sideDrawerOpen || state.rewards[item];
  }
  $('close-closeup').hidden = !state.closeup;
  if (tv) {
    const { powered } = state.tv;
    const guide = state.panel === 'guide';
    $('tv-detail').classList.toggle('powered', powered);
    $('tv-detail').classList.toggle('reading', guide);
    $('tv-power').setAttribute('aria-pressed', String(powered));
    const powerLabel = state.tv.replay && state.mode === 'Audio' ? 'Replay television clue' : 'Turn television off';
    $('tv-power').setAttribute('aria-label', powered ? powerLabel : 'Turn television on');
    $('tv-clues').hidden = !powered;
  }
  if (cabinet) {
    $('cabinet-open').hidden = !state.cabinet.unlocked;
    $('cabinet-lock').hidden = state.cabinet.unlocked || state.cabinet.busy;
    $('cabinet-wheels').classList.toggle('locked-in', state.cabinet.unlocked);
    $('cabinet-hats').hidden = !state.cabinet.unlocked || state.rewards.hats;
    cabinetWheels.forEach((wheel, index) => renderWheel(wheel, index, state.cabinet));
  }
}

function renderTvGuide() {
  const entries = $('tv-guide-entries');
  if (entries.dataset.mode === state.guide) return;
  entries.dataset.mode = state.guide;
  const visual = state.guide === 'Visual';
  $('tv-guide-title').textContent = visual ? 'ASL Guide' : 'Morse Guide';
  const descriptions = [
    'Index finger extended', 'Index and middle fingers extended',
    'Thumb, index and middle fingers extended', 'Four fingers extended, thumb tucked',
    'Five fingers spread', 'Thumb touches little finger', 'Thumb touches ring finger',
    'Thumb touches middle finger', 'Thumb touches index finger'
  ];
  entries.replaceChildren(...descriptions.map((description, index) => {
    const value = index + 1;
    const entry = document.createElement('li');
    const label = document.createElement('strong');
    label.textContent = value;
    entry.append(label);
    if (visual) {
      const hand = picture(`tv-asl-${value}`);
      hand.alt = description;
      entry.append(hand);
    } else {
      const symbols = document.createElement('span');
      symbols.className = 'morse-symbols';
      symbols.setAttribute('aria-label', [...morse[value]].map((symbol) => symbol === '.' ? 'dot' : 'dash').join(' '));
      for (const symbol of morse[value]) {
        const mark = document.createElement('i');
        mark.className = symbol === '.' ? 'dot' : 'dash';
        mark.setAttribute('aria-hidden', 'true');
        symbols.append(mark);
      }
      entry.append(symbols);
    }
    return entry;
  }));
}

async function turnCabinetWheel(index, direction) {
  const lock = state.cabinet;
  if (state.closeup !== 'cabinet' || lock.busy || lock.unlocked) return;
  lock.wheels[index] = (lock.wheels[index] + direction + 10) % 10;
  playInteractionSound(interactionSounds.wheel);
  const solved = lock.wheels.every((value, wheel) => value === cabinetCode[wheel]);
  lock.busy = solved;
  renderCloseup();
  animateWheel(cabinetWheels[index].output, direction);
  if (!solved) return;
  await delay(155);
  lock.busy = false;
  lock.unlocked = true;
  renderCloseup();
  playInteractionSound(interactionSounds.cabinetOpen);
  if (state.closeup === 'cabinet' && !state.panel) {
    $('collect-blue-hat').focus({ preventScroll: true });
  }
}

function muteTvPlayback() {
  if (!tvPlayback) return;
  tvPlayback.audible = false;
  for (const source of tvPlayback.sounds) source.stop();
  tvPlayback.sounds.clear();
  updateBackgroundMusic();
}

function stopTvPlayback() {
  if (tvPlayback) {
    tvPlayback.timers.forEach(clearTimeout);
    muteTvPlayback();
    tvPlayback = null;
  }
  tvWave.classList.remove('knocking');
  $('tv-hand').hidden = true;
}

function knock(playback, duration) {
  if (!gameAudio || gameAudio.state !== 'running') return;
  if (!knockBuffer) {
    knockBuffer = gameAudio.createBuffer(1, gameAudio.sampleRate, gameAudio.sampleRate);
    const samples = knockBuffer.getChannelData(0);
    // A rounded wooden tap with soft resonances rather than filtered broadband noise.
    for (let index = 0; index < samples.length; index++) {
      const time = index / gameAudio.sampleRate;
      samples[index] = .79 * Math.sin(2 * Math.PI * 350 * time)
        + .15 * Math.sin(2 * Math.PI * 700 * time) * Math.exp(-28 * time)
        + .06 * Math.sin(2 * Math.PI * 1040 * time) * Math.exp(-50 * time);
    }
  }
  const source = gameAudio.createBufferSource();
  const envelope = gameAudio.createGain();
  const start = gameAudio.currentTime;
  const end = start + duration / 1000;
  source.buffer = knockBuffer;
  envelope.gain.setValueAtTime(.0001, start);
  envelope.gain.linearRampToValueAtTime(.21, start + .018);
  envelope.gain.exponentialRampToValueAtTime(.10, start + .07);
  envelope.gain.setValueAtTime(.10, end - .037);
  envelope.gain.exponentialRampToValueAtTime(.0001, end);
  source.connect(envelope).connect(gameAudio.destination);
  playback.sounds.add(source);
  source.onended = () => {
    playback.sounds.delete(source);
    source.disconnect();
    envelope.disconnect();
  };
  source.start(start);
  source.stop(end);
}

function playTvClue() {
  const audible = state.mode === 'Audio';
  state.tv.replay = false;
  if (audible) resumeGameAudio();
  const playback = { timers: [], sounds: new Set(), audible };
  tvPlayback = playback;
  updateBackgroundMusic();
  const schedule = (time, action) => playback.timers.push(setTimeout(() => {
    if (tvPlayback === playback) action();
  }, time));
  let time = 80;
  for (const value of cabinetCode) {
    const groupStart = time;
    schedule(time, () => {
      const hand = $('tv-hand');
      hand.src = image(`tv-asl-${value}`);
      hand.hidden = false;
    });
    for (const symbol of morse[value]) {
      const duration = symbol === '.' ? 130 : 390;
      schedule(time, () => {
        if (playback.audible) knock(playback, duration);
        tvWave.classList.add('knocking');
      });
      schedule(time + duration, () => tvWave.classList.remove('knocking'));
      time += duration + 150;
    }
    time = Math.max(groupStart + 2400, time + 780);
  }
  schedule(time, () => {
    tvPlayback = null;
    updateBackgroundMusic();
  });
}

function toggleTvPower() {
  if (state.closeup !== 'tv') return;
  const replay = state.tv.powered && state.tv.replay && state.mode === 'Audio';
  stopTvPlayback();
  state.tv.powered = replay || !state.tv.powered;
  if (state.tv.powered) {
    if (!replay) say('Try using sign language, or switch perspectives.');
    playTvClue();
  }
  renderCloseup();
}

const soundButtons = ['cup', 'bell', 'drum'].map((name, index) => {
  const control = button(`Play ${name}`, () => enterGramophoneSound(name), 'gramophone-key');
  control.dataset.sound = name;
  position(control, [685, 787, 888][index], 469, 98, 53);
  $('gramophone-buttons').append(control);
  return control;
});
const gramophoneLamps = [765, 800, 834, 869, 903].map((x) => {
  const lamp = picture('gramophone-lamp', 'detail-art');
  position(lamp, x - 13, 531, 27, 27);
  lamp.hidden = true;
  $('gramophone-lamps').append(lamp);
  return lamp;
});
const gramophoneTimers = new Set();
const gramophoneSounds = new Set();
const gramophoneRecordings = new Map(['cup', 'bell'].map((name) => {
  const recording = new Audio(`assets/audio/gramophone-${name}.wav`);
  recording.preload = 'auto';
  if (name === 'bell') recording.volume = 0.8;
  for (const event of ['playing', 'pause', 'ended', 'error']) recording.addEventListener(event, updateBackgroundMusic);
  return [name, recording];
}));
let drumSample;
const drumTimbre = { length: .43, partials: [[118, .72, 13], [184, .23, 30], [290, .10, 46]] };

function gramophoneLater(callback, milliseconds) {
  const timer = setTimeout(() => {
    gramophoneTimers.delete(timer);
    callback();
  }, milliseconds);
  gramophoneTimers.add(timer);
}

function stopGramophoneSound() {
  for (const recording of gramophoneRecordings.values()) {
    if (!recording.paused) recording.pause();
  }
  gramophoneSounds.forEach((source) => source.stop());
  gramophoneSounds.clear();
  updateBackgroundMusic();
}

function stopGramophone() {
  gramophoneTimers.forEach(clearTimeout);
  gramophoneTimers.clear();
  stopGramophoneSound();
  const player = state.gramophone;
  if (player.wrong) player.input = [];
  player.wrong = false;
  player.demo = false;
  player.demoAudible = false;
  updateBackgroundMusic();
  soundButtons.forEach((control) => control.classList.remove('sounding'));
}

function playGramophoneSound(name) {
  if (state.mode !== 'Audio') return;
  stopGramophoneSound();
  const recording = gramophoneRecordings.get(name);
  if (recording) {
    recording.currentTime = 0;
    recording.play().catch((error) => {
      updateBackgroundMusic();
      if (error.name !== 'AbortError') say('The recording could not play.');
    });
    updateBackgroundMusic();
    return;
  }
  if (!gameAudio) return;
  if (!drumSample) {
    const { length, partials } = drumTimbre;
    const rate = gameAudio.sampleRate;
    const sample = gameAudio.createBuffer(1, Math.round(length * rate), rate);
    const channel = sample.getChannelData(0);
    for (let index = 0; index < channel.length; index++) {
      const time = index / rate;
      const taper = Math.min(1, time / .008, (length - time) / .03);
      channel[index] = .34 * taper * partials.reduce((sum, [frequency, weight, decay]) =>
        sum + weight * Math.sin(2 * Math.PI * frequency * time) * Math.exp(-decay * time), 0);
    }
    drumSample = sample;
  }
  const source = gameAudio.createBufferSource();
  source.buffer = drumSample;
  source.connect(gameAudio.destination);
  gramophoneSounds.add(source);
  updateBackgroundMusic();
  source.onended = () => {
    gramophoneSounds.delete(source);
    source.disconnect();
    updateBackgroundMusic();
  };
  source.start();
}

function renderGramophone() {
  const { demo, wrong, unlocked, input } = state.gramophone;
  $('gramophone-playing').hidden = !demo;
  $('record-motion').hidden = !demo;
  $('tonearm').setAttribute('aria-pressed', String(demo));
  $('tonearm').setAttribute('aria-disabled', String(demo));
  $('gramophone-open').hidden = !unlocked;
  $('gramophone-lock').hidden = unlocked;
  $('gramophone-lamps').classList.toggle('wrong', wrong);
  const count = demo ? 0 : unlocked ? 5 : input.length;
  const status = $('gramophone-lamps');
  status.setAttribute('aria-label', `${count} of 5 inputs`);
  gramophoneLamps.forEach((lamp, index) => { lamp.hidden = index >= count; });
  soundButtons.forEach((control) => {
    control.setAttribute('aria-disabled', String(demo || wrong || unlocked));
  });
  for (const id of ['collect-red-popper', 'collect-blue-popper']) {
    $(id).hidden = !unlocked || state.rewards.poppers;
  }
}

function showSoundButton(name) {
  soundButtons.forEach((control) => control.classList.toggle('sounding', control.dataset.sound === name));
  gramophoneLater(() => soundButtons.forEach((control) => control.classList.remove('sounding')), 155);
}

function playGramophoneDemo() {
  if (state.closeup !== 'gramophone' || state.panel || state.gramophone.demo) return;
  stopGramophone();
  if (state.mode === 'Audio') resumeGameAudio();
  else say(silentGramophone);
  state.gramophone.demo = true;
  state.gramophone.demoAudible = state.mode === 'Audio';
  updateBackgroundMusic();
  state.gramophone.input = [];
  renderGramophone();
  [100, 850, 1115, 1380, 2020].forEach((time, index) => gramophoneLater(() => {
    if (state.gramophone.demoAudible) playGramophoneSound(gramophoneSequence[index]);
  }, time));
  gramophoneLater(() => {
    state.gramophone.demo = false;
    state.gramophone.demoAudible = false;
    updateBackgroundMusic();
    renderGramophone();
  }, 2520);
}

function enterGramophoneSound(name) {
  const player = state.gramophone;
  if (state.closeup !== 'gramophone' || state.panel || player.demo || player.wrong || player.unlocked) return;
  if (state.mode !== 'Audio') return say(silentGramophone);
  resumeGameAudio();
  gramophoneTimers.forEach(clearTimeout);
  gramophoneTimers.clear();
  playGramophoneSound(name);
  showSoundButton(name);
  player.input.push(name);
  if (player.input.length === gramophoneSequence.length) {
    player.unlocked = player.input.every((sound, index) => sound === gramophoneSequence[index]);
    if (player.unlocked) {
      playInteractionSound(interactionSounds.cabinetOpen);
    } else {
      player.wrong = true;
      say('Try again or replay the demonstration.');
      gramophoneLater(() => {
        player.wrong = false;
        player.input = [];
        renderGramophone();
      }, 520);
    }
  }
  renderGramophone();
  if (player.unlocked) $('collect-red-popper').focus({ preventScroll: true });
}

$('tonearm').addEventListener('click', playGramophoneDemo);
for (const [trigger, target] of [
  ['cabinet-lock', 'cabinet-lock'], ['gramophone-lock', 'gramophone-lock'], ['box-lock', 'box-picture']
]) {
  $(trigger).addEventListener('click', () => tryLocked($(target)));
}
$('side-drawer-front').addEventListener('click', () => {
  if (state.sideDrawerOpen) return;
  state.sideDrawerOpen = true;
  renderCloseup();
  playInteractionSound(interactionSounds.cabinetOpen);
  $(!state.rewards.candle ? 'collect-candle' : !state.rewards.lighter ? 'collect-lighter' : 'close-closeup').focus({ preventScroll: true });
});
for (const [id, item] of [['collect-red-popper', 'poppers'], ['collect-blue-popper', 'poppers'],
  ['collect-candle', 'candle'], ['collect-lighter', 'lighter']]) {
  $(id).addEventListener('click', (event) => collect(item, event.currentTarget));
}

function routePoint(distance) {
  const track = $('track');
  return track.getPointAtLength(Math.max(0, Math.min(track.getTotalLength(), distance)));
}
const carDistances = [4, 279, 598, 794];
const boxDistances = [400, 400, 719, 915];
function paintCar(step, progress = 0) {
  const interpolate = (points) => points[step] + ((points[step + 1] ?? points[step]) - points[step]) * progress;
  const distance = interpolate(carDistances);
  const car = routePoint(distance);
  const front = routePoint(distance + 16);
  const box = routePoint(interpolate(boxDistances));
  const angle = Math.atan2(front.y - car.y, front.x - car.x) * 180 / Math.PI;
  $('route-car').style.transform = `translate(${car.x - 31}px, ${car.y - 92}px) rotate(${angle * .34}deg)`;
  $('route-box').style.transform = `translate(${box.x - 29}px, ${box.y - 80}px)`;
}
function travel(step) {
  if (reducedMotion.matches) {
    paintCar(step, 1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let started;
    function frame(now) {
      started ??= now;
      const fraction = Math.min((now - started) / 560, 1);
      const ease = fraction * fraction * (3 - 2 * fraction);
      paintCar(step, ease);
      if (fraction < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}
async function moveCar(next) {
  const car = state.car;
  if (car.moving || next !== car.step + 1) return;
  car.moving = true;
  playInteractionSound(interactionSounds.carMove);
  renderModal();
  await travel(car.step);
  car.step = next;
  if (next === 3) {
    car.arrived = true;
    await delay(340);
    $('route').classList.add('finished');
    await delay(240);
    car.moving = false;
    if (state.panel === 'route') closePanel();
    else render();
    say('Pick up the box at the edge of the rug.');
  } else {
    car.moving = false;
    renderModal();
    if (state.panel === 'route') checkpoints[car.step].focus({ preventScroll: true });
  }
}

function fly(source, target, icon) {
  const scale = $('game').getBoundingClientRect().width / 1672;
  const stage = $('game').getBoundingClientRect();
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const sprite = picture(icon, 'flying');
  if (icon === 'ground-box') sprite.src = `${image(icon)}?v=6`;
  position(sprite, (from.left - stage.left) / scale, (from.top - stage.top) / scale, from.width / scale, from.height / scale);
  $('game').append(sprite);
  const x = (to.left + to.width / 2 - from.left - from.width / 2) / scale;
  const y = (to.top + to.height / 2 - from.top - from.height / 2) / scale;
  return sprite.animate([
    { transform: 'translateY(-5px) scale(1.05)' },
    { transform: `translate(${x}px, ${y}px) scale(.49)`, opacity: .15 }
  ], { duration: reducedMotion.matches ? 0 : 330, easing: 'ease-in' }).finished.then(() => sprite.remove());
}
async function collect(item, source) {
  if (item === 'box' ? state.box.collected : state.rewards[item]) return;
  const index = state.inventory.indexOf(null);
  if (index < 0) {
    say('Your inventory is full.');
    return;
  }
  state.inventoryPage = Math.floor(index / inventoryPageSize);
  const slot = visibleSlot(index);
  const flight = fly(source, slot, item === 'box' ? 'ground-box' : item);
  const hadFocus = source === document.activeElement;
  if (item === 'box') state.box.collected = true;
  else state.rewards[item] = true;
  state.inventory[index] = item;
  const effect = { item, phase: 'receiving' };
  inventoryEffects.set(index, effect);
  render();
  await flight;
  if (inventoryEffects.get(index) !== effect) return;
  effect.phase = 'new-item';
  renderInventory();
  if (hadFocus && document.activeElement === document.body) visibleSlot(index)?.focus({ preventScroll: true });
  const pickupNames = { box: 'Lockbox', poppers: 'Party Popper', hats: 'Birthday Hat' };
  say(pickupNames[item] ?? itemNames[item]);
  playInteractionSound(interactionSounds.pickup);
  setTimeout(() => {
    if (inventoryEffects.get(index) !== effect) return;
    inventoryEffects.delete(index);
    renderInventory();
  }, 900);
}
async function placeBalloons(index) {
  if (state.balloons !== 'pending') return;
  const restoreFocus = document.activeElement === visibleSlot(index);
  stopFlagDrag();
  state.flags.selected = null;
  state.boxVisible = false;
  leaveCloseup();
  state.view = 'normal';
  state.balloons = 'placing';
  render();
  await delay(675);
  state.balloons = 'complete';
  state.inventory[index] = null;
  render();
  if (restoreFocus && !state.panel && document.activeElement === document.body) {
    modeButtons[modes.indexOf(state.mode)].focus({ preventScroll: true });
  }
  sayPlacement('The balloons are in place.');
}

function useSlot(index) {
  if (inventoryEffects.get(index)?.phase === 'receiving') return;
  const item = state.inventory[index];
  if (item === 'box') {
    leaveCloseup();
    state.boxVisible = !state.boxVisible;
    render();
  } else if (item === 'balloons') {
    placeBalloons(index);
  } else if (item === 'bunting') {
    if (state.view !== 'high') {
      say('Look up to hang the bunting.');
      return;
    }
    state.flags.hung = true;
    leaveCloseup();
    state.inventory[index] = null;
    state.boxVisible = false;
    render();
    modeButtons[modes.indexOf('Spatial')].focus({ preventScroll: true });
    say('The bunting is up, but it still needs adjusting.');
  } else if (item === 'hats' && !state.hatsPlaced) {
    leaveCloseup();
    state.boxVisible = false;
    state.view = 'normal';
    state.hatsPlaced = true;
    state.inventory[index] = null;
    render();
    $('board-tool').focus({ preventScroll: true });
    sayPlacement('The birthday hat is on the table.');
  } else if (item === 'poppers' && !state.poppersPlaced) {
    leaveCloseup();
    state.boxVisible = false;
    state.view = 'normal';
    state.poppersPlaced = true;
    state.inventory[index] = null;
    render();
    $('board-tool').focus({ preventScroll: true });
    sayPlacement('The party popper is in place.');
  } else if (item === 'candle') {
    if (!state.cake.collected) return say('Collect the cake first.');
    if (state.cake.candles) return;
    returnToCakeTable();
    state.cake.candles = true;
    state.inventory[index] = null;
    render();
    $('light-candles').focus({ preventScroll: true });
  } else if (item === 'lighter') {
    if (!state.cake.candles) return say('Place the candles first.');
    if (state.cake.lit) return;
    returnToCakeTable();
    state.cake.lighterSelected = !state.cake.lighterSelected;
    render();
    if (state.cake.lighterSelected) say('Select the candles to light them.');
  }
}
async function turnWheel(index, direction) {
  const box = state.box;
  if (box.busy || box.unlocked) return;
  box.busy = true;
  box.wheels[index] = (box.wheels[index] + direction + 10) % 10;
  playInteractionSound(interactionSounds.wheel);
  const { output } = wheels[index];
  // Show the new numeral rolling in before testing the combination.
  renderDetails();
  animateWheel(output, direction);
  await delay(170);
  output.classList.remove('roll');
  if (box.wheels.join('') === combination.join('')) {
    box.unlatching = true;
    renderDetails();
    await delay(220);
    box.unlatching = false;
    box.unlocked = true;
    render();
    playInteractionSound(interactionSounds.boxOpen);
    await delay(340);
    box.settled = true;
  }
  box.busy = false;
  render();
  if (box.settled && state.boxVisible && document.activeElement === document.body) {
    $('reward-balloons').focus({ preventScroll: true });
  }
}
function canArrange() {
  const { flags, mode, view, panel, boxVisible } = state;
  return mode === 'Spatial' && view === 'high' && flags.hung && !flags.complete &&
    !flags.swapping.length && !panel && !boxVisible && !state.closeup;
}

function selectFlag(name) {
  if (!canArrange() || drag) return;
  const flags = state.flags;
  if (!flags.selected || flags.selected === name) {
    flags.selected = flags.selected === name ? null : name;
    renderScene();
    return;
  }
  swapFlags(flags.selected, name);
}

async function swapFlags(firstName, secondName, dropped) {
  const flags = state.flags;
  const first = flags.order.indexOf(firstName);
  const second = flags.order.indexOf(secondName);
  flags.selected = null;
  flags.swapping = [firstName, secondName];
  [flags.order[first], flags.order[second]] = [flags.order[second], flags.order[first]];
  playInteractionSound(interactionSounds.pennant);
  const firstFlag = flagButtons.get(firstName);
  const secondFlag = flagButtons.get(secondName);
  firstFlag.style.setProperty('--sway', first < second ? '-8deg' : '8deg');
  secondFlag.style.setProperty('--sway', first < second ? '8deg' : '-8deg');
  renderScene();
  if (dropped && !reducedMotion.matches) {
    const [fromX, fromY] = highAnchors[first];
    const [toX, toY] = highAnchors[second];
    firstFlag.animate([
      { transform: `translate(${fromX + dropped.x - toX}px, ${fromY + dropped.y - toY}px)` },
      { transform: 'translate(0, 0)' }
    ], { duration: 310, easing: 'ease-out' });
  } else {
    slidePennant(firstFlag, first, second);
  }
  slidePennant(secondFlag, second, first);
  await delay(450);
  flags.swapping = [];
  flags.complete = flags.order.every((flag, index) => flag === correctFlags[index]);
  if (flags.complete) {
    sayPlacement('The bunting is up.');
    if (state.view === 'high' && !state.panel) $('board-tool').focus({ preventScroll: true });
  }
  render();
}

function stagePoint(event) {
  const frame = $('game').getBoundingClientRect();
  return {
    x: (event.clientX - frame.left) * 1672 / frame.width,
    y: (event.clientY - frame.top) * 941 / frame.height
  };
}
function startFlagDrag(event, name) {
  if (drag || event.button !== 0 || !canArrange()) return;
  event.preventDefault();
  const element = event.currentTarget;
  drag = { name, element, pointer: event.pointerId, start: stagePoint(event), moving: false, target: null, x: 0, y: 0 };
  element.setPointerCapture(event.pointerId);
}
function moveFlagDrag(event) {
  if (!drag || drag.pointer !== event.pointerId) return;
  const point = stagePoint(event);
  drag.x = point.x - drag.start.x;
  drag.y = point.y - drag.start.y;
  if (!drag.moving && Math.hypot(drag.x, drag.y) < 7) return;
  if (!drag.moving) {
    drag.moving = true;
    state.flags.selected = null;
    renderScene();
    drag.element.getAnimations().forEach((animation) => animation.cancel());
    drag.element.classList.add('dragging');
    $('room').classList.add('dragging-flag');
  }
  drag.element.style.transform = `translate(${drag.x}px, ${drag.y}px)`;
  const targetIndex = highAnchors.findIndex(([x, y], index) =>
    state.flags.order[index] !== drag.name && Math.abs(point.x - x) <= 91 && point.y >= y - 40 && point.y <= y + 138);
  const target = state.flags.order[targetIndex] ?? null;
  if (target !== drag.target) {
    flagButtons.get(drag.target)?.classList.remove('drop-target');
    flagButtons.get(target)?.classList.add('drop-target');
    drag.target = target;
  }
}
function stopFlagDrag(animate = false) {
  if (!drag) return;
  const current = drag;
  drag = null;
  const { element, pointer, target, moving, x, y } = current;
  if (element.hasPointerCapture(pointer)) element.releasePointerCapture(pointer);
  element.classList.remove('dragging');
  element.style.removeProperty('transform');
  flagButtons.get(target)?.classList.remove('drop-target');
  $('room').classList.remove('dragging-flag');
  if (moving && animate && !reducedMotion.matches) {
    element.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0, 0)' }],
      { duration: 220, easing: 'ease-out' });
  }
}
function finishFlagDrag(event) {
  if (!drag || drag.pointer !== event.pointerId) return;
  moveFlagDrag(event);
  const { name, target, moving, x, y } = drag;
  stopFlagDrag(!target);
  if (moving && target && canArrange()) swapFlags(name, target, { x, y });
}
function cakeAvailable() {
  return state.cake.ready && !state.cake.collected;
}

function returnToCakeTable() {
  leaveCloseup();
  state.boxVisible = false;
  state.view = 'normal';
}

const pickupVoice = new Audio('assets/audio/cake-code.wav');
pickupVoice.preload = 'auto';
function stopPickupVoice() {
  pickupVoice.pause();
  pickupVoice.currentTime = 0;
  updateBackgroundMusic();
  $('cake-wave').classList.remove('playing');
}
function canPlayPickupVoice() {
  return state.panel === 'board' && state.cake.page === 'pickup' &&
    state.cake.clue === 'listen' && state.mode === 'Audio';
}
function playPickupVoice() {
  stopPickupVoice();
  if (!canPlayPickupVoice()) return;
  pickupVoice.play().catch((error) => {
    updateBackgroundMusic();
    if (error.name !== 'AbortError' && canPlayPickupVoice()) say('Select Play to hear the code.');
  });
  updateBackgroundMusic();
}
pickupVoice.addEventListener('playing', () => {
  if (!pickupVoice.paused && canPlayPickupVoice()) $('cake-wave').classList.add('playing');
});
pickupVoice.addEventListener('ended', () => {
  if (!pickupVoice.ended) return;
  $('cake-wave').classList.remove('playing');
  updateBackgroundMusic();
});

function renderPickupMode() {
  $('cake-touch-hint').hidden = state.mode === 'Touch';
  $('cake-listen-hint').hidden = state.mode === 'Audio' || state.cake.clue !== 'listen';
}

const cakeOptions = [...$('cake-options').querySelectorAll('button')];
function setCakeClue(clue) {
  stopPickupVoice();
  showPickupCell(null);
  state.cake.clue = clue;
  for (const name of ['read', 'touch', 'listen']) $(`cake-${name}`).hidden = name !== clue;
  cakeOptions.forEach((control) => control.setAttribute('aria-pressed', String(control.dataset.clue === clue)));
  renderPickupMode();
  if (clue === 'listen') playPickupVoice();
}
cakeOptions.forEach((control) => control.addEventListener('click', () => setCakeClue(control.dataset.clue)));
$('cake-replay').addEventListener('click', playPickupVoice);
$('cake-read').textContent = cakeCode.join('');

const pickupLabels = ['Number sign', ...cakeCode.map(String)];
const cakeDots = $('cake-cells');
let activePickupCell = null;
[numberSign, ...cakeCode.map((digit) => digits[digit])].forEach((dots, index) => {
  const control = button(`Feel cell ${index + 1}: raised dots ${dots.join(', ')}`,
    () => showPickupCell(control), 'clue-cell');
  control.dataset.cell = index;
  control.append(cell(dots));
  control.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') showPickupCell(control);
  });
  control.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch' && activePickupCell === control) showPickupCell(null);
  });
  control.addEventListener('pointercancel', () => showPickupCell(null));
  control.addEventListener('blur', () => {
    if (activePickupCell === control) showPickupCell(null);
  });
  cakeDots.append(control);
});

function showPickupCell(control) {
  if (state.mode !== 'Touch' || state.cake.clue !== 'touch' ||
      state.cake.page !== 'pickup' || state.panel !== 'board') control = null;
  if (activePickupCell === control) return;
  activePickupCell?.classList.remove('peek');
  activePickupCell = control;
  const feedback = $('cake-cell-feedback');
  feedback.hidden = !control;
  if (control) {
    control.classList.add('peek');
    feedback.style.left = `${control.offsetLeft + control.offsetWidth / 2}px`;
  }
  const label = control ? pickupLabels[control.dataset.cell] : '';
  feedback.textContent = label;
  $('cake-cell-status').textContent = label;
}

$('board').addEventListener('pointerdown', (event) => {
  if (!cakeDots.contains(event.target)) showPickupCell(null);
});

const pickupInputs = [...$('cake-code-group').querySelectorAll('input')];
function clearPickupError() {
  $('cake-error').textContent = '';
  pickupInputs.forEach((input) => input.removeAttribute('aria-invalid'));
}
function enterPickupDigits(index, digits) {
  const available = pickupInputs.slice(index, index + digits.length);
  available.forEach((input, offset) => { input.value = digits[offset]; });
  clearPickupError();
  const next = pickupInputs[index + available.length];
  next?.focus({ preventScroll: true });
}
pickupInputs.forEach((input, index) => {
  input.addEventListener('input', (event) => {
    // Use the inserted digit to replace this cell even if the caret is beside an existing digit.
    const digits = (event.data ?? input.value).replace(/[^0-9]/g, '');
    if (digits) {
      enterPickupDigits(index, digits);
    } else {
      input.value = input.value.replace(/[^0-9]/g, '').slice(0, 1);
      clearPickupError();
    }
  });
  input.addEventListener('paste', (event) => {
    event.preventDefault();
    const digits = event.clipboardData.getData('text/plain').replace(/[^0-9]/g, '');
    if (digits) enterPickupDigits(index, digits);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Backspace' || input.value || index === 0) return;
    event.preventDefault();
    const previous = pickupInputs[index - 1];
    previous.value = '';
    previous.focus({ preventScroll: true });
    clearPickupError();
  });
});
$('cake-arrival').addEventListener('click', () => {
  if (!cakeAvailable()) return;
  state.cake.seen = true;
  $('cake-alert').classList.remove('unread');
  state.cake.page = 'pickup';
  pickupInputs.forEach((input) => { input.value = ''; });
  clearPickupError();
  setCakeClue(null);
  renderModal();
  cakeOptions[0].focus({ preventScroll: true });
});
$('cake-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!cakeAvailable() || state.cake.page !== 'pickup') return;
  if (pickupInputs.map((input) => input.value).join('') !== cakeCode.join('')) {
    $('cake-error').textContent = 'Try again';
    pickupInputs.forEach((input) => input.setAttribute('aria-invalid', 'true'));
    (pickupInputs.find((input) => !input.value) ?? pickupInputs[0]).focus({ preventScroll: true });
    return;
  }
  state.cake.collected = true;
  state.cake.page = 'collected';
  setCakeClue(null);
  render();
  $('cake-back').focus({ preventScroll: true });
});
$('cake-back').addEventListener('click', () => {
  closePanel();
  if (!state.cake.lit) say('Light the candles.');
});

const finaleVoice = new Audio('assets/audio/Congratulations-Female.wav');
finaleVoice.preload = 'auto';
const victorySound = new Audio('assets/audio/puzzle_solved.mp3');
victorySound.preload = 'auto';
let victoryFadeFrame;

function stopVictorySound() {
  cancelAnimationFrame(victoryFadeFrame);
  victorySound.pause();
  victorySound.currentTime = 0;
  victorySound.volume = 1;
}

function fadeVictorySound() {
  if (victorySound.paused) return;
  const start = performance.now();
  const volume = victorySound.volume;
  const fade = (now) => {
    const remaining = Math.max(0, 1 - (now - start) / 110);
    if (remaining === 0 || victorySound.ended) stopVictorySound();
    else {
      victorySound.volume = volume * remaining;
      victoryFadeFrame = requestAnimationFrame(fade);
    }
  };
  victoryFadeFrame = requestAnimationFrame(fade);
}

function setFinalePlaying(playing) {
  $('finale-audio-label').textContent = playing ? 'Playing…' : 'Play Audio';
  $('finale-audio').setAttribute('aria-disabled', String(playing));
}
$('finale-audio').addEventListener('click', async () => {
  if (!state.finale || $('finale-audio').getAttribute('aria-disabled') === 'true') return;
  const status = $('finale-audio-status');
  status.hidden = true;
  setFinalePlaying(true);
  fadeVictorySound();
  try {
    finaleVoice.currentTime = 0;
    await finaleVoice.play();
  } catch (error) {
    setFinalePlaying(false);
    if (error.name !== 'AbortError') {
      status.hidden = false;
      status.textContent = 'The recording is unavailable.';
    }
  }
});
for (const event of ['ended', 'pause']) finaleVoice.addEventListener(event, () => setFinalePlaying(false));

const finaleBraille = '⠠⠉⠕⠝⠛⠗⠁⠞⠥⠇⠁⠞⠊⠕⠝⠎';
for (const character of finaleBraille) {
  const mask = character.codePointAt(0) - 0x2800;
  const dots = [1, 2, 3, 4, 5, 6].filter((dot) => mask & (1 << (dot - 1)));
  $('finale-braille-cells').append(cell(dots));
}

const finaleExpressions = [$('finale-asl'), $('finale-braille')];
let activeFinaleExpression = null;

function showFinaleTip(active) {
  activeFinaleExpression = active;
  for (const control of finaleExpressions) {
    const expanded = control === active;
    control.setAttribute('aria-expanded', String(expanded));
    $(control.getAttribute('aria-controls')).hidden = !expanded;
  }
}
for (const control of finaleExpressions) {
  const hideTip = () => {
    if (activeFinaleExpression === control) showFinaleTip(null);
  };
  control.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') showFinaleTip(control);
  });
  control.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') hideTip();
  });
  control.addEventListener('focus', () => {
    if (control.matches(':focus-visible')) showFinaleTip(control);
  });
  control.addEventListener('blur', hideTip);
  control.addEventListener('click', (event) => {
    if (event.pointerType === 'mouse') showFinaleTip(control);
    else showFinaleTip(activeFinaleExpression === control ? null : control);
  });
}
$('finale').addEventListener('pointerdown', (event) => {
  if (!event.target.closest('.finale-expression')) showFinaleTip(null);
});
function restartGame() {
  tutorialCupTaps.pause();
  stopTvPlayback();
  stopGramophone();
  stopPickupVoice();
  for (const sound of Object.values(interactionSounds)) sound.pause();
  finaleVoice.pause();
  stopVictorySound();
  popSound.pause();
  backgroundMusic.pause();
  cancelAnimationFrame(musicFadeFrame);
  // Loading the normal entry point resets state, timers, audio, and scene elements together.
  location.reload();
}
$('play-again').addEventListener('click', restartGame);
const restartDialog = $('restart-dialog');
$('restart-game').addEventListener('click', () => {
  restartDialog.returnValue = '';
  restartDialog.showModal();
});
restartDialog.addEventListener('close', () => {
  if (restartDialog.returnValue === 'restart') restartGame();
});

function showFinale() {
  if (state.panel) closePanel();
  returnToCakeTable();
  state.finale = true;
  render();
  $('finale-title').focus({ preventScroll: true });
  victorySound.play().catch(() => {});
}

const popSound = new Audio('assets/audio/party-pop.wav');
popSound.preload = 'auto';

function burstPoppers() {
  popSound.play().catch(() => {});
  const colors = ['#eab143', '#ed776b', '#639da4', '#aa83bc', '#8caa60', '#f9d795'];
  const root = $('cake-streamers');
  const randomBetween = (min, max) => min + Math.random() * (max - min);
  const particles = document.createDocumentFragment();
  const animations = [];
  for (const [x, y, direction] of [[250, 643, 1], [1432, 643, -1]]) {
    for (let index = 0; index < 76; index++) {
      const ribbon = index % 4 === 0;
      const piece = document.createElement('i');
      piece.className = ribbon ? 'ribbon' : 'confetti';
      position(piece, x, y, randomBetween(...(ribbon ? [19, 37] : [5, 13])), randomBetween(4, 8));
      piece.style.backgroundColor = colors[index % colors.length];
      particles.append(piece);

      const distance = direction * randomBetween(-190, 690);
      const apex = index % 3 === 0 ? randomBetween(345, 555) : randomBetween(46, 345);
      const spin = direction * randomBetween(210, 610);
      const rotation = randomBetween(-180, 180);
      const frames = Array.from({ length: 21 }, (_, step) => {
        const t = step / 20;
        const spread = 1 - (1 - t) ** 3;
        const rise = 1 - (1 - t) ** 2;
        const angle = rotation + spin * spread;
        const tilt = .55 + .45 * Math.abs(Math.cos(angle * Math.PI / 180));
        return {
          transform: `translate(${distance * spread}px, ${(apex - y) * rise}px) rotate(${angle}deg) scaleY(${tilt})`
        };
      });
      // Keep the widest frame after the animation, including on return to the room.
      piece.style.transform = frames.at(-1).transform;
      if (!reducedMotion.matches) {
        animations.push(piece.animate(frames, { duration: 920 }).finished);
      }
    }
  }
  root.append(particles);
  // Reduced motion skips the particles' travel, so leave a beat for the pop.
  if (!animations.length) return new Promise((resolve) => setTimeout(resolve, 300));
  return Promise.allSettled(animations);
}

$('light-candles').addEventListener('click', async () => {
  const cake = state.cake;
  if (!cake.candles || cake.lit) return;
  if (!cake.lighterSelected) return say('Select the lighter first.');
  cake.lit = true;
  render();
  $('board-tool').focus({ preventScroll: true });
  await sayPlacement('The candles are lit.');
  setTimeout(() => {
    cake.lighterSelected = false;
    renderInventory();
    burstPoppers().then(showFinale);
  }, 150);
});

const tutorialWelcome = {
  welcome: 'Welcome to Through Different Ways, a puzzle game where you try different perspectives!',
  'welcome-birthday': 'It’s someone’s birthday today. Let’s decorate!',
  'welcome-perspectives': 'I’ll show you how to switch perspectives and find clues.'
};
const welcomeContinue = $('welcome-continue');
let welcomeEnterPressed = false;
welcomeContinue.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  if (!event.repeat) welcomeEnterPressed = true;
});
welcomeContinue.addEventListener('keyup', (event) => {
  // Only release a press that started here, not one that closed Party Setup.
  if (event.key !== 'Enter' || !welcomeEnterPressed) return;
  welcomeEnterPressed = false;
  welcomeContinue.click();
});
welcomeContinue.addEventListener('blur', () => { welcomeEnterPressed = false; });
welcomeContinue.addEventListener('click', () => {
  if (state.tutorial === 'welcome') teach('welcome-birthday', welcomeContinue);
  else if (state.tutorial === 'welcome-birthday') teach('welcome-perspectives', welcomeContinue);
  else if (state.tutorial === 'welcome-perspectives') teach('progress', $('board-tool'));
});

let blinkTimer;
let modeHighlightTimer;
$('hint-cat').addEventListener('click', () => {
  const cat = $('hint-cat');
  if (!reducedMotion.matches) {
    clearTimeout(blinkTimer);
    cat.classList.add('blinking');
    blinkTimer = setTimeout(() => cat.classList.remove('blinking'), 180);
  }
  if (currentNotice) return;
  say('Hey! Try switching to another perspective using the four buttons at the bottom.');
  clearTimeout(modeHighlightTimer);
  $('modes').classList.add('hint-highlight');
  modeHighlightTimer = setTimeout(() => $('modes').classList.remove('hint-highlight'), 4800);
});

function renderCompanion() {
  const visible = state.started && !state.finale && state.tutorial !== null;
  const modal = state.panel && !(state.panel === 'guide' && state.closeup === 'tv');
  const welcome = !state.panel && tutorialWelcome[state.tutorial];
  const tutorial = !state.panel && currentTutorialStep();
  const message = visible && (welcome || tutorial?.[0] || currentNotice) || '';
  $('companion').hidden = !visible;
  $('hint-cat').inert = Boolean(state.panel || tutorialActive());
  welcomeContinue.hidden = !welcome;
  $('welcome-instruction').hidden = !welcome;
  $('restart-game').hidden = !visible;
  $('restart-game').inert = Boolean(state.panel || welcome);
  $('room').toggleAttribute('data-cat-board', Boolean(modal && state.panel === 'board' && visible));
  if ($('notice').textContent !== message) $('notice').textContent = message;
}

const tutorialModes = {
  'visual-mode': { mode: 'Visual', next: 'visual-guide', target: 'mode-tool' },
  'audio-mode': { mode: 'Audio', next: 'audio-guide', target: 'mode-tool' },
  'touch-mode': { mode: 'Touch', next: 'touch-cell', target: 'tutorial-touch' },
  'spatial-mode': { mode: 'Spatial', next: 'spatial-look', target: 'up' }
};
const tutorialSteps = {
  progress: ['Reopen Party Setup to see your progress.', [$('board-tool')]],
  'visual-mode': ['Select the Visual perspective.', [modeButtons[0]]],
  'visual-guide': ['The ASL Guide can help you read the signs.', [$('mode-tool')]],
  'audio-mode': ['Select the Audio perspective.', [modeButtons[1]]],
  'audio-guide': ['Listen for sound clues, or open the Morse Guide to decode Morse code.', [$('mode-tool')]],
  'touch-mode': ['Select the Touch perspective.', [modeButtons[2]]],
  'touch-cell': ['Move the hand over the Braille.', [$('tutorial-touch')]],
  'spatial-mode': ['Select the Spatial perspective.', [modeButtons[3]]],
  'spatial-look': ['Try both the upper and lower views.', [$('up'), $('down')]]
};
const tutorialViews = new Set();

function tutorialActive() {
  return state.tutorial !== null && state.tutorial !== 'complete';
}
function currentTutorialStep() {
  if (state.tutorial === 'spatial-look') {
    if (tutorialViews.size === 2) {
      return ["Return to the middle view.", [$(state.view === 'high' ? 'down' : 'up')]];
    }
    if (tutorialViews.has('high')) return ['Keep going down.', [$('down')]];
    if (tutorialViews.has('low')) return ['Keep going up.', [$('up')]];
  }
  return tutorialSteps[state.tutorial];
}

function positionTutorial() {
  const step = !state.panel && currentTutorialStep();
  if (!step) return;
  const [, targets] = step;
  const rect = (target) => {
    let left = 0;
    let top = 0;
    for (let element = target; element && element !== $('room'); element = element.offsetParent) {
      left += element.offsetLeft;
      top += element.offsetTop;
    }
    return { x: left + target.offsetWidth / 2, top, bottom: top + target.offsetHeight };
  };
  [...$('tutorial-arrows').children].forEach((arrow, index) => {
    const target = targets[index];
    arrow.hidden = !target || target.hidden;
    if (arrow.hidden) return;
    const point = rect(target);
    const upward = point.top < 130;
    arrow.style.left = `${point.x}px`;
    arrow.style.top = `${upward ? point.bottom + 42 : point.top - 42}px`;
    arrow.classList.toggle('upward', upward);
  });
}

function renderTutorial() {
  const step = !state.panel && currentTutorialStep();
  $('tutorial-arrows').hidden = !step;
  $('board-tool').inert = Boolean(state.panel || (tutorialActive() && state.tutorial !== 'progress'));
  $('tutorial-touch').hidden = !step || state.tutorial !== 'touch-cell';
  const targets = step ? step[1] : [];
  for (const control of tutorialTargets) control.classList.toggle('tutorial-target', targets.includes(control));
  if (!state.panel) {
    for (const control of [...modeButtons, $('up'), $('down'), $('mode-tool')]) {
      control.inert = tutorialActive() && !targets.includes(control);
    }
  }
  positionTutorial();
}
const tutorialTargets = [...modeButtons, ...['board-tool', 'mode-tool', 'tutorial-touch', 'up', 'down'].map($)];

function teach(step, focus) {
  state.tutorial = step;
  render();
  focus?.focus({ preventScroll: true });
}

const tutorialTouch = $('tutorial-touch');
const tutorialWord = $('tutorial-word');
for (const dots of [[1, 4], [1, 2, 3], [1, 3, 6], [1, 5], [2, 3, 4]]) {
  $('tutorial-cells').append(cell(dots));
}
let tutorialWordInput = null;

function showTutorialWord(input) {
  if (state.tutorial !== 'touch-cell' || state.panel) return;
  tutorialWordInput = input;
  tutorialWord.hidden = false;
  tutorialWord.textContent = 'Clues';
}

function dismissTutorialWord() {
  if (!tutorialWordInput) return;
  tutorialWordInput = null;
  tutorialWord.hidden = true;
  if (state.tutorial === 'touch-cell') teach('spatial-mode', state.panel ? null : modeButtons[3]);
}

tutorialTouch.addEventListener('pointerenter', (event) => {
  if (event.pointerType === 'mouse') showTutorialWord('mouse');
});
tutorialTouch.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse' && tutorialWordInput === 'mouse') dismissTutorialWord();
});
tutorialTouch.addEventListener('focus', () => {
  if (tutorialTouch.matches(':focus-visible') && !tutorialWordInput) showTutorialWord('keyboard');
});
tutorialTouch.addEventListener('blur', () => {
  if (tutorialWordInput === 'keyboard') dismissTutorialWord();
});
tutorialTouch.addEventListener('click', (event) => {
  if (event.pointerType === 'mouse' && event.detail) return;
  const input = event.detail ? 'touch' : 'keyboard';
  if (tutorialWordInput === input) dismissTutorialWord();
  else showTutorialWord(input);
});
document.addEventListener('pointerdown', (event) => {
  if (tutorialWordInput === 'touch' && !tutorialTouch.contains(event.target)) dismissTutorialWord();
});

addEventListener('blur', () => {
  stopFlagDrag();
  showPickupCell(null);
});
$('start').addEventListener('click', () => {
  if (state.started) return;
  state.started = true;
  openPanel('board');
});
$('board-tool').addEventListener('click', () => state.panel === 'board' ? closePanel() : openPanel('board'));
const modeTool = $('mode-tool');
modeTool.addEventListener('click', () => {
  if (state.panel || !['Visual', 'Audio'].includes(state.mode)) return;
  if (tutorialActive() && !['visual-guide', 'audio-guide'].includes(state.tutorial)) return;
  state.guide = state.mode;
  openPanel('guide');
});
for (const event of ['pointerenter', 'focus', 'click']) modeTool.addEventListener(event, () => setToolHint(true));
modeTool.addEventListener('pointerleave', () => setToolHint(modeTool.matches(':focus-visible')));
modeTool.addEventListener('blur', () => setToolHint(modeTool.matches(':hover')));
$('detail-shade').addEventListener('click', closeDetail);
for (const [name, id] of Object.entries(closeupEntrances)) {
  $(id).addEventListener('click', () => openCloseup(name));
}
$('close-closeup').addEventListener('click', closeDetail);
$('tv-power').addEventListener('click', toggleTvPower);
$('tv-sound').addEventListener('click', () => {
  if (state.mode !== 'Audio') say('No sound. Try another perspective.');
  stopTvPlayback();
  playTvClue();
  renderCloseup();
});
for (const id of ['collect-blue-hat', 'collect-striped-hat']) {
  $(id).addEventListener('click', (event) => collect('hats', event.currentTarget));
}
$('up').addEventListener('click', () => look(1));
$('down').addEventListener('click', () => look(-1));
$('car').addEventListener('click', () => openPanel('route'));
$('ground-box').addEventListener('click', (event) => {
  if (state.car.arrived) collect('box', event.currentTarget);
  else openPanel('route');
});
$('view-setup').addEventListener('click', showSetup);
document.querySelectorAll('.modal-close, .scrim').forEach((element) => {
  element.addEventListener('click', closePanel);
});
document.addEventListener('keydown', (event) => {
  if (!state.started || restartDialog.open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (state.finale) {
    if (event.key === 'Escape') showFinaleTip(null);
    return;
  }
  if (event.key === 'Escape') {
    if (tutorialWordInput) dismissTutorialWord();
    else if (state.panel) closePanel();
    else if (drag) stopFlagDrag(true);
    else if (state.boxVisible || state.closeup) closeDetail();
    else {
      setToolHint(false);
      state.flags.selected = null;
      renderScene();
    }
    return;
  }
  if (state.panel) {
    if (event.key === 'Tab' && !(state.panel === 'guide' && state.closeup === 'tv')) {
      const dialog = $({ board: 'board', route: 'route', guide: 'tv-guide' }[state.panel]);
      const active = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled])')].filter((element) => !element.closest('[hidden]'));
      if (spatialCanClosePanel()) {
        active.push(...[$('up'), $('down')].filter((arrow) => !arrow.hidden));
      }
      const first = active[0];
      const last = active.at(-1);
      const focused = document.activeElement;
      const inside = dialog.contains(focused) || active.includes(focused);
      if (!inside || (event.shiftKey ? focused === first || !active.includes(focused) : focused === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    return;
  }
  if (tutorialActive()) return;
  if (/^[1-5]$/.test(event.key) && !event.repeat && !event.target.closest('.wheel')) {
    event.preventDefault();
    const offset = Number(event.key) - 1;
    const index = inventoryIndex(offset);
    if (state.inventory[index]) slots[offset].focus({ preventScroll: true });
    useSlot(index);
  }
});
render();
document.addEventListener('click', startMusicAfterInteraction, true);
document.addEventListener('keydown', startMusicAfterInteraction, true);
startBackgroundMusic();

// Preload perspective changes and overlays while the title screen is open.
for (const asset of ['box-base', 'box-lid', 'box-closed', 'route',
  'tv-scene', 'tv-wall', 'tv-unit-on', 'tv-unit-off', 'tv-guide-book', 'cabinet-scene-clean-lock', 'tv-cabinet-wood', 'cabinet-doors-open',
  'gramophone-scene', 'gramophone-playing', 'gramophone-open', 'side-drawer-closed', 'side-drawer-open',
  'popper-red', 'popper-blue', 'candle', 'lighter',
  'tv-asl-5', 'tv-asl-7', 'tv-asl-8', 'hat-blue', 'hat-striped']) {
  picture(asset);
}
for (const asset of ['invitation', 'view-setup', 'setup', 'setup-complete']) new Image().src = `${image(asset)}?v=6`;
for (const asset of ['high', 'open-hand']) new Image().src = `${image(asset)}?v=4`;
for (const scene of ['home', 'room', 'low', 'high']) {
  for (const side of edgeSides) picture(`edge-${scene}-${side}`);
}
