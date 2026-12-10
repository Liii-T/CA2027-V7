/* Transport for the isolated Apps Script pilot. */
const CATransport = {
  demo: false,
  databaseName: 'ca2027-v76-beta',
  get online() { return navigator.onLine; },
  async request(action, body, session, countResponse) {
    const endpoint = CA_CONFIG.endpoint;
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint || '')) {
      throw apiError('CONFIG', '請先在 config.js 設定新的 V7 網路應用程式網址');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), action === 'upload' ? 90000 : 25000);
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
        throw apiError('TRANSPORT', 'Apps Script 回應格式錯誤。請檢查 V7 部署設定。');
      }
      if (!envelope.ok) throw apiError(envelope.code || 'API_ERROR', envelope.message || '請求失敗');
      return envelope.data;
    } catch (error) {
      if (error.code) throw error;
      throw apiError('TRANSPORT', '無法連線至 V7。請確認網路與部署設定。');
    } finally {
      clearTimeout(timeout);
    }
  }
};
