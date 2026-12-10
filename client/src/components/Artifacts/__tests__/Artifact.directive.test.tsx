import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { RecoilRoot, useRecoilValue } from 'recoil';
import { render, screen } from '@testing-library/react';
import { createStore, Provider as JotaiProvider } from 'jotai';
import type { Artifact } from '~/common';
import { loadRehypeModules } from '~/components/Chat/Messages/Content/rehype';
import { artifactsState, artifactsVisibility } from '~/store/artifacts';
import Markdown from '~/components/Chat/Messages/Content/Markdown';
import { MessageContext } from '~/Providers';

beforeAll(() => loadRehypeModules());

const conversationId = 'conversation-1';
const messageId = 'reply-1';
let registered: Record<string, Artifact | undefined> | null;

function Registry() {
  registered = useRecoilValue(artifactsState);
  return null;
}

/** A finished reply on its conversation's page, as a reader opens it later. */
const renderReply = (content: string) =>
  render(
    <JotaiProvider store={createStore()}>
      <RecoilRoot initializeState={({ set }) => set(artifactsVisibility, false)}>
        <MemoryRouter initialEntries={[`/c/${conversationId}`]}>
          <Registry />
          <MessageContext.Provider
            value={{ messageId, conversationId, isExpanded: false, isSubmitting: false }}
          >
            <Markdown content={content} isLatestMessage={false} />
          </MessageContext.Provider>
        </MemoryRouter>
      </RecoilRoot>
    </JotaiProvider>,
  );

const contentOf = (identifier: string, type: string, title: string) =>
  registered?.[`${identifier}_${type}_${title}_${messageId}`.toLowerCase()]?.content;

beforeEach(() => {
  registered = null;
});

describe('artifact opening lines models write with commas', () => {
  it.each([
    ':::artifact{identifier="chart", type="text/markdown", title="Chart"}',
    ':::artifact{identifier="chart",type="text/markdown",title="Chart"}',
  ])('renders %s as an artifact, not as chat text', (header) => {
    renderReply(`Here it is.\n\n${header}\n\`\`\`\`markdown\n# Results\n\`\`\`\`\n:::\n`);
    expect(contentOf('chart', 'text/markdown', 'Chart')).toBe('# Results\n');
    expect(screen.getByText('Chart')).toBeVisible();
    expect(screen.queryByText(/identifier=/)).not.toBeInTheDocument();
  });
});

describe('artifacts without a code fence', () => {
  it('hands the panel the SVG as written, blank lines included', () => {
    const svg = [
      '<svg viewBox="0 0 200 100" xmlns="http://www.w3.org/2000/svg">',
      '  <!-- Axes -->',
      '  <line x1="10" y1="90" x2="190" y2="90" stroke="#333" />',
      '',
      '  <!-- Curve -->',
      '  <polyline points="10,90 100,60 190,20" fill="none" stroke="#007bff" />',
      '  <text x="100" y="15">a * b * c</text>',
      '</svg>',
    ].join('\n');
    renderReply(
      `Here it is.\n\n:::artifact{identifier="growth" type="image/svg+xml" title="Growth"}\n${svg}\n:::\n`,
    );
    expect(contentOf('growth', 'image/svg+xml', 'Growth')).toBe(`${svg}\n`);
  });

  it('keeps code lines apart and markdown characters literal', () => {
    const code = [
      "import { useState } from 'react'",
      '',
      'export default function Counter() {',
      '  const [n, setN] = useState(2*3*4)',
      '  # not a heading',
      '  return <button onClick={() => setN(n + 1)}>{n}</button>',
      '}',
    ].join('\n');
    renderReply(
      `:::artifact{identifier="counter" type="application/vnd.react" title="Counter"}\n${code}\n:::\n`,
    );
    expect(contentOf('counter', 'application/vnd.react', 'Counter')).toBe(`${code}\n`);
  });

  it('still reads a fenced artifact from its code block', () => {
    renderReply(
      ':::artifact{identifier="page" type="text/html" title="Page"}\n````html\n<p>Hi</p>\n````\n:::\n',
    );
    expect(contentOf('page', 'text/html', 'Page')).toBe('<p>Hi</p>\n');
  });
});
