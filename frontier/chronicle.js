"use strict";

// M6.5 Relay ticket 7 `colony-charts` (docs/context/relay.md). Every game keeps one row a day, taken at the day's
// end from state: people, food days, power made since the last row (kJ, from charcoal the generator burned), credits
// held, techs known and average morale. Saved as `save.chronicle` `{ from, burned, rows }`: `from` is the first day
// a row may record, `burned` the generator's charcoal count at the last row (so the next row's power is a
// difference), and each row starts with its day. The day count follows the current Day length, so a pace change
// can skip days (shorter days) or wait (longer days) rather than rewrite rows. A save from before this block
// starts at the next day.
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

  // From step(): a row once a day ends that is later than the last row.
  advanceChronicle() {
    const state = this.chronicleState();
    const day = Math.floor(this.tick / (this.dayTicks() * 60));
    if (day < state.from || day <= (state.rows.at(-1)?.[0] ?? 0)) return;
    const burned = this.power.burned;
    state.rows.push(this.chronicleRow(day, burned - state.burned));
    state.burned = burned;
  }

  // [day, people, food days, power kJ, credits, techs, morale]: the day, then CHRONICLE_FIELDS in order.
  chronicleRow(day, charcoal) {
    const food = this.foodLedger().daysLeft;
    const scores = this.moraleLedger().map(entry => entry.score);
    return [
      day,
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
      days: state.rows.map(([day, ...row]) => ({ day, values: Object.fromEntries(CHRONICLE_FIELDS.map((field, k) => [field.id, row[k]])) })),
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
  // Days are counted at the Day length of their time, so the bound is the shortest day the pace allows.
  const lastDay = Math.floor(tick / (151 * 0.25 * 60));
  const number = value => Number.isFinite(value) && value >= 0;
  valid(record(block) && Number.isSafeInteger(block.from) && block.from >= 1 && block.from <= lastDay + 1
    && whole(block.burned) && block.burned <= run.power.burned && Array.isArray(block.rows)
    && block.rows.every((row, index) => Array.isArray(row) && row.length === CHRONICLE_FIELDS.length + 1 && row.every(number)
      && Number.isSafeInteger(row[0]) && row[0] >= block.from && row[0] <= lastDay && (index === 0 || row[0] > block.rows[index - 1][0])
      && whole(row[1]) && row[2] <= CHRONICLE_FOOD_CAP && whole(row[4]) && whole(row[5]) && row[6] <= 100), "chronicle");
  run.chronicle = { from: block.from, burned: block.burned, rows: block.rows.map(row => [...row]) };
}
