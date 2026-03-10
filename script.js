
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const ui = {
    score: document.getElementById('score'),
    lives: document.getElementById('lives'),
    restart: document.getElementById('restart'),
  };

  // World
  const W = canvas.width;
  const H = canvas.height;

  const GRID = 60; // tile size
  const COLS = Math.floor(W / GRID);
  const ROWS = Math.floor(H / GRID);

  // Lanes configuration (like Frogger): safe start, road lanes, safe goal
  const LANE_TOP_SAFE = 0;     // goal row index
  const LANE_START_SAFE = ROWS - 1; // start row index
  const ROAD_START = 2;        // first road row index
  const ROAD_END = ROWS - 2;   // last road row index

  // Player (Pontus)
  const pontusImg = new Image();
  pontusImg.src = 'assets/pontus.png';

  const player = {
    x: Math.floor(COLS / 2),
    y: LANE_START_SAFE,
    size: 0.9, // scale inside tile
    alive: true
  };

  // Game state
  let score = 0;
  let lives = 3;
  let wonFlash = 0; // frames to flash on win

  // Cars
  /** Each car: {x, y, w, h, v} positions in pixels */
  const cars = [];

  function spawnCars() {
    cars.length = 0;
    for (let r = ROAD_START; r <= ROAD_END; r++) {
      const laneY = r * GRID + GRID * 0.5;
      const dir = r % 2 === 0 ? 1 : -1;
      const baseSpeed = 2 + (r - ROAD_START) * 0.2; // slightly faster per lane
      const carCount = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < carCount; i++) {
        const w = GRID * (0.9 + Math.random()*0.6);
        const h = GRID * 0.6;
        const x = Math.random() * W;
        cars.push({ x, y: laneY - h/2, w, h, v: baseSpeed * dir });
      }
    }
  }

  function resetPlayer() {
    player.x = Math.floor(COLS / 2);
    player.y = LANE_START_SAFE;
  }

  function drawBackground() {
    // Grass (top & bottom)
    ctx.fillStyle = '#0b4d2a';
    ctx.fillRect(0, 0, W, GRID * 1.2); // goal grass
    ctx.fillRect(0, H - GRID * 1.2, W, GRID * 1.2); // start grass

    // Road
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, GRID * ROAD_START, W, GRID * (ROAD_END - ROAD_START + 1));

    // Lane markings
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.lineWidth = 2;
    for (let r = ROAD_START; r <= ROAD_END+1; r++) {
      const y = r * GRID;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Goal cake (drawn as a stylized cake, no external asset needed)
    drawCake(W/2 - GRID*0.8, GRID*0.15, GRID*1.6, GRID*0.9);
  }

  function drawCake(x, y, w, h) {
    // Plate
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(x + w/2, y + h + 8, w*0.7, 10, 0, 0, Math.PI*2);
    ctx.fill();

    // Cake body
    ctx.fillStyle = '#f5d0fe';
    ctx.fillRect(x, y + h*0.25, w, h*0.75);
    // Drip icing
    ctx.fillStyle = '#f0abfc';
    for (let i=0;i<6;i++){
      const dx = x + (i+0.5)*w/6;
      ctx.beginPath();
      ctx.arc(dx, y + h*0.55 + (i%2?8:0), 8, 0, Math.PI*2);
      ctx.fill();
    }
    // Top
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(x, y + h*0.1, w, h*0.2);
    // Candle
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(x + w/2 - 3, y - 10, 6, 20);
    // Flame
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(x + w/2, y - 14, 8, 12, 0, 0, Math.PI*2);
    ctx.fill();
  }

  function drawPlayer() {
    const px = player.x * GRID + GRID * (1 - player.size) / 2;
    const py = player.y * GRID + GRID * (1 - player.size) / 2;
    const s = GRID * player.size;
    if (pontusImg.complete && pontusImg.naturalWidth > 0) {
      ctx.save();
      // Soft drop shadow for visibility
      ctx.shadowColor = 'rgba(0,0,0,.5)';
      ctx.shadowBlur = 8;
      ctx.drawImage(pontusImg, px, py, s, s);
      ctx.restore();
    } else {
      // Fallback placeholder
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(px, py, s, s);
    }
  }

  function drawCars() {
    for (const car of cars) {
      // Body
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(car.x, car.y, car.w, car.h);
      // Windows stripe
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.fillRect(car.x + car.w*0.2, car.y + car.h*0.15, car.w*0.6, car.h*0.25);
      // Wheels
      ctx.fillStyle = '#0f172a';
      const wy = car.y + car.h;
      ctx.fillRect(car.x + car.w*0.15, wy-4, 16, 4);
      ctx.fillRect(car.x + car.w*0.75, wy-4, 16, 4);
    }
  }

  function updateCars() {
    for (const car of cars) {
      car.x += car.v;
      if (car.v > 0 && car.x > W + 40) car.x = -car.w - 40;
      if (car.v < 0 && car.x < -car.w - 40) car.x = W + 40;
    }
  }

  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function checkCollisions() {
    // Collision with cars
    const px = player.x * GRID;
    const py = player.y * GRID;
    const s = GRID;
    for (const car of cars) {
      if (rectsOverlap(px, py, s, s, car.x, car.y, car.w, car.h)) {
        lives -= 1;
        ui.lives.textContent = String(lives);
        if (lives <= 0) {
          // Soft game over reset
          score = 0; lives = 3; ui.score.textContent = '0'; ui.lives.textContent = '3';
        }
        resetPlayer();
        break;
      }
    }

    // Reached goal (top grass row)
    if (player.y === LANE_TOP_SAFE) {
      score += 1; ui.score.textContent = String(score);
      wonFlash = 30; // frames of flash
      resetPlayer();
    }
  }

  // Input
  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    keys.add(e.key);
    stepPlayer(e.key);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key));

  function stepPlayer(key) {
    if (!player.alive) return;
    if (key === 'ArrowUp' && player.y > 0) player.y -= 1;
    if (key === 'ArrowDown' && player.y < ROWS - 1) player.y += 1;
    if (key === 'ArrowLeft' && player.x > 0) player.x -= 1;
    if (key === 'ArrowRight' && player.x < COLS - 1) player.x += 1;
  }

  ui.restart.addEventListener('click', () => {
    score = 0; lives = 3; ui.score.textContent = '0'; ui.lives.textContent = '3';
    spawnCars(); resetPlayer();
  });

  // Loop
  function loop() {
    updateCars();
    checkCollisions();

    // Draw
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    drawCars();
    drawPlayer();

    if (wonFlash > 0) {
      ctx.fillStyle = 'rgba(34,197,94,' + (wonFlash/30) + ')';
      ctx.fillRect(0, 0, W, GRID*1.2);
      ctx.fillStyle = '#032d12';
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Pontus åt upp tårtan! 🎂', W/2, GRID*0.9);
      wonFlash -= 1;
    }

    requestAnimationFrame(loop);
  }

  // Init
  spawnCars();
  resetPlayer();
  loop();
})();
