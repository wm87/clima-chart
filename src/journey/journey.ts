import type { Climate, YearAnomaly } from "../domain/catalog.ts";
import type { Warming } from "../domain/insights.ts";
import { findMoments, type MomentKind } from "../domain/moments.ts";
import { requireElement } from "../ui/dom.ts";
import { comparisonWord, describeDifference, formatCount, formatPeriod } from "../ui/format.ts";
import { Stripes, stripeColor } from "../ui/stripes.ts";
import { ClimateSound } from "./sound.ts";

/** Was die Zeitreise vom Modell braucht; ohne WebGL läuft sie auch ohne. */
export interface JourneyScene {
  showYear(year: number): void;
  showWarming(): void;
  overview(): void;
}

/** Zahl der Stationen mit Messwert in einem Jahr; 0, solange sie unbekannt ist. */
type Measuring = (year: number) => number;

/**
 * Höchstens drei Wechsel zwischen Hell und Dunkel je Sekunde sind unbedenklich (WCAG 2.3.1).
 * Ein Wechsel braucht mindestens zwei Jahre, daraus folgt das Höchsttempo.
 */
const YEARS_PER_SECOND = 6;
const MOMENT_SECONDS = 2.2;
const AUTOPLAY_DELAY_MS = 4400;

/** Zeitreise von der ersten Messung bis heute: steuert Modell, Klimastreifen, Text und Klang. */
export class Journey {
  readonly #hero = requireElement("hero", HTMLElement);
  readonly #year = requireElement("journey-year", HTMLParagraphElement);
  readonly #difference = requireElement("journey-difference", HTMLElement);
  readonly #detail = requireElement("journey-detail", HTMLParagraphElement);
  readonly #controls = requireElement("journey-controls", HTMLDivElement);
  readonly #playButton = requireElement("journey-play", HTMLButtonElement);
  readonly #playLabel = requireElement("journey-play-label", HTMLSpanElement);
  readonly #soundButton = requireElement("journey-sound", HTMLButtonElement);
  readonly #sound = new ClimateSound();
  readonly #stripes: Stripes;
  readonly #climate: Climate;
  readonly #warming: Warming;
  #measuring: Measuring = () => 0;
  #moments: ReadonlyMap<number, MomentKind> = new Map();
  #scene: JourneyScene | null = null;

  /** Gezeigtes Jahr oder `null` für das jüngste Jahrzehnt. */
  #current: number | null = null;
  #playing = false;
  #index = 0;
  #wait = 0;
  #lastTick = 0;
  #frame = 0;
  #visible = true;
  #touched = false;

  constructor(climate: Climate, warming: Warming) {
    this.#climate = climate;
    this.#warming = warming;
    this.#updateMoments();
    const { anomalies, baseline } = climate;
    this.#stripes = new Stripes(requireElement("national-stripes", HTMLElement), {
      showReadout: false,
      onPreview: (year) => {
        if (this.#playing) this.#stripes.show(this.#current ?? this.#lastYear);
        else this.#display(year ?? this.#current);
      },
      onPick: (year) => {
        this.#pause();
        this.#current = year;
        this.#display(year);
        this.#playNote(year);
      },
    });
    this.#stripes.render({
      subject: "Deutschland",
      baseline,
      stripes: anomalies.map(([year, anomaly]) => ({ year, anomaly })),
    });
    this.#display(null);
    this.#listen();
    this.#controls.hidden = false;
  }

  /** Ergänzt, wie viele Stationen in welchem Jahr gemessen haben. */
  addStations(measuring: Measuring): void {
    this.#measuring = measuring;
    this.#updateMoments();
    this.#display(this.#current);
  }

  attach(scene: JourneyScene): void {
    this.#scene = scene;
    this.#display(this.#current);
  }

  /** Beendet die Zeitreise und zeigt die Gegenwart. */
  showToday(): void {
    this.#touched = true;
    this.#finish();
  }

  /** Startet von selbst, sofern niemand die Seite schon benutzt oder Bewegung ablehnt. */
  autoplay(): void {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setTimeout(() => {
      if (!this.#touched && this.#visible && !document.hidden) this.#play();
    }, AUTOPLAY_DELAY_MS);
  }

  get #anomalies(): readonly YearAnomaly[] {
    return this.#climate.anomalies;
  }

  get #lastYear(): number {
    return this.#anomalies.at(-1)?.[0] ?? 0;
  }

  #updateMoments(): void {
    const moments = findMoments(this.#anomalies, this.#measuring);
    this.#moments = new Map(moments.map(({ year, kind }) => [year, kind]));
  }

  #listen(): void {
    const touched = () => {
      this.#touched = true;
    };
    for (const type of ["pointerdown", "keydown", "wheel"] as const) {
      addEventListener(type, touched, { once: true, passive: true });
    }
    this.#playButton.addEventListener("click", () => {
      if (this.#playing) this.#pause();
      else this.#play();
    });
    this.#soundButton.addEventListener("click", () => {
      this.#sound.setEnabled(!this.#sound.enabled);
      this.#soundButton.setAttribute("aria-pressed", String(this.#sound.enabled));
      if (this.#sound.enabled && !this.#playing) this.#play();
    });
    new IntersectionObserver(([entry]) => {
      this.#visible = entry?.isIntersecting ?? true;
      if (this.#playing) this.#sound.accompany(this.#visible);
      this.#schedule();
    }).observe(this.#hero);
  }

  #play(): void {
    const resumeAt = this.#anomalies.findIndex(([year]) => year === this.#current);
    // Vom Ende oder aus der Gegenwart beginnt die Reise von vorn
    this.#index = resumeAt === this.#anomalies.length - 1 ? 0 : Math.max(0, resumeAt);
    this.#playing = true;
    this.#wait = 0;
    this.#scene?.overview();
    this.#sound.accompany(true);
    this.#updateButton();
    this.#enterYear();
    this.#schedule();
  }

  #pause(): void {
    if (!this.#playing) return;
    this.#playing = false;
    this.#sound.accompany(false);
    this.#updateButton();
  }

  #schedule(): void {
    cancelAnimationFrame(this.#frame);
    if (!this.#playing || !this.#visible) return;
    this.#lastTick = 0;
    this.#frame = requestAnimationFrame(this.#tick);
  }

  readonly #tick = (now: number): void => {
    if (!this.#playing) return;
    if (this.#lastTick > 0) this.#wait -= (now - this.#lastTick) / 1000;
    this.#lastTick = now;
    if (this.#wait <= 0) {
      this.#index += 1;
      if (this.#index >= this.#anomalies.length) {
        this.#finish();
        return;
      }
      this.#enterYear();
    }
    this.#frame = requestAnimationFrame(this.#tick);
  };

  #enterYear(): void {
    const year = this.#anomalies[this.#index]?.[0] ?? this.#lastYear;
    this.#current = year;
    this.#display(year);
    this.#playNote(year);
    const lingers = this.#moments.has(year) || year === this.#lastYear;
    this.#wait = lingers ? MOMENT_SECONDS : 1 / YEARS_PER_SECOND;
  }

  #finish(): void {
    this.#pause();
    this.#current = null;
    this.#display(null);
  }

  #playNote(year: number): void {
    const index = this.#anomalies.findIndex(([candidate]) => candidate === year);
    const anomaly = this.#anomalies[index]?.[1];
    if (anomaly === undefined) return;
    this.#sound.play(anomaly, index / this.#anomalies.length);
  }

  /** Zeigt ein Jahr oder mit `null` die Erwärmung des jüngsten Jahrzehnts. */
  #display(year: number | null): void {
    const anomaly = this.#anomalies.find(([candidate]) => candidate === year)?.[1];
    this.#hero.dataset.view = year === null ? "today" : "year";
    if (year === null || anomaly === undefined) {
      this.#hero.style.setProperty("--glow", stripeColor(this.#warming.difference));
      this.#stripes.clear();
      this.#stripes.dim(null);
      this.#scene?.showWarming();
      return;
    }
    this.#showDigits(year);
    this.#hero.style.setProperty("--glow", stripeColor(anomaly));
    this.#difference.textContent = `${year}: ${describeDifference(anomaly)}`;
    this.#detail.textContent = this.#describeMoment(year) ?? this.#describeYear(year, anomaly);
    this.#stripes.show(year);
    this.#stripes.dim([year + 1, this.#lastYear]);
    this.#scene?.showYear(year);
  }

  /**
   * Jede Ziffer ist ein eigenes Element. Als ein Text wäre die Jahreszahl der größte Inhalt der
   * Seite, und Browser würden ihr spätes Erscheinen als langsames Laden werten.
   */
  #showDigits(year: number): void {
    const digits = Array.from(String(year));
    if (this.#year.childElementCount !== digits.length) {
      this.#year.replaceChildren(...digits.map(() => document.createElement("span")));
    }
    digits.forEach((digit, index) => {
      const element = this.#year.children[index];
      if (element && element.textContent !== digit) element.textContent = digit;
    });
  }

  #describeYear(year: number, anomaly: number): string {
    const comparison = `${comparisonWord(anomaly)} ${formatPeriod(this.#climate.baseline)}`;
    const count = this.#measuring(year);
    return count > 0 ? `${comparison}, gemessen an ${formatCount(count)} Stationen` : comparison;
  }

  #describeMoment(year: number): string | null {
    const count = this.#measuring(year);
    const kind = this.#moments.get(year);
    if (!kind) return null;
    const first = this.#anomalies[0]?.[0] ?? year;
    return {
      start: `Hier beginnt die Zeitreise${count > 0 ? `, mit ${formatCount(count)} Stationen` : ""}`,
      coldest: `Das kälteste Jahr seit ${first}`,
      collapse: `Nur noch ${formatCount(count)} Stationen messen, im Jahr davor waren es ${formatCount(this.#measuring(year - 1))}`,
      lastCooler: `Zum letzten Mal kühler als ${formatPeriod(this.#climate.baseline)}`,
      warmest: `Das wärmste Jahr seit ${first}`,
    }[kind];
  }

  #updateButton(): void {
    this.#playButton.classList.toggle("is-playing", this.#playing);
    this.#playLabel.textContent = this.#playing ? "Anhalten" : "Zeitreise abspielen";
  }
}
