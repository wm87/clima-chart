# syntax=docker/dockerfile:1
FROM python:3.15-alpine

RUN apk add --no-cache tzdata

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONPATH=/app \
    PYTHONUNBUFFERED=1

COPY src/ /app/

USER 1000:1000

HEALTHCHECK --interval=30s --timeout=10s --start-period=10m --start-interval=5s \
  CMD ["python", "-m", "klimachart_updater", "healthcheck"]

ENTRYPOINT ["python", "-m", "klimachart_updater"]
CMD ["serve"]
