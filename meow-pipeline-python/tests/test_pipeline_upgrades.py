"""
tests/test_pipeline_upgrades.py
---------------------------------
Unit tests verifying the technographic pipeline upgrades:
- Case-sensitive checks for common English tech keywords
- Proxy health suspension & recovery
- SuccessFactors RSS scraper
- Oracle Recruiting JSON REST scraper
- MCA India discovery and domain resolution
"""
from __future__ import annotations

import json
import time
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from domain.schemas import FetchResult


def test_case_sensitive_keywords_rule_engine() -> None:
    from detectors.rule_engine import RuleEngine, TechnologyRule
    
    # Rules: "Go" and "Qualified" are case-sensitive; "Standard" is also case-sensitive
    techs = [
        TechnologyRule(id="1", name="Go", category="Language", keywords=["Go"]),
        TechnologyRule(id="2", name="Qualified", category="Other", keywords=["Qualified"]),
        TechnologyRule(id="3", name="Standard", category="Other", keywords=["Standard"]),
    ]
    engine = RuleEngine(techs)

    # 1. Test Go matches case-sensitively
    res1 = engine.match("We write Go services.", "url", "Eng", "a.com", "A")
    assert len(res1) == 1
    assert res1[0].technology == "Go"

    # 2. Test Go negative match (lowercase "go" ignored)
    res2 = engine.match("We go to the office.", "url", "Eng", "a.com", "A")
    assert len(res2) == 0

    # 3. Test Qualified matches case-sensitively
    res3 = engine.match("Join us as a Qualified accountant.", "url", "Eng", "a.com", "A")
    assert len(res3) == 1
    assert res3[0].technology == "Qualified"

    # 4. Test Qualified negative match (lowercase "qualified" ignored)
    res4 = engine.match("We hire qualified candidates.", "url", "Eng", "a.com", "A")
    assert len(res4) == 0


def test_proxy_manager_suspension() -> None:
    from services.proxy import ProxyManager
    from config.settings import Settings
    
    settings = Settings(database_url="postgresql+asyncpg://postgres:pass@localhost:5432/db")
    settings.proxy_list = ["http://proxy1.com", "http://proxy2.com"]
    pm = ProxyManager(settings)

    # Verify rotation
    p1 = pm.get_proxy()
    p2 = pm.get_proxy()
    assert p1 != p2
    assert p1 in settings.proxy_list
    assert p2 in settings.proxy_list

    # Report failures on proxy1 to suspend it
    pm.report_failure(p1)
    pm.report_failure(p1)
    pm.report_failure(p1)  # 3rd failure triggers suspension

    # Verify only p2 is returned now
    for _ in range(5):
        assert pm.get_proxy() == p2

    # Reset failure on p1
    pm.report_success(p1)
    # Verify p1 is back in rotation (since self._index moves, we check both are returned)
    p_set = {pm.get_proxy(), pm.get_proxy()}
    assert p1 in p_set
    assert p2 in p_set


@pytest.mark.asyncio
async def test_mca_india_discovery() -> None:
    from discovery.mca_india import MCAIndiaDiscovery, _slug_to_name, _domain_from_name
    
    # 1. Test slug conversion
    assert _slug_to_name("quick-software-ltd") == "Quick Software Ltd"
    
    # 2. Test domain guessing from name
    domains = _domain_from_name("Quick Software Private Limited")
    assert "quicksoftware.com" in domains or "quicksoftware.in" in domains

    # 3. Test discovery execution
    mock_fetcher = MagicMock()
    mock_fetcher.fetch = AsyncMock()
    
    mock_body = """
    <html>
      <body>
        <a href="/company/quick-software-ltd">Quick Software</a>
        <a href="/company/tech-solutions-pvt-ltd">Tech Solutions</a>
      </body>
    </html>
    """
    mock_fetcher.fetch.return_value = FetchResult(
        url="https://www.quickcompany.in/company?utf8=%E2%9C%93&q=software&commit=Search",
        status_code=200,
        headers={},
        body=mock_body,
        elapsed_ms=10.0,
    )
    
    discovery = MCAIndiaDiscovery(mock_fetcher)
    
    # Mock DNS verification
    discovery._verify_domain = AsyncMock(side_effect=lambda d: d == "quicksoftware.com")
    
    with patch("discovery.mca_india.SEARCH_KEYWORDS", ["software"]):
        results = await discovery.discover(batch_size=2)
        assert len(results) > 0
        assert results[0].domain == "quicksoftware.com"
        assert results[0].country == "India"


@pytest.mark.asyncio
async def test_successfactors_scraper() -> None:
    from detectors.ats.successfactors import SuccessFactorsScraper
    
    mock_fetcher = MagicMock()
    mock_fetcher.fetch = AsyncMock()
    
    rss_body = """<?xml version="1.0" encoding="utf-8"?>
    <rss version="2.0">
      <channel>
        <title>SAP Careers</title>
        <item>
          <title>Python Developer</title>
          <link>https://career5.successfactors.eu/career?company=test&amp;jobreq=123</link>
          <description>We need a Python developer who knows FastAPI.</description>
        </item>
      </channel>
    </rss>
    """
    mock_fetcher.fetch.return_value = FetchResult(
        url="https://career5.successfactors.eu/career?company=test&feed=rss",
        status_code=200,
        headers={},
        body=rss_body,
        elapsed_ms=10.0,
    )
    
    scraper = SuccessFactorsScraper(mock_fetcher)
    posts = await scraper.scrape("test.com", "Test Company")
    assert len(posts) == 1
    assert posts[0].title == "Python Developer"
    assert "FastAPI" in posts[0].raw_text
    assert posts[0].source_type == "successfactors"


@pytest.mark.asyncio
async def test_oracle_scraper() -> None:
    from detectors.ats.oracle import OracleRecruitingScraper
    
    mock_fetcher = MagicMock()
    mock_fetcher.fetch = AsyncMock()
    
    oracle_json = {
        "items": [
            {
                "Id": "987",
                "RequisitionId": "REQ-100",
                "Title": "Database Administrator",
                "Description": "<p>Experience with Oracle DB is required.</p>",
                "ShortDescription": "DBA Job"
            }
        ]
    }
    mock_fetcher.fetch.return_value = FetchResult(
        url="https://test.fa.ext.oraclecloud.com/hcmRestApi/resources/latest/recruitingCandidateRequisitions?limit=20",
        status_code=200,
        headers={},
        body=json.dumps(oracle_json),
        elapsed_ms=10.0,
    )
    
    scraper = OracleRecruitingScraper(mock_fetcher)
    posts = await scraper.scrape("test.com", "Test Company")
    assert len(posts) == 1
    assert posts[0].title == "Database Administrator"
    assert "Oracle DB" in posts[0].raw_text
    assert posts[0].source_type == "oracle"
