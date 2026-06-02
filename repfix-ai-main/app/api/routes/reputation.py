from fastapi import APIRouter, HTTPException, status
from fastapi.concurrency import run_in_threadpool

from app.api.schemas.reputation import (
    ReputationWorkflowActionStateSnapshot,
    ReputationWorkflowChatRequest,
    ReputationWorkflowChatStateSnapshot,
    ReputationWorkflowReviewActionRequest,
)
from app.api.schemas.response import APIResponse
from app.services.reputation_workflow import (
    ReputationWorkflowService,
    WorkflowSessionOwnershipError,
    WorkflowSessionNotFoundError,
    WorkflowStageConflictError,
    WorkflowStorageError,
)


router = APIRouter(prefix="/reputation", tags=["Reputation"])
workflow_service = ReputationWorkflowService()


@router.post(
    "/workflow/chat",
    response_model=APIResponse[ReputationWorkflowChatStateSnapshot],
    status_code=status.HTTP_200_OK,
)
async def reputation_workflow_chat(payload: ReputationWorkflowChatRequest):
    try:
        snapshot = await run_in_threadpool(
            workflow_service.chat,
            payload.user_id,
            payload.user_input,
            payload.thread_id,
        )
    except WorkflowSessionNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except WorkflowSessionOwnershipError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except WorkflowStageConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except WorkflowStorageError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    return APIResponse(
        status="success",
        message="Reputation workflow processed successfully.",
        data=snapshot,
    )


@router.post(
    "/workflow/review-action",
    response_model=APIResponse[ReputationWorkflowActionStateSnapshot],
    status_code=status.HTTP_200_OK,
)
async def reputation_workflow_review_action(payload: ReputationWorkflowReviewActionRequest):
    try:
        snapshot = await run_in_threadpool(
            workflow_service.submit_reviewed_profiles,
            payload.thread_id,
            payload.user_id,
            payload.collected_profiles,
        )
    except WorkflowSessionNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except WorkflowSessionOwnershipError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except WorkflowStageConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except WorkflowStorageError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    return APIResponse(
        status="success",
        message="Reputation workflow reviewed profiles processed successfully.",
        data=snapshot,
    )

