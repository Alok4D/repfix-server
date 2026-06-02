from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse, Response
from starlette.exceptions import HTTPException as StarletteHTTPException
from app.core.config import settings
from app.core.logger import logger
from app.core.redis import close_redis_connection, ping_redis
from app.api.schemas.response import APIErrorResponse, APIResponse, ErrorDetail
from app.api.routes.reputation import router as reputation_router


import utils.transport
import utils.session
@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifespan handling startup and shutdown events.
    """
    logger.info("Starting up FastAPI application...")
    ping_redis()
    yield
    close_redis_connection()
    logger.info("Shutting down FastAPI application...")

def create_app() -> FastAPI:
    """
    Application factory pattern to create the FastAPI application.
    """
    app = FastAPI(
        title=settings.APP_NAME,
        description= "Production grade FastAPI application",
        version="1.0.0",
        docs_url="/docs" if settings.EXPOSE_DOCS else None,
        redoc_url= "/redoc" if settings.EXPOSE_DOCS else None,
        openapi_url= "/openapi.json" if settings.EXPOSE_DOCS else None,
        lifespan=lifespan,
    )

    # --- CORS Middleware ---
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # --- Exception Handlers ---
    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException):
        response = APIErrorResponse(
            status="error",
            message=str(exc.detail),
            error_code=f"HTTP_{exc.status_code}_ERROR"
        )
        return JSONResponse(
            status_code=exc.status_code,
            content=response.model_dump(exclude_none=True)
        ) 
    
    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        details = []
        for error in exc.errors():
            details.append(
                ErrorDetail(
                    loc=[str(loc) for loc in error.get("loc", [])],
                    msg=error.get("msg", ""),
                    type=error.get("type", "")
                )
            )
            
        response = APIErrorResponse(
            status="error",
            message="Validation error in request parameters",
            error_code="VALIDATION_ERROR",
            details=details
        )
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content=response.model_dump(exclude_none=True)
        )
    
    @app.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception):
        logger.error(f"Unhandled exception: {exc}", exc_info=True)
        
        # Avoid leaking internal infrastructure details in production
        message = (
            str(exc) 
            if not settings.is_production 
            else "An unexpected internal server error occurred."
        )
        
        response = APIErrorResponse(
            status="error",
            message=message,
            error_code="INTERNAL_SERVER_ERROR"
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=response.model_dump(exclude_none=True)
        )
    
    # --- Routes ---
    @app.get("/", include_in_schema=False)
    async def root():
        """
        Root endpoint. Redirects to documentation if exposed, otherwise returns a greeting.
        """
        if settings.EXPOSE_DOCS:
            return RedirectResponse(url="/docs")
        return APIResponse(
            status="success",
            message=f"Welcome to {settings.APP_NAME} API"
        )
    
    @app.get("/favicon.ico", include_in_schema=False)
    async def favicon():
        """
        Ignore favicon requests to prevent 404 errors in logs.
        """
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    
    @app.get("/health", response_model=APIResponse[dict], tags=["System"])
    async def health_check():
        """
        Health check endpoint to verify API is active.
        """
        return APIResponse(
            status="success",
            message="Application is healthy and running",
            data={
                "environment": settings.ENVIRONMENT,
                "app_name": settings.APP_NAME,
                "version": "1.0.0"
            }
        )

    app.include_router(reputation_router, prefix="/api")

    return app

app = create_app()
