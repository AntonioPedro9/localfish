import { getTranslations } from "../i18n";
import {
  CANCELLATION_ERROR_CODES,
  ERROR_CATALOG,
  formatErrorEntry,
  formatErrorMessage,
  isAppErrorCode,
  isUserFacingErrorCode,
} from "./errorCatalog";

import type { AppLocale } from "../i18n/types";
import type { AppErrorCode, ErrorParamsFor, NoParamAppErrorCode, ParameterizedAppErrorCode } from "./errorCatalog";

const ELECTRON_IPC_ERROR_PREFIX = /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;
const SERIALIZED_CODE_PREFIX_PATTERN = /^\[([A-Z0-9_]+)/;

interface AppErrorOptions {
  cause?: unknown;
  params?: Record<string, unknown>;
}

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly isCancellation: boolean;
  public readonly params?: Record<string, unknown>;

  public constructor(code: AppErrorCode, message: string, options?: AppErrorOptions) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.code = code;
    this.isCancellation = CANCELLATION_ERROR_CODES.has(code);
    this.params = options?.params;
  }
}

export function createAppError<C extends NoParamAppErrorCode>(
  code: C,
  options?: Pick<AppErrorOptions, "cause">
): AppError;
export function createAppError<C extends ParameterizedAppErrorCode>(
  code: C,
  params: ErrorParamsFor<C>,
  options?: Pick<AppErrorOptions, "cause">
): AppError;
export function createAppError(
  code: AppErrorCode,
  paramsOrOptions?: unknown,
  maybeOptions?: Pick<AppErrorOptions, "cause">
): AppError {
  const requiresParams = typeof ERROR_CATALOG[code] === "function";
  const params = requiresParams ? (paramsOrOptions as Record<string, unknown>) : undefined;
  const message = requiresParams
    ? formatErrorMessage(code as ParameterizedAppErrorCode, paramsOrOptions as never)
    : formatErrorMessage(code as NoParamAppErrorCode);
  const cause = requiresParams
    ? maybeOptions?.cause
    : (paramsOrOptions as Pick<AppErrorOptions, "cause"> | undefined)?.cause;

  return new AppError(code, message, { cause, params });
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function isCancellationError(error: unknown): boolean {
  return Boolean(resolveAppError(error)?.isCancellation);
}

export function formatLocalizedErrorMessage<C extends NoParamAppErrorCode>(locale: AppLocale, code: C): string;
export function formatLocalizedErrorMessage<C extends ParameterizedAppErrorCode>(
  locale: AppLocale,
  code: C,
  params: ErrorParamsFor<C>
): string;
export function formatLocalizedErrorMessage(
  locale: AppLocale,
  code: AppErrorCode,
  params?: Record<string, unknown>
): string;
export function formatLocalizedErrorMessage(locale: AppLocale, code: AppErrorCode, params?: unknown): string {
  const entry = isUserFacingErrorCode(code) ? getTranslations(locale).errors[code] : ERROR_CATALOG[code];
  return formatErrorEntry(entry, params);
}

export function getUserErrorMessage(error: unknown, fallbackCode: NoParamAppErrorCode, locale: AppLocale): string {
  const resolvedAppError = resolveAppError(error);
  if (resolvedAppError) {
    return formatLocalizedErrorMessage(locale, resolvedAppError.code, resolvedAppError.params);
  }

  if (error instanceof Error) {
    const cleanedMessage = stripElectronIpcPrefix(error.message);
    if (cleanedMessage.length > 0) {
      return cleanedMessage;
    }
  }

  return formatLocalizedErrorMessage(locale, fallbackCode);
}

export function serializeErrorForIpc(error: unknown): Error {
  if (isAppError(error)) {
    const serializedParams = error.params ? `:${JSON.stringify(error.params)}` : "";
    return new Error(`[${error.code}${serializedParams}] ${error.message}`);
  }

  if (error instanceof Error) {
    return error;
  }

  return createAppError("IPC_COMMUNICATION_FAILED");
}

function resolveAppError(error: unknown): AppError | null {
  if (isAppError(error)) {
    return error;
  }

  if (error instanceof Error) {
    return tryParseSerializedAppError(stripElectronIpcPrefix(error.message));
  }

  return null;
}

function stripElectronIpcPrefix(rawMessage: string): string {
  return rawMessage.replace(ELECTRON_IPC_ERROR_PREFIX, "").trim();
}

function tryParseSerializedAppError(rawMessage: string): AppError | null {
  const codeMatch = SERIALIZED_CODE_PREFIX_PATTERN.exec(rawMessage);
  if (!codeMatch) {
    return null;
  }

  const rawCode = codeMatch[1];
  if (!isAppErrorCode(rawCode)) {
    return null;
  }

  const afterCodeIndex = codeMatch[0].length;
  const nextChar = rawMessage[afterCodeIndex];

  if (nextChar === "]") {
    const extractedMessage = rawMessage.slice(afterCodeIndex + 1).trim();
    return new AppError(rawCode, extractedMessage || rawMessage);
  }

  const hasSerializedParamsObject = nextChar === ":" && rawMessage[afterCodeIndex + 1] === "{";
  if (!hasSerializedParamsObject) {
    return null;
  }

  const jsonStartIndex = afterCodeIndex + 1;
  const jsonEndIndex = findClosingJsonObjectIndex(rawMessage, jsonStartIndex);
  const hasClosingBracket = jsonEndIndex !== -1 && rawMessage[jsonEndIndex + 1] === "]";
  if (!hasClosingBracket) {
    return null;
  }

  const rawJsonParams = rawMessage.slice(jsonStartIndex, jsonEndIndex + 1);
  const extractedMessage = rawMessage.slice(jsonEndIndex + 2).trim();
  const parsedParams = parseSerializedParams(rawJsonParams);
  return new AppError(rawCode, extractedMessage || rawMessage, { params: parsedParams });
}

function findClosingJsonObjectIndex(text: string, openBraceIndex: number): number {
  let depth = 0;
  let isInsideString = false;
  let isEscaped = false;

  for (let index = openBraceIndex; index < text.length; index += 1) {
    const char = text[index];

    if (isInsideString) {
      if (isEscaped) {
        isEscaped = false;
      } else if (char === "\\") {
        isEscaped = true;
      } else if (char === '"') {
        isInsideString = false;
      }
      continue;
    }

    if (char === '"') {
      isInsideString = true;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

function parseSerializedParams(rawJsonParams: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(rawJsonParams);
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {}

  return undefined;
}
