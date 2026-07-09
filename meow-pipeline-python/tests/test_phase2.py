import pytest
from datetime import datetime, timezone
from domain.schemas import FetchResult, ParsedDocument
from parsers.html import HTMLParser
from detectors.rule_engine import RuleEngine, TechnologyRule
from detectors.confidence_engine import ConfidenceEngine
from detectors.decision_engine import DecisionEngine
from core.enums import SourceType, ConfidenceTier

def test_html_parser():
    parser = HTMLParser()
    body = """
    <html>
      <head>
        <title>Test Company | Home</title>
        <meta name="description" content="Best company ever">
        <meta name="generator" content="WordPress 6.4">
        <meta property="og:site_name" content="MyCompany">
        <link rel="stylesheet" href="/assets/style.css">
        <script src="https://js.stripe.com/v3/"></script>
        <script type="application/ld+json">
          {"@context": "https://schema.org", "@type": "Organization", "name": "MyCompany"}
        </script>
      </head>
      <body>
        <main>
          <h1>Welcome to MyCompany</h1>
          <p>We build amazing web products using Python and React.</p>
        </main>
      </body>
    </html>
    """
    result = FetchResult(
        url="https://mycompany.com",
        status_code=200,
        headers={"Content-Type": "text/html", "Server": "cloudflare"},
        body=body,
        elapsed_ms=10.0,
    )
    parse_res = parser._parse_html(result)

    assert parse_res.title == "Test Company | Home"
    assert parse_res.meta_description == "Best company ever"
    assert parse_res.meta_generator == "WordPress 6.4"
    assert parse_res.og_site_name == "MyCompany"
    assert "https://js.stripe.com/v3/" in parse_res.scripts
    assert "Python and React" in parse_res.text
    assert len(parse_res.json_ld) == 1
    assert parse_res.json_ld[0]["name"] == "MyCompany"


def test_rule_engine_word_boundaries():
    # Test that boundary-aware regexes match correctly:
    # - ".NET" should match ".NET" but not "internet"
    # - "Go" should match "Go" but not "Google"
    # - "C++" should match "C++"
    techs = [
        TechnologyRule(id="1", name="Go", category="Language", keywords=["Go"]),
        TechnologyRule(id="2", name="dotNET", category="Framework", keywords=[".NET"]),
        TechnologyRule(id="3", name="Cpp", category="Language", keywords=["C++"]),
    ]
    engine = RuleEngine(techs)

    # Test Go matching
    res = engine.match(
        raw_text="We write Go services here.",
        source_url="http://jobs",
        job_title="Engineer",
        company_domain="example.com",
        company_name="Example",
    )
    assert len(res) == 1
    assert res[0].technology == "Go"

    # Test Go negative match (should not match Google)
    res_neg = engine.match(
        raw_text="We use Google Cloud services.",
        source_url="http://jobs",
        job_title="Engineer",
        company_domain="example.com",
        company_name="Example",
    )
    assert len(res_neg) == 0

    # Test .NET matching
    res_dotnet = engine.match(
        raw_text="Required: .NET core expertise.",
        source_url="http://jobs",
        job_title="Engineer",
        company_domain="example.com",
        company_name="Example",
    )
    assert len(res_dotnet) == 1
    assert res_dotnet[0].technology == "dotNET"

    # Test .NET negative match (should not match internet)
    res_internet = engine.match(
        raw_text="Access to the internet is required.",
        source_url="http://jobs",
        job_title="Engineer",
        company_domain="example.com",
        company_name="Example",
    )
    assert len(res_internet) == 0

    # Test C++ matching
    res_cpp = engine.match(
        raw_text="Must know C++ and standard library.",
        source_url="http://jobs",
        job_title="Engineer",
        company_domain="example.com",
        company_name="Example",
    )
    assert len(res_cpp) == 1
    assert res_cpp[0].technology == "Cpp"


def test_confidence_and_decision_engine():
    from detectors.rule_engine import RuleMatch

    matches = [
        RuleMatch(technology="PostgreSQL", category="Database", source_url="http://jobs/1", snippet="PostgreSQL database", keyword_hit="PostgreSQL", job_title="Backend Engineer"),
        RuleMatch(technology="PostgreSQL", category="Database", source_url="http://jobs/2", snippet="Postgres queries", keyword_hit="Postgres", job_title="Database Administrator"),
    ]

    conf_engine = ConfidenceEngine()
    decision_engine = DecisionEngine(min_threshold=30)

    agg = conf_engine.aggregate(matches)
    assert agg is not None
    assert agg.technology == "PostgreSQL"
    assert agg.match_count == 2
    assert agg.unique_jobs == 2

    # Score calculation check (base: 2 matches -> 30, unique jobs boost: 2 unique jobs -> +5 -> total 35)
    assert agg.confidence == 35

    decision = decision_engine.decide(agg, SourceType.JOB_TEXT)
    assert decision is not None
    assert decision.technology_name == "PostgreSQL"
    assert decision.confidence == 35
    assert decision.confidence_tier == ConfidenceTier.LOW

    # Test high confidence / verified
    verified_matches = [
        RuleMatch(technology="PostgreSQL", category="Database", source_url=f"http://jobs/{i}", snippet="PostgreSQL database", keyword_hit="PostgreSQL", job_title=f"Engineer {i}")
        for i in range(10)
    ]
    agg_high = conf_engine.aggregate(verified_matches)
    decision_high = decision_engine.decide(agg_high, SourceType.JOB_TEXT)
    assert decision_high is not None
    assert decision_high.confidence_tier in (ConfidenceTier.VERIFIED, ConfidenceTier.LIKELY)
