import type { Climate } from "../domain/catalog.ts";
import { describeLife, lastCoolerYear, type Life } from "../domain/moments.ts";
import { requireElement } from "./dom.ts";
import { describeDifference, formatCount, formatPeriod } from "./format.ts";
import { Stripes } from "./stripes.ts";

const OLDEST_BIRTH_YEAR = 1920;
const DEFAULT_BIRTH_YEAR = 1985;

type Fact = [value: string, meaning: string];

/** „Ihr Leben“: ordnet ein Geburtsjahr in die Temperaturreihe für Deutschland ein. */
export class LifePanel {
  readonly #input = requireElement("birth-year", HTMLInputElement);
  readonly #headline = requireElement("life-difference", HTMLElement);
  readonly #summary = requireElement("life-summary", HTMLSpanElement);
  readonly #facts = requireElement("life-facts", HTMLDListElement);
  readonly #climate: Climate;
  readonly #stripes: Stripes;
  readonly #first: number;
  readonly #last: number;
  #birthYear = DEFAULT_BIRTH_YEAR;

  constructor(climate: Climate) {
    const { anomalies, baseline } = climate;
    this.#climate = climate;
    this.#last = anomalies.at(-1)?.[0] ?? 0;
    this.#first = Math.max(OLDEST_BIRTH_YEAR, anomalies[0]?.[0] ?? 0);
    this.#input.min = String(this.#first);
    this.#input.max = String(this.#last);
    this.#stripes = new Stripes(requireElement("life-stripes", HTMLElement), {
      action: "Geburtsjahr auswählen",
      // Das Geburtsjahr bleibt markiert, bis jemand ein anderes auswählt
      onPreview: () => {
        this.#update(this.#birthYear);
      },
      onPick: (year) => {
        this.#choose(year);
      },
    });
    this.#stripes.render({
      subject: "Deutschland",
      baseline,
      stripes: anomalies.map(([year, anomaly]) => ({ year, anomaly })),
    });
    // Halb getippte Jahre wie „19“ bleiben stehen, bis die Eingabe fertig ist
    this.#input.addEventListener("input", () => {
      if (this.#input.checkValidity()) this.#update(this.#input.valueAsNumber);
    });
    this.#input.addEventListener("change", () => {
      this.#choose(this.#input.valueAsNumber || this.#birthYear);
    });
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-birth-step]")) {
      button.addEventListener("click", () => {
        this.#choose(this.#birthYear + Number(button.dataset.birthStep));
      });
    }
    this.#choose(DEFAULT_BIRTH_YEAR);
  }

  /** Übernimmt ein Jahr in das Eingabefeld, begrenzt auf den möglichen Bereich. */
  #choose(year: number): void {
    const birthYear = Math.max(this.#first, Math.min(this.#last, Math.round(year)));
    this.#input.value = String(birthYear);
    this.#update(birthYear);
  }

  #update(birthYear: number): void {
    this.#birthYear = birthYear;
    const { anomalies, baseline } = this.#climate;
    const life = describeLife(anomalies, birthYear);
    this.#stripes.show(birthYear);
    this.#stripes.dim([anomalies[0]?.[0] ?? birthYear, birthYear - 1]);

    const reference = formatPeriod(baseline);
    const warmer = `${formatCount(life.warmer)} von ${formatCount(life.years)}`;
    if (life.childhood) {
      const { difference, period, recent } = life.childhood;
      this.#headline.textContent = describeDifference(difference);
      this.#summary.textContent =
        `ist es in Deutschland seit Ihrer Kindheit geworden: ` +
        `${formatPeriod(recent)} im Mittel gegenüber ${formatPeriod(period)}.`;
    } else {
      this.#headline.textContent = life.warmer === life.years ? "Kein einziges" : warmer;
      this.#summary.textContent =
        life.warmer === life.years
          ? `Ihrer Lebensjahre war so kühl wie das Mittel ${reference}.`
          : `Ihrer Lebensjahre waren wärmer als das Mittel ${reference}.`;
    }
    this.#renderFacts(birthYear, life, warmer, reference);
  }

  #renderFacts(birthYear: number, life: Life, warmer: string, reference: string): void {
    const cooler = lastCoolerYear(this.#climate.anomalies);
    const facts: Fact[] = [
      [warmer, `Ihrer Lebensjahre waren wärmer als das Mittel ${reference}`],
      [
        `${life.hottest} von 10`,
        `der wärmsten Jahre seit ${this.#climate.anomalies[0]?.[0] ?? ""} haben Sie miterlebt`,
      ],
    ];
    if (cooler !== null) {
      const age = cooler - birthYear;
      facts.push([
        String(cooler),
        age > 0
          ? `war es zuletzt kühler als ${reference}, da wurden Sie ${age}`
          : age === 0
            ? `war es zuletzt kühler als ${reference}, in Ihrem Geburtsjahr`
            : `war es zuletzt kühler als ${reference}, vor Ihrer Geburt`,
      ]);
    }
    this.#facts.replaceChildren(
      // Was schon als Kernaussage groß darüber steht, wiederholt die Liste nicht
      ...facts
        .filter(([value]) => value !== this.#headline.textContent)
        .map(([value, meaning]) => {
          const group = document.createElement("div");
          const term = document.createElement("dt");
          const description = document.createElement("dd");
          term.textContent = value;
          description.textContent = meaning;
          group.append(term, description);
          return group;
        }),
    );
  }
}
