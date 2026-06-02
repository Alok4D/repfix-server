from typing import List
from uuid import uuid4

from app.agent.graphs import create_workflow_state, run_reputation_workflow
from app.agent.state import ConversationStage, Platform, Profile, ReputationGraphState, WorkflowStep
from app.api.schemas.reputation import (
    ReputationAnalysisRequest,
    ReputationWorkflowActionStateSnapshot,
    ReputationWorkflowChatStateSnapshot,
    ReputationWorkflowCollectedProfileInput,
    ReputationWorkflowReviewItem,
    ReputationWorkflowReviewPayload,
)
from app.core.config import settings
from app.services.reputation_analyzer import PerplexityReputationAnalyzer
from app.core.logger import logger
from app.core.redis import get_redis_client


class WorkflowSessionNotFoundError(Exception):
    """Raised when a workflow session cannot be found."""


class WorkflowSessionOwnershipError(Exception):
    """Raised when a workflow thread does not belong to the supplied user."""


class WorkflowStageConflictError(Exception):
    """Raised when an endpoint is called for the wrong workflow stage."""


class WorkflowStorageError(Exception):
    """Raised when workflow state cannot be read from or written to shared storage."""


def _estimate_profile_confidence(username: str | None, url: str | None) -> float:
    score = 0.3
    if username:
        score += 0.25
    if url:
        score += 0.35
    if username and url:
        score += 0.1
    return min(score, 1.0)


def _build_final_report(profiles: List[Profile], user_id: str) -> str:
    lines = [
        f"Reputation workflow completed for user_id={user_id}.",
        f"Collected profiles: {len(profiles)}.",
        "Reviewed profile summary:",
    ]
    for profile in profiles:
        identifier = profile.username or str(profile.url) or "unknown"
        if profile.username and profile.url:
            identifier = f"{profile.username} ({profile.url})"
        lines.append(f"- {profile.platform.value}: {identifier} | confidence={profile.confidence:.2f}")
    return "\n".join(lines)


class ReputationWorkflowService:
    """
    Redis-backed workflow session manager for the conversational reputation flow.
    """

    def __init__(self) -> None:
        self._redis = get_redis_client()

    def _thread_key(self, thread_id: str) -> str:
        return f"{settings.REDIS_KEY_PREFIX}:workflow:{thread_id}"

    def _save_state(self, thread_id: str, state: ReputationGraphState) -> None:
        try:
            self._redis.set(
                self._thread_key(thread_id),
                state.model_dump_json(),
                ex=settings.REDIS_SESSION_TTL_SECONDS,
            )
        except Exception as exc:
            logger.error("Failed to persist workflow thread %s to Redis: %s", thread_id, exc)
            raise WorkflowStorageError("Workflow storage is currently unavailable.") from exc

    def _load_state(self, thread_id: str) -> ReputationGraphState | None:
        try:
            payload = self._redis.get(self._thread_key(thread_id))
        except Exception as exc:
            logger.error("Failed to load workflow thread %s from Redis: %s", thread_id, exc)
            raise WorkflowStorageError("Workflow storage is currently unavailable.") from exc

        if not payload:
            return None
        return ReputationGraphState.model_validate_json(payload)

    def chat(
        self,
        user_id: str,
        user_input: str,
        thread_id: str | None = None,
    ) -> ReputationWorkflowChatStateSnapshot:
        if thread_id:
            return self.continue_workflow(
                thread_id=thread_id,
                user_id=user_id,
                user_input=user_input,
            )
        return self.start_workflow(
            user_id=user_id,
            user_query=user_input,
        )

    def start_workflow(
        self,
        user_id: str,
        user_query: str,
    ) -> ReputationWorkflowChatStateSnapshot:
        thread_id = str(uuid4())
        state = create_workflow_state(user_id=user_id, user_query=user_query)
        state = run_reputation_workflow(state)
        self._save_state(thread_id, state)

        logger.info("Created reputation workflow thread %s for user_id=%s", thread_id, user_id)
        return self._to_chat_snapshot(thread_id, state)

    def continue_workflow(
        self,
        thread_id: str,
        user_id: str,
        user_input: str,
    ) -> ReputationWorkflowChatStateSnapshot:
        state = self._load_state(thread_id)
        if state is None:
            raise WorkflowSessionNotFoundError(f"Workflow thread '{thread_id}' was not found.")
        if state.user_id != user_id:
            raise WorkflowSessionOwnershipError(
                f"Workflow thread '{thread_id}' does not belong to user_id '{user_id}'."
            )
        if state.conversation.stage == ConversationStage.REVIEW:
            raise WorkflowStageConflictError(
                f"Workflow thread '{thread_id}' is ready for review submission. Use the review endpoint."
            )

        next_state = run_reputation_workflow(state, user_input)
        self._save_state(thread_id, next_state)

        logger.info("Advanced reputation workflow thread %s for user_id=%s", thread_id, user_id)
        return self._to_chat_snapshot(thread_id, next_state)

    def get_workflow(self, thread_id: str, user_id: str) -> ReputationWorkflowChatStateSnapshot:
        state = self._load_state(thread_id)
        if state is None:
            raise WorkflowSessionNotFoundError(f"Workflow thread '{thread_id}' was not found.")
        if state.user_id != user_id:
            raise WorkflowSessionOwnershipError(
                f"Workflow thread '{thread_id}' does not belong to user_id '{user_id}'."
            )

        return self._to_chat_snapshot(thread_id, state)

    def submit_reviewed_profiles(
        self,
        thread_id: str,
        user_id: str,
        collected_profiles: list[ReputationWorkflowCollectedProfileInput],
    ) -> ReputationWorkflowActionStateSnapshot:
        state = self._load_state(thread_id)
        if state is None:
            raise WorkflowSessionNotFoundError(f"Workflow thread '{thread_id}' was not found.")
        if state.user_id != user_id:
            raise WorkflowSessionOwnershipError(
                f"Workflow thread '{thread_id}' does not belong to user_id '{user_id}'."
            )
        if state.conversation.stage != ConversationStage.REVIEW:
            raise WorkflowStageConflictError(
                f"Workflow thread '{thread_id}' is not in review stage."
            )

        if not collected_profiles:
            raise WorkflowStageConflictError("At least one collected profile must be submitted for review.")

        reviewed_profiles = [
            Profile.model_validate(
                {
                    "platform": Platform(profile.platform),
                    "username": profile.username,
                    "url": profile.url,
                    "confidence": _estimate_profile_confidence(profile.username, profile.url),
                }
            )
            for profile in collected_profiles
        ]

        analyzer = PerplexityReputationAnalyzer()
        known_usernames = [p.username for p in reviewed_profiles if p.username]
        known_websites = [str(p.url) for p in reviewed_profiles if p.url]
        
        analyzer_req = ReputationAnalysisRequest(
            full_name=state.user_query or "Unknown Subject",
            known_usernames=known_usernames,
            known_websites=known_websites,
            conversation_summary="Collected dynamically from chatbot workflow.",
        )
        
        try:
            analysis_result = analyzer.analyze(analyzer_req)
            final_report_str = analysis_result.model_dump_json()
        except Exception as exc:
            logger.error("Analyzer failed during review action: %s", exc)
            final_report_str = f"Analysis generation failed: {exc}"

        next_state = state.model_copy(
            update={
                "profiles": reviewed_profiles,
                "final_report": final_report_str,
                "step": WorkflowStep.COMPLETED,
                "conversation": state.conversation.model_copy(
                    update={
                        "stage": ConversationStage.COMPLETED,
                        "last_question": None,
                    }
                ),
            }
        )
        self._save_state(thread_id, next_state)

        logger.info(
            "Submitted reviewed profiles to reputation workflow thread %s for user_id=%s",
            thread_id,
            user_id,
        )
        return self._to_action_snapshot(thread_id, next_state)

    def _build_review_payload(
        self,
        thread_id: str,
        state: ReputationGraphState,
    ) -> ReputationWorkflowReviewPayload | None:
        review_payload = None
        if state.conversation.stage == ConversationStage.REVIEW and state.profiles:
            review_payload = ReputationWorkflowReviewPayload(
                ready_for_review=True,
                thread_id=thread_id,
                user_id=state.user_id,
                collected_profiles=[
                    ReputationWorkflowReviewItem(
                        platform=profile.platform.value,
                        username=profile.username,
                        url=str(profile.url) if profile.url else None,
                    )
                    for profile in state.profiles
                ],
            )
        return review_payload

    def _to_chat_snapshot(
        self,
        thread_id: str,
        state: ReputationGraphState,
    ) -> ReputationWorkflowChatStateSnapshot:
        review_payload = self._build_review_payload(thread_id, state)
        available_platforms = (
            [p.value for p in Platform]
            if state.conversation.stage == ConversationStage.PLATFORM_SELECTION
            else None
        )
        return ReputationWorkflowChatStateSnapshot(
            thread_id=thread_id,
            user_id=state.user_id,
            user_query=state.user_query,
            step=state.step,
            conversation_stage=state.conversation.stage,
            next_question=None if review_payload else state.conversation.last_question,
            is_waiting_for_user=bool(state.conversation.last_question) and state.step != WorkflowStep.COMPLETED,
            is_complete=state.step == WorkflowStep.COMPLETED and bool(state.final_report),
            review_payload=review_payload,
            available_platforms=available_platforms,
        )

    def _to_action_snapshot(
        self,
        thread_id: str,
        state: ReputationGraphState,
    ) -> ReputationWorkflowActionStateSnapshot:
        available_platforms = (
            [p.value for p in Platform]
            if state.conversation.stage == ConversationStage.PLATFORM_SELECTION
            else None
        )
        return ReputationWorkflowActionStateSnapshot(
            thread_id=thread_id,
            user_id=state.user_id,
            user_query=state.user_query,
            step=state.step,
            conversation_stage=state.conversation.stage,
            next_question=state.conversation.last_question,
            is_waiting_for_user=bool(state.conversation.last_question) and state.step != WorkflowStep.COMPLETED,
            is_complete=state.step == WorkflowStep.COMPLETED and bool(state.final_report),
            review_payload=self._build_review_payload(thread_id, state),
            final_report=state.final_report,
            available_platforms=available_platforms,
        )
