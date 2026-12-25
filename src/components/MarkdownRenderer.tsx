import React from 'react';

/**
 * Safe, dependency-free Markdown renderer tailored for Sorani Kurdish RTL responses
 * including tables, bold emphasis, bullet lists, and inline code.
 */
export function MarkdownRenderer({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Table block detection
    if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().match(/^\|[\s\-:|]+\|$/)) {
      const headerCells = line
        .trim()
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());
      i += 2; // Skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(
          lines[i]
            .trim()
            .split('|')
            .slice(1, -1)
            .map((c) => c.trim()),
        );
        i++;
      }

      blocks.push(
        <div
          key={`table-${blocks.length}`}
          className="my-3 overflow-x-auto rounded-xl border border-[#E5E8EE] dark:border-[#303030]"
        >
          <table className="w-full text-sm text-right border-collapse">
            <thead className="bg-[#F8FAFC] dark:bg-[#262626] border-b border-[#E5E8EE] dark:border-[#303030]">
              <tr>
                {headerCells.map((cell, ci) => (
                  <th
                    key={ci}
                    className="px-3.5 py-2.5 text-xs font-bold text-[#334155] dark:text-[#E4E4E7] whitespace-nowrap"
                  >
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2E2E2E] bg-white dark:bg-[#1E1E1E]">
              {rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-[#F8FAFC] dark:hover:bg-[#262626]">
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className="px-3.5 py-2.5 text-[13px] text-[#0F172A] dark:text-[#E4E4E7] tabular-nums whitespace-nowrap"
                    >
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <h3
          key={`h-${blocks.length}`}
          className="mt-3 mb-1.5 text-[15px] font-bold text-[#0F172A] dark:text-white"
        >
          {renderInline(headingMatch[2])}
        </h3>,
      );
      i++;
      continue;
    }

    // Bullet list
    if (line.trim().match(/^[-*•]\s+/)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].trim().match(/^[-*•]\s+/)) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="my-2 pr-5 list-disc space-y-1 text-[14px] leading-7">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Paragraph
    blocks.push(
      <p key={`p-${blocks.length}`} className="my-1.5 text-[14px] leading-7">
        {renderInline(line)}
      </p>,
    );
    i++;
  }

  return <div className="space-y-0.5 text-[#1E293B] dark:text-[#E2E8F0]">{blocks}</div>;
}

function renderInline(text: string): React.ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-[#0F172A] dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#2A2A2A] font-num text-[12px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}
