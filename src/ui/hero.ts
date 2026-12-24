import type { Climate } from "../domain/catalog.ts";
import { nationalWarming, type Warming } from "../domain/insights.ts";
import { requireElement } from "./dom.ts";
import { continueComparison, describeDifference, formatCount } from "./format.ts";

/** Startbereich: Kernaussage für Deutschland; liefert die Erwärmung für die Zeitreise. */
export function renderHero({ anomalies, baseline, stations }: Climate): Warming | null {
  const warming = nationalWarming(anomalies);
  if (!warming) return null;

  requireElement("national-difference", HTMLElement).textContent = describeDifference(
    warming.difference,
  );
  requireElement("national-comparison", HTMLElement).textContent = continueComparison(
    warming,
    baseline,
    "in Deutschland",
  );
  requireElement("national-stations", HTMLElement).textContent = formatCount(stations);
  requireElement("national-warming", HTMLElement).removeAttribute("aria-hidden");
  return warming;
}
