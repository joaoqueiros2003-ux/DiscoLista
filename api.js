const RANDOM_SEEDS = {
    'Rock': ['queen', 'radiohead', 'arctic monkeys', 'foo fighters', 'nirvana'],
    'Pop': ['dua lipa', 'daft punk', 'coldplay', 'billie eilish', 'madonna'],
    'Alternative': ['tame impala', 'the smiths', 'pixies', 'interpol', 'muse'],
    'Hip-Hop/Rap': ['kendrick lamar', 'mf doom', 'nas', 'wu-tang clan', 'tyler the creator'],
    'Electronic': ['boards of canada', 'aphex twin', 'justice', 'chemical brothers', 'burial'],
    'Jazz': ['miles davis', 'john coltrane', 'nina simone', 'herbie hancock', 'chet baker'],
    'Metal': ['metallica', 'black sabbath', 'tool', 'gojira', 'iron maiden'],
    'R&B/Soul': ['stevie wonder', 'marvin gaye', 'frank ocean', 'erykah badu', 'sade'],
    'Classical': ['chopin', 'debussy', 'vivaldi', 'bach', 'ravel'],
    'Blues': ['b.b. king', 'muddy waters', 'srv', 'john lee hooker', 'gary clark jr'],
    'Reggae': ['bob marley', 'peter tosh', 'damian marley', 'toots and the maytals', 'chronixx'],
    'Folk': ['nick drake', 'fleet foxes', 'bon iver', 'elliott smith', 'joni mitchell'],
    'Fado': ['amalia rodrigues', 'mariza', 'carminho', 'carlos paredes', 'ana moura'],
    'Portuguese': ['ornatos violeta', 'xutos e pontapes', 'jorge palma', 'capicua', 'deolinda']
  };
  
  function itunesJsonp(endpoint, params) {
    return new Promise((resolve, reject) => {
      const callbackName = 'itunesCb_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
      const script = document.createElement('script');
  
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error('Tempo limite excedido ao contactar o iTunes.'));
      }, 9000);
  
      function cleanup() {
        clearTimeout(timeout);
        delete window[callbackName];
        if (script.parentNode) script.parentNode.removeChild(script);
      }
  
      window[callbackName] = (data) => {
        cleanup();
        resolve(data.results || []);
      };
  
      script.onerror = () => {
        cleanup();
        reject(new Error('Não foi possível conectar ao iTunes.'));
      };
  
      const query = new URLSearchParams({ ...params, callback: callbackName });
      script.src = `https://itunes.apple.com/${endpoint}?${query.toString()}`;
      document.body.appendChild(script);
    });
  }
  
  function fetchArtistPhoto(artistName) {
    return new Promise((resolve) => {
      const callbackName = 'deezerCb_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
      const script = document.createElement('script');
  
      const timeout = setTimeout(() => {
        cleanup();
        resolve('');
      }, 5000);
  
      function cleanup() {
        clearTimeout(timeout);
        delete window[callbackName];
        if (script.parentNode) script.parentNode.removeChild(script);
      }
  
      window[callbackName] = (data) => {
        cleanup();
        const first = data?.data?.[0];
        resolve(first?.picture_big || first?.picture_medium || '');
      };
  
      script.onerror = () => {
        cleanup();
        resolve('');
      };
  
      script.src = `https://api.deezer.com/search/artist?q=${encodeURIComponent(artistName)}&output=jsonp&callback=${callbackName}`;
      document.body.appendChild(script);
    });
  }
  
  function mapItunesItem(item, entity) {
    const isSong = entity === 'song';
    const isArtist = entity === 'musicArtist';
  
    let id = '';
    let type = 'Álbum';
    let title = 'Sem título';
  
    if (isSong) {
      id = String(item.trackId || '');
      type = 'Música';
      title = item.trackName || 'Sem título';
    } else if (isArtist) {
      id = String(item.artistId || '');
      type = 'Artista / Banda';
      title = item.artistName || 'Artista desconhecido';
    } else {
      id = String(item.collectionId || '');
      type = 'Álbum';
      title = item.collectionName || 'Sem título';
    }
  
    return {
      id,
      type,
      entityType: entity,
      title,
      artist: isArtist ? (item.primaryGenreName || 'Artista') : (item.artistName || 'Artista desconhecido'),
      year: item.releaseDate ? item.releaseDate.slice(0, 4) : '',
      genre: item.primaryGenreName || '',
      cover: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : '',
      previewUrl: item.previewUrl || ''
    };
  }
  
  async function searchMusicAPI(term, entity = 'album', genre = '', limit = 30) {
    const queryTerm = (term && term.trim()) || genre || 'music';
    const raw = await itunesJsonp('search', {
      term: queryTerm,
      media: 'music',
      entity,
      limit: String(limit),
      country: 'PT'
    });
  
    let mapped = raw
      .map(item => mapItunesItem(item, entity))
      .filter(item => item.id);
  
    if (genre) {
      const gLower = genre.toLowerCase();
      const filtered = mapped.filter(item => item.genre.toLowerCase().includes(gLower));
      if (filtered.length > 0) mapped = filtered;
    }
  
    if (entity === 'musicArtist') {
      await Promise.all(
        mapped.map(async (item) => {
          const photo = await fetchArtistPhoto(item.title);
          if (photo) item.cover = photo;
        })
      );
    }
  
    return mapped;
  }
  
  async function fetchRandomSongsByGenre(genre = '') {
    const allGenres = Object.keys(RANDOM_SEEDS);
    const chosenGenre = genre && RANDOM_SEEDS[genre]
      ? genre
      : allGenres[Math.floor(Math.random() * allGenres.length)];
  
    const seeds = RANDOM_SEEDS[chosenGenre];
    const seed = seeds[Math.floor(Math.random() * seeds.length)];
  
    const raw = await itunesJsonp('search', {
      term: seed,
      media: 'music',
      entity: 'song',
      limit: '50',
      country: 'PT'
    });
  
    return raw
      .map(item => mapItunesItem(item, 'song'))
      .filter(item => item.id && item.previewUrl);
  }
  
  /**
   * Obtém detalhes de um álbum (lista de faixas) ou de um artista (álbuns).
   */
  async function lookupItemDetails(item) {
    if (item.entityType === 'album' || item.type === 'Álbum') {
      const raw = await itunesJsonp('lookup', {
        id: item.id,
        entity: 'song',
        country: 'PT'
      });
      return raw
        .filter(r => r.wrapperType === 'track')
        .map(r => mapItunesItem(r, 'song'));
    }
  
    if (item.entityType === 'musicArtist' || item.type === 'Artista / Banda') {
      const raw = await itunesJsonp('lookup', {
        id: item.id,
        entity: 'album',
        limit: '20',
        country: 'PT'
      });
      return raw
        .filter(r => r.wrapperType === 'collection')
        .map(r => mapItunesItem(r, 'album'));
    }
  
    return [];
  }