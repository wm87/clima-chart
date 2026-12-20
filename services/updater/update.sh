#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

DWD_URL="https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/annual/kl/historical/"
MEASUREMENTS_DIR="/data/measurements"
STATIONS_DIR="/data/stations"
STATION_DESC_FILE="KL_Jahreswerte_Beschreibung_Stationen.txt"
CRON_LOG_FILE="/var/log/cron.log"
MAX_LOG_LINES=2000
STAGING_DIR=""
LOCK_FILE="/tmp/clima-chart-update.lock"

log_msg() {
	echo "$(date -Iseconds) - $*"
}

on_error() {
	local exit_code=$?
	local line_no=${1:-unknown}
	log_msg "FEHLER in Zeile ${line_no} (Exit-Code ${exit_code})" >&2
}

cleanup() {
	if [ -n "${STAGING_DIR}" ] && [ -d "${STAGING_DIR}" ]; then
		rm -rf "${STAGING_DIR}"
	fi
}

exec 9>"${LOCK_FILE}"
if ! flock -n 9; then
	log_msg "Update wird bereits ausgeführt – Vorgang übersprungen" >&2
	exit 0
fi

trim_log() {
	if [ -f "${CRON_LOG_FILE}" ] && [ -w "${CRON_LOG_FILE}" ]; then
		local line_count
		line_count=$(wc -l < "${CRON_LOG_FILE}" 2>/dev/null || echo 0)
		if [ "${line_count}" -gt "${MAX_LOG_LINES}" ]; then
			local tmp_log
			tmp_log=$(mktemp)
			tail -n "${MAX_LOG_LINES}" "${CRON_LOG_FILE}" > "${tmp_log}"
			cat "${tmp_log}" > "${CRON_LOG_FILE}"
			rm -f "${tmp_log}"
		fi
	fi
}

trap 'on_error $LINENO' ERR
trap cleanup EXIT

trim_log
log_msg "Update gestartet (TZ=${TZ:-default})"

mkdir -p "${MEASUREMENTS_DIR}" "${STATIONS_DIR}"
STAGING_DIR=$(mktemp -d "/tmp/dwd_fetch.XXXXXX")
cd "${STAGING_DIR}"

wget -r -np -nH --cut-dirs=7 \
	--tries=3 --timeout=30 --waitretry=2 \
	--reject "index.html*" \
	-e robots=off \
	-A "*.zip,${STATION_DESC_FILE}" \
	"${DWD_URL}"

if [ ! -f "${STAGING_DIR}/${STATION_DESC_FILE}" ]; then
	log_msg "FEHLER: ${STATION_DESC_FILE} wurde nicht heruntergeladen" >&2
	exit 1
fi

zip_matches=("${STAGING_DIR}"/*.zip)
if [ "${#zip_matches[@]}" -eq 0 ]; then
	log_msg "FEHLER: Keine ZIP-Archive vom DWD heruntergeladen" >&2
	exit 1
fi

# Zielverzeichnisse erst nach erfolgreichem Download sauber aktualisieren
rm -rf "${MEASUREMENTS_DIR:?}/"* "${STATIONS_DIR:?}/"*

cp "${STAGING_DIR}/${STATION_DESC_FILE}" "${STATIONS_DIR}/${STATION_DESC_FILE}"
iconv -f ISO-8859-1 -t UTF-8 \
	"${STATIONS_DIR}/${STATION_DESC_FILE}" \
	> "${STATIONS_DIR}/stationen.txt"

for zip_file in "${zip_matches[@]}"; do
	unzip -q -o "${zip_file}" "produkt_klima_jahr*.txt" -d "${MEASUREMENTS_DIR}" || {
		log_msg "WARNUNG: Entpacken fehlgeschlagen für $(basename "${zip_file}")" >&2
	}
done

for txt_file in "${MEASUREMENTS_DIR}"/produkt_klima_jahr*.txt; do
	mv -- "${txt_file}" "${txt_file%.txt}.csv"
done

csv_count=$(ls -1 "${MEASUREMENTS_DIR}"/*.csv 2>/dev/null | wc -l || echo 0)
if [ "${csv_count}" -eq 0 ]; then
	log_msg "FEHLER: Keine CSV-Dateien in ${MEASUREMENTS_DIR} erzeugt" >&2
	exit 1
fi

log_msg "Verarbeite Stationsdaten und GeoJSON (${csv_count} CSV-Dateien)..."
/usr/local/bin/python3 /app/clearStationen.py
/usr/local/bin/python3 /app/createGEOJSON.py

log_msg "Aktualisiere array4DataNames.js..."
/usr/local/bin/python3 /app/createArray4DataNames.py

touch /tmp/.clima-update-success
log_msg "Update erfolgreich abgeschlossen"