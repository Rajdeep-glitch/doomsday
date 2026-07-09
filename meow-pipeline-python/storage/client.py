"""
storage/client.py
-----------------
Async SQLAlchemy engine + session factory.

Design decisions:
  - One global engine per process (connection pool = asyncpg's pool).
  - `async_session()` is an async context manager that commits on success
    and rolls back on exception — callers never manage transactions manually.
  - `get_engine()` is called once by ResourceManager on startup; the engine
    is disposed on shutdown.

Usage
-----
    from storage.client import get_engine, async_session

    # Resource lifecycle (ResourceManager)
    engine = get_engine(settings.database_url, pool_size=20)

    # Query (PersistenceService)
    async with async_session() as session:
        result = await session.execute(select(CompanyModel))
"""
from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncGenerator, Callable

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from monitoring.logger import get_logger

_log = get_logger("storage.client")

# Type alias used by services that receive a factory
AsyncSessionFactory = async_sessionmaker[AsyncSession]

# Module-level singletons — set by get_engine() / get_session_factory()
_engine: AsyncEngine | None = None
_factory: async_sessionmaker[AsyncSession] | None = None


def get_engine(
    url: str,
    pool_size: int = 20,
    max_overflow: int = 10,
    pool_recycle_s: int = 3600,
    echo: bool = False,
) -> AsyncEngine:
    """
    Create (or return the existing) async SQLAlchemy engine.
    Call exactly once at process startup.
    """
    global _engine, _factory
    if _engine is not None:
        return _engine

    _engine = create_async_engine(
        url,
        pool_size=pool_size,
        max_overflow=max_overflow,
        pool_recycle=pool_recycle_s,
        pool_pre_ping=True,           # validate connections before handing out
        echo=echo,
        connect_args={"statement_cache_size": 0},
    )

    _factory = async_sessionmaker(
        _engine,
        expire_on_commit=False,       # avoid lazy-load errors after commit
        autoflush=False,
        class_=AsyncSession,
    )

    _log.info("db_engine_created", pool_size=pool_size, max_overflow=max_overflow)
    return _engine


async def dispose_engine() -> None:
    """Gracefully close all database connections. Call on process shutdown."""
    global _engine, _factory
    if _engine:
        await _engine.dispose()
        _engine = None
        _factory = None
        _log.info("db_engine_disposed")


@asynccontextmanager
async def async_session() -> AsyncGenerator[AsyncSession, None]:
    """
    Provide a transactional database session.

    Commits on clean exit; rolls back if an exception propagates.
    """
    if _factory is None:
        raise RuntimeError(
            "Database engine not initialised. Call get_engine() first (via ResourceManager)."
        )
    async with _factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


def get_session_factory(engine: AsyncEngine | None = None) -> AsyncSessionFactory:
    """
    Return the module-level session factory (created by get_engine).
    Pass an engine to create a new factory bound to that engine.
    """
    global _engine, _factory
    if engine is not None and engine is not _engine:
        # New engine passed — rebuild factory
        _engine = engine
        _factory = async_sessionmaker(
            engine,
            expire_on_commit=False,
            autoflush=False,
            class_=AsyncSession,
        )
    if _factory is None:
        raise RuntimeError(
            "Session factory not initialised. Call get_engine() first."
        )
    return _factory

