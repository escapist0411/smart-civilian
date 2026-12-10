FROM python:3.14.5-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
    HF_HOME=/var/lib/smart-civilian/hf HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 \
    APP_ENV=production RAG_ENABLED=false
WORKDIR /app
COPY requirements.linux.txt .
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.linux.txt \
    && pip check
COPY *.py start.sh ./
# Railway mounts durable volumes at runtime. The application never ingests at startup.
CMD ["sh", "start.sh"]
