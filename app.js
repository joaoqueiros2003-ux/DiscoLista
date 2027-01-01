'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const norm = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const SEM_IMG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#393142"/><circle cx="50" cy="50" r="34" fill="#17131f"/><circle cx="50" cy="50" r="11" fill="#ffb000"/></svg>');
const SILENCIO = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
const ESTADOS = ['Quero Ouvir', 'Ouvido', 'Favorito'];
const TIPOS = { album: 'Álbum', song: 'Música', artist: 'Cantor / Banda' };

// Estilo: [padrão do género no iTunes, artistas de partida]
const ESTILOS = {
  'Rock': [/rock/, 'Queen,The Rolling Stones,Foo Fighters,U2,Pink Floyd,The Killers'],
  'Pop': [/pop/, 'Taylor Swift,Dua Lipa,Michael Jackson,Madonna,Harry Styles,ABBA'],
  'Alternative': [/altern/, 'Radiohead,Arctic Monkeys,The Cure,Pixies,Florence + The Machine'],
  'Hip-Hop/Rap': [/hip|rap/, 'Kendrick Lamar,Eminem,OutKast,Sam The Kid,Drake'],
  'Electronic': [/electr|dance/, 'Daft Punk,The Chemical Brothers,Moby,Kraftwerk,Justice'],
  'Jazz': [/jazz/, 'Miles Davis,John Coltrane,Ella Fitzgerald,Bill Evans,Chet Baker'],
  'Metal': [/metal/, 'Metallica,Iron Maiden,Black Sabbath,Megadeth,Slipknot'],
  'R&B/Soul': [/r&b|soul/, 'Marvin Gaye,Aretha Franklin,Stevie Wonder,SZA,Amy Winehouse'],
  'Classical': [/classic/, 'Ludovico Einaudi,Yo-Yo Ma,Maria João Pires,Lang Lang,Max Richter'],
  'Blues': [/blues/, 'B.B. King,Muddy Waters,Buddy Guy,John Lee Hooker,Etta James'],
  'Reggae': [/reggae/, 'Bob Marley,Peter Tosh,Jimmy Cliff,UB40,Steel Pulse'],
  'Folk': [/folk|singer/, 'Bob Dylan,Joan Baez,Nick Drake,Fleet Foxes,Simon & Garfunkel'],
  'Fado': [/fado/, 'Amália Rodrigues,Mariza,Carlos do Carmo,Ana Moura,Camané,Carminho'],
  'Portuguese': [/portug|fado/, 'Xutos & Pontapés,Rui Veloso,GNR,Ornatos Violeta,Sérgio Godinho,Capitão Fausto,The Gift']
};
const sementes = g => ESTILOS[g][1].split(',');
const doEstilo = (i, g) => !g || ESTILOS[g][0].test(i.genero.toLowerCase()) ||
  (g === 'Portuguese' && sementes(g).some(a => norm(i.artista).includes(norm(a))));
const baralhar = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);

function ler(chave) {
  try { const v = JSON.parse(localStorage.getItem(chave)); return Array.isArray(v) ? v : []; }
  catch { return []; }
}
function gravar(chave, v) {
  try { localStorage.setItem(chave, JSON.stringify(v)); }
  catch (e) { aviso(`Não foi possível gravar: ${e.message}`); }
}
// Valida dados vindos do localStorage ou de um ficheiro importado
function limpo(x) {
  if (!x || !x.id || !x.titulo || !TIPOS[x.tipo]) return null;
  const s = v => String(v ?? '');
  const url = v => (s(v).startsWith('https://') ? s(v) : '');
  return {
    id: s(x.id), tipo: x.tipo, titulo: s(x.titulo), artista: s(x.artista), ano: s(x.ano), genero: s(x.genero),
    img: url(x.img), preview: url(x.preview), artistId: Number(x.artistId) || 0, albumId: Number(x.albumId) || 0,
    estado: ESTADOS.includes(x.estado) ? x.estado : ESTADOS[0],
    estrelas: Math.min(5, Math.max(0, Number(x.estrelas) || 0)),
    notas: s(x.notas), tags: Array.isArray(x.tags) ? [...new Set(x.tags.map(s).filter(Boolean))] : []
  };
}
let colecao = ler('disc_colecao').map(limpo).filter(Boolean);
let historico = ler('disc_historico').map(limpo).filter(Boolean).slice(0, 12);
const registo = new Map();

const chaveDup = i => `${i.tipo}|${norm(i.titulo)}|${norm(i.artista)}`;
const duplicado = i => colecao.find(c => c.id === i.id || chaveDup(c) === chaveDup(i));

let tAviso;
function aviso(t) {
  $('#toast').textContent = t;
  clearTimeout(tAviso);
  tAviso = setTimeout(() => { $('#toast').textContent = ''; }, 3500);
}
function msg(sel, texto, erro) {
  $(sel).textContent = texto;
  $(sel).classList.toggle('erro', !!erro);
}

/* ---------- Cartões ---------- */
const imagem = i => `<img src="${esc(i.img || SEM_IMG)}" alt="${esc(i.titulo)}" loading="lazy" data-a="ver">`;
const botao = (a, t, extra = '') => `<button type="button" data-a="${a}" ${extra}>${t}</button>`;
const botaoGuardar = i => duplicado(i) ? botao('guardar', 'Guardado', 'disabled') : botao('guardar', 'Guardar');

function cartao(i, naLista) {
  registo.set(i.id, i);
  const extra = !naLista ? '' : `
    <div class="estrelas">${[1, 2, 3, 4, 5].map(n => botao('estrela', '★', `data-n="${n}" class="${n <= i.estrelas ? 'on' : ''}" aria-label="${n} estrelas"`)).join('')}</div>
    <select data-c="estado" aria-label="Estado">${ESTADOS.map(e => `<option${e === i.estado ? ' selected' : ''}>${e}</option>`).join('')}</select>
    <textarea data-c="notas" placeholder="Notas pessoais" aria-label="Notas pessoais">${esc(i.notas)}</textarea>
    <div class="tags">${i.tags.map(t => botao('semTag', `${esc(t)} ✕`, `class="tag" data-t="${esc(t)}" aria-label="Remover tag ${esc(t)}"`)).join('')}</div>
    <input data-c="tag" placeholder="Nova tag ou pasta (Enter)" aria-label="Nova tag">`;
  return `<article class="card" data-k="${esc(i.id)}">${imagem(i)}<div class="corpo">
    <small>${TIPOS[i.tipo]}</small>
    <button type="button" class="nome" data-a="ver">${esc(i.titulo)}</button>
    <span>${esc(i.artista)}</span>
    <small>${esc([i.ano, i.genero].filter(Boolean).join(', '))}</small>${extra}
    <div class="botoes">${botao('ouvir', 'Ouvir')}${botao('ver', 'Ver mais')}${naLista ? botao('remover', 'Remover') : botaoGuardar(i)}</div>
  </div></article>`;
}
const mostrar = (sel, itens, naLista) => { $(sel).innerHTML = itens.map(i => cartao(i, naLista)).join(''); };

/* ---------- Leitor ---------- */
const audio = $('#audio');
let fila = [], pos = -1, atual = null, desbloqueado = false, pedidoAudio = 0;

// O Safari do iOS só permite tocar após um gesto: ativa o leitor antes de esperar pela rede
function desbloquear() {
  if (desbloqueado) return;
  desbloqueado = true;
  audio.src = SILENCIO;
  audio.play().catch(() => {});
}
function tocar(item) {
  atual = item;
  desbloqueado = true;
  audio.src = item.preview;
  $('#pTitulo').textContent = item.titulo;
  $('#pArtista').textContent = item.artista;
  audio.play().catch(e => {
    if (e.name !== 'AbortError') aviso(`Carrega em reproduzir no leitor (${e.message})`);
  });
}
async function ouvir(item, contexto) {
  if (atual && atual.id === item.id) {
    if (audio.paused) audio.play().catch(e => aviso(e.message)); else audio.pause();
    return;
  }
  const pedido = ++pedidoAudio;
  desbloquear();
  try {
    if (item.preview) {
      fila = contexto.length ? contexto : [item];
    } else {
      if (item.tipo === 'song') return aviso('Esta música não tem excerto disponível.');
      aviso('A carregar excertos…');
      const id = item.tipo === 'album' ? item.albumId : item.artistId;
      fila = (await API.lookup(id, 'song')).filter(x => x.tipo === 'song' && x.preview);
      if (pedido !== pedidoAudio) return;
      if (!fila.length) return aviso('Não há excertos disponíveis.');
    }
    pos = Math.max(0, fila.findIndex(x => x.id === item.id));
    tocar(fila[pos]);
  } catch (e) { aviso(`Erro ao carregar o excerto: ${e.message}`); }
}
function seguinte() {
  if (!atual || !$('#continua').checked) return;
  for (let n = pos + 1; n < fila.length; n++) {
    if (fila[n].preview) { pos = n; return tocar(fila[n]); }
  }
}
audio.addEventListener('ended', seguinte);
audio.addEventListener('error', () => { if (atual) { aviso('Não foi possível reproduzir este excerto.'); seguinte(); } });
audio.addEventListener('play', () => $('#leitor').classList.add('tocar'));
audio.addEventListener('pause', () => $('#leitor').classList.remove('tocar'));

/* ---------- Pesquisa ---------- */
let nPesquisa = 0;
$('#form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const termo = $('#termo').value.trim(), tipo = $('#tipo').value, g = $('#genero').value;
  if (!termo && !g) return msg('#msg', 'Escreve um nome ou escolhe um estilo.', true);
  const n = ++nPesquisa;
  msg('#msg', 'A pesquisar…');
  $('#resultados').innerHTML = '';
  try {
    let itens;
    if (termo) itens = await API.procurar(termo, tipo, g ? 100 : 40);
    else {
      const res = await Promise.allSettled(baralhar(sementes(g)).slice(0, 4)
        .map(a => API.procurar(a, tipo, tipo === 'musicArtist' ? 1 : 10)));
      if (res.every(r => r.status === 'rejected')) throw res[0].reason;
      itens = res.flatMap(r => r.value || []);
    }
    if (n !== nPesquisa) return;
    itens = [...new Map(itens.filter(i => doEstilo(i, g)).map(i => [i.id, i])).values()]
      .slice(0, tipo === 'musicArtist' ? 12 : 40);
    mostrar('#resultados', itens);
    msg('#msg', itens.length ? `${itens.length} resultados.` : 'Sem resultados. Tenta outro nome ou retira o filtro de estilo.');
    if (tipo === 'musicArtist') fotos(itens, n);
  } catch (e) {
    if (n === nPesquisa) msg('#msg', `A pesquisa falhou. Motivo: ${e.message}`, true);
  }
});
function fotos(itens, n) {
  itens.forEach(async i => {
    try {
      const url = await API.fotoArtista(i.titulo);
      if (!url || n !== nPesquisa) return;
      i.img = url;
      document.querySelectorAll('.card').forEach(c => { if (c.dataset.k === i.id) c.querySelector('img').src = url; });
      const guardado = duplicado(i);
      if (guardado) { guardado.img = url; gravar('disc_colecao', colecao); }
    } catch { /* a Deezer é opcional: mantém a imagem genérica */ }
  });
}

/* ---------- Randomizador ---------- */
$('#sortear').addEventListener('click', async () => {
  const b = $('#sortear');
  desbloquear();
  b.disabled = true;
  msg('#msgR', 'A sortear…');
  const g = $('#generoR').value || baralhar(Object.keys(ESTILOS))[0];
  try {
    let escolha, erro;
    for (const artista of baralhar(sementes(g)).slice(0, 4)) {
      try {
        const livres = (await API.procurar(artista, 'song', 100))
          .filter(i => i.preview && doEstilo(i, g) && !duplicado(i));
        const novas = livres.filter(i => !historico.some(h => h.id === i.id));
        escolha = baralhar(novas.length ? novas : livres)[0];
        if (escolha) break;
      } catch (e) { erro = e; }
    }
    if (!escolha) throw erro || new Error('não há músicas novas com excerto neste estilo. Tenta outro.');
    historico = [limpo(escolha), ...historico.filter(h => h.id !== escolha.id)].slice(0, 12);
    gravar('disc_historico', historico);
    mostrar('#sorteio', [escolha]);
    verHistorico();
    msg('#msgR', `Saiu uma música de ${g}. Carrega em Ouvir.`);
  } catch (e) { msg('#msgR', `Não foi possível sortear: ${e.message}`, true); }
  b.disabled = false;
});
function verHistorico() {
  mostrar('#historico', historico);
  if (!historico.length) $('#historico').textContent = 'Ainda não sorteaste nenhuma música.';
  $('#limpar').disabled = !historico.length;
}
$('#limpar').addEventListener('click', () => { historico = []; gravar('disc_historico', historico); verHistorico(); });

/* ---------- A Minha Lista ---------- */
const maisComum = v => {
  const c = {};
  v.filter(Boolean).forEach(x => { c[x] = (c[x] || 0) + 1; });
  return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 'Sem dados';
};
function verLista() {
  const dados = [
    ['Total guardado', colecao.length],
    ['Favoritos', colecao.filter(i => i.estado === 'Favorito').length],
    ['Estilo dominante', maisComum(colecao.map(i => i.genero))],
    ['Década mais guardada', maisComum(colecao.map(i => i.ano && `${i.ano.slice(0, 3)}0`))]
  ];
  $('#stats').innerHTML = dados.map(([t, v]) => `<div>${t}<strong>${esc(v)}</strong></div>`).join('');
  const tags = [...new Set(colecao.flatMap(i => i.tags))].sort((a, b) => a.localeCompare(b, 'pt'));
  const escolhida = tags.includes($('#fTag').value) ? $('#fTag').value : '';
  $('#fTag').innerHTML = '<option value="">Todas as tags</option>' + tags.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  $('#fTag').value = escolhida;
  const q = norm($('#fTexto').value), e = $('#fEstado').value, g = $('#fGenero').value;
  const itens = colecao.filter(i => (!q || norm(`${i.titulo} ${i.artista} ${i.notas}`).includes(q)) &&
    (!e || i.estado === e) && doEstilo(i, g) && (!escolhida || i.tags.includes(escolhida)));
  mostrar('#colecao', itens, true);
  msg('#msgL', itens.length ? '' : colecao.length ? 'Nada corresponde a estes filtros.' : 'A tua lista está vazia. Guarda algo a partir da pesquisa.');
}
const persistir = () => { gravar('disc_colecao', colecao); verLista(); };

function guardar(item) {
  if (duplicado(item)) return aviso('Já está na tua lista.');
  colecao.unshift(limpo({ ...item, estado: ESTADOS[0], estrelas: 0, notas: '', tags: [] }));
  persistir();
  aviso(`Guardado: ${item.titulo}`);
}

$('#exportar').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(colecao, null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'discoteca.json' });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
$('#importar').addEventListener('click', () => $('#ficheiro').click());
$('#ficheiro').addEventListener('change', async ev => {
  const f = ev.target.files[0];
  if (!f) return;
  try {
    const dados = JSON.parse(await f.text());
    if (!Array.isArray(dados)) throw new Error('o ficheiro não contém uma lista');
    let novos = 0;
    dados.map(limpo).filter(Boolean).forEach(i => { if (!duplicado(i)) { colecao.push(i); novos++; } });
    persistir();
    aviso(`${novos} itens importados; ${dados.length - novos} repetidos ou inválidos ignorados.`);
  } catch (e) { aviso(`Importação falhou: ${e.message}`); }
  ev.target.value = '';
});

/* ---------- Modal ---------- */
let nModal = 0, focoAnterior;
async function abrir(item) {
  const n = ++nModal;
  const eArtista = item.tipo === 'artist';
  if ($('#modal').hidden) focoAnterior = document.activeElement;
  $('#modal').hidden = false;
  $('#mTitulo').textContent = eArtista ? item.titulo : item.tipo === 'album' ? item.titulo : `Álbum de “${item.titulo}”`;
  $('#mCorpo').innerHTML = '';
  $('#fechar').focus();
  msg('#mMsg', 'A carregar…');
  try {
    const id = eArtista ? item.artistId : item.albumId;
    if (!id) throw new Error('este item não tem identificador do iTunes');
    const itens = (await API.lookup(id, eArtista ? 'album' : 'song')).filter(x => x.tipo === (eArtista ? 'album' : 'song'));
    if (n !== nModal) return;
    itens.forEach(i => registo.set(i.id, i));
    $('#mCorpo').className = eArtista ? 'grelha fila' : 'fila';
    if (eArtista) mostrar('#mCorpo', itens.sort((a, b) => b.ano.localeCompare(a.ano)));
    else {
      const album = itens[0] && limpo({ ...itens[0], id: `album:${id}`, tipo: 'album', preview: '' });
      if (album) album.titulo = (await API.lookup(id, 'album')).find(x => x.tipo === 'album')?.titulo || item.titulo;
      if (n !== nModal) return;
      if (album) { registo.set(album.id, album); $('#mTitulo').textContent = album.titulo; }
      $('#mCorpo').innerHTML = (album ? `<div class="faixa" data-k="${esc(album.id)}"><span>${esc(album.artista)}</span>${botaoGuardar(album)}</div>` : '') +
        itens.map((i, k) => `<div class="faixa" data-k="${esc(i.id)}"><span>${k + 1}. ${esc(i.titulo)}</span>${i.preview ? botao('ouvir', 'Ouvir') : ''}${botaoGuardar(i)}</div>`).join('');
    }
    msg('#mMsg', itens.length ? '' : 'Não foram encontrados conteúdos.');
  } catch (e) {
    if (n === nModal) msg('#mMsg', `Não foi possível carregar. Motivo: ${e.message}`, true);
  }
}
function fechar() {
  nModal++;
  $('#modal').hidden = true;
  focoAnterior?.focus();
}
$('#fechar').addEventListener('click', fechar);
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') fechar(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) fechar(); });

/* ---------- Eventos gerais ---------- */
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-a]');
  const caixa = el?.closest('[data-k]');
  if (!caixa || el.disabled) return;
  const id = caixa.dataset.k;
  const meu = colecao.find(c => c.id === id);
  const item = (caixa.closest('#colecao') && meu) || registo.get(id);
  const a = el.dataset.a;
  if (a === 'ouvir') {
    const vizinhos = [...(caixa.closest('.fila')?.querySelectorAll('[data-k]') || [])]
      .map(c => registo.get(c.dataset.k)).filter(x => x && x.tipo === 'song');
    ouvir(item, vizinhos);
  } else if (a === 'ver') abrir(item);
  else if (a === 'guardar') {
    guardar(item);
    el.textContent = 'Guardado';
    el.disabled = true;
  } else if (meu) {
    if (a === 'remover') {
      if (!confirm(`Remover “${meu.titulo}” da lista?`)) return;
      colecao = colecao.filter(c => c !== meu);
      // volta a ativar os botões Guardar deste item
      document.querySelectorAll('[data-k] [data-a="guardar"]').forEach(b => {
        const i = registo.get(b.closest('[data-k]').dataset.k);
        if (i && !duplicado(i)) { b.disabled = false; b.textContent = 'Guardar'; }
      });
    }
    if (a === 'estrela') meu.estrelas = meu.estrelas === +el.dataset.n ? 0 : +el.dataset.n;
    if (a === 'semTag') meu.tags = meu.tags.filter(t => t !== el.dataset.t);
    persistir();
  }
});
const doCartao = el => colecao.find(c => c.id === el.closest('#colecao [data-k]')?.dataset.k);
$('#colecao').addEventListener('input', e => {
  const i = doCartao(e.target);
  if (i && e.target.dataset.c === 'notas') { i.notas = e.target.value; gravar('disc_colecao', colecao); }
});
$('#colecao').addEventListener('change', e => {
  const i = doCartao(e.target);
  if (i && e.target.dataset.c === 'estado') { i.estado = e.target.value; persistir(); }
});
$('#colecao').addEventListener('keydown', e => {
  const i = doCartao(e.target), t = e.target.value.trim();
  if (e.key !== 'Enter' || e.target.dataset.c !== 'tag' || !i || !t) return;
  e.preventDefault();
  if (!i.tags.some(x => norm(x) === norm(t))) i.tags.push(t);
  persistir();
});
// Enter nem sempre existe no teclado móvel: guarda a tag ao sair do campo
$('#colecao').addEventListener('focusout', e => {
  const i = doCartao(e.target), t = e.target.value?.trim();
  if (e.target.dataset.c !== 'tag' || !e.target.isConnected || !i || !t) return;
  if (!i.tags.some(x => norm(x) === norm(t))) i.tags.push(t);
  setTimeout(persistir, 200);
});
document.querySelector('nav').addEventListener('click', e => {
  const t = e.target.dataset.tab;
  if (!t) return;
  document.querySelectorAll('nav button, .tab').forEach(x => x.classList.toggle('ativo', (x.dataset.tab || x.id) === t));
  if (t === 'lista') verLista();
});
['#fTexto', '#fEstado', '#fGenero', '#fTag'].forEach(s => $(s).addEventListener('input', verLista));

document.querySelectorAll('.gen').forEach(s => {
  s.innerHTML = '<option value="">Todos os estilos</option>' + Object.keys(ESTILOS).map(g => `<option>${g}</option>`).join('');
});
verLista();
verHistorico();
