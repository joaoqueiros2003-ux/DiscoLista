'use strict';
const API = (() => {
  let seq = 0;

  function jsonp(url, ms = 10000) {
    return new Promise((ok, falha) => {
      const nome = `__jp${Date.now()}_${seq++}`;
      const s = document.createElement('script');
      const fim = () => {
        clearTimeout(t);
        s.remove();
        window[nome] = () => {}; // ignora respostas atrasadas
      };
      const t = setTimeout(() => { fim(); falha(new Error('tempo esgotado (JSONP)')); }, ms);
      window[nome] = dados => { fim(); ok(dados); };
      s.onerror = () => { fim(); falha(new Error('o pedido JSONP foi bloqueado ou não há rede')); };
      s.src = `${url}&callback=${nome}`;
      document.head.appendChild(s);
    });
  }

  async function obter(url) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e1) {
      const motivo = e1.name === 'AbortError' ? 'tempo esgotado' : e1.message;
      try {
        return await jsonp(url);
      } catch (e2) {
        const semRede = navigator.onLine === false ? ' Estás sem ligação à Internet.' : '';
        throw new Error(`fetch: ${motivo}; alternativa: ${e2.message}.${semRede}`);
      }
    } finally {
      clearTimeout(t);
    }
  }

  const https = u => (typeof u === 'string' ? u.replace(/^http:/, 'https:') : '');

  function normalizar(r) {
    const tipo = r.wrapperType === 'artist' ? 'artist' : r.wrapperType === 'collection' ? 'album' : 'song';
    const num = tipo === 'artist' ? r.artistId : tipo === 'album' ? r.collectionId : r.trackId;
    return {
      id: `${tipo}:${num}`, tipo,
      titulo: tipo === 'artist' ? r.artistName : tipo === 'album' ? r.collectionName : r.trackName,
      artista: r.artistName || '',
      ano: (r.releaseDate || '').slice(0, 4),
      genero: r.primaryGenreName || '',
      img: https(r.artworkUrl100).replace('100x100bb', '600x600bb'),
      preview: https(r.previewUrl),
      artistId: r.artistId || 0,
      albumId: r.collectionId || 0
    };
  }

  const itunes = async (caminho, params) => {
    const q = new URLSearchParams({ country: 'PT', lang: 'en_us', ...params });
    const dados = await obter(`https://itunes.apple.com/${caminho}?${q}`);
    return (dados.results || []).filter(r => r.artistName).map(normalizar);
  };

  return {
    // No iPhone, a Apple reencaminha /search com media=music para musics:// (app Música).
    // Por isso a pesquisa usa //search e só o entity, sem media.
    async procurar(term, entity, limit = 50) {
      const params = { term, entity, limit };
      try {
        return await itunes('/search', params); // //search
      } catch {
        try {
          return await itunes('search', params);
        } catch (e) {
          throw new Error(`${e.message} [api v3]`);
        }
      }
    },
    lookup: (id, entity) => itunes('lookup', { id, entity, limit: 200, media: 'music' }),
    async fotoArtista(nome) {
      const d = await jsonp(`https://api.deezer.com/search/artist?output=jsonp&limit=5&q=${encodeURIComponent(nome)}`, 4000);
      const simples = s => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
      const a = (d.data || []).find(x => simples(x.name) === simples(nome));
      return a ? https(a.picture_big || a.picture_medium) : '';
    }
  };
})();
