/*
 * Energy years card for Home Assistant
 * Compares a cumulative statistic (energy, gas...) year by year, month by month.
 * https://github.com/sylvaing/ha-energy-years-card - MIT License
 */
export const VERSION = "0.1.0";

const CARD = "energy-years-card";
const EDITOR = "energy-years-card-editor";
const DEFAULT_YEARS = 7;
const REFRESH_MS = 15 * 60 * 1000;
const DAY_MS = 86400000;
const ENERGY_UNITS = ["mWh", "Wh", "kWh", "MWh", "GWh", "TWh"];

const STRINGS = {
  en: {
    to: "to {date}",
    since: "since {date}",
    full: "full year",
    first: "first year",
    partial: "{year} is incomplete",
    vs: "vs {year}",
    same: "vs {year}, same period",
    legend: "same month, a year earlier",
    unit: "{unit} per month, same scale everywhere",
    price: "cost at {price} per {unit}",
    all: "All years",
    allShort: "All",
    ago: "a year earlier: {value}",
    loading: "Loading…",
    pick: "Choose a statistic in the card settings.",
    empty: "No data for this statistic. It must be a meter that adds up, such as energy in kWh or gas in m³.",
    error: "The statistics could not be read: {message}",
    e_statistic: "Statistic to show",
    e_title: "Title",
    e_price: "Price per unit",
    e_price_help: "One price for every year. Leave empty to hide the cost.",
    e_cost: "Cost statistic",
    e_cost_help: "Optional. Used instead of the price.",
    e_years: "Years shown in detail",
  },
  fr: {
    to: "au {date}",
    since: "depuis {date}",
    full: "année complète",
    first: "première année",
    partial: "{year} est incomplète",
    vs: "vs {year}",
    same: "vs {year}, à date égale",
    legend: "même mois, un an avant",
    unit: "{unit} par mois, même échelle partout",
    price: "coût à {price} par {unit}",
    all: "Toutes les années",
    allShort: "Toutes",
    ago: "un an avant : {value}",
    loading: "Chargement…",
    pick: "Choisis une statistique dans les réglages de la carte.",
    empty: "Aucune donnée pour cette statistique. Il faut un compteur qui s'accumule, comme une énergie en kWh ou du gaz en m³.",
    error: "Impossible de lire les statistiques : {message}",
    e_statistic: "Statistique à afficher",
    e_title: "Titre",
    e_price: "Prix par unité",
    e_price_help: "Un seul prix pour toutes les années. Vide : pas de coût affiché.",
    e_cost: "Statistique de coût",
    e_cost_help: "Facultatif. Utilisée à la place du prix.",
    e_years: "Années affichées en détail",
  },
};

export const translate = (lang, key, vars = {}) => {
  const strings = STRINGS[String(lang || "en").split("-")[0]] || STRINGS.en;
  return strings[key].replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "");
};

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );

/** Calendar date of a timestamp in the time zone of Home Assistant. */
export const localDate = (ms, timeZone) => {
  const parts = {};
  for (const { type, value } of new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(ms)) {
    parts[type] = Number(value);
  }
  return { year: parts.year, month: parts.month, day: parts.day };
};

const rank = (date) => date.month * 100 + date.day;
const total = (values) => values.reduce((sum, v) => sum + (v ?? 0), 0);

/**
 * Turn monthly rows (whole history) and daily rows (the last two years) into
 * one entry per year, newest first.
 *
 * The latest year is compared with the previous one over the same days. A day
 * that is not over yet counts in the total but not in the comparison.
 */
export const buildYears = ({ monthly, daily, costs = null, price = null, timeZone, now = Date.now() }) => {
  const byYear = new Map();
  for (const row of monthly) {
    if (row.change === null || row.change === undefined) continue;
    const { year, month } = localDate(row.start, timeZone);
    if (!byYear.has(year)) byYear.set(year, Array(12).fill(null));
    byYear.get(year)[month - 1] = row.change;
  }
  if (!byYear.size) return [];

  const costByYear = new Map();
  for (const row of costs ?? []) {
    const { year } = localDate(row.start, timeZone);
    costByYear.set(year, (costByYear.get(year) ?? 0) + (row.change ?? 0));
  }

  const latest = Math.max(...byYear.keys());
  const first = Math.min(...byYear.keys());
  const firstMonth = byYear.get(first).findIndex((v) => v !== null) + 1;

  const today = localDate(now, timeZone);
  const days = daily
    .filter((row) => row.change !== null && row.change !== undefined)
    .map((row) => ({ ...localDate(row.start, timeZone), change: row.change }));
  const latestDays = days.filter((d) => d.year === latest);
  const isToday = (d) => d.year === today.year && rank(d) === rank(today);
  const last = latestDays.at(-1) ?? null;
  const lastFull = latestDays.filter((d) => !isToday(d)).at(-1) ?? null;
  const running = last !== null && rank(last) < 1231;
  const upTo = (year, month = null) =>
    lastFull === null
      ? null
      : total(
          days
            .filter((d) => d.year === year && rank(d) <= rank(lastFull) && (month === null || d.month === month))
            .map((d) => d.change)
        );

  return [...byYear.keys()]
    .sort((a, b) => b - a)
    .map((year) => {
      const months = byYear.get(year);
      const before = byYear.get(year - 1) ?? null;
      const current = year === latest;
      const comparable = before !== null && !(year - 1 === first && firstMonth > 1);
      const sum = total(months);

      let value = sum;
      let base = comparable ? total(before) : null;
      if (current && running) {
        value = upTo(year);
        base = comparable ? upTo(year - 1) : null;
      }
      const previous = months.map((_, i) => {
        if (!before) return null;
        if (current && running) {
          if (i + 1 > last.month) return null;
          if (i + 1 === last.month) return lastFull?.month === last.month ? upTo(year - 1, i + 1) : null;
        }
        return before[i];
      });

      return {
        year,
        months,
        previous,
        total: sum,
        cost: costs ? (costByYear.get(year) ?? null) : price === null ? null : sum * price,
        delta: base > 0 && value !== null ? value / base - 1 : null,
        current,
        until: current && running ? last : null,
        since: year === first && firstMonth > 1 ? firstMonth : null,
        hasPrevious: before !== null,
        comparable,
      };
    });
};

const BaseElement = globalThis.HTMLElement ?? class {};

const STYLE = `
  :host { display: block; container-type: inline-size; color: var(--primary-text-color);
    font-family: var(--ha-font-family-body, Roboto, sans-serif);
    --past: color-mix(in srgb, var(--primary-color) 45%, var(--card-background-color, #fff));
    --less: color-mix(in srgb, var(--success-color, #43a047) 65%, var(--primary-text-color));
    --more: color-mix(in srgb, var(--error-color, #db4437) 80%, var(--primary-text-color)); }
  header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px 32px; padding: 0 4px 16px; }
  h2, h3, p, ul { margin: 0; padding: 0; }
  h2 { font-size: 24px; font-weight: 400; line-height: 32px; }
  h3 { font-size: 20px; font-weight: 500; line-height: 28px; }
  .notes { display: flex; flex-wrap: wrap; gap: 4px 24px; font-size: 14px; line-height: 20px; color: var(--secondary-text-color); }
  .tick { display: inline-block; width: 2px; height: 16px; margin-right: 8px; vertical-align: -3px; background: var(--primary-text-color); }
  .chips { display: none; gap: 6px; overflow-x: auto; padding: 2px 2px 12px; }
  .chips button { flex: 0 0 auto; height: 44px; padding: 0 14px; border-radius: 22px; cursor: pointer; font: 500 15px var(--ha-font-family-body, Roboto, sans-serif);
    border: 1px solid var(--divider-color); background: var(--card-background-color); color: var(--primary-text-color); }
  .chips button[aria-pressed="true"] { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 15%, var(--card-background-color)); }
  .chips button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 14px; }
  ha-card { display: block; padding: 16px 18px 14px; box-sizing: border-box; }
  :host([panel]) { box-sizing: border-box; padding: 16px; }
  :host([panel]) ha-card { border: 1px solid var(--ha-card-border-color, var(--divider-color)); border-radius: 12px; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .muted { color: var(--secondary-text-color); }
  .state { font-size: 13px; }
  .big { margin-top: 8px; font-variant-numeric: tabular-nums; }
  .big > :first-child { font-size: 36px; line-height: 42px; white-space: nowrap; }
  .big small { font-size: 16px; color: var(--secondary-text-color); }
  .cost { font-size: 22px; white-space: nowrap; }
  .delta { margin: 2px 0 14px; font-size: 14px; line-height: 20px; }
  .less { color: var(--less); font-weight: 500; }
  .more { color: var(--more); font-weight: 500; }
  ul { list-style: none; font-size: 14px; font-variant-numeric: tabular-nums; }
  .months li { display: flex; align-items: center; gap: 10px; height: 26px; }
  .months .name { width: 40px; flex-shrink: 0; color: var(--secondary-text-color); }
  .months .value { min-width: 42px; flex-shrink: 0; text-align: right; }
  .track { position: relative; flex: 1 1 0; height: 16px; border-radius: 0 3px 3px 0; background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }
  .fill { position: absolute; inset: 0 auto 0 0; border-radius: 0 3px 3px 0; background: var(--past); }
  .now .fill { background: var(--primary-color); }
  .was { position: absolute; top: -2px; bottom: -2px; width: 2px; background: var(--primary-text-color); }
  .totals { display: flex; flex-direction: column; justify-content: space-between; gap: 10px; margin-top: 14px; }
  .totals .row { margin-bottom: 6px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .message { padding: 24px 18px; line-height: 22px; }
  @container (max-width: 599px) {
    header { padding-bottom: 8px; }
    .notes .wide { display: none; }
    .chips { display: flex; }
    .grid { display: block; }
    .grid ha-card:not([selected]) { display: none; }
    .big > :first-child { font-size: 42px; line-height: 48px; }
    .cost { font-size: 24px; }
    .months li { height: 40px; }
    .months .track, .totals .track { height: 22px; }
    ul { font-size: 15px; }
  }
`;

export class EnergyYearsCard extends BaseElement {
  constructor() {
    super();
    this.attachShadow?.({ mode: "open" });
    this._selected = null;
    this._fetchedAt = 0;
    this._request = 0;
  }

  static getConfigElement() {
    return document.createElement(EDITOR);
  }

  static async getStubConfig(hass) {
    let statistic = "";
    try {
      const list = await hass.callWS({ type: "recorder/list_statistic_ids", statistic_type: "sum" });
      const energy = list.filter((s) => ENERGY_UNITS.includes(s.statistics_unit_of_measurement));
      const best = energy.find((s) => s.statistic_id.startsWith("myelectricaldata:consumption")) ?? energy[0];
      statistic = best?.statistic_id ?? "";
    } catch (_err) {
      // The card then asks for a statistic.
    }
    return { statistic };
  }

  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    const price = config.price === undefined || config.price === null || config.price === "" ? null : Number(config.price);
    if (price !== null && !Number.isFinite(price)) throw new Error("price must be a number");
    const years = config.years === undefined || config.years === null ? DEFAULT_YEARS : Number(config.years);
    if (!Number.isInteger(years) || years < 1) throw new Error("years must be a whole number, 1 or more");
    const source = (c) => JSON.stringify([c?.statistic, c?.cost_statistic]);
    const changed = source(config) !== source(this._config);
    this._config = { ...config, price, years };
    if (changed) {
      this._rows = null;
      this._error = null;
      this._selected = null;
      this._fetchedAt = 0;
    }
    this._load();
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    this._load();
    if (!old || old.language !== hass.language || old.locale?.language !== hass.locale?.language) this._render();
  }

  /** Set by Home Assistant. A panel view removes margins and card borders. */
  set layout(layout) {
    this.toggleAttribute("panel", layout === "panel");
  }

  getCardSize() {
    return 12;
  }

  getGridOptions() {
    return { columns: "full", min_columns: 6 };
  }

  async _load() {
    const { statistic, cost_statistic: costStatistic } = this._config ?? {};
    if (!this._hass || !statistic || Date.now() - this._fetchedAt < REFRESH_MS) return;
    this._fetchedAt = Date.now();
    const request = ++this._request;
    const query = (id, period, start) =>
      this._hass
        .callWS({
          type: "recorder/statistics_during_period",
          start_time: new Date(start).toISOString(),
          statistic_ids: [id],
          period,
          types: ["change"],
          units: { energy: "kWh" },
        })
        .then((result) => result[id] ?? []);
    try {
      const [monthly, meta, costs] = await Promise.all([
        query(statistic, "month", Date.UTC(1990, 0, 1)),
        this._hass.callWS({ type: "recorder/get_statistics_metadata", statistic_ids: [statistic] }),
        costStatistic ? query(costStatistic, "month", Date.UTC(1990, 0, 1)) : null,
      ]);
      let daily = [];
      if (monthly.length) {
        const { year } = localDate(monthly.at(-1).start, this._timeZone);
        daily = await query(statistic, "day", Date.UTC(year - 1, 0, 1) - 2 * DAY_MS);
      }
      if (request !== this._request) return;
      const unit = meta[0]?.statistics_unit_of_measurement ?? "";
      this._rows = { monthly, daily, costs, unit: ENERGY_UNITS.includes(unit) ? "kWh" : unit };
      this._error = null;
    } catch (err) {
      if (request !== this._request) return;
      this._error = err?.message ?? String(err);
    }
    this._render();
  }

  get _timeZone() {
    return this._hass?.config?.time_zone;
  }

  get _lang() {
    return this._hass?.locale?.language || this._hass?.language || "en";
  }

  _t(key, vars) {
    return translate(this._lang, key, vars);
  }

  _number(value, digits = 0) {
    return new Intl.NumberFormat(this._lang, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
  }

  _money(value, options = { maximumFractionDigits: 0 }) {
    return new Intl.NumberFormat(this._lang, {
      style: "currency",
      currency: this._hass?.config?.currency || "EUR",
      ...options,
    }).format(value);
  }

  _monthName(index, style) {
    return new Intl.DateTimeFormat(this._lang, { month: style, timeZone: "UTC" }).format(Date.UTC(2024, index, 15));
  }

  _month(index) {
    const name = this._monthName(index, "short");
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  _date({ month, day }) {
    return new Intl.DateTimeFormat(this._lang, { month: "long", day: "numeric", timeZone: "UTC" }).format(
      Date.UTC(2024, month - 1, day)
    );
  }

  _delta(entry) {
    if (!entry.hasPrevious) return `<span class="muted">${this._t("first")}</span>`;
    const year = entry.year - 1;
    if (!entry.comparable) return `<span class="muted">${this._t("partial", { year })}</span>`;
    const versus = this._t(entry.until ? "same" : "vs", { year });
    if (entry.delta === null) return `<span class="muted">${versus}</span>`;
    const sign = entry.delta < 0 ? "−" : "+";
    const percent = new Intl.NumberFormat(this._lang, {
      style: "percent",
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(Math.abs(entry.delta));
    return `<span class="${entry.delta < 0 ? "less" : "more"}">${sign}${percent}</span> <span class="muted">${versus}</span>`;
  }

  _status(entry) {
    if (entry.until) return this._t("to", { date: this._date(entry.until) });
    if (entry.since) return this._t("since", { date: this._monthName(entry.since - 1, "long") });
    return this._t("full");
  }

  _yearCard(entry, scale, unit) {
    const width = (value) => `${Math.max(0, Math.min(100, (value / scale) * 100)).toFixed(1)}%`;
    const months = entry.months
      .map((value, i) => {
        const before = entry.previous[i];
        const ago = before === null ? "" : this._t("ago", { value: `${this._number(before)} ${unit}` });
        return `<li title="${escapeHtml(ago)}"><span class="name">${this._month(i)}</span>
          <span class="track">${value === null ? "" : `<span class="fill" style="width:${width(value)}"></span>`}${
            before === null ? "" : `<span class="was" style="left:min(${width(before)}, calc(100% - 2px))"></span>`
          }</span><span class="value">${value === null ? "–" : this._number(value)}</span><span class="sr">${escapeHtml(ago)}</span></li>`;
      })
      .join("");
    return `<ha-card class="${entry.current ? "now" : ""}" data-key="${entry.year}">
      <div class="row"><h3>${entry.year}</h3><span class="state muted">${this._status(entry)}</span></div>
      <div class="row big"><span>${this._number(entry.total)} <small>${escapeHtml(unit)}</small></span>${
        entry.cost === null ? "" : `<span class="cost">${this._money(entry.cost)}</span>`
      }</div>
      <p class="delta">${this._delta(entry)}</p>
      <ul class="months">${months}</ul>
    </ha-card>`;
  }

  _allCard(entries, unit) {
    const max = Math.max(...entries.map((e) => e.total), 1e-9);
    const rows = entries
      .map(
        (e) => `<li class="${e.current ? "now" : ""}"><div class="row"><span>${e.year}</span><span>${this._number(e.total)} ${escapeHtml(unit)}</span></div>
        <div class="track"><span class="fill" style="width:${Math.max(0, (e.total / max) * 100).toFixed(1)}%"></span></div></li>`
      )
      .join("");
    return `<ha-card data-key="all"><h3>${this._t("all")}</h3><ul class="totals">${rows}</ul></ha-card>`;
  }

  _select(key) {
    this._selected = key;
    for (const card of this.shadowRoot.querySelectorAll(".grid ha-card")) card.toggleAttribute("selected", card.dataset.key === key);
    for (const chip of this.shadowRoot.querySelectorAll(".chips button")) chip.setAttribute("aria-pressed", String(chip.dataset.key === key));
  }

  _render() {
    if (!this.shadowRoot || !this._config || !this._hass) return;
    const message = (text) => {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card class="message">${escapeHtml(text)}</ha-card>`;
    };
    if (!this._config.statistic) return message(this._t("pick"));
    if (!this._rows) return message(this._error ? this._t("error", { message: this._error }) : this._t("loading"));

    const { monthly, daily, costs, unit } = this._rows;
    const entries = buildYears({ monthly, daily, costs, price: this._config.price, timeZone: this._timeZone });
    if (!entries.length) return message(this._t("empty"));

    const detailed = entries.slice(0, this._config.years);
    const scale = Math.max(...detailed.flatMap((e) => [...e.months, ...e.previous]).map((v) => v ?? 0), 1e-9) * 1.02;
    const price =
      this._config.price !== null && !costs
        ? `<span class="wide">${escapeHtml(this._t("price", { price: this._money(this._config.price, { maximumFractionDigits: 4 }), unit }))}</span>`
        : "";
    const keys = [...detailed.map((e) => String(e.year)), "all"];
    const scroll = this.shadowRoot.querySelector(".chips")?.scrollLeft ?? 0;
    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
      <header>${this._config.title ? `<h2>${escapeHtml(this._config.title)}</h2>` : ""}
        <div class="notes"><span><span class="tick"></span>${this._t("legend")}</span><span class="wide">${escapeHtml(this._t("unit", { unit }))}</span>${price}</div></header>
      <div class="chips">${keys
        .map((key) => `<button type="button" data-key="${key}">${key === "all" ? this._t("allShort") : key}</button>`)
        .join("")}</div>
      <div class="grid">${detailed.map((e) => this._yearCard(e, scale, unit)).join("")}${this._allCard(entries, unit)}</div>`;
    for (const chip of this.shadowRoot.querySelectorAll(".chips button")) {
      chip.addEventListener("click", () => this._select(chip.dataset.key));
    }
    this._select(keys.includes(this._selected) ? this._selected : keys[0]);
    this.shadowRoot.querySelector(".chips").scrollLeft = scroll;
  }
}

/** Loads the statistic picker, which Home Assistant only downloads on demand. */
const loadPicker = async (hass, parent) => {
  if (customElements.get("ha-statistic-picker")) return;
  const helper = document.createElement("ha-selector");
  helper.hass = hass;
  helper.selector = { statistic: {} };
  helper.style.display = "none";
  // Inside the dialog, so that it finds the contexts it needs.
  parent.append(helper);
  try {
    await Promise.race([
      customElements.whenDefined("ha-statistic-picker"),
      new Promise((_, reject) => setTimeout(() => reject(new Error("ha-statistic-picker is not available")), 10000)),
    ]);
  } finally {
    helper.remove();
  }
};

export class EnergyYearsCardEditor extends BaseElement {
  setConfig(config) {
    this._config = { ...config };
    this._update();
  }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  async _build() {
    this._building = true;
    this.style.cssText = "display:flex;flex-direction:column;gap:24px";
    const t = (key) => translate(this._hass.locale?.language || this._hass.language, key);
    let pickers = true;
    try {
      await loadPicker(this._hass, this);
    } catch (_err) {
      pickers = false;
    }
    const picker = (key, label, unitClass, helper) => {
      const el = document.createElement(pickers ? "ha-statistic-picker" : "ha-textfield");
      el.label = t(label);
      if (helper) el.helper = t(helper);
      if (pickers) {
        el.statisticTypes = "sum";
        if (unitClass) el.includeUnitClass = unitClass;
      }
      el.addEventListener(pickers ? "value-changed" : "change", (ev) => {
        ev.stopPropagation();
        this._change({ [key]: (pickers ? ev.detail.value : el.value) || undefined });
      });
      return el;
    };
    this._statistic = picker("statistic", "e_statistic", ["energy", "volume"]);
    this._cost = picker("cost_statistic", "e_cost", null, "e_cost_help");
    this._form = document.createElement("ha-form");
    this._form.schema = [
      { name: "title", selector: { text: {} } },
      { name: "price", selector: { number: { min: 0, step: "any", mode: "box" } } },
      { name: "years", default: DEFAULT_YEARS, selector: { number: { min: 1, max: 30, mode: "box" } } },
    ];
    this._form.computeLabel = (field) => t(`e_${field.name}`);
    this._form.computeHelper = (field) => (field.name === "price" ? t("e_price_help") : undefined);
    this._form.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      this._change(ev.detail.value);
    });
    this.replaceChildren(this._statistic, this._form, this._cost);
    this._built = true;
    this._update();
  }

  _update() {
    if (!this._hass || !this._config) return;
    if (!this._built) {
      if (!this._building) this._build();
      return;
    }
    for (const el of [this._statistic, this._cost, this._form]) el.hass = this._hass;
    this._statistic.value = this._config.statistic ?? "";
    this._cost.value = this._config.cost_statistic ?? "";
    const { title = "", price, years = DEFAULT_YEARS } = this._config;
    this._form.data = { title, price, years };
  }

  _change(changes) {
    const config = { ...this._config, ...changes };
    for (const key of ["title", "price", "years", "cost_statistic"]) {
      if (config[key] === undefined || config[key] === null || config[key] === "") delete config[key];
    }
    if (config.years === DEFAULT_YEARS) delete config.years;
    if (JSON.stringify(config) === JSON.stringify(this._config)) return;
    this._config = config;
    this._update();
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }
}

if (globalThis.customElements && !customElements.get(CARD)) {
  customElements.define(CARD, EnergyYearsCard);
  customElements.define(EDITOR, EnergyYearsCardEditor);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: CARD,
    name: "Energy years card",
    description: "Compare energy use year by year and month by month.",
    preview: true,
    documentationURL: "https://github.com/sylvaing/ha-energy-years-card",
  });
  console.info(`%c ENERGY-YEARS-CARD %c ${VERSION} `, "background:#009ac7;color:#fff", "");
}
