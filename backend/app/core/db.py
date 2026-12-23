import os
import sys
import asyncio
from typing import Optional
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker, AsyncEngine
from sqlalchemy.orm import declarative_base
from sqlalchemy import event
from app.core.config import settings

Base = declarative_base()

_engine: Optional[AsyncEngine] = None
_engine_loop: Optional[asyncio.AbstractEventLoop] = None
_async_session_factory: Optional[async_sessionmaker] = None

def get_engine() -> AsyncEngine:
    global _engine, _engine_loop, _async_session_factory
    try:
        current_loop = asyncio.get_running_loop()
    except RuntimeError:
        current_loop = None

    needs_reset = False
    if _engine is not None:
        if _engine_loop is not None and _engine_loop.is_closed():
            needs_reset = True
        elif current_loop is not None and _engine_loop is not current_loop:
            needs_reset = True

    if needs_reset:
        try:
            _engine.sync_engine.dispose()
        except Exception:
            pass
        _engine = None
        _engine_loop = None
        _async_session_factory = None

    if _engine is None:
        is_testing = "pytest" in sys.modules or "PYTEST_CURRENT_TEST" in os.environ or os.environ.get("TESTING") == "1"
        connect_args = {}
        if settings.DATABASE_URL.startswith("sqlite"):
            from sqlalchemy.pool import AsyncAdaptedQueuePool
            connect_args["timeout"] = 30.0
            connect_args["check_same_thread"] = False
            engine_kwargs = {
                "echo": False,
                "future": True,
                "pool_pre_ping": True,
                "poolclass": AsyncAdaptedQueuePool,
                "pool_size": 20,
                "max_overflow": 15,
                "pool_timeout": 30,
                "pool_recycle": 1800,
                "connect_args": connect_args
            }
        elif is_testing:
            from sqlalchemy.pool import NullPool
            connect_args["server_settings"] = {"jit": "off"}
            connect_args["statement_cache_size"] = 0
            connect_args["command_timeout"] = 30.0
            engine_kwargs = {
                "echo": False,
                "future": True,
                "poolclass": NullPool,
                "connect_args": connect_args
            }
        else:
            connect_args["server_settings"] = {"jit": "off"}
            # Supabase poolers (Supavisor/PgBouncer) require statement_cache_size = 0 for prepared statements
            if any(k in settings.DATABASE_URL for k in ["pooler.supabase.com", "supabase.co", ":6543"]):
                connect_args["statement_cache_size"] = 0
            else:
                connect_args["statement_cache_size"] = 100
            connect_args["command_timeout"] = 30.0
            engine_kwargs = {
                "echo": False,
                "future": True,
                "pool_pre_ping": True,
                "pool_size": 35,
                "max_overflow": 20,
                "pool_recycle": 1800,
                "pool_timeout": 30,
                "connect_args": connect_args
            }

        _engine = create_async_engine(
            settings.DATABASE_URL,
            **engine_kwargs
        )
        _engine_loop = current_loop

        if settings.DATABASE_URL.startswith("sqlite"):
            @event.listens_for(_engine.sync_engine, "connect")
            def set_sqlite_pragma(dbapi_connection, connection_record):
                cursor = dbapi_connection.cursor()
                cursor.execute("PRAGMA journal_mode=WAL")
                cursor.execute("PRAGMA busy_timeout=30000")
                cursor.execute("PRAGMA synchronous=NORMAL")
                cursor.execute("PRAGMA cache_size=-64000")
                cursor.execute("PRAGMA mmap_size=268435456")
                cursor.execute("PRAGMA temp_store=MEMORY")
                cursor.execute("PRAGMA threads=4")
                cursor.close()

    return _engine

def get_session_factory() -> async_sessionmaker:
    global _async_session_factory
    engine = get_engine()
    if _async_session_factory is None or _async_session_factory.kw.get("bind") is not engine:
        _async_session_factory = async_sessionmaker(
            bind=engine,
            class_=AsyncSession,
            expire_on_commit=False,
            autocommit=False,
            autoflush=False
        )
    return _async_session_factory

def dispose_engine_sync():
    global _engine, _engine_loop, _async_session_factory
    if _engine is not None:
        try:
            _engine.sync_engine.dispose()
        except Exception:
            pass
        _engine = None
        _engine_loop = None
        _async_session_factory = None

async def dispose_engine():
    global _engine, _engine_loop, _async_session_factory
    if _engine is not None:
        try:
            await _engine.dispose()
        except Exception:
            try:
                _engine.sync_engine.dispose()
            except Exception:
                pass
        _engine = None
        _engine_loop = None
        _async_session_factory = None

def __getattr__(name: str):
    if name == "engine":
        return get_engine()
    elif name == "AsyncSessionLocal":
        return get_session_factory()
    raise AttributeError(f"module '{__name__}' has no attribute '{name}'")

async def get_db():
    session_factory = get_session_factory()
    async with session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
