import { requireElement } from "./dom.ts";

/** Teilt den Link zur gewählten Station, auf Handys über das Teilen-Menü. */
export function setUpShareButton(announce: (message: string) => void): void {
  const button = requireElement("share", HTMLButtonElement);
  button.addEventListener("click", () => {
    const share = async () => {
      const data = { title: document.title, url: location.href };
      if (matchMedia("(pointer: coarse)").matches && "share" in navigator) {
        await navigator.share(data);
      } else {
        await navigator.clipboard.writeText(data.url);
        announce("Der Link wurde kopiert.");
      }
    };
    share().catch((error: unknown) => {
      // Das Schließen des Teilen-Menüs ist kein Fehler
      if (error instanceof DOMException && error.name === "AbortError") return;
      announce("Der Link ließ sich nicht kopieren. Er steht in der Adresszeile.");
    });
  });
}
