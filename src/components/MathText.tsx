import React from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Renders plain text with inline <sup>/<sub> tags (from Word superscript/subscript)
 */
function renderInlineSupSub(str: string, keyPrefix: string): React.ReactNode[] {
  const tokens = str.split(/(<sup>[\s\S]*?<\/sup>|<sub>[\s\S]*?<\/sub>)/gi);
  return tokens.map((tok, i) => {
    if (/^<sup>/i.test(tok) && /<\/sup>$/i.test(tok)) {
      return (
        <sup
          key={`${keyPrefix}-sup-${i}`}
          className="text-[0.72em] leading-none relative align-baseline"
          style={{ top: '-0.35em' }}
        >
          {tok.slice(5, -6)}
        </sup>
      );
    }
    if (/^<sub>/i.test(tok) && /<\/sub>$/i.test(tok)) {
      return (
        <sub
          key={`${keyPrefix}-sub-${i}`}
          className="text-[0.72em] leading-none relative align-baseline"
          style={{ bottom: '-0.2em' }}
        >
          {tok.slice(5, -6)}
        </sub>
      );
    }
    return <React.Fragment key={`${keyPrefix}-txt-${i}`}>{tok}</React.Fragment>;
  });
}

/**
 * Renders mixed plain text (English/Hindi), Word <sup>/<sub>, and inline/display LaTeX ($...$ or $$...$$)
 * safely using KaTeX.
 */

function sanitizeLatex(expr: string): string {
  // Escape unescaped % (LaTeX comment) and & (alignment tab outside environments)
  let out = expr.replace(/(^|[^\\])%/g, '$1\\%');
  if (!/\\begin\{/.test(out)) {
    out = out.replace(/(^|[^\\])&/g, '$1\\&');
  }
  return out;
}

export const MathText: React.FC<MathTextProps> = ({ text, className, style }) => {
  if (!text) return null;

  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);

  return (
    <span className={className} style={style}>
      {parts.map((part, idx) => {
        if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
          const expr = part.slice(2, -2);
          try {
            const html = katex.renderToString(sanitizeLatex(expr), { displayMode: true, throwOnError: false, errorColor: 'inherit' });
            return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
          } catch {
            return <span key={idx}>{part}</span>;
          }
        }
        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          const expr = part.slice(1, -1);
          try {
            const html = katex.renderToString(sanitizeLatex(expr), { displayMode: false, throwOnError: false, errorColor: 'inherit' });
            return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
          } catch {
            return <span key={idx}>{part}</span>;
          }
        }
        return <React.Fragment key={idx}>{renderInlineSupSub(part, String(idx))}</React.Fragment>;
      })}
    </span>
  );
};
