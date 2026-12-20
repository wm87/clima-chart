#!/bin/sh
set -eu

if [ ! -s /public/js/array4DataNames.js ] || [ ! -s /public/js/ConvKlimaStat.geojson ]; then
	/app/update.sh
fi

exec crond -f -l 2
