from typing import List, Literal, Optional

from pydantic import BaseModel, Field

from app.agent.state import (
    ConversationStage,
    WorkflowStep,
)


class ReputationAnalysisRequest(BaseModel):
    full_name: str = Field(..., description="Full name of the person to research")
    location: Optional[str] = Field(default=None, description="Known city, country, or region")
    occupation: Optional[str] = Field(default=None, description="Known profession, company, or role")
    known_usernames: List[str] = Field(default_factory=list, description="Known social handles or usernames")
    known_websites: List[str] = Field(default_factory=list, description="Known websites or profile links")
    conversation_summary: Optional[str] = Field(
        default=None,
        description="Summary gathered from chatting with the person before research starts",
    )
    extra_context: Optional[str] = Field(
        default=None,
        description="Additional facts that may help disambiguate the person",
    )


class DiscoveredAccount(BaseModel):
    platform: str = Field(..., description="Likely platform name, for example LinkedIn or X")
    handle: Optional[str] = Field(default=None, description="Identified username or handle")
    profile_url: Optional[str] = Field(default=None, description="Public profile URL")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence the account belongs to the target person")
    evidence: List[str] = Field(default_factory=list, description="Why this account appears to match the person")


class ReputationTheme(BaseModel):
    label: str = Field(..., description="Theme name, for example professionalism or controversy")
    sentiment: Literal["positive", "mixed", "negative", "neutral"] = Field(
        ...,
        description="Overall direction of the theme",
    )
    summary: str = Field(..., description="Short explanation of the theme")
    supporting_evidence: List[str] = Field(default_factory=list, description="Evidence snippets or observations")


class ReputationSource(BaseModel):
    title: str = Field(..., description="Title of the source or page")
    url: str = Field(..., description="Source URL")
    relevance: str = Field(..., description="Why this source matters to the analysis")


class ReputationAnalysisResult(BaseModel):
    subject: str = Field(..., description="Name of the analyzed person")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence in the overall report")
    reputation_score: int = Field(..., ge=0, le=100, description="Overall reputation score")
    verdict: str = Field(..., description="Short overall reputation summary")
    discovered_accounts: List[DiscoveredAccount] = Field(
        default_factory=list,
        description="Candidate public social accounts belonging to the person",
    )
    strengths: List[str] = Field(default_factory=list, description="Positive signals discovered online")
    risks: List[str] = Field(default_factory=list, description="Negative or cautionary signals discovered online")
    themes: List[ReputationTheme] = Field(default_factory=list, description="Structured theme-level findings")
    sources: List[ReputationSource] = Field(default_factory=list, description="Key web sources used in the report")
    model_notes: str = Field(..., description="Brief note about limitations, uncertainty, and public-data-only scope")


class ReputationWorkflowChatRequest(BaseModel):
    user_id: str = Field(..., description="Stable user identifier for the chatbot session owner")
    thread_id: Optional[str] = Field(
        default=None,
        description="Existing thread identifier. If omitted, a new workflow thread is created.",
    )
    user_input: str = Field(..., description="Latest user message for the profile collection workflow")


class ReputationWorkflowCollectedProfileInput(BaseModel):
    platform: str = Field(..., description="Platform name")
    username: Optional[str] = Field(default=None, description="Reviewed username or handle")
    url: Optional[str] = Field(default=None, description="Reviewed profile URL")


class ReputationWorkflowReviewActionRequest(BaseModel):
    user_id: str = Field(..., description="Stable user identifier for the workflow owner")
    thread_id: str = Field(..., description="Existing workflow thread identifier")
    collected_profiles: List[ReputationWorkflowCollectedProfileInput] = Field(
        default_factory=list,
        description="Reviewed profile data that should continue into the next workflow stage",
    )


class ReputationWorkflowReviewItem(BaseModel):
    platform: str = Field(..., description="Platform name")
    username: Optional[str] = Field(default=None, description="Collected username or handle")
    url: Optional[str] = Field(default=None, description="Collected profile URL")
    status: str = Field(default="pending_review", description="Review status for this collected profile")


class ReputationWorkflowReviewPayload(BaseModel):
    ready_for_review: bool = Field(..., description="Whether the workflow is ready for the review endpoint")
    thread_id: str = Field(..., description="Workflow thread identifier")
    user_id: str = Field(..., description="Stable user identifier")
    collected_profiles: List[ReputationWorkflowReviewItem] = Field(
        default_factory=list,
        description="Structured collected profile data to review",
    )


class ReputationWorkflowChatStateSnapshot(BaseModel):
    thread_id: str = Field(..., description="Workflow thread identifier")
    user_id: str = Field(..., description="Stable user identifier")
    user_query: str = Field(..., description="Original workflow request")
    step: WorkflowStep = Field(..., description="Current top-level workflow step")
    conversation_stage: ConversationStage = Field(..., description="Current conversation stage")
    next_question: Optional[str] = Field(default=None, description="Next question the system wants to ask")
    is_waiting_for_user: bool = Field(..., description="Whether the workflow is waiting for user input")
    is_complete: bool = Field(..., description="Whether the workflow has completed")
    review_payload: Optional[ReputationWorkflowReviewPayload] = Field(
        default=None,
        description="Structured review handoff payload when the conversation reaches the review stage",
    )
    available_platforms: Optional[List[str]] = Field(
        default=None,
        description="List of available platforms, shown only when in platform selection stage",
    )


class ReputationWorkflowActionStateSnapshot(ReputationWorkflowChatStateSnapshot):
    final_report: Optional[str] = Field(default=None, description="Final workflow report when complete")
