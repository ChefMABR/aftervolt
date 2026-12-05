"use strict";

// M6.5 Relay ticket 7 `colony-charts` (docs/context/relay.md). Every game keeps one row a day, taken at the day's
// last tick from state: people, food days, power made that day (kJ, from charcoal the generator burned), credits
// held, techs known and average morale. Saved as `save.chronicle` `{ from, burned, rows }`: `from` is the day of the
// first row, `burned` the generator's charcoal count at the last row (so the next row's power is a difference), and
// rows run without gaps up to the last whole day. A save from before this block starts its rows at the next day.
// Changes no play. The Goals panel draws them (charts-pane.js); the finish and result screens reuse that.
const CHRONICLE_FIELDS = Object.freeze([
  { id: "people", label: "People", unit: "" },
  { id: "food", label: "Food", unit: " days" },
  { id: "power", label: "Power made", unit: " kJ" },
  { id: "credits", label: "Credits", unit: "" },
  { id: "techs", label: "Techs known", unit: "" },
  { id: "morale", label: "Morale", unit: "" },
].map(Object.freeze));
// Food days past this read as plenty; the cap keeps a camp with a big store from flattening the chart.
const CHRONICLE_FOOD_CAP = 99;

frontierMixin(FrontierColony, class {
  chronicleState() {
    this.chronicle ??= { from: 1, burned: 0, rows: [] };
    return this.chronicle;
  }

  // From step(): a row at the end of each day.
  advanceChronicle() {
    const day = this.dayTicks() * 60;
    if (this.tick % day !== 0) return;
    const state = this.chronicleState();
    const burned = this.power.burned;
    state.rows.push(this.chronicleRow(burned - state.burned));
    state.burned = burned;
  }

  // [people, food days, power kJ, credits, techs, morale], in CHRONICLE_FIELDS order.
  chronicleRow(charcoal) {
    const food = this.foodLedger().daysLeft;
    const scores = this.moraleLedger().map(entry => entry.score);
    return [
      this.peopleCount(),
      Math.min(CHRONICLE_FOOD_CAP, Math.round(food * 10) / 10),
      charcoal * CHARCOAL_USABLE_JOULES / 1000,
      this.market.treasury + this.market.escrow,
      this.researchOn() ? this.research.known.length : 0,
      scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0,
    ];
  }

  // Display: { fields, days: [{ day, values: { id: number } }] }, oldest first.
  chronicleDays() {
    const state = this.chronicleState();
    return {
      fields: CHRONICLE_FIELDS,
      days: state.rows.map((row, index) => ({ day: state.from + index, values: Object.fromEntries(CHRONICLE_FIELDS.map((field, k) => [field.id, row[k]])) })),
    };
  }
});

// Save section, after the power (the charcoal burned) and the market (credits). Every save from this ticket on carries it.
function saveChronicle(ctx) {
  const { run, save, tick, valid, whole, record } = ctx;
  const block = save.chronicle;
  const day = run.dayTicks() * 60;
  if (block === undefined) {
    // An older save: rows start with the next whole day.
    run.chronicle = { from: Math.floor(tick / day) + 1, burned: run.power.burned, rows: [] };
    return;
  }
  const number = value => Number.isFinite(value) && value >= 0;
  valid(record(block) && Number.isSafeInteger(block.from) && block.from >= 1 && whole(block.burned) && block.burned <= run.power.burned
    && Array.isArray(block.rows) && block.from + block.rows.length === Math.floor(tick / day) + 1
    && block.rows.every(row => Array.isArray(row) && row.length === CHRONICLE_FIELDS.length && row.every(number)
      && whole(row[0]) && row[1] <= CHRONICLE_FOOD_CAP && whole(row[3]) && whole(row[4]) && row[5] <= 100), "chronicle");
  run.chronicle = { from: block.from, burned: block.burned, rows: block.rows.map(row => [...row]) };
}
