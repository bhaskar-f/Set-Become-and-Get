// Shown only when a navigation failed at the network level. offline-connectivity.js verifies
// reachability and then redirects to Number Rush (no internet), reloads (recovered) or reports
// that Set Become Get itself is unavailable. This script only renders the state.
(function () {
  // In the app, someone who only uses the file tools starts at them, with or without internet.
  try {
    if (location.pathname === '/' && !location.search && navigator.userAgent.includes('SetBecomeGetApp') && localStorage.getItem('setbget_app_mode') === 'tools' && typeof caches !== 'undefined')
      caches.match('/tools/').then(kept => { if (kept) location.replace('/tools/'); }).catch(() => {});
  } catch { /* storage unavailable */ }
  const $ = id => document.getElementById(id);
  $('retry').addEventListener('click', () => location.reload());
  const conn = window.SetBGetConnectivity;
  if (!conn) return;
  const copy = {
    OFFLINE: ['NO INTERNET', 'No internet? Play Number Rush.', 'Your connection is taking a break. Keep your mind active while you wait.'],
    WEBSITE_UNAVAILABLE: ['SETBGET IS TEMPORARILY UNAVAILABLE', 'Set Become Get is taking a short break.', 'Your internet connection works, but we could not reach Set Become Get. We will keep trying.'],
  };
  function render(state) {
    const text = copy[state];
    if (!text) return;
    $('signal').textContent = text[0];
    $('heading').textContent = text[1];
    $('message').textContent = text[2];
    $('status').textContent = state === 'OFFLINE' ? 'OFFLINE · READY TO PLAY' : 'WILL RETRY AUTOMATICALLY';
  }
  conn.subscribe(render);
  render(conn.state);
})();
