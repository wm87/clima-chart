import pytest

from klimachart_updater.dwd import Archive, DwdError, extract_product, parse_listing
from klimachart_updater.measurements import normalize_product
from klimachart_updater.stations import parse_stations

from .conftest import STATION_HEADER, FakeSource, product_row, station_line

ENTRY = (
    '<a href="jahreswerte_KL_00001_19310101_19851231_hist.zip">'
    "jahreswerte_KL_00001_19310101_19851231_hist.zip</a>    28-Jul-2026 10:25:10      13268\n"
)


def test_listing_yields_archives_with_signature() -> None:
    html = (
        '<a href="../">../</a>\n<a href="KL_Jahreswerte.txt">KL</a> 23-Dec-2026 08:55 12\n' + ENTRY
    )
    assert parse_listing(html) == [
        Archive("jahreswerte_KL_00001_19310101_19851231_hist.zip", "28-Jul-2026 10:25:10|13268")
    ]


@pytest.mark.parametrize(
    "html", ["<html></html>", ENTRY + '<a href="jahreswerte_KL_neu.zip">neues Format</a>']
)
def test_unknown_listing_format_is_rejected(html: str) -> None:
    with pytest.raises(DwdError):
        parse_listing(html)


def test_product_is_extracted_from_archive() -> None:
    source = FakeSource()
    name, text = extract_product(source.archives[source.add("00001", 1931, 1931)][1])
    assert name == "produkt_klima_jahr_19310101_19311231_00001.txt"
    assert product_row("00001", 1931) in text


def test_broken_archive_is_rejected() -> None:
    with pytest.raises(DwdError, match="beschädigt"):
        extract_product(b"kein zip")


def test_stations_are_parsed_and_invalid_lines_skipped(caplog: pytest.LogCaptureFixture) -> None:
    text = (
        STATION_HEADER
        + station_line("00001", "Bad  Muskau", state="Sachsen", elevation="-999")
        + "zu kurz\n"
        + station_line("00002", "Nirgendwo", lat="147.0")
        + station_line("00003", "Halb", elevation="12.5")
    )
    stations = parse_stations(text)
    assert [(s.id, s.name, s.elevation) for s in stations] == [
        ("00001", "Bad Muskau", None),
        ("00003", "Halb", 12.5),
    ]
    assert len(caplog.records) == 2


def test_missing_values_are_marked_and_headers_skipped() -> None:
    text = "\n".join(
        [
            ";".join(["STATIONS_ID", "MESS_DATUM_BEGINN"] + ["X"] * 14),
            product_row(" 1", 1990, temperature="  -999", rain=" 650.0"),
            product_row("1", 1991, temperature="-0.5", rain="-999.0"),
            "",
        ]
    )
    assert normalize_product(text) == "1;1990;k.A.;650.0\r\n1;1991;-0.5;k.A.\r\n"


def test_product_without_values_yields_nothing() -> None:
    assert normalize_product("KOPF;OHNE;WERTE\n") is None
