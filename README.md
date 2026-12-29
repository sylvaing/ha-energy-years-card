# Energy years card

[Version française](README.fr.md)

A Home Assistant card that puts your years side by side, month by month: energy, gas, or any meter that adds up. It works with **[MyElectricalData](https://www.v2.myelectricaldata.fr)**, which brings the history of a French Linky meter into Home Assistant.

![The card on a desktop](docs/images/desktop-en.png)

*All screenshots show made-up sample data.*

- One block per year: total, cost, change from the year before, and the twelve months.
- Every bar starts at zero and uses the same scale, so the years really compare.
- The black mark on each bar is the same month a year earlier.
- The running year is compared over the same days, not with a whole year.
- A new year appears by itself, as soon as it has data.
- On a phone, one year at a time, with buttons to switch.
- Follows your Home Assistant theme, light or dark. In English and French.

| Phone | Dark theme |
| --- | --- |
| <img src="docs/images/phone-en.png" width="260" alt="The card on a phone"> | <img src="docs/images/desktop-dark.png" width="560" alt="The card with the dark theme"> |

## Install

With [HACS](https://hacs.xyz):

1. In HACS, open the menu ⋮ and choose **Custom repositories**.
2. Add `https://github.com/sylvaing/ha-energy-years-card`, type **Dashboard**.
3. Install **Energy years card**, then reload your browser.

By hand: copy `dist/energy-years-card.js` to `/config/www/`, then add `/local/energy-years-card.js` as a **JavaScript module** in *Settings → Dashboards → ⋮ → Resources*.

Tested with Home Assistant 2026.12.

## Use it with MyElectricalData (Linky)

[MyElectricalData](https://www.v2.myelectricaldata.fr) fetches your Linky readings from Enedis and can write them to the long-term statistics of Home Assistant, which are never purged. The card reads those statistics. You need MyElectricalData V2, already collecting your data.

**1. Export to Home Assistant.** On the Home Assistant page of MyElectricalData, fill in the *API Statistiques (WebSocket)* part (labels are in French):

| Field | Value |
| --- | --- |
| URL Home Assistant | the address of your Home Assistant, such as `http://homeassistant.local:8123` |
| Token d'accès longue durée | a long-lived access token, created in your Home Assistant profile with an administrator account |
| Préfixe des statistiques | `myelectricaldata` |
| Mode d'import | **Différentiel (rapide)**: the first run sends the whole history, the next ones only what is new |

> [!WARNING]
> **Complet (réinitialise)** first deletes every statistic that has this prefix. Do not use it if you want to keep history that MyElectricalData no longer has.

Run the export once, then set it to run automatically. Without that, the card stops at the last export.

**2. Add the card.** Edit a dashboard, add a card and search for **Energy years card**. Under *Statistic to show*, pick the consumption of your meter. Its name holds your meter number (PDL), and its id looks like `myelectricaldata:consumption_12345678901234_base`.

**3. Set the price** of a kWh if you want the cost.

**Good to know**

- Enedis publishes readings the next day, so the card is always about a day behind.
- With a peak / off-peak offer, MyElectricalData exports one series per tariff. The card shows one series, so it does not add them up yet.
- Do not add the Linky series to the Energy dashboard if another meter already measures the grid there: it would be counted twice.

## Settings

Everything can be set in the visual editor.

<img src="docs/images/settings-en.png" width="640" alt="The visual editor of the card">

| Setting | YAML | Default | |
| --- | --- | --- | --- |
| Statistic to show | `statistic` | required | A cumulative statistic: energy, gas, water… The list only offers those. |
| Title | `title` | none | |
| Price per unit | `price` | none | One price for every year. It answers "what would that year cost at this price?". |
| Cost statistic | `cost_statistic` | none | Uses amounts already computed, instead of the price. |
| Years shown in detail | `years` | `7` | Older years stay in the "All years" block. |

```yaml
type: custom:energy-years-card
statistic: myelectricaldata:consumption_12345678901234_base
title: Linky
price: 0.2001
```

The card needs room to show several years side by side: use a **Panel (single card)** view, or a full-width card in a sections view. Under 600 px it switches to one year at a time.

## Other meters

Any entity with a `total` or `total_increasing` state class works, such as a gas meter:

```yaml
type: custom:energy-years-card
statistic: sensor.gas_meter
title: Gas
```

![The card with a gas meter](docs/images/gas.png)

Energy is always shown in kWh, other meters in their own unit. A first year that starts after January is marked as incomplete, and the next year is not compared with it.

## Development

No build step: `dist/energy-years-card.js` is the source. Run the tests with `node --test`.

## License

[MIT](LICENSE). This project is not affiliated with MyElectricalData or Enedis.
