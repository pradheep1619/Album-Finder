import { useState, useRef, useEffect } from 'react';
import './App.css';

const FAVORITES_KEY = 'album-finder-favorites';

function HeartIcon({ filled }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 21s-7-4.6-9.5-9C0.6 8.6 2.4 4.5 6.2 4.5c2.1 0 3.8 1.2 5.8 3.4 2-2.2 3.7-3.4 5.8-3.4 3.8 0 5.6 4.1 3.7 7.5C19 16.4 12 21 12 21z" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
    </svg>
  );
}

// Turns milliseconds into m:ss, for example 200000 becomes 3:20.
function formatDuration(ms) {
  if (!ms) return '';
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

// Makes song names easy to compare: lowercase, no brackets, no punctuation.
function normalizeTitle(title) {
  const text = (title || '').toLowerCase();
  const withoutBrackets = text.replace(/\(.*?\)|\[.*?\]/g, '');
  const cleaned = withoutBrackets.replace(/[^\p{L}\p{N}]/gu, '');
  return cleaned || text.replace(/[^\p{L}\p{N}]/gu, '');
}

// Same idea for artist names.
function normalizeName(name) {
  return (name || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}
// Finds a preview for a song. Tries an exact match first, then a safer
// partial match, for example "stargirl" and "stargirlinterlude".
function findPreview(title, previews) {
  const key = normalizeTitle(title);

  if (previews[key]) return previews[key];

  for (const [name, url] of Object.entries(previews)) {
    const shorter = Math.min(name.length, key.length);

    if (
      shorter >= 5 &&
      (name.startsWith(key) || key.startsWith(name))
    ) {
      return url;
    }
  }

  return undefined;
}

// One album card. Clicking the card opens the details popup.
function AlbumCard({ album, isFavorite, onToggleFavorite, onOpen }) {
  return (
    <div
      className="album-card"
      onClick={() => onOpen(album)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) {
          onOpen(album);
        }
      }}
      tabIndex={0}
    >
      <img
        src={album.image}
        alt={album.name}
        onError={(event) => {
          event.currentTarget.src =
            'https://placehold.co/500x500/1d1d29/bd91ff?text=No+Cover';
        }}
      />

      <div className="album-info">
        <div className="album-title-row">
          <h3>{album.name}</h3>

          <button
            type="button"
            className={`favorite-button ${isFavorite ? 'active' : ''}`}
            onClick={(event) => {
              event.stopPropagation();
              onToggleFavorite(album);
            }}
            aria-label={
              isFavorite ? 'Remove from favorites' : 'Add to favorites'
            }
            aria-pressed={isFavorite}
          >
            <HeartIcon filled={isFavorite} />
          </button>
        </div>

        <p>{album.artist}</p>
        {album.year && <span>{album.year}</span>}
      </div>
    </div>
  );
}

function App() {
  const albums = [
    {
      id: 1,
      name: 'After Hours',
      artist: 'The Weeknd',
      year: '2020',
      image: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=500',
    },
    {
      id: 2,
      name: 'Midnights',
      artist: 'Taylor Swift',
      year: '2022',
      image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=500',
    },
    {
      id: 3,
      name: 'DAMN.',
      artist: 'Kendrick Lamar',
      year: '2017',
      image: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=500',
    },
    {
      id: 4,
      name: 'Starboy',
      artist: 'The Weeknd',
      year: '2016',
      image: 'https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=500',
    },
  ];

  const [searchTerm, setSearchTerm] = useState('');
  const [artistFilter, setArtistFilter] = useState('');
  const [searchType, setSearchType] = useState('album');
  const [searchResults, setSearchResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Album details popup
  const [selectedAlbum, setSelectedAlbum] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [tracksLoading, setTracksLoading] = useState(false);
  const [tracksError, setTracksError] = useState('');

  // Song previews (30 seconds, from the iTunes Search API)
  const [previews, setPreviews] = useState({});
  const [previewsLoading, setPreviewsLoading] = useState(false);
  const [playingUrl, setPlayingUrl] = useState(null);
  const audioRef = useRef(null);

  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // If saving fails, the app still works.
    }
  }, [favorites]);

  const lastRequestTime = useRef(0);
  const trackRequestId = useRef(0);

  // Close the popup with Escape, and stop the page scrolling behind it.
  useEffect(() => {
    if (!selectedAlbum) return;

    function handleKey(event) {
      if (event.key === 'Escape') closeAlbum();
    }

    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [selectedAlbum]);

  // Stop any sound if the whole app is closed.
  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  function isFavorite(id) {
    return favorites.some((item) => item.id === id);
  }

  function toggleFavorite(album) {
    setFavorites((current) =>
      current.some((item) => item.id === album.id)
        ? current.filter((item) => item.id !== album.id)
        : [...current, album]
    );
  }

  function stopAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingUrl(null);
  }

  // Play a preview, pause it, or switch to a different one.
  function togglePreview(url) {
    if (playingUrl === url) {
      stopAudio();
      return;
    }

    stopAudio();

    const audio = new Audio(url);
    audioRef.current = audio;

    audio.addEventListener('ended', () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
        setPlayingUrl(null);
      }
    });

    audio.play().catch(() => {
      if (audioRef.current === audio) {
        audioRef.current = null;
        setPlayingUrl(null);
      }
    });

    setPlayingUrl(url);
  }

  // MusicBrainz allows one request per second.
  async function waitForRateLimit() {
    const elapsed = Date.now() - lastRequestTime.current;

    if (elapsed < 1100) {
      await new Promise((resolve) => setTimeout(resolve, 1100 - elapsed));
    }
  }

  // Find 30-second previews on iTunes and match them to our songs by title.
  // Previews are optional, so any failure here is ignored quietly.
  async function loadPreviews(album, requestId) {
    setPreviewsLoading(true);

    try {
      const searchResponse = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(
          `${album.artist} ${album.name}`
        )}&entity=album&limit=5`
      );

      if (!searchResponse.ok) throw new Error('iTunes search failed');

      const searchData = await searchResponse.json();
      const artistKey = normalizeName(album.artist);

      // Only accept an album by the same artist, so we never play a wrong song.
      const match = (searchData.results || []).find((item) => {
        const itemArtist = normalizeName(item.artistName);
        return (
          itemArtist &&
          (itemArtist.includes(artistKey) || artistKey.includes(itemArtist))
        );
      });

      if (!match) return;

      const lookupResponse = await fetch(
        `https://itunes.apple.com/lookup?id=${match.collectionId}&entity=song&limit=200`
      );

      if (!lookupResponse.ok) throw new Error('iTunes lookup failed');

      const lookupData = await lookupResponse.json();
      const previewMap = {};

      for (const item of lookupData.results || []) {
        if (item.wrapperType === 'track' && item.previewUrl) {
          const key = normalizeTitle(item.trackName);

          if (key && !previewMap[key]) {
            previewMap[key] = item.previewUrl;
          }
        }
      }

      if (requestId === trackRequestId.current) {
        setPreviews(previewMap);
      }
    } catch {
      // No previews: the track list still works without them.
    } finally {
      if (requestId === trackRequestId.current) {
        setPreviewsLoading(false);
      }
    }
  }

  async function openAlbum(album) {
    stopAudio();
    setSelectedAlbum(album);
    setTracks([]);
    setTracksError('');
    setPreviews({});
    setPreviewsLoading(false);

    // The four featured sample albums are not in MusicBrainz.
    // Their ids are numbers, while real MusicBrainz ids are text.
    if (typeof album.id !== 'string') {
      setTracksLoading(false);
      return;
    }

    trackRequestId.current += 1;
    const thisRequest = trackRequestId.current;

    setTracksLoading(true);

    try {
      await waitForRateLimit();

      const response = await fetch(
        `/musicbrainz/release/${album.id}?inc=recordings&fmt=json`
      );

      lastRequestTime.current = Date.now();

      if (!response.ok) {
        throw new Error(`Status ${response.status}`);
      }

      const data = await response.json();

      const trackList = (data.media || []).flatMap((disc) => disc.tracks || []);

      if (thisRequest === trackRequestId.current) {
        setTracks(trackList);

        // Look for previews in the background. We do not wait for them.
        if (trackList.length > 0) {
          loadPreviews(album, thisRequest);
        }
      }
    } catch (err) {
      if (thisRequest === trackRequestId.current) {
        setTracksError(
          `Could not load the track list (${err.message}). Try again.`
        );
      }
    } finally {
      if (thisRequest === trackRequestId.current) {
        setTracksLoading(false);
      }
    }
  }

  function closeAlbum() {
    trackRequestId.current += 1;
    stopAudio();
    setSelectedAlbum(null);
    setTracks([]);
    setTracksLoading(false);
    setTracksError('');
    setPreviews({});
    setPreviewsLoading(false);
  }

  async function handleSearch(event) {
    event.preventDefault();

    const searchQuery = searchTerm.trim();

    if (!searchQuery) {
      setError('Please enter an album or artist name.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await waitForRateLimit();

      const safeQuery = searchQuery.replace(/["\\]/g, '');
      const safeArtist = artistFilter.replace(/["\\]/g, '').trim();

      let query;

            if (searchType === 'album') {
        query = `release:"${safeQuery}" AND status:official`;

        if (safeArtist) {
          query += ` AND artist:"${safeArtist}"`;
        }
      } else if (searchType === 'song') {
        query = `recording:"${safeQuery}" AND status:official`;

        if (safeArtist) {
          query += ` AND artist:"${safeArtist}"`;
        }
      } else {
        query = `artist:"${safeQuery}" AND status:official`;
      }

      const response = await fetch(
        `/musicbrainz/release?query=${encodeURIComponent(query)}&fmt=json&limit=40`
      );

      lastRequestTime.current = Date.now();

      if (!response.ok) {
        throw new Error(
          `MusicBrainz returned an error (status ${response.status}). Wait a moment and try again.`
        );
      }

      const data = await response.json();

      const results = (data.releases || []).map((release) => {
             const credits = release['artist-credit'] || [];
     const artist =
       credits
         .map((item, index) => {
           const name = item.name || item.artist?.name || '';
           if (!name) return '';
           const isLast = index === credits.length - 1;
           const join = item.joinphrase || (isLast ? '' : ', ');
           return `${name}${join}`;
         })
         .join('')
         .trim() || 'Unknown Artist';

        const groupId = release['release-group']?.id;

        return {
          id: release.id,
          name: release.title,
          artist: artist,
          year: release.date || '',
          image: groupId
            ? `https://coverartarchive.org/release-group/${groupId}/front-250`
            : 'https://placehold.co/500x500/1d1d29/bd91ff?text=No+Cover',
        };
      });

      const uniqueResults = [];
      const seen = new Set();

      for (const item of results) {
        const key = `${item.name.toLowerCase()}|${item.artist.toLowerCase()}`;

        if (!seen.has(key)) {
          seen.add(key);
          uniqueResults.push(item);
        }
      }

      setSearchResults(uniqueResults);

      if (uniqueResults.length === 0) {
        setError('No results found. Try another album, song, or artist.');
      }
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function clearSearch() {
    setSearchTerm('');
    setArtistFilter('');
    setSearchResults(null);
    setError('');
  }

  const displayedAlbums = searchResults ?? albums;

  return (
    <div className="app">
      <nav className="navbar">
        <h2 className="logo">♫ Album Finder</h2>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#albums">Explore</a>
          <a href="#favorites">Favorites ({favorites.length})</a>
        </div>
      </nav>

      <main>
        <section className="hero" id="home">
          <p className="tagline">YOUR MUSIC DISCOVERY SPACE</p>

          <h1>
            Discover Music.
            <br />
            <span>Find Your Sound.</span>
          </h1>

          <p className="hero-description">
            Explore albums, discover artists and find your next
            favorite soundtrack.
          </p>

          <form className="search-box" onSubmit={handleSearch}>
                        <select
              value={searchType}
              onChange={(event) => setSearchType(event.target.value)}
              className="search-select"
            >
              <option value="album">Album</option>
              <option value="song">Song</option>
              <option value="artist">Artist</option>
            </select>

            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={
                searchType === 'album'
                  ? 'Enter album name...'
                  : searchType === 'song'
                    ? 'Enter song name...'
                    : 'Enter artist name...'
              }
            />

            {searchType !== 'artist' && (
              <input
                type="text"
                value={artistFilter}
                onChange={(event) => setArtistFilter(event.target.value)}
                placeholder="Artist (optional)"
                className="artist-input"
              />
            )}

            <button type="submit" disabled={loading}>
              {loading ? 'Searching...' : 'Search'}
            </button>
          </form>

          {searchResults !== null && (
            <button className="clear-button" onClick={clearSearch}>
              Clear Search
            </button>
          )}

          {error && <p className="error-message">{error}</p>}
        </section>

        <section className="albums-section" id="albums">
          <div className="section-heading">
            <p className="tagline">
              {searchResults !== null
                ? 'MUSICBRAINZ SEARCH RESULTS'
                : 'EXPLORE YOUR NEXT FAVORITE'}
            </p>

            <h2>
              {searchResults !== null ? 'Search Results' : 'Featured Albums'}
            </h2>
          </div>

          {loading && <p className="status-message">Finding albums...</p>}

          {!loading && displayedAlbums.length > 0 && (
            <div className="album-grid">
              {displayedAlbums.map((album) => (
                <AlbumCard
                  key={album.id}
                  album={album}
                  isFavorite={isFavorite(album.id)}
                  onToggleFavorite={toggleFavorite}
                  onOpen={openAlbum}
                />
              ))}
            </div>
          )}
        </section>

        <section className="albums-section" id="favorites">
          <div className="section-heading">
            <p className="tagline">YOUR SAVED ALBUMS</p>
            <h2>Your Music Collection</h2>
          </div>

          {favorites.length === 0 ? (
            <p className="status-message">
              Tap the heart on any album to save it here.
            </p>
          ) : (
            <div className="album-grid">
              {favorites.map((album) => (
                <AlbumCard
                  key={album.id}
                  album={album}
                  isFavorite={true}
                  onToggleFavorite={toggleFavorite}
                  onOpen={openAlbum}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      <footer>
        <p>© 2026 Album Finder | Discover Music Your Way</p>
      </footer>

      {selectedAlbum && (
        <div
          className="modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeAlbum();
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedAlbum.name} details`}
          >
            <button
              type="button"
              className="modal-close"
              onClick={closeAlbum}
              aria-label="Close details"
            >
              ✕
            </button>

            <img
              className="modal-cover"
              src={selectedAlbum.image.replace('front-250', 'front-500')}
              alt={selectedAlbum.name}
              onError={(event) => {
                event.currentTarget.src =
                  'https://placehold.co/500x500/1d1d29/bd91ff?text=No+Cover';
              }}
            />

            <div className="modal-body">
              <div className="modal-title-row">
                <div>
                  <h2>{selectedAlbum.name}</h2>
                  <p className="modal-artist">{selectedAlbum.artist}</p>
                  {selectedAlbum.year && (
                    <span className="modal-year">{selectedAlbum.year}</span>
                  )}
                </div>

                <button
                  type="button"
                  className={`favorite-button ${
                    isFavorite(selectedAlbum.id) ? 'active' : ''
                  }`}
                  onClick={() => toggleFavorite(selectedAlbum)}
                  aria-label={
                    isFavorite(selectedAlbum.id)
                      ? 'Remove from favorites'
                      : 'Add to favorites'
                  }
                  aria-pressed={isFavorite(selectedAlbum.id)}
                >
                  <HeartIcon filled={isFavorite(selectedAlbum.id)} />
                </button>
              </div>

              <h3 className="modal-subheading">Track list</h3>

              {tracksLoading && (
                <p className="modal-message">Loading tracks...</p>
              )}

              {!tracksLoading && tracksError && (
                <>
                  <p className="modal-message modal-error">{tracksError}</p>
                  <button
                    type="button"
                    className="retry-button"
                    onClick={() => openAlbum(selectedAlbum)}
                  >
                    Try again
                  </button>
                </>
              )}

              {!tracksLoading &&
                !tracksError &&
                typeof selectedAlbum.id !== 'string' && (
                  <p className="modal-message">
                    Track lists are available for albums found through search.
                  </p>
                )}

              {!tracksLoading &&
                !tracksError &&
                typeof selectedAlbum.id === 'string' &&
                tracks.length === 0 && (
                  <p className="modal-message">
                    No track list is available for this album.
                  </p>
                )}

              {tracks.length > 0 && (
                <>
                  {previewsLoading && (
                    <p className="modal-message preview-note">
                      Looking for song previews...
                    </p>
                  )}

                  {!previewsLoading && Object.keys(previews).length > 0 && (
                    <p className="modal-message preview-note">
                      Tap a play button to hear a 30-second preview.
                    </p>
                  )}

                  {!previewsLoading && Object.keys(previews).length === 0 && (
                    <p className="modal-message preview-note">
                      No previews found for this album.
                    </p>
                  )}

                  <ol className="track-list">
                    {tracks.map((track, index) => {
                      const previewUrl = findPreview(track.title, previews);
                      const isPlaying = previewUrl && playingUrl === previewUrl;

                      return (
                        <li key={track.id || index}>
                          <span className="track-number">{index + 1}</span>

                          {previewUrl ? (
                            <button
                              type="button"
                              className={`play-button ${
                                isPlaying ? 'playing' : ''
                              }`}
                              onClick={() => togglePreview(previewUrl)}
                              aria-label={
                                isPlaying
                                  ? `Pause ${track.title}`
                                  : `Play preview of ${track.title}`
                              }
                            >
                              {isPlaying ? <PauseIcon /> : <PlayIcon />}
                            </button>
                          ) : (
                            <span className="play-spacer" />
                          )}

                          <span className="track-name">{track.title}</span>
                          <span className="track-length">
                            {formatDuration(track.length)}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;