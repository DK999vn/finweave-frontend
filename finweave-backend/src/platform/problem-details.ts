import { ApiError } from '../runtime/errors.ts';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

export type ProblemOutcome = 'committed' | 'not_committed' | 'unknown';

export interface ProblemFieldError {
  readonly field: string;
  readonly code: string;
  readonly message: string;
}

export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly instance?: string;
  readonly code: string;
  readonly outcome: ProblemOutcome;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;
  readonly resultRef?: string;
  readonly requestId?: string;
  readonly fields?: readonly ProblemFieldError[];
}

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,80}$/;

function titleForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'Bad Request';
    case 401:
      return 'Unauthorized';
    case 403:
      return 'Forbidden';
    case 404:
      return 'Not Found';
    case 409:
      return 'Conflict';
    case 413:
      return 'Payload Too Large';
    case 415:
      return 'Unsupported Media Type';
    case 422:
      return 'Unprocessable Content';
    case 429:
      return 'Too Many Requests';
    case 503:
      return 'Service Unavailable';
    default:
      return status >= 500 ? 'Internal Server Error' : 'Error';
  }
}

export function toProblemDetails(
  error: unknown,
  ctx: {
    requestId?: string;
    instance?: string;
    inMoneyTransaction?: boolean;
    retryAfterSeconds?: number;
    fields?: readonly ProblemFieldError[];
  } = {},
): ProblemDetails {
  const safeRequestId =
    typeof ctx.requestId === 'string' && SAFE_REQUEST_ID.test(ctx.requestId) ? ctx.requestId : undefined;

  if (error instanceof ApiError) {
    const status = error.status;
    const retryable = status === 429 || status === 503;
    const problem: ProblemDetails = {
      type: `https://finweave.pages.dev/problems/${encodeURIComponent(error.code.toLowerCase())}`,
      title: titleForStatus(status),
      status,
      detail: error.code,
      ...(ctx.instance ? { instance: ctx.instance } : {}),
      code: error.code,
      outcome: error.outcome,
      retryable,
      ...(status === 429 ? { retryAfterSeconds: ctx.retryAfterSeconds ?? 60 } : {}),
      ...(error.resultRef ? { resultRef: error.resultRef } : {}),
      ...(safeRequestId ? { requestId: safeRequestId } : {}),
      ...(ctx.fields && ctx.fields.length > 0 ? { fields: ctx.fields } : {}),
    };
    return problem;
  }

  const outcome: ProblemOutcome = ctx.inMoneyTransaction ? 'unknown' : 'not_committed';
  return {
    type: 'https://finweave.pages.dev/problems/internal_error',
    title: 'Internal Server Error',
    status: 500,
    detail: outcome === 'unknown' ? 'Unexpected error; verify command outcome by idempotency key.' : 'Internal server error.',
    ...(ctx.instance ? { instance: ctx.instance } : {}),
    code: 'INTERNAL_ERROR',
    outcome,
    retryable: outcome === 'unknown',
    ...(safeRequestId ? { requestId: safeRequestId } : {}),
  };
}
