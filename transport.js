/* Apps Script transport. A deployment keeps its own offline cache and queue. */
const CATransport = {
  demo: false,
  get databaseName() {
    let hash = 2166136261;
    for (const char of String(CA_CONFIG.endpoint || 'unconfigured')) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return 'ca2027-v76-' + (hash >>> 0).toString(16);
  },
  get online() { return navigator.onLine; },
  async request(action, body, session, countResponse) {
    const endpoint = CA_CONFIG.endpoint;
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint || '')) {
      throw apiError('CONFIG', '尚未連接 Google Sheet 同步服務');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), action === 'upload' ? 90000 : 60000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'text/plain;charset=UTF-8'},
        body: JSON.stringify({action, ...body, ...(session ? {token: session.token} : {})}),
        credentials: 'omit',
        redirect: 'follow',
        cache: 'no-store',
        signal: controller.signal
      });
      const raw = await response.text();
      countResponse(raw);
      let envelope;
      try {
        envelope = JSON.parse(raw);
      } catch {
        throw apiError('TRANSPORT', '同步服務回應格式不正確，請檢查 Apps Script 部署。');
      }
      if (!envelope.ok) throw apiError(envelope.code || 'API_ERROR', envelope.message || '請求失敗');
      return envelope.data;
    } catch (error) {
      if (error.code) throw error;
      throw apiError('TRANSPORT', '目前無法連線至 Google Sheet；請確認網路後重試');
    } finally {
      clearTimeout(timeout);
    }
  }
};
