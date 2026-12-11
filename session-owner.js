/* One writable session per endpoint. The Web Lock also protects IndexedDB's
 * complete private-state snapshot from another tab's older in-memory queue. */
(() => {
  'use strict';
  let owned = false, lease = false, pending = null, unlock = null, abort = null;
  let generation = 0, paused = false, pauseTask = null, waitTimer = null;
  let beforeRelease = null, onResume = null, waiting = null, background = [];
  let returnFocus = null, legacyNotice = null;

  const supported = () => typeof navigator.locks?.request === 'function';
  const demo = () => typeof CAApi !== 'undefined' && CAApi.demo;
  const name = () => 'ca2027-session:' + (typeof CATransport !== 'undefined' ? CATransport.databaseName : String(window.CA_CONFIG?.endpoint || location.pathname));

  function hideWaiting(restoreFocus = true) {
    clearTimeout(waitTimer); waitTimer = null;
    waiting?.remove(); waiting = null;
    for (const [element, inert] of background) if (element.isConnected) element.inert = inert;
    background = [];
    if (restoreFocus && returnFocus?.isConnected) returnFocus.focus({preventScroll: true});
    returnFocus = null;
  }

  function showWaiting(failed = false) {
    if (waiting || paused || owned) return;
    returnFocus = document.activeElement;
    background = [...document.body.children].filter(element => element instanceof HTMLElement && !element.matches('script,style')).map(element => [element, element.inert]);
    waiting = document.createElement('div');
    waiting.id = 'ca-session-wait';
    waiting.style.cssText = 'position:fixed;inset:0;z-index:10000;display:grid;place-items:center;box-sizing:border-box;padding:24px;background:#f7f7f9;color:#18181b;font-family:system-ui,sans-serif';
    waiting.innerHTML = `<section role="status" aria-live="polite" tabindex="-1" style="box-sizing:border-box;width:100%;max-width:360px;padding:26px;background:white;border:1px solid #e4e4e7;border-radius:22px;outline:0;box-shadow:0 8px 32px #18181b08">
      <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="15" height="14" rx="2"/><path d="M7 7V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v12M3 11h15"/></svg>
      <h1 style="margin:14px 0 8px;font-size:16px;line-height:1.5;font-weight:650">${failed ? '目前無法啟用這個分頁' : '已在另一個分頁開啟'}</h1>
      <p style="margin:0;font-size:14px;line-height:1.7;color:#52525b">${failed ? '分頁協調暫時無法使用，請重新整理後再試。' : '為了保護尚未同步的修改，請先關閉另一個 CA 分頁。本頁會自動接續。'}</p>
      ${failed ? '<button type="button" style="margin-top:18px;min-height:44px;width:100%;border:0;border-radius:12px;background:#18181b;color:white;font:inherit;font-size:14px">重新整理</button>' : ''}
    </section>`;
    document.body.append(waiting);
    for (const [element] of background) element.inert = true;
    waiting.querySelector('button')?.addEventListener('click', () => location.reload());
    waiting.querySelector('section').focus({preventScroll: true});
  }

  function showLegacyNotice() {
    if (legacyNotice || demo()) return;
    legacyNotice = document.createElement('aside');
    legacyNotice.id = 'ca-session-unsupported';
    legacyNotice.setAttribute('role', 'status');
    legacyNotice.style.cssText = 'position:fixed;z-index:46;left:12px;right:12px;bottom:calc(88px + env(safe-area-inset-bottom));max-width:430px;margin:auto;padding:12px 14px;border:1px solid #e4e4e7;border-radius:14px;background:#fff;color:#18181b;box-shadow:0 4px 20px #18181b18;font:13px/1.6 system-ui,sans-serif';
    legacyNotice.textContent = '此瀏覽器未支援多分頁資料保護，請只保留一個 CA 分頁使用。';
    document.body.append(legacyNotice);
  }

  function acquire() {
    if (owned) return Promise.resolve(true);
    if (pending) return pending;
    if (paused) return Promise.resolve(false);
    if (demo() || !supported()) {
      owned = lease = true;
      if (!demo()) showLegacyNotice();
      return Promise.resolve(true);
    }

    const run = ++generation;
    const controller = new AbortController(); abort = controller;
    let settle;
    const result = new Promise(resolve => { settle = resolve; });
    pending = result;
    waitTimer = setTimeout(() => { if (run === generation && !owned) showWaiting(); }, 80);
    // The callback's pending promise holds the lock for the whole writable
    // session, not just a single put: serialising stale snapshots is not safe.
    Promise.resolve().then(() => navigator.locks.request(name(), {mode: 'exclusive', signal: controller.signal}, async () => {
      if (run !== generation || paused) { settle(false); return; }
      owned = lease = true;
      abort = null; pending = null;
      hideWaiting();
      const held = new Promise(resolve => { unlock = resolve; });
      settle(true);
      await held;
    })).catch(error => {
      if (run === generation) {
        pending = null; abort = null;
        hideWaiting(false);
        if (error?.name !== 'AbortError') showWaiting(true);
      }
      settle(false);
    });
    return result;
  }

  function pause() {
    if (paused) return pauseTask || Promise.resolve();
    paused = true; owned = false; ++generation;
    abort?.abort(); abort = null; pending = null;
    hideWaiting(false);
    const release = unlock; unlock = null;
    pauseTask = (async () => {
      try {
        // Existing durable writes may finish while the actual lease is held.
        // The controller must already reject new work when hasOwnership=false.
        if (lease) await beforeRelease?.();
      } finally {
        lease = false;
        release?.();
      }
    })();
    return pauseTask;
  }

  async function resume() {
    if (!paused) return;
    try { await pauseTask; } catch (_) { /* Reload private state after reacquiring. */ }
    pauseTask = null; paused = false;
    if (await acquire()) await onResume?.();
  }

  window.CAOwner = {
    acquire,
    get hasOwnership() { return owned; },
    get hasLease() { return lease; },
    get supported() { return supported(); },
    setLifecycle(callbacks = {}) {
      beforeRelease = callbacks.beforeRelease || null;
      onResume = callbacks.onResume || null;
    }
  };
  // pagehide covers navigation/unload without disabling the back/forward cache.
  // Browsers also release Web Locks when the document is destroyed.
  window.addEventListener('pagehide', () => { void pause().catch(() => {}); });
  window.addEventListener('pageshow', event => { if (event.persisted) void resume().catch(() => showWaiting(true)); });
})();
