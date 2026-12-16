# College-Town Home Sales

[Open the website](https://morrisli0918.github.io/campus-home-sales-site/)

This site compares 35,442 recorded home sales across 18 cities and 11 university areas. It answers ten questions about prices, marketing time, property taxes, transaction counts, and distance to campus. Use Explore to filter by city, year, bedrooms, price, distance and basement status, compare two cities, and copy a link to the filtered view. The price histogram follows every Explore filter. Nearby map markers zoom apart before selection, and Reset map view returns to the full market area. Q10 shows a one-mile distance distribution with its median marked.

Each active filter appears as a removable tag. The key numbers compare a selected city with all cities, and 2025 with 2024. The city comparison adds median days on market and a quarterly price trend. The results table can be sorted by any column, and the matching source rows can be downloaded as a CSV.

## Data and methods

The site reads the original CSV in the browser. The standard price scope is $10,000–$5,000,000 inclusive. Q2 uses all prices, Q3 compares both scopes, and Q9 counts every sale with a recorded closing date for the selected city and year. Days on market are the contract date minus the list date, when both dates exist. The [data description sheet](docs/data_description_sheet.md) explains the dataset and its limitations.

## Implementation

The site uses plain HTML, CSS and JavaScript, with Leaflet and OpenStreetMap for the map. GitHub Actions publishes it with GitHub Pages. The initial city comparison used GitHub Copilot. The final project used local Codex (GPT-6.2 Sol) for implementation and an independent SQLite calculation to cross-check all ten questions. Claude reviewed the site, and local Codex implemented the first set of fixes. Claude Opus 5.5 then tested that version and added the later map fixes, visual refinements, and Explore features. See the [agent log](AGENT_LOG.md) for the prompts and checks.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.
