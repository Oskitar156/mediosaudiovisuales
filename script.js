/* =========================================================
   MEDIOS AUDIOVISUALES — RETO INTERACTIVO
   Lógica completa de la aplicación (vanilla JS)
   ========================================================= */

/* ---------------- HELPERS ---------------- */
const $  = (sel, ctx=document) => ctx.querySelector(sel);
const $all = (sel, ctx=document) => Array.from(ctx.querySelectorAll(sel));
const rand = (n) => Math.floor(Math.random() * n);
const randItem = (arr) => arr[rand(arr.length)];
const shuffle = (arr) => { const a=[...arr]; for(let i=a.length-1;i>0;i--){ const j=rand(i+1); [a[i],a[j]]=[a[j],a[i]]; } return a; };

const COLORS = ['#ff6b4a','#f2b134','#3fb6a8','#8b7cf6','#e8558a','#2fb872','#ff9f4a','#5aa9ff'];

/* ---------------- ESTADO GLOBAL ---------------- */
const state = {
  teams: Array.from({length:8}, (_,i)=>({ name:`Equipo ${i+1}`, score:0, played:false, parquesPos:0 })),
  currentTeamIndex: null,
  soundOn: true,
  wheelRotation: 0,
  miniWheelRotation: 0,
};

/* ---------------- SONIDO (Web Audio API) ---------------- */
let audioCtx = null;
function ac(){ if(!audioCtx){ audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } return audioCtx; }
function tone(freq, dur, type='sine', gainVal=0.15, delay=0){
  if(!state.soundOn) return;
  try{
    const ctx = ac();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.value = gainVal;
    osc.connect(gain); gain.connect(ctx.destination);
    const t0 = ctx.currentTime + delay;
    gain.gain.setValueAtTime(gainVal, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }catch(e){/* ignore */}
}
const Sound = {
  click:  () => tone(520, .08, 'square', .1),
  spin:   () => tone(300 + rand(200), .07, 'triangle', .08),
  dice:   () => tone(440, .1, 'square', .12),
  win:    () => { tone(523,.15,'sine',.15,0); tone(659,.15,'sine',.15,.12); tone(784,.25,'sine',.15,.24); },
  lose:   () => { tone(300,.2,'sawtooth',.12,0); tone(220,.3,'sawtooth',.12,.15); },
  timeUp: () => { tone(880,.12,'square',.15,0); tone(880,.12,'square',.15,.18); },
};

/* ---------------- NAVEGACIÓN DE PANTALLAS ---------------- */
function showScreen(id){
  $all('.screen').forEach(s => s.classList.remove('active'));
  $(`#${id}`).classList.add('active');
  renderMiniScoreboard();
  window.scrollTo({top:0, behavior:'smooth'});
}

$all('.nav-btn[data-nav]').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    Sound.click();
    const target = btn.dataset.nav;
    if(target === 'games'){
      if(state.currentTeamIndex === null){
        alert('Primero gira la ruleta para seleccionar un equipo.');
        showScreen('screen-roulette');
        return;
      }
      openGamesScreen();
    } else if(target === 'roulette'){
      showScreen('screen-roulette');
    } else if(target === 'scoreboard'){
      renderScoreboard();
      showScreen('screen-scoreboard');
    }
  });
});

$('#btnReset').addEventListener('click', ()=>{
  if(confirm('¿Seguro que deseas reiniciar toda la partida? Se perderán los puntajes.')){
    fullReset();
  }
});

$('#soundToggle').addEventListener('click', ()=>{
  state.soundOn = !state.soundOn;
  $('#soundToggle').textContent = state.soundOn ? '🔊 SONIDO: ACTIVADO' : '🔇 SONIDO: DESACTIVADO';
  if(state.soundOn) Sound.click();
});

/* ---------------- MINI MARCADOR PERMANENTE ---------------- */
function renderMiniScoreboard(){
  const box = $('#miniScoreboard');
  box.innerHTML = state.teams.map(t=>`<div class="mini-chip">${escapeHtml(t.name)}<b>${t.score}</b></div>`).join('');
}
function escapeHtml(str){
  const d = document.createElement('div'); d.textContent = str; return d.innerHTML;
}

/* ---------------- PANTALLA 0: SETUP DE EQUIPOS ---------------- */
function renderTeamInputs(){
  const wrap = $('#teamInputs');
  wrap.innerHTML = state.teams.map((t,i)=>`
    <div class="team-input-item">
      <span class="num">${i+1}</span>
      <input type="text" maxlength="24" data-idx="${i}" value="${escapeHtml(t.name)}" placeholder="Nombre del equipo ${i+1}">
    </div>`).join('');
  $all('#teamInputs input').forEach(inp=>{
    inp.addEventListener('input', ()=>{
      const i = +inp.dataset.idx;
      state.teams[i].name = inp.value.trim() || `Equipo ${i+1}`;
    });
  });
}
renderTeamInputs();

$('#btnStart').addEventListener('click', ()=>{
  Sound.click();
  $all('#teamInputs input').forEach(inp=>{
    const i = +inp.dataset.idx;
    state.teams[i].name = inp.value.trim() || `Equipo ${i+1}`;
  });
  $('#navbar').classList.remove('hidden');
  $('#miniScoreboard').classList.remove('hidden');
  buildTeamWheel();
  renderTurnsList();
  showScreen('screen-roulette');
});

/* ---------------- PANTALLA 1: RULETA DE EQUIPOS ---------------- */
function polarToCartesian(cx, cy, r, angleDeg){
  const a = (angleDeg - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}
function describeSector(cx, cy, r, startAngle, endAngle){
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}
function buildWheelSVG(svgEl, labels, colors){
  const cx=200, cy=200, r=190;
  const n = labels.length;
  const step = 360/n;
  svgEl.innerHTML = '';
  labels.forEach((label,i)=>{
    const start = i*step, end = start+step;
    const path = document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d', describeSector(cx,cy,r,start,end));
    path.setAttribute('fill', colors[i % colors.length]);
    path.setAttribute('stroke', '#100d2b');
    path.setAttribute('stroke-width', '2');
    svgEl.appendChild(path);

    const mid = start + step/2;
    const textPos = polarToCartesian(cx, cy, r*0.62, mid);
    const text = document.createElementNS('http://www.w3.org/2000/svg','text');
    text.setAttribute('x', textPos.x);
    text.setAttribute('y', textPos.y);
    text.setAttribute('fill', '#fff');
    text.setAttribute('font-size', n>10 ? '11' : '14');
    text.setAttribute('font-weight', '700');
    text.setAttribute('font-family', 'Space Grotesk, sans-serif');
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('transform', `rotate(${mid}, ${textPos.x}, ${textPos.y})`);
    const label2 = label.length > 12 ? label.slice(0,11)+'…' : label;
    text.textContent = label2;
    svgEl.appendChild(text);
  });
}

function buildTeamWheel(){
  buildWheelSVG($('#wheelTeams'), state.teams.map(t=>t.name), COLORS);
}

function renderTurnsList(){
  const box = $('#turnsList');
  box.innerHTML = state.teams.map((t,i)=>{
    const cls = ['turn-chip'];
    if(t.played) cls.push('played');
    if(i === state.currentTeamIndex) cls.push('current');
    return `<div class="${cls.join(' ')}">${t.played?'✅':'⏳'} ${escapeHtml(t.name)}</div>`;
  }).join('');
}

let spinning = false;
$('#btnSpinTeams').addEventListener('click', ()=>{
  if(spinning) return;
  const available = state.teams.map((t,i)=>({...t,i})).filter(t=>!t.played);
  if(available.length === 0){ showFinalScreen(); return; }

  spinning = true;
  $('#teamResult').classList.add('hidden');
  $('#btnPlay').classList.add('hidden');
  $('#btnSpinTeams').disabled = true;

  const chosen = randItem(available);
  const n = state.teams.length;
  const step = 360/n;
  const sectorCenter = chosen.i*step + step/2;
  const jitter = (Math.random()*step*0.5) - step*0.25;
  const currentMod = ((state.wheelRotation % 360) + 360) % 360;
  const targetMod = (360 - sectorCenter + jitter + 360) % 360;
  let delta = targetMod - currentMod;
  if(delta < 0) delta += 360;
  const spins = 5 + rand(3);
  state.wheelRotation += spins*360 + delta;

  const wheelEl = $('#wheelTeams');
  wheelEl.style.transform = `rotate(${state.wheelRotation}deg)`;

  const tickInterval = setInterval(()=> Sound.spin(), 110);
  setTimeout(()=>{
    clearInterval(tickInterval);
    Sound.win();
    state.currentTeamIndex = chosen.i;
    renderTurnsList();
    const resBox = $('#teamResult');
    resBox.textContent = `¡Le toca a ${state.teams[chosen.i].name}!`;
    resBox.classList.remove('hidden');
    $('#btnPlay').classList.remove('hidden');
    $('#btnSpinTeams').disabled = false;
    spinning = false;
  }, 4300);
});

$('#btnPlay').addEventListener('click', ()=>{
  Sound.click();
  $('#turnTeamName').textContent = state.teams[state.currentTeamIndex].name.toUpperCase();
  showScreen('screen-turn');
});

$('#btnGoGames').addEventListener('click', ()=>{
  Sound.click();
  openGamesScreen();
});

function openGamesScreen(){
  $('#gamesTeamLabel').textContent = `Equipo seleccionado: ${state.teams[state.currentTeamIndex].name}`;
  showScreen('screen-games');
}

/* ---------------- PANTALLA 3: SELECCIÓN DE JUEGO ---------------- */
$all('.game-card').forEach(card=>{
  card.addEventListener('click', ()=>{
    Sound.click();
    loadGame(card.dataset.game);
  });
});

const GAME_TITLES = {
  g1:'🎲 Parqués Audiovisual', g2:'✋ Stop Audiovisual', g3:'🏃 Carrera de Recursos',
  g4:'🎭 Adivina el Recurso', g5:'🧩 Arma el Recurso', g6:'🚦 ¿Enseña o Entretiene?',
  g7:'🎡 Ruleta Multimedia', g8:'🎬 Crea en 3 Minutos'
};

let activeTimer = null;
function clearActiveTimer(){ if(activeTimer){ clearInterval(activeTimer); activeTimer = null; } }

function loadGame(id){
  clearActiveTimer();
  $('#gameTitle').textContent = GAME_TITLES[id];
  $('#gameContainer').innerHTML = '';
  showScreen('screen-game');
  const builders = { g1:buildGame1, g2:buildGame2, g3:buildGame3, g4:buildGame4, g5:buildGame5, g6:buildGame6, g7:buildGame7, g8:buildGame8 };
  builders[id]();
}

$('#btnBackToGames').addEventListener('click', ()=>{
  Sound.click();
  clearActiveTimer();
  openGamesScreen();
});

$('#btnEndTurn').addEventListener('click', ()=>{
  clearActiveTimer();
  if(state.currentTeamIndex !== null){
    state.teams[state.currentTeamIndex].played = true;
  }
  Sound.win();
  state.currentTeamIndex = null;
  renderTurnsList();
  buildTeamWheel();
  $('#teamResult').classList.add('hidden');
  $('#btnPlay').classList.add('hidden');
  const remaining = state.teams.filter(t=>!t.played).length;
  if(remaining === 0){ showFinalScreen(); }
  else { showScreen('screen-roulette'); }
});

function addPoints(pts){
  if(state.currentTeamIndex === null) return;
  state.teams[state.currentTeamIndex].score += pts;
  renderMiniScoreboard();
}

/* =========================================================
   JUEGO 1 — PARQUÉS AUDIOVISUAL
   ========================================================= */
const PARQUES_QUESTIONS = [
  { q:'¿Qué determina el valor pedagógico de un medio audiovisual?', opts:['La intencionalidad pedagógica con la que se usa','La resolución de video','La duración del recurso','La plataforma donde se publica'], c:0 },
  { q:'¿Un video siempre garantiza aprendizaje significativo?', opts:['Sí, siempre','No, depende de cómo se use','Solo si dura más de 10 minutos','Solo si tiene música'], c:1 },
  { q:'¿Qué es la intencionalidad pedagógica?', opts:['El propósito educativo que orienta el uso del medio','La estética del video','El presupuesto de producción','La cantidad de efectos visuales'], c:0 },
  { q:'¿Qué principio elimina información innecesaria?', opts:['Principio de coherencia','Principio de modalidad','Principio de contigüidad','Principio de segmentación'], c:0 },
  { q:'¿Qué principio divide la información compleja en partes?', opts:['Principio de segmentación','Principio de señalización','Principio de coherencia','Principio de modalidad'], c:0 },
  { q:'¿Qué papel cumple actualmente el docente frente a los medios?', opts:['Consumidor, diseñador, productor y curador','Solo espectador pasivo','Solo evaluador final','Solo distribuidor de contenidos'], c:0 },
  { q:'¿Qué permite la inteligencia artificial en la producción audiovisual?', opts:['Agilizar y potenciar la creación de recursos educativos','Sustituir por completo la intención pedagógica','Eliminar la necesidad de planificación','Garantizar automáticamente el aprendizaje'], c:0 },
  { q:'¿Qué principio destaca visualmente los elementos importantes?', opts:['Principio de señalización','Principio de contigüidad','Principio de modalidad','Principio de coherencia'], c:0 },
  { q:'¿Qué principio recomienda mantener el texto cerca de la imagen relacionada?', opts:['Principio de contigüidad','Principio de señalización','Principio de segmentación','Principio de coherencia'], c:0 },
  { q:'¿Qué principio sugiere usar audio en vez de solo texto para explicar imágenes?', opts:['Principio de modalidad','Principio de coherencia','Principio de segmentación','Principio de señalización'], c:0 },
];
const PARQUES_CELLS = 16;
const PARQUES_SPECIAL = [3,7,11,14];

function buildGame1(){
  const team = state.teams[state.currentTeamIndex];
  const c = $('#gameContainer');
  c.innerHTML = `
    <p class="subtitle">Lanza el dado, avanza por el tablero y responde para conservar tu posición.</p>
    <div class="board-track" id="board"></div>
    <div class="dice-row">
      <div class="dice" id="diceFace">?</div>
      <button class="btn btn-primary" id="btnRollDice">🎲 LANZAR DADO</button>
    </div>
    <div id="parquesQuestionZone"></div>
  `;
  renderBoard();

  function renderBoard(){
    const board = $('#board');
    board.innerHTML = '';
    for(let i=0;i<PARQUES_CELLS;i++){
      const cell = document.createElement('div');
      cell.className = 'cell' + (PARQUES_SPECIAL.includes(i) ? ' special' : '');
      cell.textContent = i===0 ? 'INICIO' : (i===PARQUES_CELLS-1 ? 'META' : i);
      if(team.parquesPos === i){
        const token = document.createElement('div');
        token.className = 'token'; token.textContent = '🔴';
        cell.appendChild(token);
      }
      board.appendChild(cell);
    }
  }

  $('#btnRollDice').addEventListener('click', ()=>{
    $('#btnRollDice').disabled = true;
    Sound.dice();
    let ticks = 0;
    const face = $('#diceFace');
    const spin = setInterval(()=>{
      face.textContent = 1+rand(6);
      ticks++;
      if(ticks > 8){
        clearInterval(spin);
        const roll = 1+rand(6);
        face.textContent = roll;
        team.parquesPos = Math.min(team.parquesPos + roll, PARQUES_CELLS-1);
        renderBoard();
        askParquesQuestion();
      }
    }, 80);
  });

  function askParquesQuestion(){
    const item = randItem(PARQUES_QUESTIONS);
    const zone = $('#parquesQuestionZone');
    zone.innerHTML = `
      <div class="question-box">
        <h3>${escapeHtml(item.q)}</h3>
        <div class="options-grid">
          ${item.opts.map((o,i)=>`<button class="opt-btn" data-i="${i}">${escapeHtml(o)}</button>`).join('')}
        </div>
      </div>
      <div id="pqFeedback"></div>
    `;
    $all('.opt-btn', zone).forEach(btn=>{
      btn.addEventListener('click', ()=>{
        $all('.opt-btn', zone).forEach(b=>b.disabled = true);
        const i = +btn.dataset.i;
        const correct = i === item.c;
        btn.classList.add(correct ? 'correct' : 'incorrect');
        if(!correct){
          $(`.opt-btn[data-i="${item.c}"]`, zone).classList.add('correct');
        }
        const fb = $('#pqFeedback');
        if(correct){
          Sound.win();
          addPoints(5);
          fb.innerHTML = `<div class="feedback-box ok">✅ ¡Correcto! Tu equipo mantiene la posición. +5 puntos</div>`;
        }else{
          Sound.lose();
          team.parquesPos = Math.max(0, team.parquesPos - 1);
          fb.innerHTML = `<div class="feedback-box bad">❌ Incorrecto. Tu ficha retrocede una casilla.</div>`;
          renderBoard();
        }
        $('#btnRollDice').disabled = false;
      });
    });
  }
}

/* =========================================================
   JUEGO 2 — STOP AUDIOVISUAL
   ========================================================= */
const STOP_CATEGORIES = ['Medio audiovisual','Herramienta tecnológica','Principio multimedia','Recurso educativo','Concepto relacionado con IA'];
const STOP_LETTERS = ['M','P','C','A','R','I','T','S','E','V','D'];

function buildGame2(){
  const c = $('#gameContainer');
  const letter = randItem(STOP_LETTERS);
  c.innerHTML = `
    <p class="subtitle">Escribe una palabra para cada categoría que comience con la letra asignada.</p>
    <div class="stop-letter">LETRA: ${letter}</div>
    <div class="stop-grid" id="stopGrid"></div>
    <button class="btn btn-primary btn-block" id="btnStopFinish">🛑 TERMINAR</button>
    <div id="stopResults"></div>
  `;
  $('#stopGrid').innerHTML = STOP_CATEGORIES.map((cat,i)=>`
    <div class="stop-field">
      <label>${escapeHtml(cat)}</label>
      <input type="text" id="stopInput${i}" placeholder="Palabra con ${letter}...">
    </div>
  `).join('');

  $('#btnStopFinish').addEventListener('click', ()=>{
    $('#btnStopFinish').disabled = true;
    Sound.click();
    let totalPts = 0;
    const rows = STOP_CATEGORIES.map((cat,i)=>{
      const val = $(`#stopInput${i}`).value.trim();
      const normalized = val.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
      const valid = val.length > 1 && normalized.startsWith(letter);
      if(valid) totalPts += 2;
      return { cat, val: val || '(vacío)', valid };
    });
    $('#stopResults').innerHTML = `
      ${rows.map(r=>`<div class="stop-result-row ${r.valid?'valid':'invalid'}"><span>${escapeHtml(r.cat)}: <strong>${escapeHtml(r.val)}</strong></span><span>${r.valid ? '✅ +2' : '❌ 0'}</span></div>`).join('')}
      <div class="feedback-box ${totalPts>0?'ok':'bad'}">Puntaje obtenido: +${totalPts} puntos</div>
    `;
    if(totalPts>0){ Sound.win(); } else { Sound.lose(); }
    addPoints(totalPts);
  });
}

/* =========================================================
   JUEGO 3 — CARRERA DE RECURSOS
   ========================================================= */
const CARRERA_SITUATIONS = [
  { text:'Debes explicar un concepto abstracto a estudiantes de primaria.', correct:'Animación', explain:'Las animaciones representan visualmente ideas abstractas de forma sencilla y atractiva para niños.' },
  { text:'Quieres que los estudiantes escuchen una entrevista mientras viajan en el bus escolar.', correct:'Podcast', explain:'El audio permite aprender en movimiento, sin necesidad de mirar una pantalla.' },
  { text:'Necesitas mostrar un proceso paso a paso con movimiento real, como un experimento.', correct:'Video', explain:'El video captura procesos reales y su secuencia temporal con claridad.' },
  { text:'Quieres reforzar vocabulario mediante retos y puntos por equipos.', correct:'Juego', explain:'La gamificación motiva la práctica activa y la competencia sana.' },
  { text:'Debes sintetizar los puntos clave de una clase para exponerlos ante el curso.', correct:'Presentación', explain:'Las presentaciones organizan y jerarquizan la información clave de forma visual.' },
  { text:'Quieres mostrar de un vistazo la anatomía de una célula sin texto excesivo.', correct:'Imagen', explain:'Una imagen bien diseñada comunica estructuras espaciales de forma inmediata.' },
  { text:'Necesitas generar variaciones de un recurso adaptadas a distintos estilos de aprendizaje.', correct:'Inteligencia artificial', explain:'La IA permite personalizar y adaptar contenidos educativos rápidamente.' },
  { text:'Quieres que los estudiantes practiquen mientras compiten por equipos en clase.', correct:'Juego', explain:'El componente lúdico y competitivo favorece la práctica repetida y el interés.' },
];
const CARRERA_OPTIONS = ['Video','Animación','Imagen','Juego','Podcast','Presentación','Inteligencia artificial'];

function buildGame3(){
  const c = $('#gameContainer');
  const sit = randItem(CARRERA_SITUATIONS);
  let timeLeft = 20;
  let answered = false;
  c.innerHTML = `
    <div class="timer-display" id="carreraTimer">${timeLeft}</div>
    <div class="question-box"><h3>${escapeHtml(sit.text)}</h3></div>
    <div class="options-grid" id="carreraOptions">
      ${CARRERA_OPTIONS.map(o=>`<button class="opt-btn" data-o="${escapeHtml(o)}">${escapeHtml(o)}</button>`).join('')}
    </div>
    <div id="carreraFeedback"></div>
    <div class="center" style="margin-top:16px"><button class="btn btn-ghost" id="btnCarreraNext">🔁 Otra situación</button></div>
  `;

  const timerEl = $('#carreraTimer');
  activeTimer = setInterval(()=>{
    timeLeft--;
    timerEl.textContent = timeLeft;
    if(timeLeft <= 7) timerEl.classList.add('warning');
    if(timeLeft <= 3) timerEl.classList.add('danger');
    if(timeLeft <= 0){
      clearActiveTimer();
      if(!answered) resolveCarrera(null);
    }
  }, 1000);

  $all('.opt-btn', $('#carreraOptions')).forEach(btn=>{
    btn.addEventListener('click', ()=> resolveCarrera(btn));
  });

  function resolveCarrera(btn){
    if(answered) return;
    answered = true;
    clearActiveTimer();
    $all('.opt-btn', $('#carreraOptions')).forEach(b=>{
      b.disabled = true;
      if(b.dataset.o === sit.correct) b.classList.add('correct');
    });
    const correct = btn && btn.dataset.o === sit.correct;
    if(btn && !correct) btn.classList.add('incorrect');
    const fb = $('#carreraFeedback');
    if(correct){
      Sound.win();
      addPoints(10);
      fb.innerHTML = `<div class="feedback-box ok">✅ Respuesta correcta (+10 puntos). ${escapeHtml(sit.explain)}</div>`;
    }else{
      Sound.lose();
      fb.innerHTML = `<div class="feedback-box bad">❌ ${btn ? 'Respuesta incorrecta.' : '¡Se acabó el tiempo!'} La respuesta correcta era <strong>${escapeHtml(sit.correct)}</strong>. ${escapeHtml(sit.explain)}</div>`;
    }
  }

  $('#btnCarreraNext').addEventListener('click', ()=>{ clearActiveTimer(); buildGame3(); });
}

/* =========================================================
   JUEGO 4 — ADIVINA EL RECURSO
   ========================================================= */
const GUESS_WORDS = ['Video','Podcast','Juego','Animación','Imagen','Presentación','Inteligencia artificial'];

function buildGame4(){
  const c = $('#gameContainer');
  c.innerHTML = `
    <p class="subtitle">Un integrante ve la palabra y la representa con gestos. El resto del equipo debe adivinar.</p>
    <div class="word-card" id="wordCard">🔒 Reto oculto</div>
    <div class="center" style="margin-bottom:16px">
      <button class="btn btn-ghost" id="btnRevealWord">👁 MOSTRAR RETO AL JUGADOR</button>
      <button class="btn btn-primary" id="btnNewChallenge">🔁 NUEVO RETO</button>
    </div>
    <div class="timer-display" id="guessTimer">30</div>
    <div class="guess-actions">
      <button class="btn btn-success" id="btnGuessed">✔ ADIVINADO (+10)</button>
      <button class="btn btn-danger" id="btnNotGuessed">✘ NO ADIVINADO (0)</button>
    </div>
    <div id="guessFeedback"></div>
  `;
  let currentWord = randItem(GUESS_WORDS);
  let revealed = false;
  let resolved = false;

  function startTimer(){
    clearActiveTimer();
    let t = 30;
    const el = $('#guessTimer');
    el.textContent = t; el.classList.remove('warning','danger');
    activeTimer = setInterval(()=>{
      t--; el.textContent = t;
      if(t<=10) el.classList.add('warning');
      if(t<=5) el.classList.add('danger');
      if(t<=0){ clearActiveTimer(); if(!resolved) resolve(false); }
    },1000);
  }
  startTimer();

  $('#btnRevealWord').addEventListener('click', ()=>{
    revealed = !revealed;
    const card = $('#wordCard');
    if(revealed){
      card.textContent = currentWord;
      card.classList.add('revealed');
      $('#btnRevealWord').textContent = '🙈 OCULTAR RETO';
    }else{
      card.textContent = '🔒 Reto oculto';
      card.classList.remove('revealed');
      $('#btnRevealWord').textContent = '👁 MOSTRAR RETO AL JUGADOR';
    }
  });

  $('#btnNewChallenge').addEventListener('click', ()=>{
    Sound.click();
    currentWord = randItem(GUESS_WORDS);
    revealed = false; resolved = false;
    $('#wordCard').textContent = '🔒 Reto oculto';
    $('#wordCard').classList.remove('revealed');
    $('#btnRevealWord').textContent = '👁 MOSTRAR RETO AL JUGADOR';
    $('#guessFeedback').innerHTML = '';
    $('#btnGuessed').disabled = false;
    $('#btnNotGuessed').disabled = false;
    startTimer();
  });

  $('#btnGuessed').addEventListener('click', ()=> resolve(true));
  $('#btnNotGuessed').addEventListener('click', ()=> resolve(false));

  function resolve(success){
    if(resolved) return;
    resolved = true;
    clearActiveTimer();
    $('#btnGuessed').disabled = true;
    $('#btnNotGuessed').disabled = true;
    if(success){
      Sound.win(); addPoints(10);
      $('#guessFeedback').innerHTML = `<div class="feedback-box ok">✅ ¡Adivinaron! La palabra era "${escapeHtml(currentWord)}". +10 puntos</div>`;
    }else{
      Sound.lose();
      $('#guessFeedback').innerHTML = `<div class="feedback-box bad">❌ No lo lograron. La palabra era "${escapeHtml(currentWord)}". +0 puntos</div>`;
    }
  }
}

/* =========================================================
   JUEGO 5 — ARMA EL RECURSO (drag & drop)
   ========================================================= */
const DRAG_STEPS = [
  'Necesidad educativa', 'Objetivo de aprendizaje', 'Público + mensaje',
  'Medio y lenguaje', 'Producción + IA', 'Edición', 'Evaluación del recurso'
];

function buildGame5(){
  const c = $('#gameContainer');
  c.innerHTML = `
    <p class="subtitle">Arrastra las tarjetas desde el banco hacia el orden correcto de creación de un recurso audiovisual.</p>
    <div class="drag-columns">
      <div class="drag-pool" id="dragPool"><h4>Banco de etapas</h4></div>
      <div class="drag-target" id="dragTarget"><h4>Orden correcto (arriba → abajo)</h4></div>
    </div>
    <div class="center" style="margin-top:18px">
      <button class="btn btn-primary" id="btnCheckOrder">✅ COMPROBAR</button>
    </div>
    <div id="dragFeedback"></div>
  `;
  const shuffled = shuffle(DRAG_STEPS);
  const pool = $('#dragPool');
  shuffled.forEach(step=>{
    pool.appendChild(makeDragItem(step));
  });

  function makeDragItem(text){
    const div = document.createElement('div');
    div.className = 'drag-item';
    div.draggable = true;
    div.dataset.text = text;
    div.innerHTML = `<span>🧩</span><span>${escapeHtml(text)}</span>`;
    div.addEventListener('dragstart', e=>{
      e.dataTransfer.setData('text/plain', text);
      setTimeout(()=> div.style.opacity = '0.4', 0);
    });
    div.addEventListener('dragend', ()=>{ div.style.opacity = '1'; });
    return div;
  }

  [pool, $('#dragTarget')].forEach(zone=>{
    zone.addEventListener('dragover', e=>{ e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', ()=> zone.classList.remove('drag-over'));
    zone.addEventListener('drop', e=>{
      e.preventDefault();
      zone.classList.remove('drag-over');
      const text = e.dataTransfer.getData('text/plain');
      const dragging = $all('.drag-item').find(el => el.dataset.text === text && !zone.contains(el)) ||
                        $all('.drag-item').find(el => el.dataset.text === text);
      if(dragging) zone.appendChild(dragging);
    });
  });

  $('#btnCheckOrder').addEventListener('click', ()=>{
    const target = $('#dragTarget');
    const items = $all('.drag-item', target);
    if(items.length !== DRAG_STEPS.length){
      $('#dragFeedback').innerHTML = `<div class="feedback-box bad">⚠️ Debes colocar las 7 etapas en el orden antes de comprobar.</div>`;
      return;
    }
    let allCorrect = true;
    items.forEach((item, idx)=>{
      const isRight = item.dataset.text === DRAG_STEPS[idx];
      item.classList.remove('correct-pos','wrong-pos');
      item.classList.add(isRight ? 'correct-pos' : 'wrong-pos');
      if(!isRight) allCorrect = false;
    });
    if(allCorrect){
      Sound.win(); addPoints(20);
      $('#dragFeedback').innerHTML = `<div class="feedback-box ok">✅ ¡Orden correcto! +20 puntos</div>`;
    }else{
      Sound.lose();
      $('#dragFeedback').innerHTML = `<div class="feedback-box bad">❌ El orden tiene errores (marcados en rojo). Ajusta y vuelve a comprobar.</div>`;
    }
  });
}

/* =========================================================
   JUEGO 6 — ¿ENSEÑA O ENTRETIENE?
   ========================================================= */
const TRAFFIC_SITUATIONS = [
  { text:'Un video tiene música, efectos e imágenes llamativas, pero no tiene ningún objetivo de aprendizaje.', correct:'entretiene', explain:'Sin intencionalidad pedagógica, el recurso entretiene pero no garantiza aprendizaje.' },
  { text:'Un podcast breve explica un concepto con ejemplos claros y una actividad de cierre.', correct:'ensena', explain:'Tiene objetivo claro, ejemplos y evaluación: cumple una función pedagógica real.' },
  { text:'Una animación colorida sobre animales, usada solo para pasar el tiempo, sin relación con el tema de clase.', correct:'entretiene', explain:'Es atractiva pero no está conectada con ningún objetivo curricular.' },
  { text:'Un juego educativo con retroalimentación inmediata y objetivos claros de aprendizaje.', correct:'ensena', explain:'La retroalimentación y los objetivos definidos son señales de intencionalidad pedagógica.' },
  { text:'Un video con muchos datos técnicos, sin pausas ni segmentación, que satura al estudiante.', correct:'depende', explain:'Depende de cómo se gestione la carga cognitiva; sin segmentar puede dificultar el aprendizaje.' },
  { text:'Una presentación con texto idéntico al que dice el narrador, leído en voz alta.', correct:'depende', explain:'Puede generar redundancia informativa; depende de si complementa o repite la información.' },
  { text:'Un video institucional con testimonios emotivos, pero sin ningún objetivo curricular.', correct:'entretiene', explain:'Apela a la emoción, pero no persigue un objetivo de aprendizaje explícito.' },
  { text:'Una infografía que organiza el contenido siguiendo los principios de señalización y coherencia.', correct:'ensena', explain:'Aplica principios multimedia orientados a facilitar la comprensión.' },
  { text:'Un cortometraje de ficción usado como disparador para luego reflexionar en clase con preguntas guía.', correct:'depende', explain:'Depende del uso posterior: si guía la reflexión, enseña; si solo se proyecta, entretiene.' },
];

function buildGame6(){
  const c = $('#gameContainer');
  const sit = randItem(TRAFFIC_SITUATIONS);
  c.innerHTML = `
    <div class="question-box"><h3>${escapeHtml(sit.text)}</h3></div>
    <div class="traffic-row">
      <button class="traffic-btn green" data-v="ensena">🟢 ENSEÑA</button>
      <button class="traffic-btn yellow" data-v="depende">🟡 DEPENDE</button>
      <button class="traffic-btn red" data-v="entretiene">🔴 ENTRETIENE</button>
    </div>
    <div id="trafficFeedback"></div>
    <div class="center" style="margin-top:14px"><button class="btn btn-ghost" id="btnTrafficNext">🔁 Siguiente situación</button></div>
  `;
  $all('.traffic-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      $all('.traffic-btn').forEach(b=>b.disabled = true);
      const correct = btn.dataset.v === sit.correct;
      const fb = $('#trafficFeedback');
      if(correct){
        Sound.win(); addPoints(8);
        fb.innerHTML = `<div class="feedback-box ok">✅ ¡Correcto! (+8 puntos). ${escapeHtml(sit.explain)}</div>`;
      }else{
        Sound.lose();
        fb.innerHTML = `<div class="feedback-box bad">❌ La respuesta esperada era distinta. ${escapeHtml(sit.explain)}</div>`;
      }
    });
  });
  $('#btnTrafficNext').addEventListener('click', ()=> buildGame6());
}

/* =========================================================
   JUEGO 7 — RULETA MULTIMEDIA
   ========================================================= */
const MULTIMEDIA_CATEGORIES = [
  { key:'pregunta', label:'❓ Pregunta', items:[
      '¿Qué principio multimedia elimina elementos innecesarios?',
      '¿Qué significa carga cognitiva?',
      '¿Qué es el aprendizaje significativo?',
      '¿Qué rol cumple la IA en la educación audiovisual?' ] },
  { key:'dibuja', label:'🎨 Dibuja', items:[
      'Dibuja rápidamente cómo representarías un podcast.',
      'Dibuja un ícono que represente la inteligencia artificial.',
      'Dibuja la estructura de una presentación educativa.' ] },
  { key:'actua', label:'🎭 Actúa', items:[
      'Representa un recurso audiovisual sin hablar.',
      'Actúa como si estuvieras grabando un video educativo.',
      'Representa el proceso de edición de un video.' ] },
  { key:'explica', label:'💡 Explica', items:[
      'Explica qué significa intencionalidad pedagógica.',
      'Explica la diferencia entre informar y enseñar.',
      'Explica qué es la curaduría de contenidos.' ] },
  { key:'vf', label:'✅ Verdadero/Falso', items:[
      'Un video siempre produce aprendizaje significativo.',
      'La segmentación ayuda a reducir la carga cognitiva.',
      'El docente solo debe consumir medios, no producirlos.' ] },
  { key:'ejemplo', label:'🧠 Da un ejemplo', items:[
      'Da un ejemplo de cómo utilizarías IA para crear un recurso educativo.',
      'Da un ejemplo de un medio audiovisual mal usado en clase.',
      'Da un ejemplo de recurso que aplique el principio de coherencia.' ] },
];
const MM_COLORS = ['#ff6b4a','#8b7cf6','#3fb6a8','#f2b134','#e8558a','#2fb872'];

function buildGame7(){
  const c = $('#gameContainer');
  c.innerHTML = `
    <p class="subtitle">Gira la ruleta y enfrenta el reto sorpresa.</p>
    <div class="mini-wheel-stage">
      <div class="pointer" style="font-size:26px">▼</div>
      <svg id="wheelMM" class="wheel" viewBox="0 0 400 400"></svg>
      <div class="wheel-center" style="width:50px;height:50px;font-size:20px">🎡</div>
    </div>
    <div class="center"><button class="btn btn-primary btn-xl" id="btnSpinMM">🎯 GIRAR</button></div>
    <div id="mmResult"></div>
  `;
  buildWheelSVG($('#wheelMM'), MULTIMEDIA_CATEGORIES.map(c=>c.label), MM_COLORS);

  let mmSpinning = false;
  $('#btnSpinMM').addEventListener('click', ()=>{
    if(mmSpinning) return;
    mmSpinning = true;
    $('#btnSpinMM').disabled = true;
    const idx = rand(MULTIMEDIA_CATEGORIES.length);
    const n = MULTIMEDIA_CATEGORIES.length;
    const step = 360/n;
    const sectorCenter = idx*step + step/2;
    const jitter = (Math.random()*step*0.5) - step*0.25;
    const currentMod = ((state.miniWheelRotation % 360) + 360) % 360;
    const targetMod = (360 - sectorCenter + jitter + 360) % 360;
    let delta = targetMod - currentMod;
    if(delta<0) delta += 360;
    const spins = 4 + rand(3);
    state.miniWheelRotation += spins*360 + delta;
    const wheelEl = $('#wheelMM');
    wheelEl.style.transform = `rotate(${state.miniWheelRotation}deg)`;
    const tick = setInterval(()=> Sound.spin(), 110);
    setTimeout(()=>{
      clearInterval(tick);
      Sound.win();
      const cat = MULTIMEDIA_CATEGORIES[idx];
      const challenge = randItem(cat.items);
      showMMChallenge(cat, challenge);
      mmSpinning = false;
      $('#btnSpinMM').disabled = false;
    }, 3800);
  });

  function showMMChallenge(cat, challenge){
    clearActiveTimer();
    let t = 30;
    $('#mmResult').innerHTML = `
      <div class="question-box">
        <p class="eyebrow">${escapeHtml(cat.label)}</p>
        <h3>${escapeHtml(challenge)}</h3>
      </div>
      <div class="timer-display" id="mmTimer">${t}</div>
      <div class="guess-actions">
        <button class="btn btn-success" id="btnMMOk">✔ RETO CUMPLIDO (+10)</button>
        <button class="btn btn-danger" id="btnMMFail">✘ NO CUMPLIDO (0)</button>
      </div>
      <div id="mmFeedback"></div>
    `;
    const timerEl = $('#mmTimer');
    let resolved = false;
    activeTimer = setInterval(()=>{
      t--; timerEl.textContent = t;
      if(t<=10) timerEl.classList.add('warning');
      if(t<=5) timerEl.classList.add('danger');
      if(t<=0){ clearActiveTimer(); Sound.timeUp(); }
    },1000);
    $('#btnMMOk').addEventListener('click', ()=>{
      if(resolved) return; resolved = true; clearActiveTimer();
      Sound.win(); addPoints(10);
      $('#mmFeedback').innerHTML = `<div class="feedback-box ok">✅ ¡Reto cumplido! +10 puntos</div>`;
      $('#btnMMOk').disabled = true; $('#btnMMFail').disabled = true;
    });
    $('#btnMMFail').addEventListener('click', ()=>{
      if(resolved) return; resolved = true; clearActiveTimer();
      Sound.lose();
      $('#mmFeedback').innerHTML = `<div class="feedback-box bad">❌ Reto no cumplido. +0 puntos</div>`;
      $('#btnMMOk').disabled = true; $('#btnMMFail').disabled = true;
    });
  }
}

/* =========================================================
   JUEGO 8 — CREA EN 3 MINUTOS
   ========================================================= */
const CREA_CHALLENGES = [
  'Crea una idea para enseñar las vocales a niños de primaria.',
  'Explica un concepto abstracto mediante un recurso audiovisual.',
  'Diseña un recurso para enseñar utilizando inteligencia artificial.',
  'Propón un video corto para enseñar normas de convivencia.',
  'Diseña un podcast educativo sobre un tema de tu carrera.',
  'Crea una animación conceptual para explicar un proceso científico.',
];
const CREA_CRITERIA = ['Claridad','Creatividad','Intencionalidad pedagógica','Uso adecuado del medio','Relación con el público'];

function buildGame8(){
  const c = $('#gameContainer');
  const challenge = randItem(CREA_CHALLENGES);
  c.innerHTML = `
    <div class="challenge-box">🎬 ${escapeHtml(challenge)}</div>
    <div class="timer-display" id="creaTimer">03:00</div>
    <p class="subtitle" id="creaStatus">El equipo debe presentar oralmente su propuesta antes de que termine el tiempo.</p>
    <div id="creaEvalZone"></div>
  `;
  let secondsLeft = 180;
  const timerEl = $('#creaTimer');
  function fmt(s){ const m = Math.floor(s/60); const ss = s%60; return `${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`; }
  activeTimer = setInterval(()=>{
    secondsLeft--;
    timerEl.textContent = fmt(Math.max(secondsLeft,0));
    if(secondsLeft <= 30) timerEl.classList.add('warning');
    if(secondsLeft <= 10) timerEl.classList.add('danger');
    if(secondsLeft <= 0){
      clearActiveTimer();
      Sound.timeUp();
      timerEl.textContent = '¡TIEMPO!';
      $('#creaStatus').textContent = 'El tiempo terminó. Evalúa la propuesta presentada:';
      showEvalForm();
    }
  }, 1000);

  function showEvalForm(){
    const zone = $('#creaEvalZone');
    zone.innerHTML = `
      <div class="eval-grid">
        ${CREA_CRITERIA.map((crit,i)=>`
          <div class="eval-row">
            <label>${escapeHtml(crit)}</label>
            <select id="critSel${i}">
              ${[1,2,3,4,5].map(v=>`<option value="${v}" ${v===3?'selected':''}>${v}</option>`).join('')}
            </select>
          </div>`).join('')}
      </div>
      <div class="center" style="margin-top:16px"><button class="btn btn-primary" id="btnCalcEval">📊 CALCULAR RESULTADO</button></div>
      <div id="evalTotal"></div>
    `;
    $('#btnCalcEval').addEventListener('click', ()=>{
      let total = 0;
      CREA_CRITERIA.forEach((_,i)=>{ total += +$(`#critSel${i}`).value; });
      Sound.win();
      addPoints(total);
      $('#evalTotal').innerHTML = `<div class="eval-total">Puntaje final: ${total} / 25 puntos</div>`;
      $('#btnCalcEval').disabled = true;
    });
  }
}

/* ---------------- MARCADOR / CLASIFICACIÓN ---------------- */
function sortedTeams(){
  return [...state.teams].sort((a,b)=> b.score - a.score);
}
function renderScoreboard(){
  const list = sortedTeams();
  $('#scoreboardList').innerHTML = list.map((t,i)=>`
    <div class="score-row ${i===0 ? 'top1':''}">
      <span class="rank">${i+1}º</span>
      <span class="name">${escapeHtml(t.name)} ${t.played ? '✅' : ''}</span>
      <span class="pts">${t.score} pts</span>
    </div>`).join('');
}

function showFinalScreen(){
  const list = sortedTeams();
  $('#finalList').innerHTML = list.map((t,i)=>`
    <div class="score-row ${i===0 ? 'top1':''}">
      <span class="rank">${i===0?'🏆':i+1+'º'}</span>
      <span class="name">${escapeHtml(t.name)}</span>
      <span class="pts">${t.score} pts</span>
    </div>`).join('');
  Sound.win();
  showScreen('screen-final');
}

$('#btnNewGame').addEventListener('click', ()=>{ fullReset(); });

/* ---------------- REINICIO ---------------- */
function fullReset(){
  clearActiveTimer();
  const keepNames = state.teams.map(t=>t.name);
  state.teams = keepNames.map(name => ({ name, score:0, played:false, parquesPos:0 }));
  state.currentTeamIndex = null;
  state.wheelRotation = 0;
  state.miniWheelRotation = 0;
  renderTeamInputs();
  renderMiniScoreboard();
  $('#navbar').classList.add('hidden');
  $('#miniScoreboard').classList.add('hidden');
  $('#teamResult').classList.add('hidden');
  $('#btnPlay').classList.add('hidden');
  showScreen('screen-setup');
}

/* ---------------- INICIALIZACIÓN ---------------- */
renderMiniScoreboard();
