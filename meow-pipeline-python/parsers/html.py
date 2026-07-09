"""
parsers/html.py
---------------
Fast HTML parser using selectolax (lexbor backend, C-based).
Returns a normalized ParsedDocument consumed by all downstream detectors.

Design: single-pass parse that extracts everything at once,
minimizing DOM traversal overhead.
"""
from __future__ import annotations

import json
import re
from typing import Any

from selectolax.parser import HTMLParser as _SelectolaxParser

from core.interfaces import BaseParser
from config.exceptions import ParserError
from domain.schemas import FetchResult, ParsedDocument, ParseResult

_BLOCK_TAGS = frozenset([
    "p", "div", "h1", "h2", "h3", "h4", "h5", "h6",
    "li", "td", "th", "article", "section", "main", "aside",
    "header", "footer", "blockquote", "pre",
])

_NOISE_TAGS = frozenset([
    "script", "style", "noscript", "iframe", "svg", "path", "template",
])


class HTMLParser(BaseParser):
    """
    Selectolax-based HTML parser.  Extracts a fully normalized ParsedDocument
    in a single O(n) tree walk.
    """

    async def parse(self, result: FetchResult) -> ParseResult:
        errors: list[str] = []
        try:
            doc = self._parse_html(result)
        except Exception as exc:
            raise ParserError(f"HTML parse failed for {result.url}: {exc}", parser="selectolax")
        return ParseResult(document=doc, parser_type="html", parse_errors=errors)

    def _parse_html(self, result: FetchResult) -> ParsedDocument:
        tree = _SelectolaxParser(result.body)

        # ── Meta tags ──────────────────────────────────────────
        title = self._get_title(tree)
        meta_description = self._get_meta(tree, "description")
        meta_generator = self._get_meta(tree, "generator")
        og_site_name = self._get_og(tree, "og:site_name")

        # ── Headers (normalized lowercase) ─────────────────────
        headers = {k.lower(): v for k, v in result.headers.items()}

        # ── Script src attributes ──────────────────────────────
        scripts: list[str] = []
        inline_scripts: list[str] = []
        for node in tree.css("script"):
            src = node.attributes.get("src", "")
            if src:
                scripts.append(src.strip())
            else:
                text = node.text(strip=True)
                if text and len(text) < 50_000:  # skip huge bundles
                    inline_scripts.append(text)

        # ── Link hrefs ─────────────────────────────────────────
        links: list[str] = []
        for node in tree.css("link[href], a[href]"):
            href = node.attributes.get("href", "").strip()
            if href and not href.startswith(("#", "javascript:", "mailto:", "tel:")):
                links.append(href)

        # ── JSON-LD ────────────────────────────────────────────
        json_ld: list[dict[str, Any]] = []
        for node in tree.css('script[type="application/ld+json"]'):
            try:
                data = json.loads(node.text(strip=True))
                if isinstance(data, list):
                    json_ld.extend(data)
                elif isinstance(data, dict):
                    json_ld.append(data)
            except (json.JSONDecodeError, Exception):
                pass

        # ── Visible text body ──────────────────────────────────
        text = self._extract_text(tree)

        return ParsedDocument(
            url=result.url,
            status_code=result.status_code,
            title=title,
            meta_description=meta_description,
            meta_generator=meta_generator,
            og_site_name=og_site_name,
            headers=headers,
            scripts=scripts[:200],
            links=links[:500],
            text=text[:50_000],
            json_ld=json_ld[:20],
            inline_scripts=inline_scripts[:30],
        )

    # ── Helpers ────────────────────────────────────────────────

    def _get_title(self, tree: _SelectolaxParser) -> str:
        node = tree.css_first("title")
        if node:
            return node.text(strip=True)
        node = tree.css_first('meta[property="og:title"]')
        if node:
            return node.attributes.get("content", "").strip()
        return ""

    def _get_meta(self, tree: _SelectolaxParser, name: str) -> str:
        selectors = [
            f'meta[name="{name}"]',
            f'meta[name="{name.lower()}"]',
            f'meta[name="{name.upper()}"]',
        ]
        for sel in selectors:
            node = tree.css_first(sel)
            if node:
                return node.attributes.get("content", "").strip()
        return ""

    def _get_og(self, tree: _SelectolaxParser, prop: str) -> str:
        node = tree.css_first(f'meta[property="{prop}"]')
        if node:
            return node.attributes.get("content", "").strip()
        return ""

    def _extract_text(self, tree: _SelectolaxParser) -> str:
        """Extract visible text, inserting newlines at block boundaries."""
        parts: list[str] = []

        for node in tree.root.traverse(include_text=True):
            if node.tag in _NOISE_TAGS:
                continue
            if node.tag == "-text":
                raw = node.text_content.strip()
                if raw:
                    parts.append(raw)
            elif node.tag in _BLOCK_TAGS:
                parts.append("\n")

        return re.sub(r"\n{3,}", "\n\n", "\n".join(parts)).strip()
