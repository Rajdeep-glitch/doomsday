"""
monitoring/tracer.py
--------------------
Lightweight execution tracer compatible with OpenTelemetry conventions.

Emits structured span records to the configured logger as JSON.
In production, replace the no-op exporter with an OTLP exporter (Jaeger, Tempo).

Usage
-----
    from monitoring.tracer import Tracer
    tracer = Tracer("fetcher")

    async with tracer.span("http_get", url="https://example.com") as span:
        response = await client.get(url)
        span.set_attribute("status_code", response.status_code)
"""
from __future__ import annotations

import time
import uuid
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import Any, AsyncGenerator

from monitoring.logger import get_logger

_log = get_logger("tracer")


@dataclass
class Span:
    name: str
    trace_id: str
    span_id: str = field(default_factory=lambda: uuid.uuid4().hex[:16])
    parent_id: str | None = None
    _start: float = field(default_factory=time.perf_counter, repr=False)
    _attributes: dict[str, Any] = field(default_factory=dict, repr=False)
    _status: str = "ok"

    def set_attribute(self, key: str, value: Any) -> None:
        self._attributes[key] = value

    def set_error(self, exc: Exception) -> None:
        self._status = "error"
        self._attributes["error.type"] = type(exc).__name__
        self._attributes["error.message"] = str(exc)

    def finish(self) -> dict[str, Any]:
        elapsed_ms = (time.perf_counter() - self._start) * 1000
        return {
            "trace_id": self.trace_id,
            "span_id": self.span_id,
            "parent_id": self.parent_id,
            "name": self.name,
            "status": self._status,
            "elapsed_ms": round(elapsed_ms, 2),
            **self._attributes,
        }


class Tracer:
    """Lightweight span-based tracer. No external dependencies required."""

    def __init__(self, service_name: str) -> None:
        self._service = service_name

    @asynccontextmanager
    async def span(
        self,
        name: str,
        trace_id: str | None = None,
        parent_id: str | None = None,
        **attributes: Any,
    ) -> AsyncGenerator[Span, None]:
        tid = trace_id or uuid.uuid4().hex
        sp = Span(name=f"{self._service}.{name}", trace_id=tid, parent_id=parent_id)
        sp._attributes.update(attributes)
        try:
            yield sp
        except Exception as exc:
            sp.set_error(exc)
            raise
        finally:
            record = sp.finish()
            _log.debug("span_finished", **record)
