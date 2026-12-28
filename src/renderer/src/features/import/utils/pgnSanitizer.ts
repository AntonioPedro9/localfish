const PGN_HEADER_LINE_PATTERN = /^(\[[A-Za-z0-9_-]+\s+")((?:\\.|[^"\\])*)("\])$/;

export function hasValidPgnTagValue(rawValue: string | null | undefined): rawValue is string {
  const trimmed = rawValue?.trim();
  return Boolean(trimmed) && trimmed !== "?" && trimmed !== "-";
}

export function prepareSinglePgnGame(rawPgn: string): { normalizedPgn: string; hasExplicitHeaders: boolean } {
  const { headerLines, moveTextLines } = extractFirstGameSections(stripSemicolonLineComments(rawPgn));
  const normalizedHeaders = headerLines.map(normalizeEscapedQuotesInHeaderLine);
  const normalizedMoveText = mergeConsecutiveBraceComments(
    stripVariationsOutsideComments(moveTextLines.join("\n").trim())
  ).trim();

  const normalizedPgn = [normalizedHeaders.join("\n"), normalizedMoveText].filter(Boolean).join("\n\n").trim();
  return { normalizedPgn, hasExplicitHeaders: normalizedHeaders.length > 0 };
}

function stripSemicolonLineComments(pgnText: string): string {
  let inBraceComment = false;

  return pgnText
    .split("\n")
    .map((line) => {
      const stripped = stripSemicolonCommentFromLine(line, inBraceComment);
      inBraceComment = stripped.nextInBraceComment;
      return stripped.cleanedLine;
    })
    .join("\n");
}

function stripSemicolonCommentFromLine(
  line: string,
  currentlyInBraceComment: boolean
): { cleanedLine: string; nextInBraceComment: boolean } {
  let cleanedLine = "";
  let inBraceComment = currentlyInBraceComment;
  let inString = false;
  let isEscaped = false;

  for (const char of line) {
    if (inBraceComment) {
      cleanedLine += char;
      if (char === "}") {
        inBraceComment = false;
      }
      continue;
    }

    if (inString) {
      cleanedLine += char;
      if (isEscaped) {
        isEscaped = false;
      } else if (char === "\\") {
        isEscaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === ";") {
      break;
    }

    if (char === "{") {
      inBraceComment = true;
    } else if (char === '"') {
      inString = true;
    }
    cleanedLine += char;
  }

  return { cleanedLine, nextInBraceComment: inBraceComment };
}

function extractFirstGameSections(normalizedPgn: string): { headerLines: string[]; moveTextLines: string[] } {
  const headerLines: string[] = [];
  const moveTextLines: string[] = [];
  let hasSeenHeaders = false;
  let hasSeenMoveText = false;
  let inBraceComment = false;

  for (const line of normalizedPgn.split("\n")) {
    const trimmed = line.trim();
    const isHeaderLine = !inBraceComment && PGN_HEADER_LINE_PATTERN.test(trimmed);

    if (isHeaderLine) {
      if (hasSeenMoveText) {
        break;
      }
      hasSeenHeaders = true;
      headerLines.push(trimmed);
      continue;
    }

    if (trimmed.length === 0) {
      if (hasSeenMoveText) {
        moveTextLines.push(line);
      }
      continue;
    }

    const { remainingText, nextInComment } = stripBraceCommentsFromLine(line, inBraceComment);
    const isPurePreHeaderCommentLine = !hasSeenHeaders && !hasSeenMoveText && remainingText.length === 0;

    inBraceComment = nextInComment;
    if (isPurePreHeaderCommentLine) {
      continue;
    }

    hasSeenMoveText = true;
    moveTextLines.push(line);
  }

  return { headerLines, moveTextLines };
}

function stripBraceCommentsFromLine(
  line: string,
  currentlyInComment: boolean
): { remainingText: string; nextInComment: boolean } {
  let inComment = currentlyInComment;
  let remainingText = "";

  for (const char of line) {
    if (inComment) {
      if (char === "}") {
        inComment = false;
      }
      continue;
    }

    if (char === "{") {
      inComment = true;
      continue;
    }

    remainingText += char;
  }

  return { remainingText: remainingText.trim(), nextInComment: inComment };
}

function normalizeEscapedQuotesInHeaderLine(headerLine: string): string {
  const match = headerLine.match(PGN_HEADER_LINE_PATTERN);
  if (!match) {
    return headerLine;
  }
  return `${match[1]}${match[2].replace(/\\"/g, "'").replace(/\\\\/g, "\\")}${match[3]}`;
}

function stripVariationsOutsideComments(moveText: string): string {
  let result = "";
  let inBraceComment = false;
  let variationDepth = 0;

  for (const char of moveText) {
    if (inBraceComment) {
      if (variationDepth === 0) {
        result += char;
      }
      if (char === "}") {
        inBraceComment = false;
      }
      continue;
    }

    if (char === "{") {
      inBraceComment = true;
      if (variationDepth === 0) {
        result += char;
      }
      continue;
    }

    if (char === "(") {
      variationDepth += 1;
      continue;
    }

    if (char === ")" && variationDepth > 0) {
      variationDepth -= 1;
      if (variationDepth === 0) {
        result += " ";
      }
      continue;
    }

    if (variationDepth === 0) {
      result += char;
    }
  }

  return result;
}

function mergeConsecutiveBraceComments(moveText: string): string {
  let current = moveText;
  while (/\}\s*\{/.test(current)) {
    current = current.replace(/\}\s*\{/g, " ");
  }
  return current;
}
