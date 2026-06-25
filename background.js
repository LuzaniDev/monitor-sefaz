const DEFAULT_OPTIONS = {
  intervalMinutes: 1,
  services: { nfe: true, nfce: true, cte: true, mdfe: true },
  notificationsEnabled: true
};

const SERVICE_NAMES = {
  nfe: 'NF-e', nfce: 'NFC-e', cte: 'CT-e', mdfe: 'MDF-e'
};

const ALL_UFS = ['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'];

const API_TECNOSPEED = 'https://monitor.tecnospeed.com.br';
const API_MONITORSEFAZ = 'https://api.monitorsefaz.com.br';

const TS_STATUS = {
  1: { color: 'green', label: 'Normal' },
  2: { color: 'yellow', label: 'Lento' },
  3: { color: 'yellow', label: 'Muito lento' },
  4: { color: 'red', label: 'Timeout' },
  5: { color: 'red', label: 'Erro' }
};

const MF_STATUS = {
  OPERACIONAL: { color: 'green', label: 'Operacional' },
  DEGRADADO: { color: 'yellow', label: 'Degradado' },
  MUITO_LENTO: { color: 'red', label: 'Muito lento' },
  INDISPONIVEL: { color: 'red', label: 'Indisponivel' }
};

function tsInfo(rawStatus) {
  const s = Math.floor(parseFloat(rawStatus));
  return TS_STATUS[s] || { color: 'yellow', label: 'Desconhecido' };
}

function mfInfo(status) {
  return MF_STATUS[status] || { color: 'yellow', label: status || 'Desconhecido' };
}

chrome.runtime.onInstalled.addListener(async (details) => {
  const opts = await getOptions();
  createAlarm(opts.intervalMinutes);
  if (details.reason === 'install') {
    chrome.storage.local.set({ previousState: {} });
  }
  checkAll();
});

chrome.runtime.onStartup.addListener(async () => {
  const opts = await getOptions();
  createAlarm(opts.intervalMinutes);
  checkAll();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'check-sefaz') checkAll();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.options) {
    const opts = changes.options.newValue;
    if (opts) createAlarm(opts.intervalMinutes);
  }
});

async function getOptions() {
  const result = await chrome.storage.sync.get('options');
  const saved = result.options || {};
  return {
    ...DEFAULT_OPTIONS,
    ...saved,
    services: { ...DEFAULT_OPTIONS.services, ...(saved.services || {}) }
  };
}

function createAlarm(intervalMinutes) {
  chrome.alarms.clear('check-sefaz');
  chrome.alarms.create('check-sefaz', {
    periodInMinutes: Math.max(0.5, intervalMinutes)
  });
}

async function fetchJson(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTecnoSpeedStateStatus(doc) {
  const data = await fetchJson(API_TECNOSPEED + '/monitores?stateStatus=true&doc=' + doc);
  const result = {};
  for (const item of data) {
    const uf = item.id_worker.split('_').pop().toUpperCase();
    const info = tsInfo(item.status);
    result[uf] = {
      status: info.color,
      rawStatus: Math.floor(parseFloat(item.status)),
      label: info.label,
      timestamp: new Date().toISOString()
    };
  }
  return result;
}

async function fetchTecnoSpeedCurrent(workerId) {
  const data = await fetchJson(API_TECNOSPEED + '/monitores?current=true&worker_id=' + workerId);
  if (!data || data.length === 0) return null;
  const item = data[0];
  const uf = item.id_worker.split('_').pop().toUpperCase();
  const info = tsInfo(item.status);
  return {
    [uf]: {
      status: info.color,
      rawStatus: item.status,
      latencyMs: item.tempo,
      label: info.label,
      erro: item.erro || '',
      timestamp: item.datahora
    }
  };
}

async function fetchNFe() {
  const result = await fetchTecnoSpeedStateStatus('nfe');
  const spResult = await fetchTecnoSpeedCurrent('sefaz_nfe_envio_sp');
  if (spResult) Object.assign(result, spResult);
  return result;
}

async function fetchCTe() {
  return await fetchTecnoSpeedStateStatus('cte');
}

// MDF-e: 1 req pequena por UF em paralelo, timeout 10s cada
async function fetchMDFe() {
  const requests = ALL_UFS.map(uf =>
    fetchJson(API_MONITORSEFAZ + `/api/v1/status/${uf}?service=MDFeStatusServico`, 10000)
      .then(data => {
        if (!data || data.length === 0) return null;
        const item = data[0];
        const info = mfInfo(item.status);
        return { uf, data: {
          status: info.color,
          rawLabel: item.status,
          latencyMs: item.latencyMs,
          label: info.label,
          success: item.success,
          inContingency: item.inContingency,
          cStat: item.cStat,
          timestamp: item.timestamp
        }};
      })
      .catch(() => null)
  );

  const results = await Promise.all(requests);
  const result = {};
  for (const r of results) {
    if (r) result[r.uf] = r.data;
  }
  return result;
}

async function checkAll() {
  const opts = await getOptions();
  const selectedUfs = opts.selectedUfs?.length ? opts.selectedUfs : ALL_UFS;
  const results = {};
  let hasChanges = false;
  const fetches = [];

  if (opts.services.nfe || opts.services.nfce) {
    fetches.push(
      fetchNFe().then(data => {
        if (opts.services.nfe) results.nfe = data;
        if (opts.services.nfce) results.nfce = JSON.parse(JSON.stringify(data));
      }).catch(err => {
        const errObj = { error: err.message };
        if (opts.services.nfe) results.nfe = errObj;
        if (opts.services.nfce) results.nfce = JSON.parse(JSON.stringify(errObj));
        console.warn('[SEFAZ nfe] ' + err.message);
      })
    );
  }

  if (opts.services.cte) {
    fetches.push(
      fetchCTe().then(data => { results.cte = data; }).catch(err => {
        results.cte = { error: err.message };
        console.warn('[SEFAZ cte] ' + err.message);
      })
    );
  }

  if (opts.services.mdfe) {
    fetches.push(
      fetchMDFe().then(data => { results.mdfe = data; }).catch(err => {
        console.warn('[SEFAZ mdfe] ' + err.message);
      })
    );
  }

  await Promise.all(fetches);

  const saved = await chrome.storage.local.get('previousState');
  const prev = saved.previousState || {};

  if (opts.notificationsEnabled) {
    hasChanges = compareAndNotify(prev, results, selectedUfs);
  }

  results._lastChecked = new Date().toISOString();
  results._overallStatus = getOverallStatus(results, selectedUfs);
  await chrome.storage.local.set({ previousState: results });

  updateBadge(results._overallStatus);
  if (hasChanges) {
    chrome.storage.local.set({ lastAlert: Date.now() });
  }
}

function compareAndNotify(prev, current, ufs) {
  const filteredUfs = ufs || ALL_UFS;
  let hasChange = false;
  for (const serviceKey of Object.keys(current)) {
    if (serviceKey.startsWith('_')) continue;
    const cur = current[serviceKey];
    if (!cur || cur.error) continue;
    const prevSvc = prev[serviceKey] || {};
    const affected = [];
    for (const uf of filteredUfs) {
      const curEntry = cur[uf];
      if (!curEntry) continue;
      const prevEntry = prevSvc[uf];
      if (!prevEntry) continue;
      if (prevEntry.status === 'green' && (curEntry.status === 'red' || curEntry.status === 'yellow')) {
        affected.push({ uf, status: curEntry.status, label: curEntry.label, latency: curEntry.latencyMs });
      }
    }
    if (affected.length > 0) {
      hasChange = true;
      sendNotification(serviceKey, affected);
    }
  }
  return hasChange;
}

function sendNotification(serviceKey, affected) {
  const serviceName = SERVICE_NAMES[serviceKey] || serviceKey;
  const down = affected.filter(a => a.status === 'red');
  const warn = affected.filter(a => a.status === 'yellow');

  let title, message;
  if (down.length > 0) {
    title = 'SEFAZ ' + serviceName + ' - FORA DO AR';
    message = down.length + ' estado(s) INDISPONIVEL: ' + down.map(a => a.uf).join(', ');
    if (warn.length > 0) {
      message += '\n' + warn.length + ' estado(s) instavel: ' + warn.map(a => a.uf).join(', ');
    }
  } else {
    title = 'SEFAZ ' + serviceName + ' - INSTAVEL';
    message = warn.length + ' estado(s) instavel: ' + warn.map(a => a.uf).join(', ');
  }

  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: title,
    message: message,
    priority: 2,
    buttons: [{ title: 'Abrir Monitor' }]
  });
}

chrome.notifications.onButtonClicked.addListener((notificationId, buttonIndex) => {
  if (buttonIndex === 0) {
    chrome.tabs.create({ url: 'popup.html' });
  }
});

function getOverallStatus(results, ufs) {
  const filteredUfs = ufs || ALL_UFS;
  let worst = 'green';
  let downCount = 0;
  let warnCount = 0;
  for (const serviceKey of Object.keys(results)) {
    if (serviceKey.startsWith('_')) continue;
    const svc = results[serviceKey];
    if (!svc || svc.error) continue;
    for (const uf of filteredUfs) {
      const entry = svc[uf];
      if (!entry) continue;
      if (entry.status === 'red') { downCount++; worst = 'red'; }
      else if (entry.status === 'yellow' && worst !== 'red') { warnCount++; worst = 'yellow'; }
    }
  }
  return { status: worst, downCount, warnCount };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'refreshNow') {
    checkAll().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message.action === 'testNotification') {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'SEFAZ NF-e - FORA DO AR (TESTE)',
      message: 'SP, RJ, MG INDISPONIVEL\nPR, RS instavel',
      priority: 2,
      buttons: [{ title: 'Abrir Monitor' }]
    }, function(notificationId) {
      if (chrome.runtime.lastError) {
        console.warn('Notificacao falhou:', chrome.runtime.lastError.message);
      }
      sendResponse({ ok: true, id: notificationId });
    });
    return true;
  }
});

function updateBadge(overall) {
  if (!overall) {
    chrome.action.setBadgeText({ text: '?' });
    chrome.action.setBadgeBackgroundColor({ color: '#888' });
    return;
  }

  const count = overall.downCount + overall.warnCount;
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });

  if (overall.status === 'red') {
    chrome.action.setBadgeBackgroundColor({ color: '#D32F2F' });
    chrome.action.setTitle({ title: 'SEFAZ: ' + overall.downCount + ' fora do ar, ' + overall.warnCount + ' instavel' });
  } else if (overall.status === 'yellow') {
    chrome.action.setBadgeBackgroundColor({ color: '#FFA000' });
    chrome.action.setTitle({ title: 'SEFAZ: ' + overall.warnCount + ' instavel' });
  } else {
    chrome.action.setBadgeBackgroundColor({ color: '#2E7D32' });
    chrome.action.setTitle({ title: 'SEFAZ: Todos os servicos operacionais' });
  }
}
