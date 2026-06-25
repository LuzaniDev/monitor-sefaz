const ALL_UFS = ['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'];
const STATUS_ORDER = { red: 0, yellow: 1, green: 2 };

document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('refreshBtn').addEventListener('click', refresh);
  document.getElementById('optionsLink').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });
  document.getElementById('testNotifBtn').addEventListener('click', testNotification);
  await loadStatus();
});

async function loadStatus() {
  const loading = document.getElementById('loading');
  const error = document.getElementById('error');
  const container = document.getElementById('servicesContainer');
  const overallEl = document.getElementById('overallStatus');

  loading.classList.remove('hidden');
  error.classList.add('hidden');
  overallEl.classList.add('hidden');
  container.classList.add('hidden');

  try {
    const [saved, optsResult] = await Promise.all([
      chrome.storage.local.get('previousState'),
      chrome.storage.sync.get('options')
    ]);
    const state = saved.previousState || {};
    const opts = optsResult.options || {};
    const selectedUfs = opts.selectedUfs?.length ? opts.selectedUfs : ALL_UFS;

    if (!state._lastChecked) {
      loading.textContent = 'Aguardando primeira verificacao...';
      return;
    }

    loading.classList.add('hidden');
    render(state, selectedUfs);
  } catch (err) {
    loading.classList.add('hidden');
    error.classList.remove('hidden');
    error.textContent = 'Erro ao carregar status: ' + err.message;
  }
}

function render(state, selectedUfs) {
  const container = document.getElementById('servicesContainer');
  const overallEl = document.getElementById('overallStatus');
  container.classList.remove('hidden');
  overallEl.classList.remove('hidden');

  document.getElementById('lastUpdate').textContent = formatTime(state._lastChecked);

  const overall = state._overallStatus || { status: 'green', downCount: 0, warnCount: 0 };
  renderOverall(overall);
  renderServices(state, selectedUfs);
}

function renderOverall(overall) {
  const dot = document.getElementById('statusDot');
  const text = document.getElementById('statusText');
  const downEl = document.getElementById('downCount');
  const warnEl = document.getElementById('warnCount');

  const colors = { red: '#D32F2F', yellow: '#FFA000', green: '#2E7D32' };
  dot.style.background = colors[overall.status] || '#888';

  const labels = {
    red: overall.downCount + ' estado(s) FORA DO AR',
    yellow: overall.warnCount + ' estado(s) INSTAVEL',
    green: 'Todos os servicos operacionais'
  };
  text.textContent = labels[overall.status] || 'Status desconhecido';

  downEl.textContent = overall.downCount + ' fora do ar';
  downEl.style.display = overall.downCount > 0 ? 'inline' : 'none';
  warnEl.textContent = overall.warnCount + ' instavel';
  warnEl.style.display = overall.warnCount > 0 ? 'inline' : 'none';
}

function renderServices(state, selectedUfs) {
  for (const section of document.querySelectorAll('.service-section')) {
    const serviceKey = section.dataset.service;
    let dot = section.querySelector('.service-dot');
    const svc = state[serviceKey];
    const h2 = section.querySelector('h2');

    if (!dot) {
      dot = document.createElement('span');
      dot.className = 'service-dot';
      h2.appendChild(dot);
    }

    const ufList = section.querySelector('.uf-list');
    ufList.innerHTML = '';

    if (!svc || svc.error) {
      dot.style.background = '#888';
      const el = document.createElement('div');
      el.className = 'error-badge';
      el.textContent = svc ? 'Erro: ' + svc.error : 'Desabilitado';
      ufList.appendChild(el);
      h2.querySelector('.service-label').textContent = getServiceLabel(serviceKey);
      continue;
    }

    // descobre o pior status entre os UFs selecionados
    let worst = 'green';
    for (const uf of selectedUfs) {
      const st = svc[uf]?.status;
      if (st && (STATUS_ORDER[st] || 3) < (STATUS_ORDER[worst] || 3)) {
        worst = st;
      }
    }

    let rendered = 0;

    const colors = { red: '#D32F2F', yellow: '#FFA000', green: '#2E7D32' };
    dot.style.background = colors[worst] || '#888';

    for (const uf of selectedUfs) {
      const entry = svc[uf];
      if (!entry) continue;

      const c = colors[entry.status] || '#888';
      let detail = '';
      if (entry.latencyMs != null) {
        const pct = Math.min(entry.latencyMs / 2000, 1);
        const barColor = pct < 0.3 ? '#4caf50' : pct < 0.7 ? '#ffa000' : '#ff5252';
        const barW = Math.round(pct * 28);
        detail = `${entry.latencyMs}ms <span class="lat-bar"><span class="lat-fill" style="width:${barW}px;background:${barColor}"></span></span>`;
      } else {
        detail = entry.label || '';
      }

      rendered++;
      const item = document.createElement('div');
      item.className = 'uf-item';
      item.innerHTML = `<span class="uf-dot" style="background:${c}"></span><span class="uf-name">${uf}</span><span class="uf-detail">${detail}</span>`;
      ufList.appendChild(item);
    }

    if (rendered === 0) {
      const el = document.createElement('div');
      el.className = 'error-badge';
      el.style.color = '#5a6e8e';
      el.textContent = 'Aguardando dados...';
      ufList.appendChild(el);
    }
  }
}

function getServiceLabel(key) {
  const labels = { nfe: 'NF-e', nfce: 'NFC-e', cte: 'CT-e', mdfe: 'MDF-e' };
  return labels[key] || key;
}

function formatTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  const agora = new Date();
  const diff = Math.floor((agora - d) / 1000);
  let label = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (diff < 120) label += ' (agora)';
  else if (diff < 3600) label += ' (' + Math.floor(diff / 60) + 'min atras)';
  else label += ' (' + Math.floor(diff / 3600) + 'h atras)';
  return label;
}

function testNotification() {
  const btn = document.getElementById('testNotifBtn');
  btn.textContent = 'Testando...';
  btn.disabled = true;
  chrome.runtime.sendMessage({ action: 'testNotification' }, () => {
    if (chrome.runtime.lastError) {
      const error = document.getElementById('error');
      error.textContent = 'Notificacao falhou: ' + chrome.runtime.lastError.message;
      error.classList.remove('hidden');
    }
    setTimeout(() => {
      btn.textContent = 'Testar Notificacao';
      btn.disabled = false;
    }, 2000);
  });
}

function refresh() {
  chrome.runtime.sendMessage({ action: 'refreshNow' }, () => {
    loadStatus();
  });
}
