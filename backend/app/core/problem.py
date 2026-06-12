"""RFC 9457 Problem Details (ADR-035).

Every API error is rendered as `application/problem+json` with a stable machine-readable
`code`. Internal details are never leaked to the client.
"""

from __future__ import annotations

from fastapi import FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.logging import get_logger

logger = get_logger("app.problem")

PROBLEM_CONTENT_TYPE = "application/problem+json"


class ProblemException(Exception):
    """Raise to return a Problem Details response with a stable `code`."""

    def __init__(
        self,
        status_code: int,
        code: str,
        title: str,
        detail: str | None = None,
        extra: dict[str, object] | None = None,
    ) -> None:
        self.status_code = status_code
        self.code = code
        self.title = title
        self.detail = detail
        self.extra = extra or {}
        super().__init__(detail or title)


def _problem_response(
    status_code: int,
    code: str,
    title: str,
    detail: str | None = None,
    extra: dict[str, object] | None = None,
) -> JSONResponse:
    body: dict[str, object] = {
        "type": f"about:blank#{code}",
        "title": title,
        "status": status_code,
        "code": code,
    }
    if detail:
        body["detail"] = detail
    if extra:
        body.update(extra)
    return JSONResponse(status_code=status_code, content=body, media_type=PROBLEM_CONTENT_TYPE)


# Map default HTTP status codes to stable codes for plain HTTPExceptions.
_STATUS_CODE_NAMES = {
    400: "bad_request",
    401: "unauthorized",
    402: "payment_required",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    422: "unprocessable_entity",
    429: "too_many_requests",
    500: "internal_error",
}


def register_problem_handlers(app: FastAPI) -> None:
    @app.exception_handler(ProblemException)
    async def _handle_problem(_: Request, exc: ProblemException) -> JSONResponse:
        return _problem_response(exc.status_code, exc.code, exc.title, exc.detail, exc.extra)

    @app.exception_handler(StarletteHTTPException)
    async def _handle_http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = _STATUS_CODE_NAMES.get(exc.status_code, "error")
        title = code.replace("_", " ").title()
        detail = exc.detail if isinstance(exc.detail, str) else None
        return _problem_response(exc.status_code, code, title, detail)

    @app.exception_handler(RequestValidationError)
    async def _handle_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        return _problem_response(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "validation_error",
            "Validation Error",
            "One or more fields are invalid.",
            # jsonable_encoder keeps it serializable — a model_validator ValueError lands in
            # `ctx` as a raw exception, which json.dumps can't handle.
            {"errors": jsonable_encoder(exc.errors())},
        )

    @app.exception_handler(Exception)
    async def _handle_unexpected(_: Request, exc: Exception) -> JSONResponse:
        logger.exception("unhandled_exception", exc_info=exc)
        return _problem_response(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "internal_error",
            "Internal Server Error",
            "An unexpected error occurred.",
        )
