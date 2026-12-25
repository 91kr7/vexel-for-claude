const form = document.querySelector('form');
const button = form.querySelector('button');
const password = document.getElementById('password');
const error = document.getElementById('error');
const unreachable = document.getElementById('unreachable');
const reloadButtons = [document.getElementById('reload'), document.getElementById('try-again')];

const MESSAGES = {
  401: 'Wrong username or password.',
  429: 'Too many attempts. Try again later.',
};
const FAILED = 'Could not log in. Try again.';

// The same rule and times as the installed app after the login.
const installedApp = window.matchMedia('(display-mode: standalone) and (pointer: coarse)');
const ANSWER_LIMIT_MS = 5000;
const CHECK_INTERVAL_MS = 10_000;
const FAILURES_IN_A_ROW = 2;

let busy = false;
let reloading = false;
let messageShown = false;
let failures = 0;
let running;
let timer;

function setBusy(value) {
  busy = value;
  button.setAttribute('aria-disabled', String(value));
}

function setReloading(value) {
  reloading = value;
  for (const reloadButton of reloadButtons) {
    reloadButton.setAttribute('aria-disabled', String(value));
    reloadButton.setAttribute('aria-busy', String(value));
  }
}

function showUnreachable() {
  messageShown = true;
  if (!unreachable.open) unreachable.showModal();
}

function hideUnreachable() {
  messageShown = false;
  unreachable.close();
}

async function ask(controller) {
  const limit = setTimeout(() => controller.abort(), ANSWER_LIMIT_MS);
  try {
    await fetch('/api/access-kind', { signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(limit);
  }
}

// Joins the running check. The answer is `undefined` when that check was stopped.
function checkReach() {
  if (running) return running.answer;
  const controller = new AbortController();
  const check = { controller };
  running = check;
  check.answer = ask(controller).then((answered) => {
    if (running !== check) return undefined;
    running = undefined;
    failures = answered ? 0 : failures + 1;
    if (answered) hideUnreachable();
    else if (failures >= FAILURES_IN_A_ROW) showUnreachable();
    return answered;
  });
  return check.answer;
}

function stopCheck() {
  const check = running;
  running = undefined;
  check?.controller.abort();
}

function followInstalledApp() {
  clearInterval(timer);
  stopCheck();
  failures = 0;
  if (!installedApp.matches) hideUnreachable();
  if (!installedApp.matches || document.visibilityState === 'hidden') return;
  void checkReach();
  timer = setInterval(() => void checkReach(), CHECK_INTERVAL_MS);
}

async function reload() {
  if (reloading) return;
  setReloading(true);
  const answered = await checkReach();
  if (answered) {
    window.location.reload();
    return;
  }
  if (answered === false) showUnreachable();
  setReloading(false);
}

for (const reloadButton of reloadButtons) reloadButton.addEventListener('click', () => void reload());
unreachable.addEventListener('cancel', (event) => event.preventDefault());
// The Android back gesture can close a dialog without a `cancel` event to refuse.
unreachable.addEventListener('close', () => {
  if (messageShown) showUnreachable();
});
installedApp.addEventListener('change', followInstalledApp);
document.addEventListener('visibilitychange', followInstalledApp);
followInstalledApp();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  setBusy(true);
  error.textContent = '';
  const controller = new AbortController();
  const limit = installedApp.matches ? setTimeout(() => controller.abort(), ANSWER_LIMIT_MS) : undefined;
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: form.elements.username.value, password: password.value }),
      signal: controller.signal,
    });
    if (response.status === 204) {
      window.location.replace('/');
      return;
    }
    error.textContent = MESSAGES[response.status] ?? FAILED;
    password.value = '';
  } catch {
    if (installedApp.matches) {
      showUnreachable();
    } else {
      error.textContent = FAILED;
      password.value = '';
    }
  } finally {
    clearTimeout(limit);
  }
  setBusy(false);
});
