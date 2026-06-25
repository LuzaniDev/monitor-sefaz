const ALL_UFS = ['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'];

const DEFAULT_OPTIONS = {
  intervalMinutes: 1,
  services: { nfe: true, nfce: true, cte: true, mdfe: true },
  notificationsEnabled: true,
  selectedUfs: ALL_UFS
};

document.addEventListener('DOMContentLoaded', async () => {
  await loadOptions();

  document.getElementById('saveBtn').addEventListener('click', saveOptions);
  document.getElementById('selectAllUfs').addEventListener('click', () => setAllUfs(true));
  document.getElementById('clearAllUfs').addEventListener('click', () => setAllUfs(false));
});

function getAllUfCheckboxes() {
  return document.querySelectorAll('#uf-select input[type="checkbox"]');
}

function getCheckedUfs() {
  return Array.from(getAllUfCheckboxes())
    .filter(cb => cb.checked)
    .map(cb => cb.value);
}

function setAllUfs(checked) {
  getAllUfCheckboxes().forEach(cb => { cb.checked = checked; });
}

async function loadOptions() {
  const result = await chrome.storage.sync.get('options');
  const opts = { ...DEFAULT_OPTIONS, ...(result.options || {}) };
  const selectedUfs = opts.selectedUfs || ALL_UFS;

  document.getElementById('svc-nfe').checked = opts.services.nfe;
  document.getElementById('svc-nfce').checked = opts.services.nfce;
  document.getElementById('svc-cte').checked = opts.services.cte;
  document.getElementById('svc-mdfe').checked = opts.services.mdfe;

  getAllUfCheckboxes().forEach(cb => {
    cb.checked = selectedUfs.includes(cb.value);
  });

  const intervalRadio = document.querySelector(`input[name="interval"][value="${opts.intervalMinutes}"]`);
  if (intervalRadio) intervalRadio.checked = true;
  else document.querySelector('input[name="interval"][value="1"]').checked = true;

  document.getElementById('notif-enabled').checked = opts.notificationsEnabled !== false;
}

async function saveOptions() {
  const saveBtn = document.getElementById('saveBtn');
  const saveStatus = document.getElementById('saveStatus');
  saveBtn.disabled = true;
  saveStatus.className = '';
  saveStatus.textContent = 'Salvando...';

  const intervalVal = document.querySelector('input[name="interval"]:checked');
  const selectedUfs = getCheckedUfs();

  const options = {
    intervalMinutes: intervalVal ? parseFloat(intervalVal.value) : 1,
    services: {
      nfe: document.getElementById('svc-nfe').checked,
      nfce: document.getElementById('svc-nfce').checked,
      cte: document.getElementById('svc-cte').checked,
      mdfe: document.getElementById('svc-mdfe').checked
    },
    notificationsEnabled: document.getElementById('notif-enabled').checked,
    selectedUfs: selectedUfs.length > 0 ? selectedUfs : ALL_UFS
  };

  try {
    await chrome.storage.sync.set({ options });
    saveBtn.disabled = false;
    saveStatus.className = 'success';
    saveStatus.textContent = 'Configuracoes salvas!';
    setTimeout(() => { saveStatus.className = 'hidden'; }, 3000);
  } catch (err) {
    saveBtn.disabled = false;
    saveStatus.className = 'error';
    saveStatus.textContent = 'Erro ao salvar: ' + err.message;
  }
}
