from functools import lru_cache

from redis import Redis
from redis.exceptions import RedisError

from app.core.config import settings
from app.core.logger import logger


@lru_cache
def get_redis_client() -> Redis:
    return Redis.from_url(
        settings.redis_url,
        decode_responses=True,
        health_check_interval=30,
        socket_connect_timeout=5,
        socket_timeout=5,
        retry_on_timeout=True,
    )


def ping_redis() -> None:
    client = get_redis_client()
    try:
        client.ping()
        logger.info("Redis connection established.")
    except RedisError as exc:
        logger.error("Redis connectivity check failed: %s", exc)
        raise


def close_redis_connection() -> None:
    client = get_redis_client()
    client.close()
