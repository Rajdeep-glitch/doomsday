"""detectors/ats/__init__.py"""
from detectors.ats.greenhouse import GreenhouseScraper
from detectors.ats.lever import LeverScraper
from detectors.ats.ashby import AshbyScraper
from detectors.ats.workable import WorkableScraper
from detectors.ats.career_page import CareerPageScraper
from detectors.ats.workday import WorkdayScraper
from detectors.ats.teamtailor import TeamtailorScraper
from detectors.ats.personio import PersonioScraper
from detectors.ats.bamboohr import BambooHRScraper
from detectors.ats.smartrecruiters import SmartRecruitersScraper
from detectors.ats.recruitee import RecruiteeScraper
from detectors.ats.jobvite import JobviteScraper
from detectors.ats.icims import IcimsScraper
from detectors.ats.successfactors import SuccessFactorsScraper
from detectors.ats.oracle import OracleRecruitingScraper

__all__ = [
    "GreenhouseScraper", "LeverScraper", "AshbyScraper",
    "WorkableScraper", "CareerPageScraper", "WorkdayScraper",
    "TeamtailorScraper", "PersonioScraper", "BambooHRScraper",
    "SmartRecruitersScraper", "RecruiteeScraper", "JobviteScraper",
    "IcimsScraper", "SuccessFactorsScraper", "OracleRecruitingScraper",
]
