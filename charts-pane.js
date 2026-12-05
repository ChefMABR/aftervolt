"use strict";

// M6.5 Relay ticket 7: the Goals panel's colony charts (display only), one small line chart per number the
// colony keeps each day (frontier/chronicle.js), with the latest value beside its name. Hovering a day shows
// its value; a folded table lists the last days. world.js calls refreshCharts(document, colony) from
// refreshColonyGoals(); drawColonyCharts(document, host, chronicle) draws into any element, so the finish and
// result screens can reuse it. Redraws only for a new row or another colony.
const CHART_W = 160;
const CHART_H = 40;
const CHART_HOVER_CAP = 90;
const CHART_TABLE_DAYS = 10;
const SVG_NS = "http://www.w3.org/2000/svg";

function chartValue(field, value) {
  return `${Number.isInteger(value) ? value : value.toFixed(1)}${field.unit}`;
}

function drawColonyChart(document, field, days) {
  const figure = document.createElement("figure");
  figure.className = "colony-chart";
  const head = document.createElement("figcaption");
  const name = document.createElement("span");
  name.textContent = field.label;
  const latest = document.createElement("strong");
  const values = days.map(entry => entry.values[field.id]);
  latest.textContent = chartValue(field, values.at(-1));
  head.append(name, latest);
  const top = field.id === "morale" ? 100 : Math.max(1, ...values);
  const x = index => days.length === 1 ? CHART_W : index * CHART_W / (days.length - 1);
  const y = value => CHART_H - 2 - value * (CHART_H - 4) / top;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${CHART_W} ${CHART_H}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${field.label}, day ${days[0].day} to ${days.at(-1).day}: from ${chartValue(field, values[0])}, low ${chartValue(field, Math.min(...values))}, high ${chartValue(field, Math.max(...values))}, now ${chartValue(field, values.at(-1))}`);
  const base = document.createElementNS(SVG_NS, "line");
  base.setAttribute("class", "colony-chart-base");
  base.setAttribute("x1", 0); base.setAttribute("x2", CHART_W);
  base.setAttribute("y1", CHART_H - 2); base.setAttribute("y2", CHART_H - 2);
  const line = document.createElementNS(SVG_NS, "polyline");
  line.setAttribute("class", "colony-chart-line");
  line.setAttribute("points", values.map((value, index) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" "));
  const end = document.createElementNS(SVG_NS, "circle");
  end.setAttribute("class", "colony-chart-end");
  end.setAttribute("cx", x(days.length - 1)); end.setAttribute("cy", y(values.at(-1))); end.setAttribute("r", 3);
  svg.append(base, line, end);
  // Hover targets: one full-height column per day (every few days past the cap), wider than the line.
  const step = Math.ceil(days.length / CHART_HOVER_CAP);
  const width = Math.max(4, CHART_W * step / Math.max(1, days.length - 1));
  for (let index = days.length - 1; index >= 0; index -= step) {
    const hit = document.createElementNS(SVG_NS, "rect");
    hit.setAttribute("class", "colony-chart-hit");
    hit.setAttribute("x", Math.max(0, x(index) - width / 2)); hit.setAttribute("y", 0);
    hit.setAttribute("width", width); hit.setAttribute("height", CHART_H);
    const tip = document.createElementNS(SVG_NS, "title");
    tip.textContent = `Day ${days[index].day}: ${chartValue(field, values[index])}`;
    hit.append(tip);
    svg.append(hit);
  }
  figure.append(head, svg);
  return figure;
}

function drawChartTable(document, fields, days) {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Last days";
  const table = document.createElement("table");
  const headRow = document.createElement("tr");
  for (const text of ["Day", ...fields.map(field => field.label)]) {
    const cell = document.createElement("th");
    cell.textContent = text;
    headRow.append(cell);
  }
  table.append(headRow);
  for (const entry of days.slice(-CHART_TABLE_DAYS).reverse()) {
    const row = document.createElement("tr");
    for (const text of [entry.day, ...fields.map(field => chartValue({ unit: "" }, entry.values[field.id]))]) {
      const cell = document.createElement("td");
      cell.textContent = text;
      row.append(cell);
    }
    table.append(row);
  }
  details.append(summary, table);
  return details;
}

function drawColonyCharts(document, host, { fields, days }) {
  host.replaceChildren(...(days.length ? [...fields.map(field => drawColonyChart(document, field, days)), drawChartTable(document, fields, days)] : []));
}

function refreshCharts(document, colony) {
  const section = document.getElementById("frontier-charts");
  if (!section || !colony.chronicleState) return;
  const state = colony.chronicleState();
  section.hidden = !state.rows.length;
  const host = document.getElementById("frontier-charts-grid");
  // The state object is new for each colony or loaded save, so a replaced colony always redraws.
  if (host.chartsFor === state && host.chartsRows === state.rows.length) return;
  host.chartsFor = state;
  host.chartsRows = state.rows.length;
  drawColonyCharts(document, host, colony.chronicleDays());
}
