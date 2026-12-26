FROM python:3.12-slim
ENV TZ=Asia/Ho_Chi_Minh

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libpq-dev curl tzdata ffmpeg && rm -rf /var/lib/apt/lists/* \
 && groupadd -r lumo && useradd -r -g lumo -u 1000 lumo

COPY requirements.txt .
RUN python -m pip install --no-cache-dir --upgrade "pip==26.3" \
 && python -m pip install --no-cache-dir -r requirements.txt

COPY . .
RUN mkdir -p /data/voices /tmp && chown -R lumo:lumo /app /data/voices

USER lumo
ENV UVICORN_WORKERS=1
EXPOSE 8000

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers ${UVICORN_WORKERS:-1} --proxy-headers --forwarded-allow-ips ${FORWARDED_ALLOW_IPS:-127.0.0.1} --ws-max-size 32768"]
