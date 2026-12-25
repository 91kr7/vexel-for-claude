const form = document.querySelector('form');
const button = form.querySelector('button');
const password = document.getElementById('password');
const error = document.getElementById('error');

const MESSAGES = {
  401: 'Wrong username or password.',
  429: 'Too many attempts. Try again later.',
};
const FAILED = 'Could not log in. Try again.';

let busy = false;

function setBusy(value) {
  busy = value;
  button.setAttribute('aria-disabled', String(value));
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  setBusy(true);
  error.textContent = '';
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: form.elements.username.value, password: password.value }),
    });
    if (response.status === 204) {
      window.location.replace('/');
      return;
    }
    error.textContent = MESSAGES[response.status] ?? FAILED;
  } catch {
    error.textContent = FAILED;
  }
  password.value = '';
  setBusy(false);
});
