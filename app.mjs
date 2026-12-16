import {
  parseSales, median, minPrice, maxPrice, inPriceScope, groupBy, summarize,
  extremes, fixedAnswers, monthlySales,
} from "./analysis.mjs";

const $ = selector => document.querySelector(selector);
const money = new Intl.NumberFormat("en-US", { style:"currency", currency:"USD", maximumFractionDigits:0 });
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits:1 });
const miles = new Intl.NumberFormat("en-US", { maximumFractionDigits:2 });
const oneDecimalPercent = new Intl.NumberFormat("en-US", { style:"percent", minimumFractionDigits:1, maximumFractionDigits:1 });
const percent = new Intl.NumberFormat("en-US", { style:"percent", maximumFractionDigits:1 });
const usd = value => value === null ? "—" : money.format(value);
const num = value => value === null ? "—" : number.format(value);
const pct = value => value === null ? "—" : percent.format(value);
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;",
})[character]);
const list = new Intl.ListFormat("en-US");
const labels = rows => list.format(rows.map(row => row.label));
const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const quantity = (value,word) => num(value) + " " + word + (value === 1 ? "" : "s");
const tip = label => 'tabindex="0" data-tooltip="' + escape(label) + '" aria-label="' + escape(label) + '"';
const noSales = "No sales match these settings.";
let csvSource, coverage, sales, scoped, cities, campuses, years, bedrooms, fixed, sortedBy = "label", ascending = true;

function options(select, values, initial, anyLabel) {
  if (anyLabel) select.add(new Option(anyLabel, ""));
  values.forEach(value => select.add(new Option(value, value)));
  if (initial !== undefined) select.value = initial;
}

function table(headers, rows) {
  return "<table><thead><tr>" + headers.map(header => '<th scope="col">' + escape(header) + "</th>").join("") +
    "</tr></thead><tbody>" + rows.map(row => "<tr>" + row.map((cell, index) =>
      index === 0 ? '<th scope="row">' + escape(cell) + "</th>" : "<td>" + escape(cell) + "</td>",
    ).join("") + "</tr>").join("") + "</tbody></table>";
}

function detail(headers, rows) {
  return "<details><summary>View exact values</summary>" + table(headers, rows) + "</details>";
}

function chart(title, axis, rows, { kind = "bars", format = num, highlighted = [], other, count = false, key = "" } = {}) {
  const active = new Set(highlighted.map(row => row.label));
  if (!rows.some(row => Number.isFinite(row.value))) {
    return "<figure><figcaption>" + title + "</figcaption><p>" + noSales + "</p></figure>";
  }
  const limit = Math.max(1e-9, ...rows.map(row => Math.abs(row.value || 0)), ...rows.map(row => Math.abs(other?.(row) || 0)));
  const ticks = kind === "delta" ? [-limit,0,limit] : [0,limit/2,limit];
  const scale = '<div class="chart-scale" aria-hidden="true">' +
    ticks.map(value => "<span>" + format(value) + "</span>").join("") + "</div>";
  const track = rows.map(row => {
    const valid = Number.isFinite(row.value);
    const rate = valid ? (row.value / limit) * 100 : 0;
    const secondaryValue = other?.(row);
    const secondaryRate = 100 * (secondaryValue || 0) / limit;
    const emphasis = active.has(row.label) ? " highlight" : "";
    const bar = (left, width, cls) => '<span class="chart-mark' + cls + '" style="left:' + left + "%;width:" + width + '%"></span>';
    const dot = (left, cls) => '<span class="chart-dot' + cls + '" style="left:' + left + '%"></span>';
    let marks = "";
    if (valid) {
      if (kind === "delta") marks = bar(50 + Math.min(rate, 0) / 2, Math.abs(rate) / 2, emphasis);
      else if (kind === "dots") marks = dot(Math.max(3, Math.min(97, rate)), emphasis);
      else if (kind === "paired") marks = bar(0, rate, emphasis) + bar(0, secondaryRate, " secondary");
      else marks = bar(0, rate, emphasis);
    }
    const caption = format(row.value) + (other ? " / " + format(secondaryValue) : "");
    const unit = count ? ' <span class="counts">(' + num(row.count) + ")</span>" : "";
    return '<div class="chart-row" ' + tip(row.label + ": " + caption + (count ? ", " + quantity(row.count,"sale") : "")) + '><span class="chart-name">' +
      escape(row.label) + '</span><span aria-hidden="true" class="chart-track ' + kind + '">' + marks +
      '</span><span class="chart-value">' + caption + unit + "</span></div>";
  }).join("");
  return '<figure class="rows ' + kind + '"><figcaption>' + title + '</figcaption><p class="axis">' + axis + "</p>" + key + scale + track + "</figure>";
}

function niceTop(value, divisions = 4) {
  const step = Math.max(1,value / divisions);
  const unit = 10 ** Math.floor(Math.log10(step));
  return [1,2,2.5,5,10].map(factor => factor * unit)
    .find(candidate => candidate >= step && Number.isInteger(candidate)) * divisions;
}

function histogram(title, axis, values, buckets, marker = null) {
  const opening = '<figure class="histogram"><figcaption>' + escape(title) +
    '</figcaption><p class="axis">Horizontal: ' + escape(axis) + ' · Vertical: number of sales</p>';
  if (!values.length) return opening + "<p>" + noSales + "</p></figure>";
  const counts = Array(buckets.size).fill(0);
  for (const value of values) counts[buckets.index(value)]++;
  const largest = Math.max(...counts);
  const max = niceTop(largest);
  const bars = counts.map((count,index) => {
    const label = buckets.label(index);
    return '<div class="hist-bin"><span class="hist-bar" data-count="' + count +
      '" style="height:' + (count / max * 100) + '%" ' +
      tip(label + ": " + quantity(count,"sale")) +
      '></span><span class="hist-bin-label">' + escape(label) + "</span></div>";
  }).join("");
  const exact = counts.map((count,index) => [(buckets.range || buckets.label)(index),num(count)]);
  const ticks = [max, max / 2, 0].map(value => "<span>" + num(value) + "</span>").join("");
  const medianLine = marker === null ? "" : '<span class="hist-median" style="left:' +
    (marker / buckets.size * 100) + '%" aria-hidden="true"></span>';
  return opening + '<div class="hist-layout"><div class="hist-y" aria-hidden="true">' + ticks +
    '</div><div class="hist-bars" style="--bins:' + buckets.size + '">' + bars + medianLine +
    "</div></div>" + detail([axis,"Sales"],exact) + "</figure>";
}

const distanceBuckets = {
  size:16,
  index:distance => Math.min(15,Math.floor(distance)),
  label:index => index + "–" + (index + 1),
};

const priceBuckets = {
  size:11,
  index:price => Math.min(10,Math.floor(price / 100000)),
  range:index => index === 10 ? "$1,000,000 and above" : usd(index * 100000) + "–" + usd((index + 1) * 100000 - 1),
  label:index => index === 10 ? "$1M+" : index ? "$" + index * 100 + "k" : "$0",
};


function legend(items) {
  return '<ul class="chart-legend">' + items.map(([style,label]) =>
    '<li><span class="' + style + '"></span>' + label + "</li>").join("") + "</ul>";
}

function lineChart(title, rows, highlighted) {
  const active = new Set(highlighted.map(row => row.label));
  const top = niceTop(Math.max(4,...rows.map(row => row.value)));
  const x = index => (index + 0.5) * 100 / rows.length;
  const y = value => 100 - 100 * value / top;
  const points = rows.map((row,index) => x(index) + "," + y(row.value)).join(" ");
  const markers = rows.map((row,index) => '<button type="button" class="month-point' +
    (active.has(row.label) ? " highlight" : "") + '" style="left:' + x(index) + "%;top:" + y(row.value) +
    '%" ' + tip(row.label + ": " + quantity(row.value,"sale")) + "></button>").join("");
  const ticks = [top,top / 2,0].map(value => "<span>" + num(value) + "</span>").join("");
  const monthLabels = rows.map(row => "<span>" + row.label.slice(0,3) + "</span>").join("");
  return "<figure><figcaption>" + title + '</figcaption><p class="axis">Horizontal: closing month · Vertical: sales</p>' +
    '<div class="monthly"><div class="hist-y" aria-hidden="true">' + ticks + '</div><div class="monthly-body">' +
    '<div class="monthly-track"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
    '<polyline points="' + points + '"></polyline></svg>' + markers + '</div><div class="month-labels">' +
    monthLabels + "</div></div></div></figure>";
}

function rankChart(rows) {
  const last = Math.max(...rows.flatMap(row => [row.raw,row.valid]));
  const y = rank => 100 * (rank - 1) / (last - 1);
  const shifted = rows.filter(row => row.raw !== row.valid);
  const labelsFor = key => Array.from({length:last},(_,index) => {
    const rank = index + 1;
    const here = rows.filter(row => row[key] === rank);
    return '<span class="' + (here.some(row => shifted.includes(row)) ? "changed" : "") + '" style="top:' + y(rank) + '%">' + rank + " " +
      escape(list.format(here.map(row => row.label.split(",")[0]))) + "</span>";
  }).join("");
  const lines = rows.toSorted((a,b) => Number(a.raw !== a.valid) - Number(b.raw !== b.valid)).map(row => {
    const ends = 'x1="0" x2="100" y1="' + y(row.raw) + '" y2="' + y(row.valid) + '"';
    return '<g role="img" class="' + (row.raw !== row.valid ? "changed" : "") + '" ' +
      tip(row.label + ": " + row.raw + " → " + row.valid) + '><line class="hit" ' + ends + '></line><line ' + ends + "></line></g>";
  }).join("");
  return '<figure><figcaption>City ranks by mean sale price</figcaption><p class="axis">Vertical: city rank by mean sale price (1 is highest) · Horizontal: price scope</p>' +
    legend([["neutral-rank","Same rank"],["accent","Changed rank"]]) +
    '<div class="rank-headings"><strong>All sales</strong><span></span><strong>Valid prices</strong></div><div class="rank-grid">' +
    '<div class="rank-labels left">' + labelsFor("raw") + '</div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Rank changes">' +
    lines + '</svg><div class="rank-labels">' + labelsFor("valid") + "</div></div></figure>";
}

const titles = [
  "Which city has the highest median sale price?",
  "Which city’s mean is furthest above its median?",
  "How does the price scope change city rankings?",
  "How did median sale prices change from 2024 to 2025?",
  "Which campus markets sell fastest and slowest?",
  "Which campus markets have the highest and lowest property tax burden?",
  "Where are homes with your bedroom count least expensive?",
  "Which city sells fastest within your price range?",
  "When were the most sales recorded?",
  "How close to campus can you buy within your budget?",
];

const questionGroups = [
  ["Prices",1,4],
  ["Speed and taxes",5,6],
  ["Try your own settings",7,10],
];

function questionScaffold() {
  $("#question-links").innerHTML = titles.map((_, i) => '<a href="#q' + (i+1) + '">Q' + (i+1) + "</a>").join("");
  $("#question-list").innerHTML = questionGroups.map(([name,first,last]) =>
    '<section class="question-group"><h3>' + name + "</h3>" + titles.slice(first - 1,last).map((title,index) => {
      const id = "q" + (first + index);
      return '<article class="question" id="' + id + '"><h4><span class="question-number">' + id.toUpperCase() + ".</span> " + title +
        '</h4><div id="' + id + '-controls" class="controls"></div><div id="' + id + '-output" class="question-output" aria-live="polite"></div></article>';
    }).join("") + "</section>").join("");
}

// Each headline repeats figures from the written answer, so screen readers skip it.
function writeQuestion(id, answer, plot, exact = "", headline = []) {
  $(id + "-output").innerHTML = '<div class="question-answer">' + (headline.length ? '<div class="headline" aria-hidden="true">' +
    headline.map(([value,label]) => "<p><strong>" + escape(value) + "</strong><span>" + escape(label) + "</span></p>").join("") + "</div>" : "") +
    '<p class="answer">' + escape(answer) + '</p></div><div class="question-plot">' + plot + exact + "</div>";
}

function writeFixed() {
  const { q1, q2, q3, q4, q5, q6 } = fixed;
  const costly = extremes(q1);
  writeQuestion("#q1", labels(costly) + " had the highest median sale price at " + usd(costly[0].value) + ".",
    chart("Median sale price by city", "Vertical: city · Horizontal: median sale price (USD)", q1.toSorted((a,b) => b.value-a.value),
      { format:usd, highlighted:costly }),"",[[usd(costly[0].value),labels(costly)]]);
  const gap = extremes(q2);
  const largest = gap[0];
  const explanation = gap.map(row => {
    const prices = sales.filter(sale => sale.city === row.label && Number.isFinite(sale.price)).map(sale => sale.price);
    prices.splice(prices.indexOf(row.top),1);
    const adjustedMedian = median(prices);
    const adjustedMean = prices.reduce((total,price) => total + price,0) / prices.length;
    const adjustedGap = (adjustedMean - adjustedMedian) / adjustedMedian;
    return row.label + " included a " + usd(row.top) +
      " sale. Removing that one sale lowers the gap from " + pct(row.value) + " to " + oneDecimalPercent.format(adjustedGap) + ".";
  }).join(" ");
  writeQuestion("#q2", labels(gap) + " had the largest mean-to-median gap at " + pct(largest.value) +
    " (mean " + usd(largest.average) + ", median " + usd(largest.middle) + "). " + explanation,
    chart("Mean and median sale price by city", "Vertical: city · Horizontal: price (USD) · Upper bar: mean · Lower bar: median", q2.map(row =>
      ({ ...row, value:row.average })), { kind:"paired", format:usd, highlighted:gap, other:row => row.middle,
        key:legend([["neutral","Mean"],["secondary","Median"],["accent","Largest gap city’s mean"]]) }),
    detail(["City","Mean","Median","Gap"], q2.map(row => [row.label,usd(row.average),usd(row.middle),pct(row.value)])),
    [[pct(largest.value),labels(gap) + ", mean above median"]]);
  const changes = q3.filter(row => row.raw !== row.valid);
  const shifts = changes.map(row => row.label + " " + (row.valid < row.raw ? "rose" : "fell") + " " + Math.abs(row.raw-row.valid) +
    (Math.abs(row.raw-row.valid) === 1 ? " place" : " places") + " (" + row.raw + " to " + row.valid + ")");
  writeQuestion("#q3", shifts.length ? shifts.join(". ") + "." : "No cities changed rank.",
    rankChart(q3),
    detail(["City","All sales rank","Valid-price rank","Positions gained"], q3.map(row =>
      [row.label,num(row.raw),num(row.valid),num(row.raw-row.valid)])),
    [[num(changes.length),changes.length === 1 ? "city changes rank" : "cities change rank"]]);
  const gain = extremes(q4);
  const decreases = q4.filter(row => row.value < 0);
  writeQuestion("#q4", "Largest increase: " + labels(gain) + " (" + pct(gain[0].value) + "). " +
    (decreases.length ? "Decreases: " + list.format(decreases.map(row => row.label + " (" + pct(row.value) + ")")) + "." : "No campus area declined."),
    chart("Change in median sale price by campus area", "Vertical: campus area · Horizontal: percent change (2024–2025), centered at zero",
      q4.toSorted((a,b) => b.value-a.value), { kind:"delta", format:pct, highlighted:[...gain,...decreases] }),
    detail(["Campus area","2024 median","2025 median","Change"], q4.map(row => [row.label,usd(row.earlier),usd(row.later),pct(row.value)])),
    [[(gain[0].value > 0 ? "+" : "") + pct(gain[0].value),labels(gain)]]);
  const slow = extremes(q5), fast = extremes(q5,"lowest");
  writeQuestion("#q5", "Slowest: " + labels(slow) + " (" + num(slow[0].value) + " days). Fastest: " + labels(fast) +
    " (" + num(fast[0].value) + " days).", chart("Median days on market by campus area",
    "Vertical: campus area · Horizontal: median listing-to-contract days", q5.toSorted((a,b) => a.value-b.value),
    { kind:"dots", highlighted:[...fast,...slow] }),"",
    [[quantity(fast[0].value,"day"),fast.length > 1 ? "Fastest, " + fast.length + "-way tie" : "Fastest, " + labels(fast)],
      [quantity(slow[0].value,"day"),"Slowest, " + labels(slow)]]);
  const highTax = extremes(q6), lowTax = extremes(q6,"lowest");
  writeQuestion("#q6", "Highest: " + labels(highTax) + " (" + pct(highTax[0].value) +
    "). Lowest: " + labels(lowTax) + " (" + pct(lowTax[0].value) + ").",
    chart("Annual property tax burden by campus area", "Vertical: campus area · Horizontal: total annual taxes ÷ total sale prices",
      q6.toSorted((a,b) => b.value-a.value), { format:pct, kind:"dots", highlighted:[...highTax,...lowTax] }),"",
    [[pct(highTax[0].value),"Highest, " + labels(highTax)],[pct(lowTax[0].value),"Lowest, " + labels(lowTax)]]);
}

function control(id, label, markup) {
  $(id + "-controls").insertAdjacentHTML("beforeend", "<label>" + label + " " + markup + "</label>");
}

function selectInput(id, name, values, initial) {
  const fieldId = id.slice(1) + "-" + name.split(" ")[0].toLowerCase();
  control(id, name, '<select id="' + fieldId + '"></select>');
  const select = $("#" + fieldId);
  options(select, values, initial);
  select.addEventListener("change", writeDynamic);
}

function numberInput(id, key, title, value, minimum = 0) {
  const fieldId = id.slice(1) + "-" + key;
  control(id, title, '<input id="' + fieldId + '" type="number" min="' + minimum + '" step="1" value="' + value + '">');
  $("#" + fieldId).addEventListener("input", writeDynamic);
}

function dynamicControls() {
  selectInput("#q7","Bedrooms",bedrooms,3);
  numberInput("#q8","minimum","Minimum price ($)",200000);
  numberInput("#q8","maximum","Maximum price ($)",500000);
  selectInput("#q9","City",cities,"Champaign, IL");
  selectInput("#q9","Year",years,2025);
  selectInput("#q10","Campus area",campuses,"University of Illinois Urbana-Champaign");
  numberInput("#q10","budget","Maximum budget ($)",400000);
  numberInput("#q10","bedrooms","Minimum bedrooms",3);
}

function writeDynamic() {
  const beds = Number($("#q7-bedrooms").value);
  const prices = summarize(cities,scoped.filter(row => row.beds === beds),"city","price");
  const cheap = extremes(prices,"lowest");
  writeQuestion("#q7", cheap.length ? labels(cheap) + " had the lowest median for homes with " + quantity(beds,"bedroom") + ": " +
    usd(cheap[0].value) + ". " + list.format(cheap.map(row => row.label + " had " + quantity(row.count,"sale"))) + "." : noSales,
    chart("Median price by city for " + quantity(beds,"bedroom"),"Vertical: city · Horizontal: sale price (USD) · Counts in parentheses",
      prices.toSorted((a,b) => (a.value ?? Infinity)-(b.value ?? Infinity)),{ format:usd,highlighted:cheap,count:true }),"",
    cheap.length ? [[usd(cheap[0].value),labels(cheap)]] : []);

  const low = $("#q8-minimum").valueAsNumber, high = $("#q8-maximum").valueAsNumber;
  const goodRange = Number.isFinite(low) && Number.isFinite(high) && low <= high;
  const timing = summarize(cities,goodRange ? scoped.filter(row => row.price >= low && row.price <= high) : [],"city","days");
  const quickest = extremes(timing,"lowest");
  const timingAnswer = !goodRange ? "Enter both price limits with the minimum at or below the maximum." :
    quickest.length ? labels(quickest) + " had the shortest median in the selected price range at " +
    num(quickest[0].value) + " days. " + list.format(quickest.map(row => row.label + " had " + quantity(row.count,"sale") + " with both dates")) + "." : noSales;
  writeQuestion("#q8", timingAnswer, chart("Median days on market within the price range",
    "Vertical: city · Horizontal: listing-to-contract days · Counts in parentheses",
    timing.toSorted((a,b) => (a.value ?? Infinity)-(b.value ?? Infinity)),{highlighted:quickest,count:true}),"",
    quickest.length ? [[quantity(quickest[0].value,"day"),labels(quickest)]] : []);

  const city = $("#q9-city").value, year = Number($("#q9-year").value);
  const monthly = monthlySales(sales,city,year,months);
  const peak = extremes(monthly);
  writeQuestion("#q9", peak[0].value ? city + " recorded the most sales in " + labels(peak) +
    " (" + quantity(peak[0].value,"sale") + (peak.length > 1 ? " each" : "") + ") in " + year + "." : noSales,
    (year === coverage.first.year ? '<p class="muted">Recorded sales begin on ' + coverage.first.text + ", so earlier months of " + year + " show zero.</p>" :
      year === coverage.last.year ? '<p class="muted">Recorded sales end on ' + coverage.last.text + ", so later months of " + year + " show zero.</p>" : "") +
    lineChart("Monthly sales in " + escape(city) + ", " + year, monthly, peak[0].value ? peak : []),
    detail(["Month","Sales"],monthly.map(row => [row.label,num(row.value)])),
    peak[0].value ? [[labels(peak),quantity(peak[0].value,"sale") + (peak.length > 1 ? " each" : "")]] : []);

  const campus = $("#q10-campus").value, budget = $("#q10-budget").valueAsNumber, bedroomsMin = $("#q10-bedrooms").valueAsNumber;
  const validInputs = Number.isFinite(budget) && Number.isFinite(bedroomsMin);
  const matches = validInputs ? scoped.filter(row => row.campus === campus && row.price <= budget && row.beds >= bedroomsMin) : [];
  const distances = matches.map(row => row.distance).filter(Number.isFinite);
  const distance = median(distances);
  writeQuestion("#q10", !validInputs ? "Enter a budget and minimum number of bedrooms." :
    matches.length ? quantity(matches.length,"sale") + " met the conditions near " + campus + ". The median distance was " +
      (distance === null ? "unavailable" : miles.format(distance) + " miles") + "." : noSales,
    histogram("Distance to campus", "straight-line miles (0–16, 1-mile bins)", distances,distanceBuckets,distance) +
    (distance === null ? "" : '<p class="axis hist-key"><span></span> Median: ' + miles.format(distance) +
      " miles · " + quantity(matches.length,"sale") + "</p>"),"",
    distance === null ? [] : [[miles.format(distance) + (distance === 1 ? " mile" : " miles"),"Median of " + quantity(matches.length,"sale")]]);
}

const filterKeys = ["city","year","beds","basement","minPrice","maxPrice","minDistance","maxDistance"];
const scenarioKeys = ["compare-first","compare-second","q7-bedrooms","q8-minimum","q8-maximum",
  "q9-city","q9-year","q10-campus","q10-budget","q10-bedrooms"];
const field = name => $("#filters").elements.namedItem(name);
const baseFilters = { city:"",year:"",beds:"",basement:"",minPrice:String(minPrice),maxPrice:String(maxPrice),
  minDistance:"0",maxDistance:"16" };
let scenarioDefaults, mapView, resetMapView, mapMarkers = [];

function filterNumber(key) {
  return field(key).value === "" ? Number(baseFilters[key]) : field(key).valueAsNumber;
}

function currentParams() {
  const params = new URLSearchParams();
  for (const key of filterKeys) {
    if (field(key).value !== baseFilters[key]) params.set(key,field(key).value);
  }
  for (const key of scenarioKeys) {
    const value = $("#" + key).value;
    if (value !== scenarioDefaults[key]) params.set(key,value);
  }
  return params;
}

function saveView() {
  const params = currentParams().toString();
  history.replaceState(null,"",location.pathname + (params ? "?" + params : "") + location.hash);
}

function setFromUrl(control, value) {
  if (value === null) return;
  if (control instanceof HTMLSelectElement) {
    if (Array.from(control.options).some(option => option.value === value)) control.value = value;
  } else if (value === "" || Number.isFinite(Number(value))) control.value = value;
}

function loadView() {
  const params = new URLSearchParams(location.search);
  filterKeys.forEach(key => setFromUrl(field(key),params.get(key)));
  scenarioKeys.forEach(key => setFromUrl($("#" + key),params.get(key)));
}

function paintRange() {
  const low = field("minSlider"), high = field("maxSlider"), track = low.parentElement;
  track.style.setProperty("--low",low.value / 16 * 100 + "%");
  track.style.setProperty("--high",high.value / 16 * 100 + "%");
  low.style.zIndex = Number(low.value) > 8 ? 2 : 1;
  high.style.zIndex = Number(low.value) > 8 ? 1 : 2;
  low.setAttribute("aria-valuetext",low.value + " miles");
  high.setAttribute("aria-valuetext",high.value + " miles");
}

let tiedDistance = null;

function syncSliders(source) {
  if (tiedDistance !== null && source?.endsWith("Slider")) {
    const moved = field(source).valueAsNumber;
    field("minDistance").value = Math.min(moved,tiedDistance);
    field("maxDistance").value = Math.max(moved,tiedDistance);
  } else if (source === "minSlider") {
    field("minDistance").value = Math.min(field("minSlider").valueAsNumber,filterNumber("maxDistance"));
  } else if (source === "maxSlider") {
    field("maxDistance").value = Math.max(field("maxSlider").valueAsNumber,filterNumber("minDistance"));
  }
  field("minSlider").value = filterNumber("minDistance");
  field("maxSlider").value = filterNumber("maxDistance");
  paintRange();
}

function validationMessage() {
  if (filterNumber("minPrice") > filterNumber("maxPrice")) return "Enter a minimum price at or below the maximum.";
  const low = filterNumber("minDistance"), high = filterNumber("maxDistance");
  if (low < 0 || high > 16 || low > high) return "Enter a distance range from 0 to 16 miles, with the minimum at or below the maximum.";
  return "";
}

function filteredWithoutCity(ignoreYear = false) {
  const low = filterNumber("minPrice"), high = filterNumber("maxPrice");
  const distanceLow = filterNumber("minDistance"), distanceHigh = filterNumber("maxDistance");
  const year = ignoreYear ? "" : field("year").value, beds = field("beds").value, basement = field("basement").value;
  return validationMessage() ? [] : scoped.filter(row => row.price >= low && row.price <= high &&
    (!year || row.year === Number(year)) && (!beds || row.beds === Number(beds)) &&
    (!basement || row.basement === basement) && row.distance !== null &&
    row.distance >= distanceLow && row.distance <= distanceHigh);
}

const signedPercent = value => (value > 0 ? "+" : "") + oneDecimalPercent.format(value);
const daysOf = rows => median(rows.map(row => row.days).filter(Number.isFinite));
const priceOf = rows => median(rows.map(row => row.price));

function changeText(now, before, baseline, unit) {
  if (now === null || before === null || (unit !== "days" && !before)) return "";
  if (now === before) return "Same as " + baseline;
  if (unit === "days") return quantity(Math.abs(now - before),"day") + (now < before ? " fewer than " : " more than ") + baseline;
  return signedPercent(now / before - 1) + " vs " + baseline;
}

function writeMetrics(visible, comparable, city) {
  const year = Number(field("year").value);
  const notes = [[],[],[]];
  if (visible.length && city) {
    notes[0].push(oneDecimalPercent.format(visible.length / comparable.length) + " of sales in all cities");
    notes[1].push(changeText(priceOf(visible),priceOf(comparable),"all cities"));
    notes[2].push(changeText(daysOf(visible),daysOf(comparable),"all cities","days"));
  }
  if (visible.length && year && coverage.first.year < year - 1 && coverage.last.year > year) {
    const before = filteredWithoutCity(true).filter(row => row.year === year - 1 && (!city || row.city === city));
    if (before.length) {
      notes[0].push(changeText(visible.length,before.length,year - 1));
      notes[1].push(changeText(priceOf(visible),priceOf(before),year - 1));
      notes[2].push(changeText(daysOf(visible),daysOf(before),year - 1,"days"));
    }
  }
  $("#metrics").innerHTML = [["Sales",num(visible.length)],["Median sale price",usd(priceOf(visible))],
    ["Median days on market",num(daysOf(visible))]].map(([label,value],index) =>
    "<div><dt>" + label + "</dt><dd>" + value + "</dd>" +
      notes[index].filter(Boolean).map(note => '<dd class="note">' + note + "</dd>").join("") + "</div>").join("");
  const small = visible.length > 0 && visible.length < 30;
  $("#sample-note").hidden = !small;
  $("#sample-note").textContent = small ? "Small sample: interpret with caution." : "";
}

function appliedFilters() {
  const value = key => field(key).value;
  const changed = key => value(key) !== baseFilters[key];
  const chips = [];
  if (value("city")) chips.push([["city"],value("city")]);
  if (value("year")) chips.push([["year"],value("year")]);
  if (value("beds")) chips.push([["beds"],quantity(Number(value("beds")),"bedroom")]);
  if (value("basement")) chips.push([["basement"],"Basement: " + field("basement").selectedOptions[0].text.toLowerCase()]);
  if (changed("minPrice") || changed("maxPrice")) chips.push([["minPrice","maxPrice"],
    usd(filterNumber("minPrice")) + "–" + usd(filterNumber("maxPrice"))]);
  if (changed("minDistance") || changed("maxDistance")) chips.push([["minDistance","maxDistance"],
    num(filterNumber("minDistance")) + "–" + num(filterNumber("maxDistance")) + " miles"]);
  return chips;
}

function writeApplied() {
  const chips = appliedFilters();
  $("#applied").hidden = !chips.length;
  $("#applied").innerHTML = chips.map(([keys,label]) => '<button type="button" class="chip" data-clear="' + keys.join(" ") +
    '" aria-label="Remove filter: ' + escape(label) + '">' + escape(label) +
    '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7m0-7l-7 7"></path></svg></button>').join("") +
    (chips.length ? '<button type="button" class="chip clear-all" data-clear-all>Clear all</button>' : "");
}

function writeCompare(rows) {
  const groups = groupBy(rows,"city");
  $("#compare").innerHTML = ["#compare-first","#compare-second"].map(id => {
    const name = $(id).value, sales = groups.get(name) || [];
    const days = daysOf(sales);
    return "<div><h4>" + escape(name) + "</h4><strong>" + usd(priceOf(sales)) +
      '</strong><span class="muted">Median sale price</span><ul class="compare-facts"><li><b>' + num(sales.length) +
      "</b> " + (sales.length === 1 ? "sale" : "sales") + "</li><li><b>" + num(days) + "</b> median " +
      (days === 1 ? "day" : "days") + " on market</li></ul></div>";
  }).join("");
  writeTrend();
}

function writeTrend() {
  const names = [...new Set([$("#compare-first").value,$("#compare-second").value])];
  const rows = filteredWithoutCity(true);
  const quarters = [];
  for (let quarter = coverage.first.quarter + 1; quarter < coverage.last.quarter; quarter++) quarters.push(quarter);
  const series = names.map((name,order) => {
    const groups = groupBy(rows.filter(row => row.city === name && row.year && row.month)
      .map(row => ({price:row.price,quarter:quarterOf(row.year,row.month)})),"quarter");
    return {name,style:order ? "second" : "first",points:quarters.map(quarter => {
      const found = groups.get(quarter) || [];
      return {quarter,value:priceOf(found),count:found.length};
    })};
  });
  const title = "Quarterly median sale price · " + names.map(escape).join(" and ");
  const open = '<figure class="trend"><figcaption>' + title + '</figcaption><p class="axis">Horizontal: closing quarter · Vertical: median sale price (USD)</p>';
  const values = series.flatMap(item => item.points.map(point => point.value)).filter(Number.isFinite);
  if (!values.length) {
    $("#compare-trend").innerHTML = open + "<p>" + noSales + "</p></figure>";
    return;
  }
  const top = niceTop(Math.max(...values));
  const x = index => (index + 0.5) * 100 / quarters.length;
  const y = value => 100 - 100 * value / top;
  const lines = series.map(item => {
    const runs = [[]];
    item.points.forEach((point,index) => point.value === null ? runs.push([]) : runs.at(-1).push(x(index) + "," + y(point.value)));
    return runs.filter(run => run.length > 1).map(run => '<polyline class="' + item.style + '" points="' + run.join(" ") + '"></polyline>').join("");
  }).join("");
  const dots = series.map(item => item.points.map((point,index) => point.value === null ? "" :
    '<span class="trend-point ' + item.style + '" role="img" style="left:' + x(index) + "%;top:" + y(point.value) + '%" ' +
    tip(item.name + ", " + quarterLabel(point.quarter) + ": " + usd(point.value) + " (" + quantity(point.count,"sale") + ")") + "></span>").join("")).join("");
  const ends = series.map(item => ({...item,last:item.points.findLast(point => point.value !== null)})).filter(item => item.last)
    .map(item => ({...item,at:y(item.last.value)})).sort((a,b) => a.at - b.at);
  if (ends.length === 2 && ends[1].at - ends[0].at < 11) {
    const middle = Math.max(5.5,Math.min(94.5,(ends[0].at + ends[1].at) / 2));
    ends[0].at = middle - 5.5;
    ends[1].at = middle + 5.5;
  }
  $("#compare-trend").innerHTML = open + '<div class="trend-grid"><div class="hist-y" aria-hidden="true">' +
    [top,top / 2,0].map(value => "<span>" + usd(value) + "</span>").join("") +
    '</div><div class="trend-track"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + lines + "</svg>" + dots +
    '</div><div class="trend-ends">' + ends.map(item => '<span class="' + item.style + '" style="top:' + item.at + '%">' +
      escape(item.name.split(",")[0]) + "</span>").join("") + '</div><div class="trend-quarters" aria-hidden="true">' +
    quarters.map(quarter => "<span>Q" + (quarter % 4 + 1) + (quarter % 4 === 0 || quarter === quarters[0] ?
      "<b>" + Math.floor(quarter / 4) + "</b>" : "") + "</span>").join("") + "</div></div>" +
    detail(["Quarter",...names],quarters.map((quarter,index) => [quarterLabel(quarter),...series.map(item => usd(item.points[index].value))])) + "</figure>";
}

function downloadFiltered() {
  const city = field("city").value;
  const wanted = new Set(filteredWithoutCity().filter(row => !city || row.city === city).map(row => row.id));
  const records = csvRecords(csvSource);
  const lines = [records.next().value];
  for (const line of records) if (wanted.has(line.slice(0,line.indexOf(",")))) lines.push(line);
  const url = URL.createObjectURL(new Blob([lines.join("\r\n") + "\r\n"],{type:"text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "college-town-sales-filtered.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

function sortIcon(key) {
  let path = "M3 6l3-3 3 3H3zm6 3l-3 3-3-3h6z";
  if (key === sortedBy) path = ascending ? "M2 9l4-5 4 5H2z" : "M2 5l4 5 4-5H2z";
  return '<svg class="sort-icon" viewBox="0 0 12 15" aria-hidden="true"><path d="' + path + '"></path></svg>';
}

function writeResults(rows, focused) {
  const names = [...groupBy(rows,"city").keys()];
  const timing = summarize(names,rows,"city","days");
  const grouped = summarize(names,rows,"city","price").map((row,index) => ({...row,days:timing[index].value}));
  const highest = Math.max(...grouped.map(row => row.value));
  const order = ascending ? 1 : -1;
  grouped.sort((a,b) => sortedBy === "label" ? order * a.label.localeCompare(b.label) :
    (a[sortedBy] === null) - (b[sortedBy] === null) || order * (a[sortedBy]-b[sortedBy]) || a.label.localeCompare(b.label));
  $("#results-status").textContent = validationMessage() || (rows.length
    ? quantity(rows.length,"sale") + " across " + grouped.length + (grouped.length === 1 ? " city." : " cities.") : noSales);
  const headers = [["label","City"],["value","Median price"],["days","Median days"],["count","Sales"]];
  const header = headers.map(([key,title]) => {
    const sort = key === sortedBy ? ' aria-sort="' + (ascending ? "ascending" : "descending") + '"' : "";
    return '<th scope="col"' + sort + '><button type="button" data-sort="' + key + '">' + title + sortIcon(key) + "</button></th>";
  }).join("");
  $("#results-table").innerHTML = grouped.length ? "<table><thead><tr>" + header + "</tr></thead><tbody>" +
    grouped.map(row => '<tr><th scope="row">' + escape(row.label) + "</th><td>" + usd(row.value) +
      '<span class="price-bar" aria-hidden="true"><i style="width:' + row.value / highest * 100 + '%"></i></span></td><td>' + num(row.days) + "</td><td>" + num(row.count) + "</td></tr>").join("") + "</tbody></table>" : "";
  $("#download").disabled = !rows.length;
  if (focused) $('#results-table [data-sort="' + sortedBy + '"]')?.focus();
}

function chooseCity(city) {
  field("city").value = field("city").value === city ? "" : city;
  writeExplore();
}

function updateMarkers() {
  const city = field("city").value;
  $("#clear-city").hidden = !city;
  $("#map-selection").textContent = city ? "Selected: " + city + ". Select it again to clear the filter." : "All cities are included.";
  mapMarkers.forEach(({ name, element, layer }) => {
    const active = city === name;
    const button = element || layer?.getElement();
    button?.setAttribute("aria-pressed",String(active));
    if (layer) layer.setStyle({
      color:"var(--panel)",fillColor:active ? "var(--accent)" : "var(--brand)",
      fillOpacity:1,weight:active ? 3 : 2,radius:active ? 9 : 6,
    });
    if (layer && active) {
      const focused = document.activeElement === button;
      layer.bringToFront();
      if (focused) button.focus({preventScroll:true});
    }
  });
}

function writeExplore(focused = false) {
  const comparable = filteredWithoutCity();
  const city = field("city").value;
  const visible = city ? comparable.filter(row => row.city === city) : comparable;
  writeApplied();
  writeMetrics(visible,comparable,city);
  $("#explore-prices").innerHTML = histogram(
    "Sale price distribution · " + (city || "All cities"),
    "sale price (USD, $100,000 bins starting at the amounts shown)",
    visible.map(row => row.price),priceBuckets,
  );
  writeCompare(comparable);
  writeResults(visible,focused);
  updateMarkers();
  saveView();
}

function mapLocations() {
  return [...groupBy(sales,"city")].map(([name,rows]) => ({
    name, campus:rows[0].campus, latitude:median(rows.map(row => row.latitude).filter(Number.isFinite)),
    longitude:median(rows.map(row => row.longitude).filter(Number.isFinite)),
  })).filter(place => place.latitude !== null && place.longitude !== null);
}


const markerSpacing = 20;

function nearbyMarkers(markers, selected, pointOf) {
  const point = pointOf(selected);
  return markers.filter(marker => marker !== selected && point.distanceTo(pointOf(marker)) < markerSpacing);
}

function fallbackMap(locations) {
  $("#map").classList.add("map-grid");
  $("#map").innerHTML = '<div class="map-fallback"></div><p class="map-caption">City locations · Longitude / latitude</p>';
  const grid = $(".map-fallback");
  let view = {latitude:37,longitude:-98,scale:1};
  const position = ({latitude,longitude}) => ({
    x:50 + (longitude-view.longitude) * view.scale * 86 / 54,
    y:50 - (latitude-view.latitude) * view.scale * 80 / 22,
  });
  const pixel = marker => {
    const {x,y} = position(marker);
    return {distanceTo:other => Math.hypot((x-other.x)*grid.clientWidth/100,(y-other.y)*grid.clientHeight/100),x,y};
  };
  const draw = () => {
    mapMarkers.forEach(marker => {
      const {x,y} = position(marker);
      marker.element.style.left = x + "%";
      marker.element.style.top = y + "%";
      marker.element.hidden = x < 2 || x > 98 || y < 2 || y > 98;
    });
    updateMarkers();
  };
  mapMarkers = locations.map(location => {
    const element = document.createElement("button");
    element.type = "button";
    element.className = "map-dot";
    element.setAttribute("aria-label",location.name);
    const marker = {...location,element};
    element.addEventListener("click",event => {
      const neighbors = event.detail ? nearbyMarkers(mapMarkers,marker,pixel) : [];
      if (!neighbors.length) {
        chooseCity(location.name);
        return;
      }
      const group = [marker,...neighbors];
      view.longitude = (Math.min(...group.map(place=>place.longitude)) + Math.max(...group.map(place=>place.longitude))) / 2;
      view.latitude = (Math.min(...group.map(place=>place.latitude)) + Math.max(...group.map(place=>place.latitude))) / 2;
      do { view.scale *= 1.4; } while (view.scale < 80 &&
        group.some(place => nearbyMarkers(group,place,pixel).length));
      draw();
    });
    grid.append(element);
    return marker;
  });
  resetMapView = () => {
    view = {latitude:37,longitude:-98,scale:1};
    draw();
  };
  draw();
}

function renderMap() {
  const locations = mapLocations();
  if (!window.L) {
    fallbackMap(locations);
    const leafletScript = document.querySelector('script[src*="leaflet"]');
    leafletScript.addEventListener("load",renderMap,{once:true});
    return;
  }
  if (mapView) return;
  $("#map").classList.remove("map-grid");
  $("#map").replaceChildren();
  const L = window.L;
  mapView = L.map("map",{scrollWheelZoom:false,doubleClickZoom:false,maxZoom:14,zoomAnimation:false});
  const bounds = L.latLngBounds(locations.map(place => [place.latitude,place.longitude]));
  resetMapView = () => {
    mapView.stop();
    mapView.invalidateSize({pan:false,animate:false});
    mapView.fitBounds(bounds,{padding:[20,20],maxZoom:6,animate:false});
  };
  resetMapView();

  const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxNativeZoom:12,maxZoom:14,
  });
  let successes = 0;
  let failures = 0;
  tiles.on("tileload",() => successes++);
  tiles.on("tileerror",() => failures++);
  tiles.on("load",() => {
    if (!successes && failures >= 2) {
      $("#map").classList.add("map-grid");
      setTimeout(() => tiles.remove(),0);
    }
  });
  tiles.addTo(mapView);

  const coordinate = marker => marker.layer.getLatLng();
  const position = marker => mapView.latLngToContainerPoint(coordinate(marker));
  mapMarkers = locations.map(({name,campus,latitude,longitude}) => {
    const layer = L.circleMarker([latitude,longitude]).addTo(mapView);
    layer.bindTooltip(escape(name));
    const marker = {name,campus,layer};
    layer.on("click",() => {
      const neighbors = nearbyMarkers(mapMarkers,marker,position);
      if (!neighbors.length) {
        chooseCity(name);
        return;
      }
      const local = mapMarkers.filter(other => other.campus === campus);
      const group = local.length > 1 ? local : [marker,...neighbors];
      const groupBounds = L.latLngBounds(group.map(coordinate));
      const separated = zoom => group.every(place => !nearbyMarkers(mapMarkers,place,item =>
        mapView.project(coordinate(item),zoom)).length);
      const max = mapView.getMaxZoom();
      let zoom = mapView.getZoom() + 1;
      while (zoom < max && !separated(zoom)) zoom++;
      const fitting = mapView.getBoundsZoom(groupBounds,false,L.point(48,48));
      mapView.setView(groupBounds.getCenter(),Math.max(mapView.getZoom() + 1,Math.min(zoom,fitting)),{animate:false});
    });
    const element = layer.getElement();
    element.setAttribute("tabindex","0");
    element.setAttribute("role","button");
    element.setAttribute("aria-label",name);
    element.addEventListener("keydown",event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        chooseCity(name);
      }
    });
    return marker;
  });
  updateMarkers();
}

function writeInsights() {
  const affected = fixed.q2.toSorted((a,b) => b.high-a.high)[0];
  const localAll = sales.filter(row => row.city === affected.label);
  const localValid = scoped.filter(row => row.city === affected.label);
  const localMean = localValid.reduce((total,row) => total+row.price,0) / localValid.length;
  const localMedian = median(localValid.map(row => row.price));
  const before = sales.filter(row => row.price < minPrice).length;
  const above = sales.filter(row => row.price > maxPrice).length;
  const paragraphs = [
    "The data guide flags implausibly low prices and warns that extreme prices can distort comparisons. The public dataset contains " +
      num(before) + " sales below " + usd(minPrice) + " and " + num(above) + " above " + usd(maxPrice) +
      ". For the scoped analyses, I kept transactions at or between both thresholds. This left " + num(scoped.length) + " of " +
      num(sales.length) + " sales. The limits define the study’s scope. Some excluded high-end transactions may be legitimate.",
    affected.label + " had the most sales above the upper threshold (" + num(affected.high) + "), making it useful for showing the effect of the rule. " +
      "Its mean changed from " + usd(affected.average) + " across all " + num(localAll.length) + " sales to " + usd(localMean) +
      " across " + num(localValid.length) + " in-scope sales. Its median moved from " + usd(affected.middle) + " to " +
      usd(localMedian) + ". The mean uses the magnitude of each sale, while the median depends on each observation’s place in the ordered distribution. " +
      "That distinction matters when someone uses a city’s typical price to set a budget.",
    "I kept every source row available for Q2 and for the all-price side of Q3 so readers can see how different rules change the story. " +
      "The two versions answer different business questions: what prices appeared in the source and what prices are typical within the project’s common scope. " +
      "The cutoff is applied before calculating grouped statistics, and every distinct listing remains a separate observation.",
  ];
  $("#quality-figures").innerHTML = [["Mean",affected.average,localMean],["Median",affected.middle,localMedian]].map(([name,all,valid]) =>
    "<p><span>" + name + " sale price, " + escape(affected.label) + "</span><strong>" + usd(valid) + "</strong><span>was " + usd(all) + " with all sales</span></p>").join("");
  $("#quality").innerHTML = paragraphs.map(text => "<p>" + escape(text) + "</p>").join("") +
    "<h4>Price scope comparison for " + escape(affected.label) + "</h4>" +
    table(["Price scope","Sales","Mean price","Median price"],[
      ["All sales",num(localAll.length),usd(affected.average),usd(affected.middle)],
      ["Valid prices",num(localValid.length),usd(localMean),usd(localMedian)],
    ]);
}


function setupTooltips() {
  const box = document.createElement("div");
  box.className = "chart-tooltip";
  box.id = "chart-tooltip";
  box.setAttribute("role","tooltip");
  box.hidden = true;
  document.body.append(box);
  let target;
  const hide = () => {
    target?.removeAttribute("aria-describedby");
    target = null;
    box.hidden = true;
  };
  const show = element => {
    hide();
    target = element;
    target.setAttribute("aria-describedby",box.id);
    box.textContent = element.dataset.tooltip;
    box.hidden = false;
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2 - box.offsetWidth / 2;
    box.style.left = Math.max(8,Math.min(x,innerWidth-box.offsetWidth-8)) + "px";
    box.style.top = (rect.top > box.offsetHeight + 10 ? rect.top-box.offsetHeight-8 : rect.bottom+8) + "px";
  };
  const trigger = event => event.target.closest?.("[data-tooltip]");
  document.addEventListener("pointerover",event => {
    const next = trigger(event);
    if (next && next !== target) show(next);
  });
  document.addEventListener("pointerout",event => {
    const next = trigger(event);
    if (next === target && !target?.contains(event.relatedTarget) && target !== document.activeElement) hide();
  });
  document.addEventListener("focusin",event => {const next = trigger(event); if (next) show(next);});
  document.addEventListener("focusout",event => {if (trigger(event) === target) hide();});
  document.addEventListener("click",event => {const next = trigger(event); if (next) show(next); else hide();});
  document.addEventListener("keydown",event => {if (event.key === "Escape") hide();});
  window.addEventListener("scroll",hide,{passive:true});
  window.addEventListener("resize",hide);
}
function setupNavigation() {
  const links = [...document.querySelectorAll(".top nav a")];
  const sections = links.map(link => $(link.getAttribute("href")));
  const header = $(".top");
  const measure = () => document.documentElement.style.setProperty("--header",header.offsetHeight + "px");
  let queued = false;
  const mark = () => {
    queued = false;
    const line = header.offsetHeight + innerHeight * 0.25;
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const current = atEnd ? sections.length - 1 : sections.findLastIndex(section => section.getBoundingClientRect().top <= line);
    links.forEach((link,index) => index === current ? link.setAttribute("aria-current","true") : link.removeAttribute("aria-current"));
  };
  window.addEventListener("scroll",() => {if (!queued) {queued = true; requestAnimationFrame(mark);}},{passive:true});
  window.addEventListener("resize",() => {measure(); mark();});
  measure();
  mark();
}

function writeHighlights() {
  const costly = extremes(fixed.q1);
  const values = [usd(median(scoped.map(row => row.price))),
    num(median(scoped.map(row => row.days).filter(Number.isFinite))) + " days",
    usd(costly[0].value) + '<small>' + escape(labels(costly)) + "</small>"];
  document.querySelectorAll("#highlights dd").forEach((item,index) => {
    item.classList.remove("skeleton");
    item.innerHTML = values[index];
  });
}

function writePriceLine() {
  const rows = fixed.q1.toSorted((a,b) => a.value - b.value);
  const step = 100000;
  const start = Math.floor(rows[0].value / step) * step;
  const end = Math.ceil(rows.at(-1).value / step) * step;
  const x = value => (value - start) / (end - start) * 100;
  $("#price-line").classList.remove("skeleton");
  $("#price-line").innerHTML = '<figcaption>Median sale price in ' + rows.length + " cities</figcaption>" +
    '<div class="line-track">' + rows.map((row,index) => {
      const edge = index === 0 ? " low" : index === rows.length - 1 ? " high" : "";
      return '<span class="line-city' + edge + '" role="img" style="left:' + x(row.value) + '%" ' + tip(row.label + ": " + usd(row.value)) + ">" +
        (edge ? "<b>" + escape(row.label.split(",")[0]) + "</b><small>" + usd(row.value) + "</small>" : "") + "</span>";
    }).join("") + '</div><div class="line-scale" aria-hidden="true"><span>' + usd(start) + "</span><span>" + usd((start + end) / 2) + "</span><span>" + usd(end) + "</span></div>";
}

function setupEvents() {
  let redrawQueued = false;
  $("#filters").addEventListener("input",event => {
    syncSliders(event.target.name);
    if (event.target.type !== "range") {
      writeExplore();
    } else if (!redrawQueued) {
      redrawQueued = true;
      requestAnimationFrame(() => {
        redrawQueued = false;
        writeExplore();
      });
    }
  });
  // When both handles share a position, either direction should pull them apart.
  $(".dual-range").addEventListener("pointerdown",() => {
    const low = field("minSlider").value;
    tiedDistance = low === field("maxSlider").value ? Number(low) : null;
  });
  for (const name of ["pointerup","pointercancel"]) window.addEventListener(name,() => {tiedDistance = null;});
  $("#filters").addEventListener("reset",() => setTimeout(() => {
    syncSliders();
    writeExplore();
  },0));
  $("#filters").addEventListener("submit",event => event.preventDefault());
  $("#applied").addEventListener("click",event => {
    const chip = event.target.closest("button");
    if (!chip) return;
    const position = [...$("#applied").children].indexOf(chip);
    const keys = "clearAll" in chip.dataset ? filterKeys : chip.dataset.clear.split(" ");
    keys.forEach(key => {field(key).value = baseFilters[key];});
    syncSliders();
    writeExplore();
    const remaining = $("#applied").querySelectorAll("[data-clear]");
    (remaining[Math.min(position,remaining.length - 1)] || field("city")).focus({preventScroll:true});
  });
  $("#download").addEventListener("click",downloadFiltered);
  $("#reset-map").addEventListener("click",() => resetMapView?.());
  $("#clear-city").addEventListener("click",() => {
    field("city").value = "";
    writeExplore();
    field("city").focus({preventScroll:true});
  });
  $("#compare-controls").addEventListener("change",() => writeExplore());
  $("#question-list").addEventListener("input",saveView);
  $("#question-list").addEventListener("change",saveView);
  window.addEventListener("popstate",() => {
    for (const key of filterKeys) field(key).value = baseFilters[key];
    for (const key of scenarioKeys) $("#" + key).value = scenarioDefaults[key];
    loadView();
    syncSliders();
    writeDynamic();
    writeExplore();
  });
  $("#results-table").addEventListener("click",event => {
    const control = event.target.closest("[data-sort]");
    if (!control) return;
    const key = control.dataset.sort;
    ascending = key === sortedBy ? !ascending : key === "label";
    sortedBy = key;
    writeExplore(true);
  });
  $("#share").addEventListener("click",async () => {
    saveView();
    try {
      await navigator.clipboard.writeText(location.href);
      $("#share-status").textContent = "View link copied.";
    } catch {
      $("#share-status").textContent = "Copy the address from your browser to share this view.";
    }
  });
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const label = theme === "dark" ? "Light mode" : "Dark mode";
  $("#theme span").textContent = label;
  $("#theme").setAttribute("aria-label",label);
}
applyTheme(localStorage.getItem("home-sales-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
$("#theme").addEventListener("click",() => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("home-sales-theme",theme);
  applyTheme(theme);
});
$("#retry").addEventListener("click",() => location.reload());

const quarterOf = (year,month) => year * 4 + Math.floor((month - 1) / 3);
const quarterLabel = quarter => "Q" + (quarter % 4 + 1) + " " + Math.floor(quarter / 4);

function* csvRecords(text) {
  let start = 0, quoted = false;
  for (let index = 0; index <= text.length; index++) {
    if (text[index] === '"') quoted = !quoted;
    else if (index === text.length || (text[index] === "\n" && !quoted)) {
      const line = text.slice(start,index).replace(/\r$/,"");
      if (line) yield line;
      start = index + 1;
    }
  }
}

function salesCoverage(source) {
  const column = source.slice(0,source.indexOf("\n")).split(",").indexOf("sale_date");
  let first = "9999", last = "";
  for (const line of csvRecords(source)) {
    const date = line.match(/(?:"(?:[^"]|"")*"|[^,]*)(?:,|$)/g)[column].slice(0,10);
    if (!/^\d{4}-/.test(date)) continue;
    if (date < first) first = date;
    if (date > last) last = date;
  }
  const describe = date => ({year:Number(date.slice(0,4)),quarter:quarterOf(Number(date.slice(0,4)),Number(date.slice(5,7))),
    text:new Date(date + "T00:00:00Z").toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric",timeZone:"UTC"})});
  return {first:describe(first),last:describe(last)};
}

async function initialize() {
  const response = await fetch("data/college_town_home_sales.csv");
  if (!response.ok) throw new Error("Sales download returned HTTP " + response.status);
  csvSource = await response.text();
  sales = parseSales(csvSource);
  coverage = salesCoverage(csvSource);
  scoped = sales.filter(inPriceScope);
  cities = [...groupBy(sales,"city").keys()].sort();
  campuses = [...groupBy(sales,"campus").keys()].sort();
  years = [...new Set(sales.map(row => row.year).filter(Number.isFinite))].sort((a,b) => a-b);
  bedrooms = [...new Set(sales.map(row => row.beds).filter(Number.isFinite))].sort((a,b) => a-b);
  fixed = fixedAnswers(sales,scoped,cities,campuses);
  questionScaffold();
  dynamicControls();
  options(field("city"),cities,undefined,"All cities");
  options(field("year"),years,undefined,"All years");
  options(field("beds"),bedrooms,undefined,"Any");
  options($("#compare-first"),cities,"Champaign, IL");
  options($("#compare-second"),cities,"Urbana, IL");
  scenarioDefaults = Object.fromEntries(scenarioKeys.map(key => [key,$("#" + key).value]));
  loadView();
  syncSliders();
  setupEvents();
  setupTooltips();
  writeFixed();
  writeDynamic();
  writeInsights();
  writeHighlights();
  writePriceLine();
  $("#loading").hidden = true;
  $("#workspace").hidden = false;
  $("#dataset").textContent = num(sales.length) + " recorded sales · " + cities.length + " cities · " + campuses.length + " campus areas";
  writeExplore();
  renderMap();
  setupNavigation();
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:"instant"});
}

initialize().catch(error => {
  console.error(error);
  $("#dataset").textContent = "The sales data did not load. Try reloading the dataset.";
  $("#retry").hidden = false;
  $("#loading").hidden = true;
  $("#highlights").hidden = true;
  $("#price-line").hidden = true;
});
