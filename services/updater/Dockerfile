FROM python:3.13-alpine

WORKDIR /app

COPY requirements.txt ./
RUN python3 -m pip install --no-cache-dir --break-system-packages -r requirements.txt

COPY . .

RUN apk add --no-cache bash wget unzip util-linux && \
    chmod +x /app/update.sh /app/start.sh && \
    echo "0 3 * * * /app/update.sh >> /var/log/cron.log 2>&1" > /etc/crontabs/root && \
    chmod 0600 /etc/crontabs/root && \
    touch /var/log/cron.log

CMD ["/app/start.sh"]