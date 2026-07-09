"""tests/test_ats_scrapers.py — Unit tests for new ATS platform scrapers."""
from __future__ import annotations

import json
import pytest
from unittest.mock import AsyncMock, MagicMock

from domain.schemas import FetchResult
from detectors.ats.workday import WorkdayScraper
from detectors.ats.teamtailor import TeamtailorScraper
from detectors.ats.personio import PersonioScraper
from detectors.ats.bamboohr import BambooHRScraper
from detectors.ats.smartrecruiters import SmartRecruitersScraper
from detectors.ats.recruitee import RecruiteeScraper
from detectors.ats.jobvite import JobviteScraper
from detectors.ats.icims import IcimsScraper


@pytest.fixture
def mock_fetcher():
    fetcher = MagicMock()
    fetcher.fetch = AsyncMock()
    fetcher.fetch_json = AsyncMock()
    return fetcher


@pytest.mark.asyncio
async def test_teamtailor_scraper(mock_fetcher):
    rss_payload = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0">
      <channel>
        <item>
          <title><![CDATA[Senior Go Engineer]]></title>
          <link>https://careers.company.com/jobs/1-senior-go-engineer</link>
          <description><![CDATA[<p>We are seeking a Go Developer.</p>]]></description>
        </item>
      </channel>
    </rss>"""
    
    mock_fetcher.fetch.return_value = FetchResult(
        url="https://company.teamtailor.com/jobs.rss",
        status_code=200,
        headers={},
        body=rss_payload,
        elapsed_ms=10.0,
    )
    
    scraper = TeamtailorScraper(mock_fetcher)
    posts = await scraper.scrape("company.com", "Company")
    
    assert len(posts) == 1
    assert posts[0].title == "Senior Go Engineer"
    assert "seeking a Go Developer" in posts[0].raw_text
    assert posts[0].source_url == "https://careers.company.com/jobs/1-senior-go-engineer"
    assert posts[0].source_type == "teamtailor"


@pytest.mark.asyncio
async def test_personio_scraper(mock_fetcher):
    xml_payload = """<?xml version="1.0" encoding="UTF-8"?>
    <positions>
      <position>
        <id>42</id>
        <name><![CDATA[Python Specialist]]></name>
        <jobDescription>
          <value><![CDATA[<p>Required skills: Python, Django.</p>]]></value>
        </jobDescription>
      </position>
    </positions>"""
    
    mock_fetcher.fetch.return_value = FetchResult(
        url="https://company.personio.de/xml",
        status_code=200,
        headers={},
        body=xml_payload,
        elapsed_ms=10.0,
    )
    
    scraper = PersonioScraper(mock_fetcher)
    posts = await scraper.scrape("company.com", "Company")
    
    assert len(posts) == 1
    assert posts[0].title == "Python Specialist"
    assert "Python, Django" in posts[0].raw_text
    assert posts[0].source_url == "https://company.personio.de/job/42"
    assert posts[0].source_type == "personio"


@pytest.mark.asyncio
async def test_recruitee_scraper(mock_fetcher):
    json_payload = {
        "offers": [
            {
                "id": 101,
                "title": "Frontend Engineer",
                "description": "<p>Build React interfaces.</p>",
                "requirements": "3+ years React experience",
                "careers_url": "https://company.recruitee.com/o/frontend",
                "department": "Engineering"
            }
        ]
    }
    
    mock_fetcher.fetch_json.return_value = json_payload
    
    scraper = RecruiteeScraper(mock_fetcher)
    posts = await scraper.scrape("company.com", "Company")
    
    assert len(posts) == 1
    assert posts[0].title == "Frontend Engineer"
    assert "React" in posts[0].raw_text
    assert posts[0].source_url == "https://company.recruitee.com/o/frontend"
    assert posts[0].source_type == "recruitee"


@pytest.mark.asyncio
async def test_smartrecruiters_scraper(mock_fetcher):
    list_payload = {
        "content": [
            {
                "name": "DevOps Architect",
                "id": "devops-123",
                "department": {"label": "Infrastructure"}
            }
        ]
    }
    
    detail_payload = {
        "jobDescription": {"value": "<p>Manage Kubernetes.</p>"},
        "qualifications": {"value": "Terraform skills required."}
    }
    
    mock_fetcher.fetch_json.side_effect = [list_payload, detail_payload]
    
    scraper = SmartRecruitersScraper(mock_fetcher)
    posts = await scraper.scrape("company.com", "Company")
    
    assert len(posts) == 1
    assert posts[0].title == "DevOps Architect"
    assert "Kubernetes" in posts[0].raw_text
    assert "Terraform" in posts[0].raw_text
    assert posts[0].source_type == "smartrecruiters"


@pytest.mark.asyncio
async def test_jobvite_scraper(mock_fetcher):
    json_payload = [
        {
            "title": "Product Manager",
            "category": "Product",
            "description": "Lead product lifecycle.",
            "detail-url": "https://jobvite.com/company/pm"
        }
    ]
    
    mock_fetcher.fetch_json.return_value = json_payload
    
    scraper = JobviteScraper(mock_fetcher)
    posts = await scraper.scrape("company.com", "Company")
    
    assert len(posts) == 1
    assert posts[0].title == "Product Manager"
    assert "lifecycle" in posts[0].raw_text
    assert posts[0].source_url == "https://jobvite.com/company/pm"
    assert posts[0].source_type == "jobvite"
