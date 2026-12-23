import assert from "node:assert/strict";
import { test } from "node:test";
import { formatHash, parseHash, stationFromUrl } from "../../src/map/urlState.ts";

test("round-trips map views through the URL hash", () => {
  const hash = formatHash({ zoom: 12, lat: 53.60612, lng: 12.10349 });
  assert.equal(hash, "#12/53.6061/12.1035");
  assert.deepEqual(parseHash(hash), { zoom: 12, lat: 53.6061, lng: 12.1035 });
  assert.equal(formatHash({ zoom: 0, lat: 1.5, lng: -1.5 }), "#0/2/-2");
});

test("ignores section anchors and invalid views", () => {
  for (const hash of ["", "#map-panel", "#5/51", "#5//8", "#99/51/8", "#5/91/8", "#5/a/b"]) {
    assert.equal(parseHash(hash), null);
  }
});

test("reads shared stations and ignores invalid ids", () => {
  assert.equal(stationFromUrl("?station=01694"), "01694");
  for (const search of ["", "?station=", "?station=1694", "?station=../x"]) {
    assert.equal(stationFromUrl(search), null);
  }
});
