"""
core/state_machine.py
---------------------
Explicit crawl-job state-transition table.

Usage
-----
    from core.state_machine import StateMachine, CrawlState

    sm = StateMachine()
    sm.transition(CrawlState.PENDING, CrawlState.FETCHING)   # OK
    sm.transition(CrawlState.PENDING, CrawlState.COMPLETED)  # raises InvalidTransitionError
"""
from core.enums import CrawlState


# Allowed (from_state → {valid to_states}) transitions
_TRANSITIONS: dict[CrawlState, set[CrawlState]] = {
    CrawlState.PENDING: {
        CrawlState.FETCHING,
    },
    CrawlState.FETCHING: {
        CrawlState.PARSING,
        CrawlState.FAILED_FETCH,
    },
    CrawlState.PARSING: {
        CrawlState.DETECTING,
        CrawlState.FAILED_PARSE,
    },
    CrawlState.DETECTING: {
        CrawlState.ENRICHING,
        CrawlState.FAILED_DETECTION,
    },
    CrawlState.ENRICHING: {
        CrawlState.PERSISTING,
        CrawlState.FAILED_ENRICHMENT,
    },
    CrawlState.PERSISTING: {
        CrawlState.COMPLETED,
        CrawlState.FAILED_PERSISTENCE,
    },
    # Terminal states — no further transitions unless explicitly retried
    CrawlState.COMPLETED:          set(),
    CrawlState.FAILED_FETCH:       {CrawlState.PENDING},
    CrawlState.FAILED_PARSE:       {CrawlState.PENDING},
    CrawlState.FAILED_DETECTION:   {CrawlState.PENDING},
    CrawlState.FAILED_ENRICHMENT:  {CrawlState.PENDING},
    CrawlState.FAILED_PERSISTENCE: {CrawlState.PENDING},
}


class InvalidTransitionError(Exception):
    """Raised when a requested state transition is not permitted."""

    def __init__(self, from_state: CrawlState, to_state: CrawlState) -> None:
        super().__init__(
            f"Invalid transition: {from_state.value!r} → {to_state.value!r}. "
            f"Allowed: {[s.value for s in _TRANSITIONS.get(from_state, set())]}"
        )
        self.from_state = from_state
        self.to_state = to_state


class StateMachine:
    """
    Validates and executes state transitions for a crawl job.

    The machine is stateless — it only validates and returns the new state.
    The caller is responsible for persisting the state change.
    """

    def validate(self, current: CrawlState, target: CrawlState) -> None:
        """Raise InvalidTransitionError if the transition is illegal."""
        allowed = _TRANSITIONS.get(current, set())
        if target not in allowed:
            raise InvalidTransitionError(current, target)

    def transition(self, current: CrawlState, target: CrawlState) -> CrawlState:
        """Validate and return the new state."""
        self.validate(current, target)
        return target

    @staticmethod
    def is_terminal(state: CrawlState) -> bool:
        return state == CrawlState.COMPLETED

    @staticmethod
    def is_failed(state: CrawlState) -> bool:
        return state.value.startswith("failed_")

    @staticmethod
    def is_retryable(state: CrawlState) -> bool:
        return StateMachine.is_failed(state)

    @staticmethod
    def failure_for_stage(stage: CrawlState) -> CrawlState:
        """Map a running stage to its corresponding failure state."""
        mapping = {
            CrawlState.FETCHING:   CrawlState.FAILED_FETCH,
            CrawlState.PARSING:    CrawlState.FAILED_PARSE,
            CrawlState.DETECTING:  CrawlState.FAILED_DETECTION,
            CrawlState.ENRICHING:  CrawlState.FAILED_ENRICHMENT,
            CrawlState.PERSISTING: CrawlState.FAILED_PERSISTENCE,
        }
        return mapping.get(stage, CrawlState.FAILED_FETCH)
