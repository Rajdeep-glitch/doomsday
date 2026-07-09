"""tests/test_database.py — Unit tests for the new database driver operations."""
from __future__ import annotations

import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from storage.postgres import PostgresDriver


@pytest.mark.asyncio
async def test_insert_job_posts_batch_empty():
    driver = PostgresDriver()
    result = await driver.insert_job_posts_batch([])
    assert result == []


@pytest.mark.asyncio
async def test_insert_job_posts_batch_executes():
    driver = PostgresDriver()
    
    mock_session = MagicMock()
    mock_session.execute = AsyncMock()
    
    # Mocking rows returned by execute().fetchall()
    mock_row_1 = MagicMock()
    mock_row_1.__getitem__.return_value = "hash1"
    mock_row_2 = MagicMock()
    mock_row_2.__getitem__.return_value = "hash2"
    
    mock_result = MagicMock()
    mock_result.fetchall.return_value = [[mock_row_1[0]], [mock_row_2[0]]]
    mock_session.execute.return_value = mock_result
    
    posts = [
        {"company_id": "c1", "source_url": "url1", "source_type": "type1", "title": "t1", "raw_text": "rt1", "dedupe_hash": "hash1"},
        {"company_id": "c1", "source_url": "url2", "source_type": "type1", "title": "t2", "raw_text": "rt2", "dedupe_hash": "hash2"}
    ]
    
    with patch("storage.postgres.async_session") as mock_async_session:
        mock_async_session.return_value.__aenter__.return_value = mock_session
        hashes = await driver.insert_job_posts_batch(posts)
        
        assert hashes == ["hash1", "hash2"]
        assert mock_session.execute.called


@pytest.mark.asyncio
async def test_get_or_insert_technology_executes():
    driver = PostgresDriver()
    
    mock_session = MagicMock()
    mock_session.execute = AsyncMock()
    
    mock_row = MagicMock()
    mock_row.__getitem__.return_value = "tech-uuid"
    mock_result = MagicMock()
    mock_result.fetchone.return_value = [mock_row[0]]
    mock_session.execute.return_value = mock_result
    
    with patch("storage.postgres.async_session") as mock_async_session:
        mock_async_session.return_value.__aenter__.return_value = mock_session
        tech_id = await driver.get_or_insert_technology("Python", "Language")
        
        assert tech_id == "tech-uuid"
        assert mock_session.execute.called
