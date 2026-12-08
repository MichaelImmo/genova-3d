import { map } from './data/genoa.js';

/*
 * Guida della città: minimappa, mappa grande con tappe selezionabili,
 * voce registrata e una domanda per ogni tappa.
 */

const TAU = Math.PI * 2;
const ATLAS_SCALE = 1.5;
const MINIMAP_METERS = 132;

const COLORS = {
  water: '#14303a',
  waterEdge: '#1d4450',
  land: '#2a2d26',
  building: '#3c3a31',
  buildingEdge: '#4a463a',
  piazza: '#41443a',
  park: '#31412e',
  road: '#9c8a63',
  route: '#f2cf8d',
  gold: '#f4cf92',
  ink: '#171512'
};

export const stops = [
  {
    id: 'molo',
    name: 'Molo vecchio',
    tagline: 'Calata Falcone e Borsellino',
    position: [-78, -44],
    audio: './audio/01-molo.m4a',
    text: "Il molo vecchio è il cuore del porto di Genova, il più grande d'Italia. Da qui partivano le galee della Repubblica, e qui nel Novecento si caricavano cotone, carbone e caffè. La calata porta i nomi di Giovanni Falcone e Paolo Borsellino, i due magistrati uccisi dalla mafia nel 1992.",
    question: {
      ask: 'Perché la calata si chiama Falcone e Borsellino?',
      options: [
        'Per i due magistrati uccisi dalla mafia nel 1992',
        'Per due capitani di una nave genovese',
        'Per due architetti del porto antico'
      ],
      answer: 0,
      note: 'La calata è intitolata a Giovanni Falcone e Paolo Borsellino dal 1992.'
    }
  },
  {
    id: 'bigo',
    name: 'Il Bigo',
    tagline: 'L’ascensore di Renzo Piano',
    position: [-158, 24],
    audio: './audio/02-bigo.m4a',
    text: "Il Bigo è l'ascensore panoramico disegnato da Renzo Piano per i cinquecento anni della scoperta dell'America, nel 1992. Il braccio di acciaio sale a quaranta metri e sembra la manovra di una gru portuale. Da lassù si vedono il porto, la città vecchia e, nelle giornate limpide, la Corsica.",
    question: {
      ask: 'Quanto sale in alto il braccio del Bigo?',
      options: ['Quindici metri', 'Quaranta metri', 'Novanta metri'],
      answer: 1,
      note: 'Quaranta metri: da lassù lo sguardo arriva fino alla Corsica.'
    }
  },
  {
    id: 'san-giorgio',
    name: 'Palazzo San Giorgio',
    tagline: 'La banca dei re',
    position: [6, 3],
    audio: './audio/03-san-giorgio.m4a',
    text: "Palazzo San Giorgio era la casa delle Compere, la banca che prestava denaro a re e imperatori. Fu costruito nel 1260, e qui nel 1298 fu rinchiuso Marco Polo dopo la battaglia di Curzola: dettò a un compagno il racconto dei suoi viaggi, il Milione.",
    question: {
      ask: 'Chi fu rinchiuso qui nel 1298?',
      options: ['Cristoforo Colombo', 'Marco Polo', 'Dante Alighieri'],
      answer: 1,
      note: 'Marco Polo, prigioniero dopo la battaglia di Curzola, dettò qui il Milione.'
    }
  },
  {
    id: 'caricamento',
    name: 'Piazza Caricamento',
    tagline: 'Il confine tra mare e città',
    position: [-20, -41.79],
    audio: './audio/04-caricamento.m4a',
    text: "Caricamento vuol dire caricare le merci. Per secoli questa piazza è stata il confine tra il mare e la città: le navi ormeggiavano qui e i facchini portavano a spalla le balle di cotone e le casse di zucchero. Oggi il mercato coperto ha preso il posto dei magazzini.",
    question: {
      ask: 'Che cosa significa il nome Caricamento?',
      options: [
        'Il luogo dove si caricavano le merci',
        'Il quartiere dei carri',
        'La salita verso la città'
      ],
      answer: 0,
      note: 'Qui le merci passavano dalle navi ai magazzini, a spalla dei facchini.'
    }
  },
  {
    id: 'sottoripa',
    name: 'Sottoripa',
    tagline: 'I portici dei mercanti',
    position: [45.02, -31.07],
    audio: './audio/05-sottoripa.m4a',
    text: "I portici di Sottoripa sono tra i più antichi d'Italia: nascono nel Dodicesimo secolo come riparo per i mercanti e per le merci. Sotto queste arcate si vendeva di tutto, e ancora oggi le botteghe profumano di focaccia e di farinata.",
    question: {
      ask: 'Quando nacquero i portici di Sottoripa?',
      options: ['Nel Novecento', 'Nel Settecento', 'Nel Dodicesimo secolo'],
      answer: 2,
      note: 'Nel Dodicesimo secolo, per riparare mercanti e merci dalla pioggia.'
    }
  },
  {
    id: 'banchi',
    name: 'Piazza Banchi',
    tagline: 'La piazza del denaro',
    position: [100, -13],
    audio: './audio/06-banchi.m4a',
    text: "Piazza Banchi era la piazza del denaro: qui i cambiavalute e i banchieri trattavano le lettere di cambio, l'antenata degli assegni. La chiesa di San Pietro in Banchi, costruita dai mercanti alla fine del Cinquecento, sta in alto perché sotto le sue arcate ci sono le botteghe che la finanziarono.",
    question: {
      ask: 'Perché San Pietro in Banchi sta in alto?',
      options: [
        'Per proteggerla dalle mareggiate',
        'Perché sotto ci sono le botteghe che la finanziarono',
        'Perché era la chiesa dei dogi'
      ],
      answer: 1,
      note: 'La chiesa è rialzata: le botteghe sotto le sue arcate pagarono la costruzione.'
    }
  }
];

const STORE = 'genova-tappe-v1';

function loadStamps() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || '[]');
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

function saveStamps(stamps) {
  try { localStorage.setItem(STORE, JSON.stringify([...stamps])); } catch { /* modalità privata */ }
}

function landPolygon() {
  const coast = map.coast;
  const [first, last] = [coast[0], coast.at(-1)];
  return [...coast, [last[0] + 300, 2200], [1650, 2200], [1650, -1700], [first[0] - 300, -1700]];
}

function buildAtlas() {
  const { minX, maxX, minZ, maxZ } = map.metadata.bounds;
  const scale = ATLAS_SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((maxX - minX) * scale);
  canvas.height = Math.ceil((maxZ - minZ) * scale);
  const g = canvas.getContext('2d');
  const px = x => (x - minX) * scale;
  const pz = z => (z - minZ) * scale;

  g.fillStyle = COLORS.water;
  g.fillRect(0, 0, canvas.width, canvas.height);

  const trace = points => {
    g.beginPath();
    points.forEach(([x, z], i) => (i ? g.lineTo(px(x), pz(z)) : g.moveTo(px(x), pz(z))));
    g.closePath();
  };

  trace(landPolygon());
  g.fillStyle = COLORS.land;
  g.fill();

  g.save();
  trace(landPolygon());
  g.clip();

  for (const area of map.areas) {
    const kind = `${area.kind || ''} ${area.name || ''}`;
    g.fillStyle = /(park|garden|grass|wood|recreation)/.test(kind) ? COLORS.park : COLORS.piazza;
    trace(area.points);
    g.fill();
  }

  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = COLORS.road;
  for (const road of map.roads) {
    const width = Math.max(1.15, (road.width || 3.4) * scale * .62);
    g.lineWidth = width;
    g.beginPath();
    road.points.forEach(([x, z], i) => (i ? g.lineTo(px(x), pz(z)) : g.moveTo(px(x), pz(z))));
    g.stroke();
  }

  for (const building of map.buildings) {
    const tone = (building.id || '').length % 3;
    g.fillStyle = tone === 0 ? COLORS.building : tone === 1 ? '#403d34' : '#37352d';
    trace(building.points);
    g.fill();
    g.lineWidth = .6;
    g.strokeStyle = COLORS.buildingEdge;
    g.stroke();
  }

  const route = map.landmarks.route || [];
  if (route.length > 1) {
    g.setLineDash([9, 6]);
    g.strokeStyle = COLORS.route;
    g.lineWidth = Math.max(1.6, scale * 1.15);
    g.beginPath();
    route.forEach(([x, z], i) => (i ? g.lineTo(px(x), pz(z)) : g.moveTo(px(x), pz(z))));
    g.stroke();
    g.setLineDash([]);
  }

  g.restore();

  g.strokeStyle = COLORS.waterEdge;
  g.lineWidth = 2.4;
  g.beginPath();
  map.coast.forEach(([x, z], i) => (i ? g.lineTo(px(x), pz(z)) : g.moveTo(px(x), pz(z))));
  g.stroke();

  return { canvas, minX, minZ, scale, width: canvas.width, height: canvas.height };
}

function formatDistance(meters) {
  if (meters < 15) return 'sei qui';
  if (meters < 1000) return `${Math.round(meters / 5) * 5} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

export function createGuide({ player, canvas }) {
  const minimap = document.getElementById('minimap');
  const mapDialog = document.getElementById('map');
  const mapCanvas = document.getElementById('map-canvas');
  const mapMarkers = document.getElementById('map-markers');
  const mapList = document.getElementById('map-list');
  const stopCard = document.getElementById('stop-card');
  const stopKicker = document.getElementById('stop-kicker');
  const stopTitle = document.getElementById('stop-title');
  const stopText = document.getElementById('stop-text');
  const stopListen = document.getElementById('stop-listen');
  const stopProgress = document.getElementById('stop-progress');
  const quiz = document.getElementById('stop-quiz');
  const quizQuestion = document.getElementById('quiz-question');
  const quizOptions = document.getElementById('quiz-options');
  const quizNote = document.getElementById('quiz-note');
  const voice = document.getElementById('voice');
  const audioBar = document.getElementById('audio-bar');
  const audioTitle = document.getElementById('audio-title');
  const audioStop = document.getElementById('audio-stop');
  const miniButton = document.getElementById('minimap-hit');

  const stamps = loadStamps();
  const atlas = buildAtlas();
  const mini = minimap.getContext('2d');
  const big = mapCanvas.getContext('2d');

  let state = null;
  let current = null;
  let lastMini = 0;
  let arrived = new Set();
  let announced = false;

  /* ---------- audio ---------- */

  function playingFile() {
    return voice.src ? voice.src.split('/').pop() : '';
  }

  function syncAudioButtons() {
    const file = playingFile();
    const active = Boolean(file) && !voice.paused;
    document.querySelectorAll('[data-audio]').forEach(button => {
      const on = active && button.dataset.audio.split('/').pop() === file;
      button.classList.toggle('is-playing', Boolean(on));
      button.setAttribute('aria-pressed', String(Boolean(on)));
      const label = button.dataset.label || (button.dataset.label = button.textContent);
      button.textContent = on ? 'Ferma' : label;
    });
    audioBar.hidden = !active || !stopCard.hidden;
    audioTitle.textContent = voice.dataset.title || 'Voce guida';
  }

  function stopAudio() {
    if (!voice.src) return;
    voice.pause();
    voice.currentTime = 0;
    syncAudioButtons();
  }

  function play(file, { title = 'Voce guida' } = {}) {
    if (!file) return;
    if (playingFile() === file.split('/').pop() && !voice.paused) {
      stopAudio();
      return;
    }
    voice.dataset.title = title;
    voice.src = file;
    voice.play().then(syncAudioButtons).catch(syncAudioButtons);
  }

  audioStop.addEventListener('click', stopAudio);

  voice.addEventListener('play', syncAudioButtons);
  voice.addEventListener('pause', syncAudioButtons);
  voice.addEventListener('ended', syncAudioButtons);
  voice.addEventListener('error', syncAudioButtons);

  /* ---------- schede delle tappe ---------- */

  function stopIndex(stop) {
    return stops.indexOf(stop) + 1;
  }

  function openStop(stop, { autoPlay = false } = {}) {
    current = stop;
    stopCard.hidden = false;
    stopKicker.textContent = `Tappa ${stopIndex(stop)} di ${stops.length} · ${stop.tagline}`;
    stopTitle.textContent = stop.name;
    stopText.textContent = stop.text;
    stopListen.dataset.audio = stop.audio;
    stopListen.dataset.label = 'Ascolta la spiegazione';
    stopListen.textContent = 'Ascolta la spiegazione';
    renderQuiz(stop);
    renderProgress();
    stopCard.classList.remove('is-fresh');
    void stopCard.offsetWidth;
    stopCard.classList.add('is-fresh');
    if (autoPlay) play(stop.audio, { title: stop.name });
    syncAudioButtons();
  }

  function closeStop() {
    stopAudio();
    stopCard.hidden = true;
    current = null;
    syncAudioButtons();
  }

  function renderProgress() {
    const done = stops.filter(stop => stamps.has(stop.id)).length;
    stopProgress.textContent = done === stops.length
      ? 'Hai tutti i timbri: la guida tascabile è tua.'
      : `Timbri raccolti: ${done} di ${stops.length}`;
    stopProgress.classList.toggle('is-complete', done === stops.length);
  }

  function renderQuiz(stop) {
    const answered = stamps.has(stop.id);
    quiz.hidden = false;
    quizQuestion.textContent = stop.question.ask;
    quizNote.hidden = true;
    quizNote.textContent = stop.question.note;
    quizOptions.replaceChildren();
    stop.question.options.forEach((option, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quiz-option';
      button.textContent = option;
      button.addEventListener('click', () => {
        const right = index === stop.question.answer;
        if (right) {
          stamps.add(stop.id);
          saveStamps(stamps);
          renderProgress();
          button.classList.add('is-right');
          quizNote.hidden = false;
        } else {
          button.classList.add('is-wrong');
          button.disabled = true;
          quizNote.hidden = false;
        }
        quizOptions.querySelectorAll('button').forEach(other => {
          if (other !== button) other.disabled = true;
        });
        if (right) quizOptions.querySelectorAll('button').forEach(other => { other.disabled = true; });
      });
      if (answered) button.disabled = true;
      quizOptions.append(button);
    });
    if (answered) {
      const correct = quizOptions.children[stop.question.answer];
      if (correct) correct.classList.add('is-right');
      quizNote.hidden = false;
    }
  }

  stopListen.addEventListener('click', () => current && play(current.audio, { title: current.name }));
  document.getElementById('stop-close').addEventListener('click', closeStop);
  document.getElementById('stop-map').addEventListener('click', () => openMap());

  /* ---------- mappa grande ---------- */

  function drawBigMap() {
    const width = mapCanvas.width = atlas.width;
    const height = mapCanvas.height = atlas.height;
    big.clearRect(0, 0, width, height);
    big.drawImage(atlas.canvas, 0, 0);
    big.font = '600 34px "Avenir Next", system-ui, sans-serif';
    big.textAlign = 'center';
    big.textBaseline = 'middle';
    stops.forEach((stop, index) => {
      const x = (stop.position[0] - atlas.minX) * atlas.scale;
      const y = (stop.position[1] - atlas.minZ) * atlas.scale;
      big.beginPath();
      big.arc(x, y, 26, 0, TAU);
      big.fillStyle = stamps.has(stop.id) ? '#e7c07c' : '#1c1a16';
      big.fill();
      big.lineWidth = 4;
      big.strokeStyle = COLORS.gold;
      big.stroke();
      big.fillStyle = stamps.has(stop.id) ? COLORS.ink : COLORS.gold;
      big.fillText(String(index + 1), x, y + 1);
    });
  }

  function buildMarkers() {
    mapMarkers.replaceChildren();
    stops.forEach((stop, index) => {
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = 'map-marker';
      marker.style.left = `${((stop.position[0] - atlas.minX) / (atlas.width / atlas.scale)) * 100}%`;
      marker.style.top = `${((stop.position[1] - atlas.minZ) / (atlas.height / atlas.scale)) * 100}%`;
      marker.innerHTML = `<span>${index + 1}</span><em>${stop.name}</em>`;
      marker.addEventListener('click', () => { openStop(stop); closeMap(); });
      mapMarkers.append(marker);
    });
  }

  function focusStopInList(stop) {
    mapList.querySelectorAll('[data-stop]').forEach(row => {
      row.classList.toggle('is-current', row.dataset.stop === stop.id);
    });
  }

  function buildList() {
    mapList.replaceChildren();
    stops.forEach((stop, index) => {
      const row = document.createElement('li');
      row.className = 'map-row';
      row.dataset.stop = stop.id;
      row.innerHTML = `
        <button type="button" class="map-row-main">
          <span class="map-row-num">${index + 1}</span>
          <span class="map-row-name">${stop.name}<small>${stop.tagline} · <i class="map-row-distance">—</i></small></span>
        </button>
        <button type="button" class="hud-button map-row-listen" data-audio="${stop.audio}" data-label="Ascolta">Ascolta</button>
        <button type="button" class="hud-button hud-guide map-row-go">Portami qui</button>`;
      row.querySelector('.map-row-main').addEventListener('click', () => {
        openStop(stop);
        closeMap();
      });
      row.querySelector('.map-row-listen').addEventListener('click', event => {
        event.stopPropagation();
        play(stop.audio, { title: stop.name });
      });
      row.querySelector('.map-row-go').addEventListener('click', () => {
        goTo(stop);
        closeMap();
      });
      mapList.append(row);
    });
  }

  function refreshDistances() {
    if (!state) return;
    mapList.querySelectorAll('.map-row').forEach(row => {
      const stop = stops.find(item => item.id === row.dataset.stop);
      const cell = row.querySelector('.map-row-distance');
      if (stop && cell) cell.textContent = formatDistance(Math.hypot(state.x - stop.position[0], state.z - stop.position[1]));
    });
  }

  function openMap() {
    buildList();
    buildMarkers();
    drawBigMap();
    refreshDistances();
    if (current) focusStopInList(current);
    if (!mapDialog.open) {
      if (typeof mapDialog.showModal === 'function') mapDialog.showModal();
      else mapDialog.setAttribute('open', '');
    }
    if (!announced) {
      announced = true;
      play('./audio/00-benvenuto.m4a', { title: 'Benvenuto a Genova' });
    }
  }

  function closeMap() {
    if (typeof mapDialog.close === 'function' && mapDialog.open) mapDialog.close();
    else mapDialog.removeAttribute('open');
  }

  function goTo(stop) {
    const ok = player.setDestination(stop.position, stop.name);
    openStop(stop);
    stopKicker.textContent = ok
      ? `In cammino verso ${stop.name}`
      : `Tappa ${stopIndex(stop)} di ${stops.length} · ${stop.tagline}`;
    canvas.focus({ preventScroll: true });
  }

  miniButton.addEventListener('click', openMap);
  mapDialog.addEventListener('close', () => {
    syncAudioButtons();
    canvas.focus({ preventScroll: true });
  });
  document.getElementById('map-close').addEventListener('click', () => {
    closeMap();
    syncAudioButtons();
    canvas.focus({ preventScroll: true });
  });

  /* ---------- minimappa ---------- */

  function drawMinimap(current) {
    const size = minimap.clientWidth || 156;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (minimap.width !== Math.round(size * dpr)) {
      minimap.width = minimap.height = Math.round(size * dpr);
    }
    const c = size / 2;
    const radius = c - 2;
    const metersPerPixel = MINIMAP_METERS / (radius * 2);
    const k = 1 / metersPerPixel;
    const theta = current.viewHeading - Math.PI;

    mini.setTransform(dpr, 0, 0, dpr, 0, 0);
    mini.clearRect(0, 0, size, size);

    mini.save();
    mini.beginPath();
    mini.arc(c, c, radius, 0, TAU);
    mini.clip();
    mini.fillStyle = COLORS.water;
    mini.fillRect(0, 0, size, size);

    mini.translate(c, c);
    mini.rotate(theta);
    const s = k / atlas.scale;
    mini.scale(s, s);
    mini.translate(-(current.x - atlas.minX) * atlas.scale, -(current.z - atlas.minZ) * atlas.scale);
    mini.imageSmoothingQuality = 'high';
    mini.drawImage(atlas.canvas, 0, 0);
    mini.restore();

    const toScreen = (x, z) => {
      const dx = (x - current.x) * k;
      const dz = (z - current.z) * k;
      return [c + dx * Math.cos(theta) - dz * Math.sin(theta), c + dx * Math.sin(theta) + dz * Math.cos(theta)];
    };

    mini.save();
    mini.beginPath();
    mini.arc(c, c, radius, 0, TAU);
    mini.clip();

    for (const stop of stops) {
      const [sx, sy] = toScreen(stop.position[0], stop.position[1]);
      const distance = Math.hypot(sx - c, sy - c);
      if (distance > radius - 4) continue;
      const active = current.destination && current.destinationName === stop.name;
      mini.beginPath();
      mini.arc(sx, sy, active ? 5.2 : 3.6, 0, TAU);
      mini.fillStyle = stamps.has(stop.id) ? '#f0cd8b' : '#1b1915';
      mini.fill();
      mini.lineWidth = 1.6;
      mini.strokeStyle = COLORS.gold;
      mini.stroke();
    }

    if (current.destination) {
      let [sx, sy] = toScreen(current.destination[0], current.destination[1]);
      const dx = sx - c;
      const dy = sy - c;
      const length = Math.hypot(dx, dy);
      const limit = radius - 9;
      const outside = length > limit;
      if (outside && length > 0) {
        sx = c + (dx / length) * limit;
        sy = c + (dy / length) * limit;
      }
      mini.save();
      mini.translate(sx, sy);
      if (outside) mini.rotate(Math.atan2(dy, dx) + Math.PI / 2);
      mini.beginPath();
      mini.moveTo(0, -8);
      mini.lineTo(6.4, 5.4);
      mini.lineTo(0, 2.6);
      mini.lineTo(-6.4, 5.4);
      mini.closePath();
      mini.fillStyle = '#ffd98f';
      mini.fill();
      mini.lineWidth = 1.2;
      mini.strokeStyle = '#2a2118';
      mini.stroke();
      mini.restore();
    }
    mini.restore();

    mini.save();
    mini.translate(c, c);
    mini.beginPath();
    mini.moveTo(0, -9);
    mini.lineTo(6.6, 7.4);
    mini.lineTo(0, 4.4);
    mini.lineTo(-6.6, 7.4);
    mini.closePath();
    mini.fillStyle = '#fff3d8';
    mini.fill();
    mini.lineWidth = 1.4;
    mini.strokeStyle = '#1a1712';
    mini.stroke();
    mini.restore();

    mini.beginPath();
    mini.arc(c, c, radius, 0, TAU);
    mini.lineWidth = 2;
    mini.strokeStyle = '#e9c68866';
    mini.stroke();

    const nx = Math.sin(theta) * (radius - 13);
    const ny = -Math.cos(theta) * (radius - 13);
    mini.beginPath();
    mini.arc(nx, ny, 1.8, 0, TAU);
    mini.fillStyle = '#ffe9bd';
    mini.fill();
    mini.font = '600 8px "Avenir Next", system-ui, sans-serif';
    mini.textAlign = 'center';
    mini.textBaseline = 'middle';
    mini.fillStyle = '#ffe9bd';
    mini.fillText('N', nx, ny + 11 > c + radius - 5 ? ny - 7 : ny + 7);
  }

  /* ---------- ciclo ---------- */

  function arrive(stop) {
    if (arrived.has(stop.id)) return;
    arrived.add(stop.id);
    openStop(stop, { autoPlay: true });
  }

  function update(next) {
    state = next;
    if (stopCard.hidden === false && current && next.destination === null && stopKicker.textContent.startsWith('In cammino')) {
      stopKicker.textContent = `Tappa ${stopIndex(current)} di ${stops.length} · ${current.tagline}`;
    }
    for (const stop of stops) {
      if (stop.id === 'molo' && next.traveled < 5) continue;
      if (Math.hypot(next.x - stop.position[0], next.z - stop.position[1]) < 11) arrive(stop);
    }
    if (performance.now() - lastMini > 90) {
      drawMinimap(next);
      lastMini = performance.now();
      if (mapDialog.open) refreshDistances();
    }
  }

  buildList();
  buildMarkers();
  drawBigMap();

  return { update, openMap, closeMap, openStop, closeStop, stopAudio, stops };
}
