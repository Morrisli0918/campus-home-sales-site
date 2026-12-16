export const minPrice = 10000;
export const maxPrice = 5000000;

export function parseSales(csv) {
  const records = [];
  let record = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index <= csv.length; index++) {
    const character = csv[index];
    if (character === '"') {
      if (quoted && csv[index + 1] === '"') {
        field += '"';
        index++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && (character === "," || character === "\n" || character === undefined)) {
      record.push(field);
      field = "";
      if (character !== ",") {
        if (record.length > 1) records.push(record);
        record = [];
      }
    } else if (character !== "\r" || quoted) {
      field += character;
    }
  }
  const headers = records.shift();
  if (!headers?.includes("listing_id")) throw new Error("The sales file has an unexpected header.");
  const positions = Object.fromEntries(headers.map((key, index) => [key, index]));
  return records.map(record => {
    const get = key => record[positions[key]];
    const num = key => get(key) === "" ? null : Number(get(key));
    const saleDate = get("sale_date");
    const listed = get("list_date");
    const contract = get("contract_date");
    return {
      id: get("listing_id"),
      city: get("city") + ", " + get("state"),
      campus: get("university"),
      price: num("sale_price"),
      beds: num("beds"),
      distance: num("miles_to_campus"),
      tax: num("tax_annual_amount"),
      latitude: num("latitude"),
      longitude: num("longitude"),
      basement: get("has_basement") || "unknown",
      year: saleDate ? Number(saleDate.slice(0, 4)) : null,
      month: saleDate ? Number(saleDate.slice(5, 7)) : null,
      days: listed && contract ? (Date.parse(contract) - Date.parse(listed)) / 86400000 : null,
    };
  });
}

export function inPriceScope(row) {
  return row.price !== null && row.price >= minPrice && row.price <= maxPrice;
}

export function median(values) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

export const sum = values => values.reduce((total, value) => total + value, 0);
const mean = values => values.length ? sum(values) / values.length : null;

export function groupBy(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const name = row[key];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  return groups;
}

export function summarize(groups, rows, key, metric) {
  const grouped = groupBy(rows, key);
  return groups.map(label => {
    const values = (grouped.get(label) || []).map(row => row[metric]).filter(Number.isFinite);
    return { label, value: median(values), count: values.length };
  });
}

export function extremes(rows, direction = "highest", key = "value") {
  const values = rows.map(row => row[key]).filter(Number.isFinite);
  if (!values.length) return [];
  const edge = direction === "highest" ? Math.max(...values) : Math.min(...values);
  return rows.filter(row => row[key] === edge);
}

function ranks(rows) {
  const ordered = [...rows].sort((a, b) => b.value - a.value);
  return new Map(ordered.map((row, index) => [
    row.label, { rank: ordered.findIndex(other => other.value === row.value) + 1, index },
  ]));
}

export function fixedAnswers(rows, scoped, cities, campuses) {
  const q1 = summarize(cities, scoped, "city", "price");
  const allCities = groupBy(rows, "city");
  const q2 = cities.map(label => {
    const prices = allCities.get(label).map(row => row.price).filter(Number.isFinite);
    const average = mean(prices);
    const middle = median(prices);
    return { label, average, middle, value: middle ? (average - middle) / middle : null,
      top: Math.max(...prices), high: prices.filter(price => price > maxPrice).length };
  });
  const validCities = groupBy(scoped, "city");
  const validMeans = cities.map(label => ({
    label, value: mean((validCities.get(label) || []).map(row => row.price)),
  }));
  const allRanks = ranks(q2.map(row => ({ label: row.label, value: row.average })));
  const validRanks = ranks(validMeans);
  const q3 = cities.map(label => ({
    label, raw: allRanks.get(label).rank, valid: validRanks.get(label).rank,
  })).sort((a, b) => a.raw - b.raw || a.label.localeCompare(b.label));

  const by2024 = summarize(campuses, scoped.filter(row => row.year === 2024), "campus", "price");
  const by2025 = summarize(campuses, scoped.filter(row => row.year === 2025), "campus", "price");
  const q4 = by2024.map((row, index) => {
    const later = by2025[index].value;
    return { label: row.label, earlier: row.value, later,
      value: row.value && later !== null ? (later - row.value) / row.value : null };
  });
  const q5 = summarize(campuses, scoped, "campus", "days");
  const validTaxes = groupBy(scoped.filter(row => row.tax > 0 && row.tax < row.price * 0.1), "campus");
  const q6 = campuses.map(label => {
    const sales = validTaxes.get(label) || [];
    return { label, value: sales.length
      ? sum(sales.map(row => row.tax)) / sum(sales.map(row => row.price)) : null };
  });
  return { q1, q2, q3, q4, q5, q6 };
}

export function monthlySales(rows, city, year, months) {
  const counts = Array(12).fill(0);
  for (const row of rows) {
    if (row.city === city && row.year === year && row.month) counts[row.month - 1]++;
  }
  return months.map((label, index) => ({ label, value: counts[index] }));
}
