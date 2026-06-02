from datetime import datetime, timezone
from enum import Enum
from typing import Annotated, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator


class StrictBaseModel(BaseModel):
    """
    Shared strict model configuration for workflow state.
    """

    model_config = ConfigDict(
        extra="forbid",
        validate_assignment=True,
        str_strip_whitespace=True,
    )


class Platform(str, Enum):
    FACEBOOK = "facebook"
    INSTAGRAM = "instagram"
    LINKEDIN = "linkedin"
    YOUTUBE = "youtube"
    GITHUB = "github"
    PERSONAL_WEBSITE = "personal_website"


class ConversationStage(str, Enum):
    INTENT = "intent"
    PLATFORM_SELECTION = "platform_selection"
    COLLECTING = "collecting"
    REVIEW = "review"
    COMPLETED = "completed"


class WorkflowStep(str, Enum):
    COLLECTING = "collecting"
    REVIEW = "review"
    COMPLETED = "completed"


Username = Annotated[
    str,
    Field(
        min_length=2,
        max_length=100,
        description="Public username or handle",
    ),
]


class Profile(StrictBaseModel):
    """
    Normalized collected profile used for review handoff.
    """

    platform: Platform
    username: Optional[Username] = None
    url: Optional[HttpUrl] = None
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)

    @model_validator(mode="after")
    def validate_identifier_presence(self) -> "Profile":
        if not self.username and not self.url:
            raise ValueError("A profile must include at least a username or a URL.")
        return self


class ProfileDraft(StrictBaseModel):
    """
    Partial profile data collected during chatbot turns.
    """

    platform: Platform
    username: Optional[Username] = None
    url: Optional[HttpUrl] = None
    collected_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @model_validator(mode="after")
    def validate_identifier_presence(self) -> "ProfileDraft":
        if not self.username and not self.url:
            raise ValueError("A profile draft must include at least a username or a URL.")
        return self


class ConversationState(StrictBaseModel):
    """
    Collection-stage state for the first endpoint only.
    """

    stage: ConversationStage = Field(default=ConversationStage.INTENT)
    selected_platforms: List[Platform] = Field(default_factory=list)
    current_platform: Optional[Platform] = None
    profile_drafts: List[ProfileDraft] = Field(default_factory=list)
    missing_fields: List[str] = Field(default_factory=list)
    last_question: Optional[str] = None
    is_complete: bool = False

    @model_validator(mode="after")
    def normalize_lists(self) -> "ConversationState":
        unique_platforms: List[Platform] = []
        for platform in self.selected_platforms:
            if platform not in unique_platforms:
                unique_platforms.append(platform)
        object.__setattr__(self, "selected_platforms", unique_platforms)

        drafts_by_platform: Dict[Platform, ProfileDraft] = {}
        for draft in self.profile_drafts:
            drafts_by_platform[draft.platform] = draft
        object.__setattr__(self, "profile_drafts", list(drafts_by_platform.values()))

        return self


class ReputationGraphState(StrictBaseModel):
    """
    Thread state shared between collection and review handoff.
    """

    user_id: str
    user_query: str
    conversation: ConversationState = Field(default_factory=ConversationState)
    profiles: List[Profile] = Field(default_factory=list)
    final_report: Optional[str] = None
    step: WorkflowStep = Field(default=WorkflowStep.COLLECTING)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    errors: List[str] = Field(default_factory=list)
    logs: List[str] = Field(default_factory=list)


def create_initial_state(user_id: str, user_query: str) -> ReputationGraphState:
    return ReputationGraphState(user_id=user_id, user_query=user_query)
