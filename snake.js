const GRID_ROWS = 20;
const GRID_COLS = 20;
const TICK_MS = 140;

const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

function randomFoodPosition(snake, cols, rows, rng = Math.random) {
  const occupied = new Set(snake.map((segment) => `${segment.x},${segment.y}`));
  const freeCells = [];

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const key = `${x},${y}`;
      if (!occupied.has(key)) freeCells.push({ x, y });
    }
  }

  if (freeCells.length === 0) return null;
  const index = Math.floor(rng() * freeCells.length);
  return freeCells[index];
}

function createInitialState(cols = GRID_COLS, rows = GRID_ROWS, rng = Math.random) {
  const startX = Math.floor(cols / 2);
  const startY = Math.floor(rows / 2);
  const snake = [
    { x: startX, y: startY },
    { x: startX - 1, y: startY },
    { x: startX - 2, y: startY },
  ];

  return {
    cols,
    rows,
    snake,
    direction: 'right',
    nextDirection: 'right',
    food: randomFoodPosition(snake, cols, rows, rng),
    score: 0,
    isGameOver: false,
    isPaused: false,
  };
}

function queueDirection(state, direction) {
  if (!DIRECTIONS[direction]) return;
  if (OPPOSITE[state.direction] === direction) return;
  state.nextDirection = direction;
}

function isWallCollision(head, cols, rows) {
  return head.x < 0 || head.x >= cols || head.y < 0 || head.y >= rows;
}

function isSelfCollision(head, snake) {
  return snake.some((segment) => segment.x === head.x && segment.y === head.y);
}

function stepGame(state, rng = Math.random) {
  if (state.isGameOver || state.isPaused) return state;

  state.direction = state.nextDirection;
  const move = DIRECTIONS[state.direction];
  const currentHead = state.snake[0];
  const nextHead = { x: currentHead.x + move.x, y: currentHead.y + move.y };

  if (isWallCollision(nextHead, state.cols, state.rows)) {
    state.isGameOver = true;
    return state;
  }

  const willEat =
    state.food && nextHead.x === state.food.x && nextHead.y === state.food.y;

  const bodyToCheck = willEat ? state.snake : state.snake.slice(0, -1);
  if (isSelfCollision(nextHead, bodyToCheck)) {
    state.isGameOver = true;
    return state;
  }

  state.snake.unshift(nextHead);

  if (willEat) {
    state.score += 1;
    state.food = randomFoodPosition(state.snake, state.cols, state.rows, rng);
  } else {
    state.snake.pop();
  }

  return state;
}

const boardEl = document.getElementById('board');
const scoreEl = document.getElementById('score');
const stateEl = document.getElementById('state');
const restartBtn = document.getElementById('restartBtn');
const pauseBtn = document.getElementById('pauseBtn');
const controlButtons = Array.from(document.querySelectorAll('[data-dir]'));

let state = createInitialState();
let timerId = null;
let audioContext = null;

function ensureAudioContext() {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
}

function playTone(frequency, durationMs, type = 'sine', volume = 0.06) {
  if (!audioContext || audioContext.state !== 'running') return;

  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime;

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

  osc.connect(gain);
  gain.connect(audioContext.destination);
  osc.start(now);
  osc.stop(now + durationMs / 1000);
}

function playEatSound() {
  playTone(700, 70, 'square', 0.05);
}

function playGameOverSound() {
  playTone(220, 220, 'sawtooth', 0.08);
}

function makeBoardCells() {
  boardEl.style.setProperty('--cols', String(state.cols));
  boardEl.innerHTML = '';

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < state.cols * state.rows; i += 1) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    fragment.appendChild(cell);
  }
  boardEl.appendChild(fragment);
}

function indexFromPoint(point) {
  return point.y * state.cols + point.x;
}

function render() {
  const cells = boardEl.children;

  for (const cell of cells) {
    cell.className = 'cell';
  }

  if (state.food) {
    const foodIndex = indexFromPoint(state.food);
    if (cells[foodIndex]) cells[foodIndex].classList.add('food');
  }

  for (const segment of state.snake) {
    const snakeIndex = indexFromPoint(segment);
    if (cells[snakeIndex]) cells[snakeIndex].classList.add('snake');
  }

  scoreEl.textContent = String(state.score);

  if (state.isGameOver) {
    stateEl.textContent = 'Game Over';
  } else if (state.isPaused) {
    stateEl.textContent = 'Paused';
  } else {
    stateEl.textContent = 'Running';
  }

  pauseBtn.textContent = state.isPaused ? 'Resume' : 'Pause';
}

function tick() {
  const prevScore = state.score;
  const wasGameOver = state.isGameOver;

  stepGame(state);
  render();

  if (!wasGameOver && state.isGameOver) {
    playGameOverSound();
  } else if (state.score > prevScore) {
    playEatSound();
  }

  if (state.isGameOver && timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}

function startTimer() {
  if (timerId) clearInterval(timerId);
  timerId = setInterval(tick, TICK_MS);
}

function restartGame() {
  state = createInitialState();
  makeBoardCells();
  render();
  startTimer();
}

function togglePause() {
  if (state.isGameOver) return;
  state.isPaused = !state.isPaused;
  render();
}

function handleDirectionInput(key) {
  const lower = key.toLowerCase();
  const map = {
    arrowup: 'up',
    w: 'up',
    arrowdown: 'down',
    s: 'down',
    arrowleft: 'left',
    a: 'left',
    arrowright: 'right',
    d: 'right',
  };

  const direction = map[lower];
  if (direction) queueDirection(state, direction);
}

document.addEventListener('keydown', (event) => {
  ensureAudioContext();

  if (event.code === 'Space') {
    event.preventDefault();
    togglePause();
    return;
  }

  const before = state.nextDirection;
  handleDirectionInput(event.key);
  if (before !== state.nextDirection) event.preventDefault();
});

document.addEventListener('pointerdown', ensureAudioContext, { once: true });

restartBtn.addEventListener('click', restartGame);
pauseBtn.addEventListener('click', togglePause);

for (const button of controlButtons) {
  button.addEventListener('click', () => {
    const direction = button.getAttribute('data-dir');
    queueDirection(state, direction);
  });
}

makeBoardCells();
render();
startTimer();

export { createInitialState, queueDirection, randomFoodPosition, stepGame };
