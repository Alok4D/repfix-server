import json
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from app.agent.state import (
    ConversationStage,
    Platform,
    Profile,
    ProfileDraft,
    ReputationGraphState,
    WorkflowStep,
    create_initial_state,
)
from app.core.config import settings


_llm = None


def get_llm() -> Optional[object]:
    global _llm

    if _llm is not None:
        return _llm

    try:
        from langchain_openai import ChatOpenAI
    except ImportError:
        return None

    _llm = ChatOpenAI(
        api_key=settings.OPENAI_API_KEY.get_secret_value(),
        model="gpt-4.1",
        temperature=0,
    )
    return _llm


def _append_log(state: ReputationGraphState, message: str) -> ReputationGraphState:
    return state.model_copy(update={"logs": [*state.logs, message]})


def _append_error(state: ReputationGraphState, message: str) -> ReputationGraphState:
    return state.model_copy(update={"errors": [*state.errors, message]})


def _merge_state(state: ReputationGraphState, updates: Dict[str, Any]) -> ReputationGraphState:
    payload = state.model_dump()
    for key, value in updates.items():
        if key == "conversation":
            payload["conversation"] = {
                **payload["conversation"],
                **value,
            }
        else:
            payload[key] = value
    return ReputationGraphState.model_validate(payload)


def _normalize_text(value: str) -> str:
    return " ".join(value.strip().lower().split())


def _platform_aliases() -> Dict[Platform, List[str]]:
    return {
        Platform.FACEBOOK: ["facebook", "fb"],
        Platform.INSTAGRAM: ["instagram", "insta", "ig"],
        Platform.LINKEDIN: ["linkedin", "linked in"],
        Platform.YOUTUBE: ["youtube", "yt"],
        Platform.GITHUB: ["github", "git hub"],
        Platform.PERSONAL_WEBSITE: ["website", "personal website", "portfolio", "site"],
    }


def _platform_domains() -> Dict[Platform, List[str]]:
    return {
        Platform.FACEBOOK: ["facebook.com", "fb.com"],
        Platform.INSTAGRAM: ["instagram.com"],
        Platform.LINKEDIN: ["linkedin.com"],
        Platform.YOUTUBE: ["youtube.com", "youtu.be"],
        Platform.GITHUB: ["github.com"],
        Platform.PERSONAL_WEBSITE: [],
    }


def _supported_platforms_text() -> str:
    return ", ".join(
        ["Facebook", "Instagram", "LinkedIn", "YouTube", "GitHub", "Personal Website"]
    )


def _parse_platforms_fallback(user_input: str) -> List[Platform]:
    text = _normalize_text(user_input)
    detected: List[Platform] = []
    for platform, aliases in _platform_aliases().items():
        if any(alias in text for alias in aliases):
            detected.append(platform)
    return detected


def _split_profile_entries(user_input: str) -> List[str]:
    return [entry.strip() for entry in re.split(r"[\n;]+", user_input) if entry.strip()]


def _normalize_url_candidate(value: str) -> str:
    candidate = value.strip().strip(",")
    if candidate.startswith("http://") or candidate.startswith("https://"):
        return candidate

    known_domains = [
        "linkedin.com",
        "github.com",
        "instagram.com",
        "facebook.com",
        "fb.com",
        "youtube.com",
        "youtu.be",
        "www.",
    ]
    if any(domain in candidate.lower() for domain in known_domains):
        return f"https://{candidate.lstrip('/')}"
    return candidate


def _extract_urls(text: str) -> List[str]:
    matches = re.findall(
        r"(?:(?:https?://)|(?:www\.)|(?:linkedin\.com)|(?:github\.com)|(?:instagram\.com)|(?:facebook\.com)|(?:fb\.com)|(?:youtube\.com)|(?:youtu\.be))[^\s,]*",
        text,
        flags=re.IGNORECASE,
    )
    return [_normalize_url_candidate(match) for match in matches]


def _infer_platform_from_url(url: str) -> Platform:
    host = urlparse(url).netloc.lower()
    if host.startswith("www."):
        host = host[4:]

    for platform, domains in _platform_domains().items():
        if any(host == domain or host.endswith(f".{domain}") for domain in domains):
            return platform
    return Platform.PERSONAL_WEBSITE


def _infer_platform_from_text(text: str) -> Optional[Platform]:
    normalized = _normalize_text(text)
    for platform, aliases in _platform_aliases().items():
        if any(alias in normalized for alias in aliases):
            return platform
    return None


def _extract_username_from_url(url: str, platform: Optional[Platform]) -> Optional[str]:
    parsed = urlparse(url)
    path_segments = [segment for segment in parsed.path.split("/") if segment]
    if not path_segments:
        return None

    if platform == Platform.LINKEDIN and path_segments[0] in {"in", "company", "school"} and len(path_segments) > 1:
        return path_segments[1]
    if platform == Platform.YOUTUBE and path_segments[0] in {"channel", "c", "user"} and len(path_segments) > 1:
        return path_segments[1].lstrip("@")
    if platform == Platform.PERSONAL_WEBSITE:
        return None
    return path_segments[-1].lstrip("@") or None


def _extract_username_from_text(text: str) -> Optional[str]:
    handle_match = re.search(r"@([A-Za-z0-9._-]{2,100})", text)
    if handle_match:
        return handle_match.group(1)

    label_match = re.search(
        r"(?:facebook|instagram|linkedin|youtube|github|website|portfolio|site)\s*[:\-]\s*([A-Za-z0-9._/-]{2,100})",
        text,
        flags=re.IGNORECASE,
    )
    if label_match:
        return label_match.group(1).strip().lstrip("@")

    colon_match = re.search(r":\s*([A-Za-z0-9._/-]{2,100})", text)
    if colon_match:
        return colon_match.group(1).strip().lstrip("@")

    return None


def _extract_plain_username_candidate(text: str) -> Optional[str]:
    tokens = [token.strip().lstrip("@") for token in text.strip().strip(",").split() if token.strip()]
    if len(tokens) == 1 and re.fullmatch(r"[A-Za-z0-9._-]{2,100}", tokens[0]):
        return tokens[0]
    return None


def _build_profile_draft(
    platform: Platform,
    username: Optional[str] = None,
    url: Optional[str] = None,
) -> Optional[ProfileDraft]:
    if not username and not url:
        return None
    payload: Dict[str, Any] = {"platform": platform}
    if username:
        payload["username"] = username
    if url:
        payload["url"] = url
    return ProfileDraft.model_validate(payload)


def _merge_profile_draft(existing: Optional[ProfileDraft], incoming: ProfileDraft) -> ProfileDraft:
    if existing is None:
        return incoming
    return ProfileDraft.model_validate(
        {
            "platform": existing.platform,
            "username": incoming.username or existing.username,
            "url": incoming.url or existing.url,
            "collected_at": datetime.now(timezone.utc),
        }
    )


def _estimate_profile_confidence(username: Optional[str], url: Optional[str]) -> float:
    score = 0.3
    if username:
        score += 0.25
    if url:
        score += 0.35
    if username and url:
        score += 0.1
    return min(score, 1.0)


def _build_profile(platform: Platform, username: Optional[str], url: Optional[str]) -> Profile:
    return Profile.model_validate(
        {
            "platform": platform,
            "username": username,
            "url": url,
        }
    ).model_copy(update={"confidence": _estimate_profile_confidence(username, url)})


def _parse_profile_list_fallback(user_input: str) -> tuple[List[ProfileDraft], List[Platform]]:
    drafts_by_platform: Dict[Platform, ProfileDraft] = {}

    for entry in _split_profile_entries(user_input):
        urls = _extract_urls(entry)
        platform_from_text = _infer_platform_from_text(entry)

        for url in urls:
            platform = _infer_platform_from_url(url)
            username = _extract_username_from_url(url, platform)
            draft = _build_profile_draft(platform=platform, username=username, url=url)
            if draft:
                drafts_by_platform[platform] = _merge_profile_draft(drafts_by_platform.get(platform), draft)

        if not urls and platform_from_text:
            username = _extract_username_from_text(entry) or _extract_plain_username_candidate(entry)
            draft = _build_profile_draft(platform=platform_from_text, username=username)
            if draft:
                drafts_by_platform[platform_from_text] = _merge_profile_draft(
                    drafts_by_platform.get(platform_from_text),
                    draft,
                )

    ordered_drafts = list(drafts_by_platform.values())
    return ordered_drafts, [draft.platform for draft in ordered_drafts]


def _extract_json_from_text(text: str) -> Optional[Dict[str, Any]]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start_index = cleaned.find("{")
        end_index = cleaned.rfind("}")
        if start_index == -1 or end_index == -1 or end_index <= start_index:
            return None
        try:
            return json.loads(cleaned[start_index : end_index + 1])
        except json.JSONDecodeError:
            return None


def _call_collection_llm(prompt: str) -> Optional[Dict[str, Any]]:
    llm = get_llm()
    if llm is None:
        return None

    try:
        response = llm.invoke(prompt)
    except Exception:
        return None

    content = getattr(response, "content", None)
    if isinstance(content, list):
        content = "".join(
            part.get("text", "")
            for part in content
            if isinstance(part, dict)
        )
    if not isinstance(content, str):
        return None
    return _extract_json_from_text(content)


def _parse_platform_selection_with_llm(user_input: str) -> tuple[List[ProfileDraft], List[Platform]]:
    prompt = (
        "You extract supported social profile inputs.\n"
        "Supported platforms: facebook, instagram, linkedin, youtube, github, personal_website.\n"
        "Return JSON only with this exact shape:\n"
        '{"platforms":["linkedin"],"profiles":[{"platform":"linkedin","username":"john","url":"https://linkedin.com/in/john"}]}\n'
        "CRITICAL RULE: The 'john' profile is just an example format. DO NOT output it. ONLY extract platforms, usernames, or URLs that the user has explicitly mentioned. DO NOT invent or assume any data.\n"
        "CRITICAL RULE: Ensure the URL domain logically matches the platform (e.g., do not assign a linkedin.com URL to github). Ignore URLs that clearly belong to another platform.\n"
        "CRITICAL RULE: Replicate the order of platforms explicitly exactly as provided by the user (e.g. if user says GitHub then LinkedIn, 'platforms' must be ['github', 'linkedin']).\n"
        "Use null for missing username or url. Omit unrelated platforms.\n"
        f"User input: {user_input}"
    )
    parsed = _call_collection_llm(prompt)
    if not parsed:
        return [], []

    drafts: List[ProfileDraft] = []
    for item in parsed.get("profiles", []):
        try:
            platform = Platform(item["platform"])
        except Exception:
            continue
        draft = _build_profile_draft(
            platform=platform,
            username=item.get("username"),
            url=item.get("url"),
        )
        if draft:
            drafts.append(draft)

    selected_platforms: List[Platform] = []
    for platform_value in parsed.get("platforms", []):
        try:
            platform = Platform(platform_value)
        except Exception:
            continue
        if platform not in selected_platforms:
            selected_platforms.append(platform)

    for draft in drafts:
        if draft.platform not in selected_platforms:
            selected_platforms.append(draft.platform)

    drafts_by_platform: Dict[Platform, ProfileDraft] = {}
    for draft in drafts:
        drafts_by_platform[draft.platform] = _merge_profile_draft(drafts_by_platform.get(draft.platform), draft)

    return list(drafts_by_platform.values()), selected_platforms


def _parse_collection_input_with_llm(user_input: str, platform: Platform) -> tuple[Optional[str], Optional[str]]:
    prompt = (
        "You extract profile collection data for one platform.\n"
        f"Target platform: {platform.value}\n"
        'Return JSON only with this exact shape: {"username":"string or null","url":"string or null"}\n'
        f"CRITICAL RULE: Only extract a username/url if it logically belongs to {platform.value}. If the user provides a URL for an unrelated platform (like linkedin.com for github), ignore it and set the field to null.\n"
        "If a field is missing, return null.\n"
        f"User input: {user_input}"
    )
    parsed = _call_collection_llm(prompt)
    if not parsed:
        return None, None
    username = parsed.get("username")
    url = parsed.get("url")
    return username, _normalize_url_candidate(url) if isinstance(url, str) else None


def _get_draft_for_platform(drafts: List[ProfileDraft], platform: Platform) -> Optional[ProfileDraft]:
    return next((draft for draft in drafts if draft.platform == platform), None)


def _get_missing_fields(draft: Optional[ProfileDraft]) -> List[str]:
    if draft is None:
        return ["username", "url"]
    missing_fields: List[str] = []
    if not draft.username:
        missing_fields.append("username")
    if not draft.url:
        missing_fields.append("url")
    return missing_fields


def _build_collection_question(platform: Platform, missing_fields: List[str]) -> str:
    prompt = (
        f"You are RepFix.ai assistant asking the user for their social media profile information.\n"
        f"The user wants to analyze their {platform.value} profile, but we need their {', '.join(missing_fields)}.\n"
        "Generate a short, friendly question asking the user to provide this specific information. Output ONLY the question, nothing else."
    )
    llm = get_llm()
    if llm:
        try:
            response = llm.invoke(prompt)
            content = getattr(response, "content", None)
            if isinstance(content, list):
                content = "".join(part.get("text", "") for part in content if isinstance(part, dict))
            if isinstance(content, str) and content.strip():
                return content.strip()
        except Exception:
            pass

    if missing_fields == ["username", "url"]:
        return f"What is your {platform.value} username and profile URL?"
    if missing_fields == ["username"]:
        return f"What is your {platform.value} username?"
    if missing_fields == ["url"]:
        return f"Could you provide your {platform.value} profile URL?"
    return f"Do you want to add any more details for your {platform.value} profile?"


def _profiles_from_drafts(selected_platforms: List[Platform], drafts: List[ProfileDraft]) -> List[Profile]:
    profiles: List[Profile] = []
    for platform in selected_platforms:
        draft = _get_draft_for_platform(drafts, platform)
        if draft:
            profiles.append(_build_profile(platform, draft.username, str(draft.url) if draft.url else None))
    return profiles


def _handle_platform_selection_input(state: ReputationGraphState, user_input: str) -> Dict[str, Any]:
    drafts, selected_platforms = _parse_platform_selection_with_llm(user_input)
    if not selected_platforms:
        drafts, selected_platforms = _parse_profile_list_fallback(user_input)
    if not selected_platforms:
        selected_platforms = _parse_platforms_fallback(user_input)

    if not selected_platforms:
        return {
            "conversation": {
                "last_question": (
                    "I could not detect any supported platform or profile from that input. "
                    "Please send platform names like [LinkedIn, GitHub] or paste profile URLs/handles."
                ),
            }
        }

    return {
        "conversation": {
            "selected_platforms": selected_platforms,
            "profile_drafts": drafts,
            "last_question": None,
        }
    }


def _handle_collection_input(state: ReputationGraphState, user_input: str) -> Dict[str, Any]:
    platform = state.conversation.current_platform
    if not platform:
        return {}

    existing = _get_draft_for_platform(state.conversation.profile_drafts, platform)
    username, url = _parse_collection_input_with_llm(user_input, platform)

    if not username and not url:
        normalized_input = user_input.strip()
        detected_urls = _extract_urls(normalized_input)
        matching_urls = [u for u in detected_urls if _infer_platform_from_url(u) == platform]
        
        if matching_urls:
            url = matching_urls[0]
            
        remaining_text = normalized_input
        for detected_url in detected_urls:
            remaining_text = remaining_text.replace(detected_url, " ")
            remaining_text = remaining_text.replace(detected_url.replace("https://", "").replace("http://", ""), " ")
        remaining_text = " ".join(remaining_text.split()).strip(" ,")
        
        if url:
            username = (
                _extract_username_from_text(remaining_text)
                or _extract_plain_username_candidate(remaining_text)
                or _extract_username_from_url(url, platform)
            )
        else:
            username = _extract_username_from_text(remaining_text) or _extract_plain_username_candidate(remaining_text)

    # FINAL SAFETY CHECK: Strongly reject any URL that explicitly belongs to a different platform
    if url and _infer_platform_from_url(url) != platform:
        url = None

    if existing:
        updated = ProfileDraft.model_validate(
            {
                "platform": existing.platform,
                "username": username or existing.username,
                "url": url or (str(existing.url) if existing.url else None),
                "collected_at": datetime.now(timezone.utc),
            }
        )
        new_drafts = [updated if draft.platform == platform else draft for draft in state.conversation.profile_drafts]
    else:
        new_drafts = state.conversation.profile_drafts + [
            ProfileDraft(
                platform=platform,
                username=username,
                url=url,
            )
        ]

    current_draft = _get_draft_for_platform(new_drafts, platform)
    return {
        "conversation": {
            "profile_drafts": new_drafts,
            "missing_fields": _get_missing_fields(current_draft),
            "last_question": None,
        }
    }


def _conversation_node(state: ReputationGraphState) -> Dict[str, Any]:
    convo = state.conversation

    if convo.stage == ConversationStage.INTENT:
        return {
            "conversation": {
                "stage": ConversationStage.PLATFORM_SELECTION,
                "last_question": (
                    "This is RepFix.ai, select below social media profile that you want to analyze. "
                    f"Supported platforms: {_supported_platforms_text()}."
                ),
            }
        }

    if convo.stage == ConversationStage.PLATFORM_SELECTION:
        if not convo.selected_platforms:
            return {
                "conversation": {
                    "last_question": (
                        "I could not detect any supported platform or profile from that input. "
                        "Please send platform names like [LinkedIn, GitHub] or paste profile URLs/handles."
                    ),
                }
            }
        return {
            "conversation": {
                "stage": ConversationStage.COLLECTING,
                "last_question": None,
            }
        }

    if convo.stage == ConversationStage.COLLECTING:
        for platform in convo.selected_platforms:
            draft = _get_draft_for_platform(convo.profile_drafts, platform)
            missing_fields = _get_missing_fields(draft)
            if missing_fields:
                return {
                    "conversation": {
                        "current_platform": platform,
                        "missing_fields": missing_fields,
                        "last_question": _build_collection_question(platform, missing_fields),
                    }
                }

        return {
            "profiles": _profiles_from_drafts(convo.selected_platforms, convo.profile_drafts),
            "conversation": {
                "stage": ConversationStage.REVIEW,
                "current_platform": None,
                "missing_fields": [],
                "last_question": None,
                "is_complete": True,
            },
            "step": WorkflowStep.REVIEW,
        }

    return {}


def _needs_user_input(state: ReputationGraphState) -> bool:
    return (
        state.step == WorkflowStep.COLLECTING
        and state.conversation.stage in {ConversationStage.PLATFORM_SELECTION, ConversationStage.COLLECTING}
        and bool(state.conversation.last_question)
    )


def create_workflow_state(user_id: str, user_query: str) -> ReputationGraphState:
    return create_initial_state(user_id=user_id, user_query=user_query)


def run_reputation_workflow(
    state: ReputationGraphState,
    user_input: str | None = None,
) -> ReputationGraphState:
    try:
        working_state = state

        if user_input:
            if working_state.conversation.stage == ConversationStage.REVIEW:
                return _append_error(
                    working_state,
                    "This thread is waiting for review submission via the review endpoint.",
                )

            if working_state.conversation.stage == ConversationStage.PLATFORM_SELECTION:
                working_state = _merge_state(working_state, _handle_platform_selection_input(working_state, user_input))
            elif working_state.conversation.stage == ConversationStage.COLLECTING:
                working_state = _merge_state(working_state, _handle_collection_input(working_state, user_input))

            working_state = _append_log(working_state, "User input applied to collection graph.")

        while True:
            if working_state.step != WorkflowStep.COLLECTING:
                break

            update = _conversation_node(working_state)
            if not update:
                break

            working_state = _merge_state(working_state, update)
            working_state = _append_log(
                working_state,
                f"Collection node executed in stage={working_state.conversation.stage.value}.",
            )

            if _needs_user_input(working_state):
                break
            if working_state.conversation.stage == ConversationStage.REVIEW:
                break

        return working_state
    except Exception as exc:
        failed_state = _append_error(state, str(exc))
        failed_state = _append_log(failed_state, "Collection graph raised an exception.")
        return failed_state


def compile_reputation_graph():
    try:
        from langgraph.graph import END, START, StateGraph
    except ImportError as exc:
        raise ImportError("langgraph is not installed in this project.") from exc

    graph = StateGraph(ReputationGraphState)
    graph.add_node("collection", _conversation_node)
    graph.add_edge(START, "collection")
    graph.add_edge("collection", END)
    return graph.compile()
