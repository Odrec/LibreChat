import { fromMarkdown } from 'mdast-util-from-markdown';
import { directive } from 'micromark-extension-directive';
import { directiveFromMarkdown } from 'mdast-util-directive';
import { normalizeArtifactHeaders } from '../artifactHeaders';

type Node = { type: string; name?: string; attributes?: Record<string, string>; children?: Node[] };

/** The artifact directives the reply parser finds, with their attributes. */
const parsedArtifacts = (markdown: string) =>
  (
    fromMarkdown(markdown, {
      extensions: [directive()],
      mdastExtensions: [directiveFromMarkdown()],
    }).children as Node[]
  )
    .filter((node) => node.type === 'containerDirective' && node.name === 'artifact')
    .map((node) => node.attributes);

const body = '\n````\n<svg viewBox="0 0 10 10"></svg>\n````\n:::';
const attributes = { identifier: 'chart', type: 'image/svg+xml', title: 'Chart' };

describe('normalizeArtifactHeaders', () => {
  it.each([
    [
      'commas between attributes',
      ':::artifact{identifier="chart", type="image/svg+xml", title="Chart"}',
    ],
    ['commas without spaces', ':::artifact{identifier="chart",type="image/svg+xml",title="Chart"}'],
    [
      'single quotes and commas',
      ":::artifact{identifier='chart', type='image/svg+xml', title='Chart'}",
    ],
  ])('makes an opening line with %s parse as an artifact', (_case, header) => {
    expect(parsedArtifacts(header + body)).toEqual([]);
    const normalized = normalizeArtifactHeaders(header + body);
    expect(parsedArtifacts(normalized)).toEqual([attributes]);
    expect(normalized).toHaveLength(header.length + body.length);
  });

  it('keeps commas inside quoted values', () => {
    const header = ':::artifact{identifier="chart", type="image/svg+xml", title="Kapital, Zins"}';
    expect(parsedArtifacts(normalizeArtifactHeaders(header + body))).toEqual([
      { ...attributes, title: 'Kapital, Zins' },
    ]);
  });

  it('leaves other deviations from the documented opening line alone', () => {
    const spaced = ':::artifact {identifier="chart", type="image/svg+xml", title="Chart"}' + body;
    expect(normalizeArtifactHeaders(spaced)).toBe(spaced);
  });

  it('returns the same string when nothing needs a change', () => {
    const valid = `Text\n\n:::artifact{identifier="chart" type="image/svg+xml" title="Chart"}${body}\n`;
    expect(normalizeArtifactHeaders(valid)).toBe(valid);
    const plain = 'A reply, with commas, and no artifact.';
    expect(normalizeArtifactHeaders(plain)).toBe(plain);
  });

  it('leaves lines inside fenced code blocks alone', () => {
    const example = [
      'This is how an artifact must not start:',
      '',
      '```markdown',
      ':::artifact{identifier="chart", type="image/svg+xml", title="Chart"}',
      '```',
      '',
      ':::artifact{identifier="real", type="text/markdown", title="Real"}',
      '````',
      '# Heading',
      '````',
      ':::',
    ].join('\n');
    const normalized = normalizeArtifactHeaders(example).split('\n');
    expect(normalized[3]).toBe(
      ':::artifact{identifier="chart", type="image/svg+xml", title="Chart"}',
    );
    expect(normalized[6]).toBe(
      ':::artifact{identifier="real"  type="text/markdown"  title="Real"}',
    );
  });

  it('handles leaf directives and leaves text directives and other directives alone', () => {
    expect(normalizeArtifactHeaders('::artifact{identifier="a", type="text/html"}')).toBe(
      '::artifact{identifier="a"  type="text/html"}',
    );
    const untouched = [':artifact{identifier="a", type="b"}', ':::note{a="1", b="2"}'].join('\n');
    expect(normalizeArtifactHeaders(untouched)).toBe(untouched);
  });

  it('waits for the opening line to be complete while it streams', () => {
    const partial = 'Here it is.\n\n:::artifact{identifier="chart", type="image/sv';
    expect(normalizeArtifactHeaders(partial)).toBe(partial);
  });
});
