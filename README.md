# TripWise — Smart Travel Planner

## Description

**TripWise** is a single-page travel planning web application built with **HTML, CSS, and vanilla JavaScript**. It combines live remote data from external APIs (city search, weather forecasts, and currency exchange rates) with user-created trip data saved locally in the browser (`localStorage`).

All normal interactions—searching cities, viewing weather, converting currencies, comparing destinations, saving favourites, and managing trips and itineraries—update the page dynamically without a full-page reload.

---

## Problem Statement

Planning a trip often requires switching between multiple websites to check city details, local time, weather forecasts, currency exchange rates, daily itineraries, and budgets. TripWise brings all of these together in one responsive, easy-to-use browser application where remote live data is clearly separated from editable user trip data stored in `localStorage`.

---

## Features

### Mandatory Features Implemented
- **Destination Search:** Search cities using the Open-Meteo Geocoding API with city, country, and region results stored with `data-*` attributes on each result card.
- **Destination Selection & Overview:** Shows destination name, country, region, coordinates, timezone, population, live local clock, local currency exchange rate (`INR` base when mapped), and prominent **Plan My Trip** / **Save to Favourites** buttons right inside the destination header card.
- **Weather Dashboard & Header Strip:** Displays current temperature, weather icon, refined WMO condition labels (including `Overcast` and `Drizzle`) with subtle condition-tinted cards, wind speed, humidity, rain probability, sunrise/sunset, a 7-day forecast, and a slim dynamic weather strip below the header reusing the same Open-Meteo response.
- **Currency Converter:** Fetches fiat currencies only (`type === 'currency'`) from Frankfurter API v2 with a built-in fallback currency list, form validation, Enter-to-submit, live clearing of stale output on input change, exchange rate, and last-updated date.
- **Day-wise Itinerary Builder:** Add, edit, delete, and view activity details (date, start time, end time, title, location, 7 categories, estimated cost, notes). Includes date/category filtering, chronological sorting, and daily cost totals.
- **Budget Management:** Tracks total budget, amount spent, remaining amount, daily average, percentage used with a `<progress>` bar, and category-wise breakdown that updates automatically as activities change.
- **Saved Trips Management:** Create, open, rename/edit dates & budget, duplicate, and delete saved trips with **one or more destinations** per trip (plus backward-compatible migration for older single-destination trips).
- **LocalStorage Persistence:** Saves trips, destination details inside trips, itinerary activities, budgets, favourite destinations, dark/light theme preference, and active trip ID. Gracefully skips corrupted entries and preserves a one-time backup under `tripwise-backup`.
- **Loading, Error & Empty States with Retry:** Includes CSS skeleton loading cards (respecting `prefers-reduced-motion`), clear empty states, error messages, and retry buttons for failed API requests.
- **Form Validation, Accessibility & Event Delegation:** Client-side validation for search, currency, trip, and activity forms, clickable logo navigating to Dashboard, active header & sidebar nav highlighting (`aria-current="page"`), `aria-expanded` mobile menu toggle, high-contrast dark-mode errors, and zero inline HTML event handlers.

### Advanced Features Implemented
- **Debounced Search (300 ms):** Avoids sending an API request on every keystroke.
- **Request Cancellation (`AbortController`):** Cancels outdated search requests and ignores stale weather responses if the user picks a newer city.
- **Overlapping Activity Detection:** Warns about *all* conflicting activities when saving (with a "Save anyway" confirmation) and highlights overlapping activity cards in the itinerary view.
- **Destination Comparison:** Side-by-side comparison of two destinations with independent loading/error/retry states, weather, rain probability, 7-day range, timezone, local time, coordinates, and local currency rate info.
- **Multiple Destinations in One Trip:** Add destinations to the active trip from the Dashboard, switch between them via destination chips in Saved Trips, and remove individual destinations without duplicates.
- **Favourite Destinations:** Save/unsave the selected destination, view and open/remove favourites inside the **Saved Trips** view, persisted in `localStorage`.
- **Dark Mode:** Light and dark pink/coral theme toggle saved in `localStorage`.
- **Duplicate Trip:** Clones an existing trip with fresh IDs for the trip and its activities.

---

## APIs Used

No API keys or backend servers are required.

| API | Purpose | Documentation |
|---|---|---|
| **Open-Meteo Geocoding API** | Search cities by name and return coordinates, country, region, timezone, and population (GeoNames data). | [open-meteo.com/en/docs/geocoding-api](https://open-meteo.com/en/docs/geocoding-api) |
| **Open-Meteo Weather API** | Fetch current weather conditions and a 7-day daily forecast (temperature, condition code, wind, humidity, rain probability, sunrise/sunset). | [open-meteo.com/en/docs](https://open-meteo.com/en/docs) |
| **Frankfurter API v2** | Fetch supported fiat currencies (`/v2/currencies`) and live exchange rates (`/v2/rate/{from}/{to}`). | [frankfurter.dev](https://www.frankfurter.dev/) |

Attribution links are also displayed in the website footer.

---

## How to Run the Project

1. Download or clone the repository folder.
2. Open `index.html` directly in any modern web browser (Chrome, Edge, Firefox, Safari) — **or** use VS Code **Live Server** extension for a local HTTP server.
3. Make sure you have an active internet connection so live search, weather, and currency API calls can load.

No installation, build step, or backend server is needed.

---

## Screenshots

| View | Screenshot |
|---|---|
| Dashboard & Currency Converter | ![Dashboard](screenshots/01-dashboard.png) |
| Search Destination | ![Search Destination](screenshots/02-search-destination.png) |
| Create A Trip | ![Create A Trip](screenshots/03-create-trip.png) |
| Saved Trips & Favourites | ![Saved Trips](screenshots/04-saved-trips.png) |
| Itinerary | ![Destination Comparison](screenshots/05-Itinerary.png) |
| Destination Comparison | ![Destination Comparison](screenshots/06-compare-trips.png) |
| Theme (Light & Dark Mode) | ![Theme](screenshots/07-theme.png) |

---

## Responsive Behaviour

- **Desktop (> 760px):** Sticky header across the top, fixed left navigation sidebar (`220px`), responsive multi-column card grids (`repeat(auto-fit, minmax(240px, 1fr))`), and horizontal forecast strip.
- **Mobile (≤ 760px):** Header becomes compact and non-sticky with full-width search and clickable logo, sidebar collapses into a toggleable menu (`☰` with `aria-expanded`), hero CTA buttons stack vertically at full width, weather/budget/trip cards stack cleanly, 7-day forecast scrolls horizontally, `<dialog>` modals fit within `92vw`/`90vh`, buttons keep a minimum `42px` tap height, and long destination names wrap via `overflow-wrap: anywhere`.

---

## How the Code Works (Viva Reference)

- **DOM Manipulation:** Elements are created safely with `document.createElement()` through the `h()` helper (text is appended as text nodes so user input is never executed as HTML). Search result cards store city metadata in `data-*` attributes. Event delegation on `document` handles clicks, inputs, changes, and form submissions without inline handlers.
- **Asynchronous JavaScript:** All API calls go through `async/await` in `getJSON()` with `AbortSignal.timeout(10000)`. `Promise.allSettled()` fetches weather and exchange rate together so one failure does not block the other. Search uses a 300 ms debounce timer and `AbortController` cancellation.
- **LocalStorage Usage:** User data (`trips`, `favourites`, `theme`, `activeId`) is stored under the `tripwise` key as JSON. On load, `validTrip()`, `validActivity()`, and `validDest()` validate every entry so corrupted data is safely skipped and backed up under `tripwise-backup`.
- **Validation & Error Handling:** Every form (`#search`, `#cur-form`, trip modal, activity modal) uses `novalidate` with explicit JavaScript validation messages for empty inputs, invalid numbers, negative costs, reversed date/time ranges, and overlapping activities. Network errors display user-friendly messages with retry buttons.

---

## Known Limitations

- Country-to-currency detection relies on a built-in country code mapping (`CUR`); unmapped countries display `Local currency: unavailable` instead of guessing a currency.
- Exchange rate comparisons in the Destination Comparison view use `INR` as the reference base currency.
- Data is stored per browser in `localStorage` only (no cloud sync, user accounts, or database).
- Modern browser features `AbortSignal.any()`, `AbortSignal.timeout()`, and `structuredClone()` are used (supported in current Chrome, Edge, Firefox, and Safari versions).

---

## Future Improvements

- Interactive cross-currency selector inside Destination Comparison.
- Export trip data (JSON/CSV) and print-friendly itinerary view.
- Interactive map view showing destination coordinates and activities.
- Drag-and-drop itinerary reordering and weather-based activity suggestions.
