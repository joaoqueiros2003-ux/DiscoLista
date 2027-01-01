const STORAGE_KEY = 'discoteca_colecao_v2';
const HISTORY_KEY = 'discoteca_random_history_v1';
const PLACEHOLDER_COVER = 'https://via.placeholder.com/400x400/1f2430/94a3b8?text=Sem+Capa';

let collection = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
let randomHistory = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];

// Fila de reprodução contínua
let playQueue = [];
let currentQueueIndex = -1;

// Referências DOM
const tabBtns = document.querySelectorAll('.tab-btn');
const tabPanels = document.querySelectorAll('.tab-panel');
const collectionCount = document.getElementById('collectionCount');

const searchInput = document.getElementById('searchInput');
const searchEntity = document.getElementById('searchEntity');
const searchGenre = document.getElementById('searchGenre');
const searchBtn = document.getElementById('searchBtn');
const searchStatus = document.getElementById('searchStatus');
const searchResults = document.getElementById('searchResults');

const randomGenre = document.getElementById('randomGenre');
const randomBtn = document.getElementById('randomBtn');
const randomStatus = document.getElementById('randomStatus');
const randomResult = document.getElementById('randomResult');
const randomHistoryList = document.getElementById('randomHistoryList');
const randomHistoryEmpty = document.getElementById('randomHistoryEmpty');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

const statTotal = document.getElementById('statTotal');
const statFavorites = document.getElementById('statFavorites');
const statTopGenre = document.getElementById('statTopGenre');
const statTopDecade = document.getElementById('statTopDecade');

const filterInput = document.getElementById('filterInput');
const filterStatus = document.getElementById('filterStatus');
const filterGenre = document.getElementById('filterGenre');
const filterTag = document.getElementById('filterTag');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const importJsonInput = document.getElementById('importJsonInput');
const collectionEmpty = document.getElementById('collectionEmpty');
const collectionGrid = document.getElementById('collectionGrid');

const detailModal = document.getElementById('detailModal');
const modalBackdrop = document.getElementById('modalBackdrop');
const closeModalBtn = document.getElementById('closeModalBtn');
const modalBody = document.getElementById('modalBody');

const audioPlayerBar = document.getElementById('audioPlayerBar');
const playerCover = document.getElementById('playerCover');
const playerTitle = document.getElementById('playerTitle');
const playerArtist = document.getElementById('playerArtist');
const audioElement = document.getElementById('audioElement');
const autoplayQueue = document.getElementById('autoplayQueue');
const closePlayerBtn = document.getElementById('closePlayerBtn');

const toastEl = document.getElementById('toast');
let toastTimer = null;

// --- Utilidades ---
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2800);
}

function normalizeText(str = '') {
  return str.toLowerCase().trim().replace(/\s+/g, ' ');
}

function isDuplicate(item) {
  const normTitle = normalizeText(item.title);
  const normArtist = normalizeText(item.artist);
  return collection.some(entry =>
    entry.id === item.id ||
    (normalizeText(entry.title) === normTitle && normalizeText(entry.artist) === normArtist)
  );
}

function saveCollection() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(collection));
  collectionCount.textContent = collection.length;
  updateStats();
  updateTagFilterOptions();
}

function addItemToCollection(item) {
  if (isDuplicate(item)) {
    showToast(`"${item.title}" já existe na tua lista.`);
    return false;
  }
  collection.unshift({
    ...item,
    cover: item.cover || PLACEHOLDER_COVER,
    status: item.status || 'Quero Ouvir',
    rating: item.rating || 0,
    note: item.note || '',
    tags: Array.isArray(item.tags) ? item.tags : []
  });
  saveCollection();
  showToast(`"${item.title}" adicionado à tua lista!`);
  return true;
}

// --- Navegação ---
tabBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    tabBtns.forEach(b => b.classList.toggle('active', b === btn));
    tabPanels.forEach(p => p.classList.toggle('active', p.id === `tab-${target}`));
    if (target === 'colecao') renderCollection();
    if (target === 'randomizador') renderRandomHistory();
  });
});

// --- Leitor de Áudio com Fila Contínua ---
function playPreview(item, queueContext = null) {
  if (!item.previewUrl) return;
  if (Array.isArray(queueContext) && queueContext.length > 0) {
    playQueue = queueContext.filter(x => x.previewUrl);
    currentQueueIndex = playQueue.findIndex(x => x.id === item.id);
  } else {
    playQueue = [item];
    currentQueueIndex = 0;
  }
  loadAndPlayCurrent();
}

function loadAndPlayCurrent() {
  const item = playQueue[currentQueueIndex];
  if (!item) return;
  playerTitle.textContent = item.title;
  playerArtist.textContent = item.artist;
  playerCover.src = item.cover || PLACEHOLDER_COVER;
  audioElement.src = item.previewUrl;
  audioPlayerBar.classList.remove('hidden');
  audioElement.play().catch(() => {});
}

audioElement.addEventListener('ended', () => {
  if (autoplayQueue.checked && currentQueueIndex < playQueue.length - 1) {
    currentQueueIndex += 1;
    loadAndPlayCurrent();
  }
});

closePlayerBtn.addEventListener('click', () => {
  audioElement.pause();
  audioElement.src = '';
  audioPlayerBar.classList.add('hidden');
});

// --- Modal de Detalhes ---
function closeModal() {
  detailModal.classList.add('hidden');
  modalBody.innerHTML = '';
}
modalBackdrop.addEventListener('click', closeModal);
closeModalBtn.addEventListener('click', closeModal);

async function openDetailModal(item) {
  const coverSrc = item.cover || PLACEHOLDER_COVER;
  detailModal.classList.remove('hidden');
  modalBody.innerHTML = `
    <div class="modal-header">
      <img src="${coverSrc}" onerror="this.src='${PLACEHOLDER_COVER}'" alt="${item.title}">
      <div>
        <span class="card-type">${item.type}</span>
        <h2>${item.title}</h2>
        <div class="card-artist">${item.artist}</div>
        <div class="card-meta" style="margin-top:0.35rem;">${[item.year, item.genre].filter(Boolean).join(' • ')}</div>
      </div>
    </div>
    <div class="status-msg">A carregar detalhes...</div>
  `;

  try {
    const details = await lookupItemDetails(item);
    const headerHtml = `
      <div class="modal-header">
        <img src="${coverSrc}" onerror="this.src='${PLACEHOLDER_COVER}'" alt="${item.title}">
        <div>
          <span class="card-type">${item.type}</span>
          <h2>${item.title}</h2>
          <div class="card-artist">${item.artist}</div>
          <div class="card-meta" style="margin-top:0.35rem;">${[item.year, item.genre].filter(Boolean).join(' • ')}</div>
          <div style="margin-top:0.75rem;">
            <button id="modalSaveMainBtn" class="btn-primary btn-sm">+ Guardar na lista</button>
          </div>
        </div>
      </div>
    `;

    if (details.length === 0) {
      modalBody.innerHTML = `${headerHtml}<div class="status-msg">Não há faixas ou álbuns adicionais disponíveis para este item.</div>`;
    } else {
      const listHeading = (item.type === 'Álbum') ? 'Faixas do álbum' : 'Álbuns do artista';
      modalBody.innerHTML = `
        ${headerHtml}
        <h3 style="margin-bottom:0.75rem; font-size:1rem;">${listHeading} (${details.length})</h3>
        <div id="modalTrackList" class="track-list"></div>
      `;
      const listEl = document.getElementById('modalTrackList');
      details.forEach((entry, idx) => {
        const row = document.createElement('div');
        row.className = 'track-row';
        row.innerHTML = `
          <div>
            <div class="track-row-title">${idx + 1}. ${entry.title}</div>
            <div class="track-row-meta">${[entry.year, entry.genre].filter(Boolean).join(' • ')}</div>
          </div>
          <div style="display:flex; gap:0.4rem;">
            ${entry.previewUrl ? `<button class="btn-secondary btn-sm play-row-btn">▶</button>` : ''}
            <button class="btn-secondary btn-sm save-row-btn">${isDuplicate(entry) ? '✓' : '+'}</button>
          </div>
        `;
        if (entry.previewUrl) {
          row.querySelector('.play-row-btn').addEventListener('click', () => playPreview(entry, details));
        }
        const saveRowBtn = row.querySelector('.save-row-btn');
        saveRowBtn.addEventListener('click', () => {
          if (addItemToCollection(entry)) saveRowBtn.textContent = '✓';
        });
        listEl.appendChild(row);
      });
    }

    const mainBtn = document.getElementById('modalSaveMainBtn');
    if (isDuplicate(item)) {
      mainBtn.textContent = '✓ Já está na lista';
      mainBtn.disabled = true;
    } else {
      mainBtn.addEventListener('click', () => {
        if (addItemToCollection(item)) {
          mainBtn.textContent = '✓ Guardado';
          mainBtn.disabled = true;
        }
      });
    }
  } catch (err) {
    console.error(err);
    modalBody.innerHTML += `<div class="status-msg">Erro ao carregar os detalhes.</div>`;
  }
}

// --- Cartão de Resultados (Pesquisa & Randomizador) ---
function createResultCard(item, queueContext = []) {
  const saved = isDuplicate(item);
  const coverSrc = item.cover || PLACEHOLDER_COVER;

  const card = document.createElement('article');
  card.className = 'card';
  card.innerHTML = `
    <img class="card-cover" src="${coverSrc}" onerror="this.src='${PLACEHOLDER_COVER}'" alt="${item.title}" loading="lazy">
    <div class="card-body">
      <span class="card-type">${item.type}</span>
      <h3 class="card-title">${item.title}</h3>
      <div class="card-artist">${item.artist}</div>
      <div class="card-meta">${[item.year, item.genre].filter(Boolean).join(' • ')}</div>
      <div class="card-controls">
        <div class="card-actions">
          ${item.previewUrl ? `<button class="btn-secondary play-btn">▶ Ouvir</button>` : ''}
          ${(item.type === 'Álbum' || item.type === 'Artista / Banda') ? `<button class="btn-secondary details-btn">Ver mais</button>` : ''}
          <button class="${saved ? 'btn-secondary' : 'btn-primary'} add-btn" ${saved ? 'disabled' : ''}>
            ${saved ? '✓ Guardado' : '+ Guardar'}
          </button>
        </div>
      </div>
    </div>
  `;

  if (item.type === 'Álbum' || item.type === 'Artista / Banda') {
    card.querySelector('.card-cover').addEventListener('click', () => openDetailModal(item));
    card.querySelector('.card-title').addEventListener('click', () => openDetailModal(item));
    card.querySelector('.details-btn')?.addEventListener('click', () => openDetailModal(item));
  }

  if (item.previewUrl) {
    card.querySelector('.play-btn').addEventListener('click', () => playPreview(item, queueContext));
  }

  const addBtn = card.querySelector('.add-btn');
  addBtn.addEventListener('click', () => {
    if (addItemToCollection(item)) {
      addBtn.textContent = '✓ Guardado';
      addBtn.className = 'btn-secondary add-btn';
      addBtn.disabled = true;
    }
  });

  return card;
}

// --- Pesquisa ---
async function performSearch() {
  const term = searchInput.value.trim();
  const entity = searchEntity.value;
  const genre = searchGenre.value;

  if (!term && !genre) {
    searchStatus.textContent = 'Escreve um nome ou escolhe um estilo musical para pesquisar.';
    return;
  }

  searchStatus.textContent = 'A pesquisar...';
  searchResults.innerHTML = '';

  try {
    const items = await searchMusicAPI(term, entity, genre);
    if (items.length === 0) {
      searchStatus.textContent = 'Não foram encontrados resultados com esses critérios.';
      return;
    }
    searchStatus.textContent = `${items.length} resultado(s) encontrado(s).`;
    items.forEach(item => searchResults.appendChild(createResultCard(item, items)));
  } catch (err) {
    console.error(err);
    searchStatus.textContent = 'Erro ao ligar ao iTunes. Verifica a tua ligação à internet e tenta novamente.';
    searchStatus.textContent = `Erro: ${err.message || 'Falha na ligação'}`;
  }
}

// --- Randomizador + Histórico ---
function renderRandomHistory() {
  randomHistoryList.innerHTML = '';
  randomHistoryEmpty.style.display = randomHistory.length === 0 ? 'block' : 'none';

  randomHistory.forEach(item => {
    const row = document.createElement('div');
    row.className = 'history-item';
    row.innerHTML = `
      <div class="history-info">
        <img src="${item.cover || PLACEHOLDER_COVER}" onerror="this.src='${PLACEHOLDER_COVER}'" alt="${item.title}">
        <div>
          <div class="history-title">${item.title}</div>
          <div class="history-sub">${item.artist} ${item.genre ? `• ${item.genre}` : ''}</div>
        </div>
      </div>
      <div style="display:flex; gap:0.4rem;">
        ${item.previewUrl ? `<button class="btn-secondary btn-sm play-hist-btn">▶</button>` : ''}
        <button class="btn-secondary btn-sm save-hist-btn">${isDuplicate(item) ? '✓' : '+ Guardar'}</button>
      </div>
    `;
    if (item.previewUrl) {
      row.querySelector('.play-hist-btn').addEventListener('click', () => playPreview(item, randomHistory));
    }
    const saveBtn = row.querySelector('.save-hist-btn');
    saveBtn.addEventListener('click', () => {
      if (addItemToCollection(item)) saveBtn.textContent = '✓';
    });
    randomHistoryList.appendChild(row);
  });
}

async function pickRandomSong() {
  const genre = randomGenre.value;
  randomStatus.textContent = 'A procurar uma música nova...';
  randomResult.innerHTML = '';

  try {
    const candidates = await fetchRandomSongsByGenre(genre);
    const unseen = candidates.filter(item => !isDuplicate(item));

    if (unseen.length === 0) {
      randomStatus.textContent = 'Não foram encontradas músicas novas fora da tua lista para este estilo.';
      return;
    }

    const chosen = unseen[Math.floor(Math.random() * unseen.length)];
    randomStatus.textContent = '';
    randomResult.appendChild(createResultCard(chosen, unseen));

    // Guardar no histórico (máx 12)
    randomHistory = [chosen, ...randomHistory.filter(h => h.id !== chosen.id)].slice(0, 12);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(randomHistory));
    renderRandomHistory();
  } catch (err) {
    console.error(err);
    randomStatus.textContent = 'Erro ao sortear música. Tenta novamente.';
  }
}

clearHistoryBtn.addEventListener('click', () => {
  randomHistory = [];
  localStorage.removeItem(HISTORY_KEY);
  renderRandomHistory();
});

// --- Estatísticas & Filtro de Tags ---
function updateStats() {
  statTotal.textContent = collection.length;
  statFavorites.textContent = collection.filter(i => i.status === 'Favorito').length;

  const genreCounts = {};
  const decadeCounts = {};

  collection.forEach(item => {
    if (item.genre) genreCounts[item.genre] = (genreCounts[item.genre] || 0) + 1;
    if (item.year && /^\d{4}$/.test(item.year)) {
      const dec = `${item.year.slice(0, 3)}0s`;
      decadeCounts[dec] = (decadeCounts[dec] || 0) + 1;
    }
  });

  const topGenre = Object.entries(genreCounts).sort((a, b) => b[1] - a[1])[0];
  const topDecade = Object.entries(decadeCounts).sort((a, b) => b[1] - a[1])[0];

  statTopGenre.textContent = topGenre ? topGenre[0] : '—';
  statTopDecade.textContent = topDecade ? topDecade[0] : '—';
}

function updateTagFilterOptions() {
  const currentVal = filterTag.value;
  const allTags = new Set();
  collection.forEach(item => (item.tags || []).forEach(t => allTags.add(t)));

  filterTag.innerHTML = `<option value="todos">Todas as tags</option>`;
  [...allTags].sort().forEach(tag => {
    const opt = document.createElement('option');
    opt.value = tag;
    opt.textContent = tag;
    filterTag.appendChild(opt);
  });

  if ([...allTags].includes(currentVal)) filterTag.value = currentVal;
}

// --- Coleção (Estrelas, Notas, Tags, Filtros) ---
function renderCollection() {
  const query = normalizeText(filterInput.value);
  const statusVal = filterStatus.value;
  const genreVal = filterGenre.value.toLowerCase();
  const tagVal = filterTag.value;

  const filtered = collection.filter(item => {
    const matchesText =
      !query ||
      normalizeText(item.title).includes(query) ||
      normalizeText(item.artist).includes(query) ||
      normalizeText(item.note).includes(query);
    const matchesStatus = statusVal === 'todos' || item.status === statusVal;
    const matchesGenre = genreVal === 'todos' || normalizeText(item.genre).includes(genreVal);
    const matchesTag = tagVal === 'todos' || (item.tags || []).includes(tagVal);
    return matchesText && matchesStatus && matchesGenre && matchesTag;
  });

  collectionGrid.innerHTML = '';
  collectionEmpty.style.display = filtered.length === 0 ? 'block' : 'none';

  filtered.forEach(item => {
    const card = document.createElement('article');
    card.className = 'card';
    const starsHtml = [1, 2, 3, 4, 5].map(n =>
      `<button class="star-btn ${n <= (item.rating || 0) ? 'active' : ''}" data-star="${n}" title="${n} estrela(s)">★</button>`
    ).join('');

    const tagsHtml = (item.tags || []).map(tag =>
      `<span class="tag-chip">${tag}<button type="button" data-remove-tag="${tag}" title="Remover tag">×</button></span>`
    ).join('');

    card.innerHTML = `
      <img class="card-cover" src="${item.cover || PLACEHOLDER_COVER}" onerror="this.src='${PLACEHOLDER_COVER}'" alt="${item.title}" loading="lazy">
      <div class="card-body">
        <span class="card-type">${item.type}</span>
        <h3 class="card-title">${item.title}</h3>
        <div class="card-artist">${item.artist}</div>
        <div class="card-meta">${[item.year, item.genre].filter(Boolean).join(' • ')}</div>

        <div class="star-rating">${starsHtml}</div>
        <textarea class="note-input" placeholder="Notas pessoais...">${item.note || ''}</textarea>

        <div class="tags-wrap">${tagsHtml}</div>
        <div class="tag-add-row">
          <input type="text" class="tag-new-input" placeholder="Nova tag (ex: Vinil)...">
          <button type="button" class="btn-secondary btn-sm add-tag-btn">+</button>
        </div>

        <div class="card-controls">
          <select class="status-select">
            <option value="Quero Ouvir" ${item.status === 'Quero Ouvir' ? 'selected' : ''}>Quero Ouvir</option>
            <option value="Ouvido" ${item.status === 'Ouvido' ? 'selected' : ''}>Ouvido</option>
            <option value="Favorito" ${item.status === 'Favorito' ? 'selected' : ''}>Favorito</option>
          </select>
          <div class="card-actions">
            ${item.previewUrl ? `<button class="btn-secondary play-btn">▶ Ouvir</button>` : ''}
            <button class="btn-danger remove-btn">Remover</button>
          </div>
        </div>
      </div>
    `;

    // Abrir detalhes ao clicar na capa/título
    if (item.type === 'Álbum' || item.type === 'Artista / Banda') {
      card.querySelector('.card-cover').addEventListener('click', () => openDetailModal(item));
      card.querySelector('.card-title').addEventListener('click', () => openDetailModal(item));
    }

    // Avaliação de 1 a 5 estrelas
    card.querySelectorAll('.star-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.star);
        item.rating = item.rating === val ? 0 : val;
        saveCollection();
        renderCollection();
      });
    });

    // Notas pessoais
    card.querySelector('.note-input').addEventListener('change', (e) => {
      item.note = e.target.value;
      saveCollection();
    });

    // Adicionar Tag
    const tagInput = card.querySelector('.tag-new-input');
    const addTag = () => {
      const t = tagInput.value.trim();
      if (!t) return;
      item.tags = item.tags || [];
      if (!item.tags.includes(t)) {
        item.tags.push(t);
        saveCollection();
        renderCollection();
      }
      tagInput.value = '';
    };
    card.querySelector('.add-tag-btn').addEventListener('click', addTag);
    tagInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addTag(); });

    // Remover Tag
    card.querySelectorAll('[data-remove-tag]').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.removeTag;
        item.tags = (item.tags || []).filter(x => x !== t);
        saveCollection();
        renderCollection();
      });
    });

    // Estado
    card.querySelector('.status-select').addEventListener('change', (e) => {
      item.status = e.target.value;
      saveCollection();
      renderCollection();
    });

    if (item.previewUrl) {
      card.querySelector('.play-btn').addEventListener('click', () => playPreview(item, filtered));
    }

    card.querySelector('.remove-btn').addEventListener('click', () => {
      collection = collection.filter(entry => entry.id !== item.id);
      saveCollection();
      renderCollection();
    });

    collectionGrid.appendChild(card);
  });
}

// --- Exportar / Importar JSON ---
exportJsonBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(collection, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `discoteca-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup JSON exportado!');
});

importJsonInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      if (!Array.isArray(imported)) throw new Error('Formato inválido');
      let added = 0;
      imported.forEach(item => {
        if (item && item.title && !isDuplicate(item)) {
          collection.push({
            ...item,
            id: String(item.id || Date.now() + Math.random()),
            tags: Array.isArray(item.tags) ? item.tags : [],
            rating: Number(item.rating || 0),
            note: item.note || '',
            status: item.status || 'Quero Ouvir'
          });
          added++;
        }
      });
      saveCollection();
      renderCollection();
      showToast(`Importação concluída: ${added} novo(s) item(ns) adicionado(s).`);
    } catch {
      showToast('Ficheiro JSON inválido.');
    }
    importJsonInput.value = '';
  };
  reader.readAsText(file);
});

// --- Eventos ---
searchBtn.addEventListener('click', performSearch);
searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') performSearch(); });
searchGenre.addEventListener('change', () => { if (searchInput.value.trim() || searchGenre.value) performSearch(); });

randomBtn.addEventListener('click', pickRandomSong);
filterInput.addEventListener('input', renderCollection);
filterStatus.addEventListener('change', renderCollection);
filterGenre.addEventListener('change', renderCollection);
filterTag.addEventListener('change', renderCollection);

// Inicialização
saveCollection();
renderRandomHistory();
