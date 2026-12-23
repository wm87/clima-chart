import type { Climate } from "../domain/catalog.ts";
import { nationalWarming } from "../domain/insights.ts";
import { requireElement } from "./dom.ts";
import { continueComparison, describeDifference, formatCount } from "./format.ts";
import { Stripes } from "./stripes.ts";

/** Startbereich: Klimastreifen und Kernaussage für Deutschland. */
export function renderHero({ anomalies, baseline, stations }: Climate): void {
  const warming = nationalWarming(anomalies);
  if (!warming) return;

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

  new Stripes(requireElement("national-stripes", HTMLElement)).render({
    subject: "Deutschland",
    baseline,
    stripes: anomalies.map(([year, anomaly]) => ({ year, anomaly })),
  });
}
