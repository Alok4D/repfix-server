# --- Build Stage ---
FROM python:3.11-slim AS builder

# Set python environment variables
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Install system dependencies (required for some C-extensions in Python packages)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements and install them to a prefix directory to easily copy later
COPY requirements.txt .
RUN pip install --prefix=/install -r requirements.txt

# --- Production Stage ---
FROM python:3.11-slim

# Set environment variables
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ENVIRONMENT=production

WORKDIR /app

# Create a non-root user and group for maximum security
RUN addgroup --system appgroup && adduser --system --group appuser

# Copy installed dependencies from the builder image
COPY --from=builder /install /usr/local

# Copy the rest of the application code
COPY . .

# Change ownership to the secure non-root user
RUN chown -R appuser:appgroup /app

# Drop root privileges
USER appuser

# Expose the API port
EXPOSE 8074

# Start the FastAPI application via Uvicorn with 4 workers for production throughput
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8074", "--workers", "4", "--proxy-headers"]
