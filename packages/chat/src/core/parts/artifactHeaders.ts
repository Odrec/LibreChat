/**
 * Models, mostly smaller open-weight ones, separate artifact attributes with commas as in JSON
 * (`:::artifact{identifier="a", type="b", title="c"}`). The directive syntax rejects that, so the
 * parser skips the directive and the whole artifact shows up as chat text instead of a card. This
 * turns those commas into spaces before the reply is parsed.
 *
 * Every line keeps its length, so offsets into the reply stay valid. Only commas between attributes
 * change: commas inside quoted values, lines inside fenced code blocks, text directives
 * (`:artifact`) and every other deviation from the documented opening line are left alone.
 */

/** A leaf (`::`) or container (`:::`) artifact directive with attributes on one line. */
const ARTIFACT_HEADER = /^( {0,3}:{2,}artifact)\{(.*)\}([ \t\r]*)$/;
const CODE_FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Replaces commas outside quoted attribute values with spaces. */
const separateWithSpaces = (attributes: string): string => {
  let quote: string | null = null;
  let result = '';
  for (const char of attributes) {
    if (quote != null) {
      if (char === quote) {
        quote = null;
      }
      result += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      result += char;
    } else {
      result += char === ',' ? ' ' : char;
    }
  }
  return result;
};

const normalizeHeader = (line: string): string => {
  const match = ARTIFACT_HEADER.exec(line);
  if (match == null) {
    return line;
  }
  const [, opening, attributes, trailing] = match;
  const separated = separateWithSpaces(attributes);
  return separated === attributes ? line : `${opening}{${separated}}${trailing}`;
};

/** Returns `content` itself when no artifact opening line needed a change. */
export function normalizeArtifactHeaders(content: string): string {
  if (!content.includes('artifact')) {
    return content;
  }
  const lines = content.split('\n');
  let openFence: string | null = null;
  let changed = false;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const fence = CODE_FENCE.exec(line);
    if (openFence != null) {
      const closes =
        fence != null &&
        fence[1][0] === openFence[0] &&
        fence[1].length >= openFence.length &&
        line.slice(fence[0].length).trim() === '';
      if (closes) {
        openFence = null;
      }
      continue;
    }
    if (fence != null) {
      openFence = fence[1];
      continue;
    }
    const normalized = normalizeHeader(line);
    if (normalized !== line) {
      lines[index] = normalized;
      changed = true;
    }
  }
  return changed ? lines.join('\n') : content;
}
