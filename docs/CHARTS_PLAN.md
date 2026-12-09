# Charts plan

Written 8 December 2026. The monitor card is live. Rows 1 to 7 below were built the same day (on the laptop until pushed).

## The rule

Every chart says its point in one sentence, and the picture shows that sentence.

1. **Headline is the finding**, not the topic: "23 of 24 districts have no monitor in the national live feed", not "Monitors by district". Say "in the national live feed": city plans name other monitors, run by industry or not publishing there.
2. **One thing stands out.** The rest is grey.
3. **Compare against a line people can trust:** a national standard, an official class, or the other districts.
4. **Show what is missing** as its own mark. A blank is information.
5. **Published figures only**, with the source under each chart. Satellite figures say "estimate".

## What we have today

| Where | Today | Problem | Change to | Order |
|---|---|---|---|---|
| District panel: monitors | 24 bars, one visible | The biggest finding we have is nearly invisible | Map of Jharkhand, only districts with a monitor filled | 1 |
| District panel: ground water | Split bar, 5-row key, then 10 more rows | The same thing three times, no sense of the state | One dot per block in the state, this district outlined, the 70% and 100% lines | 2 |
| District panel: land cover | Donut with a Pie/Bar switch | Slices are hard to compare; the switch asks the reader to design the chart | 100 squares, no switch | 3 |
| District panel: people and forest by district | 24 unnamed bars | Only two districts can be read | One line with 24 dots: this district and both ends named | 4 |
| District panel: tribes and towns | One long bar, five slivers | The bars carry nothing | Tribes: one bar split into parts. Towns: circles on a small district map | 4 |
| Monitor card: daily levels | A line with no reference | "Is this bad?" has no answer | Add the national 24-hour standard: PM2.5 60, PM10 100, NO₂ 80, SO₂ 80 µg/m³. None for CO and O₃, whose standards are not daily | 5 |
| Evidence page | A large "<1%" box and a table | Reads as a report | The monitor map from step 1; 100 dots for "<1%" | 6 |
| Village card | List of hectares | Hard to picture | One bar of the village's land | 7 |

## Keep as they are

- **Compare districts:** named, sorted bars beside a shaded map.
- **Tested well card:** each reading against the drinking-water limit.
- **Monitor card (new):** one line per day, so gaps and doubtful days show.

## Where your references fit, and where they cannot yet

| Idea | Can we? |
|---|---|
| Show the point | Yes, everywhere above |
| Show the time (true spacing) | Done on the monitor card |
| Show each trend (small panels) | Yes: forest loss by year for each district, 2001 to 2025. Needs the publisher's caution about comparing early and late years |
| Show the seasons | Not yet: we hold about one year of readings |
| Show the shortfall (plan against actual) | Done for monitors in Dhanbad, Ranchi and Jamshedpur (9 Dec 2026): what each plan lists and says it needs, beside the live-feed count. Yearly PM10 against the national limit of 60 is drawn for the same three. The plans' PM10 targets are not shown |
| Show the range | Not yet: needs many years or many monitors |

## Counts in headings

Decided 8 December: a heading may count published figures ("2 of 9 blocks"). No percentages, sums or scores of our own. The sentences are in `web/src/lib/charts.ts`, with their Hindi in `web/src/lib/i18n/translate.ts`.

## Mockups

Drawn from the platform's real figures, for Dhanbad.

![Three mockups](charts/mockups.png)

![Monitor card](charts/monitor_card.png)
