FROM ollama/ollama:0.40.17
ENV OLLAMA_HOST=0.0.0.0:11434 OLLAMA_MODELS=/models OLLAMA_NUM_PARALLEL=1 OLLAMA_KEEP_ALIVE=30s
COPY run.sh /run-ollama.sh
ENTRYPOINT ["sh", "/run-ollama.sh"]
