import { api } from './common.js';

const form = document.getElementById('register-form');
const error = document.getElementById('register-error');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.hidden = true;
  try {
    await api('/api/register', {
      method: 'POST',
      body: { name: form.name.value.trim(), email: form.email.value.trim(), password: form.password.value },
    });
    window.location.assign('/account');
  } catch (e) {
    error.textContent = e.message;
    error.hidden = false;
  }
});
