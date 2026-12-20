const loginButton = document.getElementById('LoginButton');
const accountIcon = document.getElementById('AccountIcon');
const loginDialog = document.getElementById('LoginDialog');
const googleLoginButton = document.getElementById('GoogleLoginButton');
const loginStatus = document.getElementById('LoginStatus');
let googleConfigPromise;
let googleIdentityInitialized = false;
let googleIdentityInitializing = false;

window.currentUser = null;

function updateAuthentication(user, error = null) {
  window.currentUser = user;
  loginButton.textContent = user ? 'Log out' : 'Log in';
  accountIcon.hidden = !user;
  loginButton.setAttribute(
    'aria-label',
    user ? `Log out ${user.email}` : 'Log in with Google'
  );
  window.dispatchEvent(new CustomEvent('authchange', {
    detail: { user, error }
  }));
}

function showLoginDialog() {
  if (!loginDialog.open) loginDialog.showModal();
  if (!googleIdentityInitialized) {
    loginStatus.textContent = 'Loading Google sign-in...';
    window.initializeGoogleIdentity();
  }
}

async function refreshAuthentication() {
  try {
    const response = await fetch('/api/auth/me');
    const data = await window.readApiJson(response);
    if (!response.ok) {
      throw new Error(data.error || 'Unable to check sign-in status.');
    }

    updateAuthentication(data.user);
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'Unable to check sign-in status.';
    console.error('Unable to check sign-in status:', error);
    updateAuthentication(null, message);
  }
}

async function completeGoogleSignIn(response) {
  loginStatus.textContent = 'Signing in...';
  try {
    const result = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: response.credential })
    });
    const data = await window.readApiJson(result);
    if (!result.ok) {
      throw new Error(data.error || 'Google sign-in failed.');
    }

    updateAuthentication(data.user);
    loginDialog.close();
  } catch (error) {
    loginStatus.textContent = error instanceof Error
      ? error.message
      : 'Google sign-in failed. Please try again.';
  }
}

window.initializeGoogleIdentity = async function initializeGoogleIdentity() {
  if (googleIdentityInitialized || googleIdentityInitializing) return;
  if (!window.google?.accounts?.id) {
    loginStatus.textContent = 'Google sign-in did not load. Check your connection and try again.';
    return;
  }

  googleIdentityInitializing = true;
  try {
    if (!googleConfigPromise) {
      googleConfigPromise = fetch('/api/auth/config').then(async response => {
        const data = await window.readApiJson(response);
        if (!response.ok) {
          throw new Error(data.error || 'Unable to load Google sign-in settings.');
        }
        return data.googleClientId;
      });
    }

    const clientId = await googleConfigPromise;
    if (!clientId) {
      loginStatus.textContent = 'Google sign-in is not configured for this app.';
      return;
    }

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: completeGoogleSignIn
    });
    window.google.accounts.id.renderButton(googleLoginButton, {
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width: 280
    });
    googleIdentityInitialized = true;
    loginStatus.textContent = '';
  } catch (error) {
    googleConfigPromise = undefined;
    loginStatus.textContent = error instanceof Error
      ? error.message
      : 'Unable to load Google sign-in.';
  } finally {
    googleIdentityInitializing = false;
  }
};

loginButton.addEventListener('click', () => {
  if (window.currentUser) {
    loginButton.disabled = true;
    fetch('/api/auth/logout', { method: 'POST' })
      .then(async response => {
        const data = await window.readApiJson(response);
        if (!response.ok) {
          throw new Error(data.error || 'Unable to sign out.');
        }
        updateAuthentication(null);
      })
      .catch(error => {
        loginStatus.textContent = error instanceof Error
          ? error.message
          : 'Unable to sign out.';
        showLoginDialog();
      })
      .finally(() => {
        loginButton.disabled = false;
      });
    return;
  }

  showLoginDialog();
});

document.getElementById('CloseLoginDialogButton').addEventListener('click', () => {
  loginDialog.close();
});

window.showLoginDialog = showLoginDialog;
window.refreshAuthentication = refreshAuthentication;

refreshAuthentication();
