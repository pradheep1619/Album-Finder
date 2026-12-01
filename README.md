# Album Finder

A music discovery web app where you can search albums and artists, view track lists, preview songs, and save your favorites.

**Live demo:** _coming soon_

## Features

- Search by album or artist, with an optional artist filter for album searches
- Album cover art and release dates from open music databases
- Album details popup with a full track list
- 30-second song previews with play and pause controls
- Favorites saved in the browser with Local Storage, so they stay after a refresh
- Responsive layout for phones, tablets, and desktops
- Loading, error, and "no results" states, with a retry button

## Built with

- React and Vite
- JavaScript, HTML, and CSS
- MusicBrainz API for album, artist, and track data
- Cover Art Archive for album artwork
- iTunes Search API for 30-second previews
- Git, GitHub, and Vercel

## Run it locally

```bash
git clone https://github.com/pradheep1619/Album-Finder.git
cd Album-Finder
npm install
npm run dev
```

Then open http://localhost:5173/ in your browser.

## What I learned

- Calling real REST APIs with `fetch` and handling loading and error states
- Respecting API rate limits (MusicBrainz allows one request per second)
- Managing state with React hooks (`useState`, `useEffect`, `useRef`)
- Saving data with Local Storage
- Matching data from two different APIs (track titles from MusicBrainz and previews from iTunes)
- Building a responsive layout with CSS media queries

## Credits

Music data from [MusicBrainz](https://musicbrainz.org), artwork from the [Cover Art Archive](https://coverartarchive.org), and previews from the [iTunes Search API](https://performance-partners.apple.com/search-api). Previews are 30-second clips; full songs are not played.