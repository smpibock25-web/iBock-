import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface MarkdownTextProps {
  text: string;
  className?: string;
}

/**
 * Safe, dependency-free React renderer for Markdown responses & code blocks.
 * Never uses dangerouslySetInnerHTML.
 */
export function MarkdownText({ text, className = '' }: MarkdownTextProps) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const parts = text.split(/(```[\s\S]*?```)/g);

  const copyCode = async (code: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className={`space-y-3 leading-relaxed ${className}`}>
      {parts.map((part, i) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3);
          const firstNewline = inner.indexOf('\n');
          const lang = firstNewline > 0 ? inner.slice(0, firstNewline).trim() : '';
          const code = firstNewline > 0 ? inner.slice(firstNewline + 1) : inner;

          return (
            <div
              key={i}
              dir="ltr"
              className="overflow-hidden rounded-xl border border-white/10 bg-[#0E0C0B]"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-xs text-[#B8ABA0]">
                <span className="font-mono">{lang || 'code'}</span>
                <button
                  type="button"
                  onClick={() => copyCode(code, i)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[#F5EFEA] transition hover:bg-white/10"
                >
                  {copiedIdx === i ? <Check className="h-3.5 w-3.5 text-[#FFB020]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedIdx === i ? 'تم النسخ' : 'نسخ'}</span>
                </button>
              </div>
              <pre className="overflow-x-auto p-3 font-mono text-xs leading-6 text-[#F5EFEA]">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        const lines = part.split('\n');
        return (
          <div key={i} className="space-y-1.5">
            {lines.map((line, li) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={li} className="h-1" />;

              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={li} className="pt-1 text-sm font-bold text-[#FFB020]">
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <h3 key={li} className="pt-2 text-base font-bold text-[#F5EFEA]">
                    {renderInline(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith('# ')) {
                return (
                  <h2 key={li} className="pt-2 text-lg font-bold text-[#F5EFEA]">
                    {renderInline(trimmed.slice(2))}
                  </h2>
                );
              }
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={li} className="flex items-start gap-2 pr-1">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF5A1F]" />
                    <span className="flex-1">{renderInline(trimmed.replace(/^[-*•]\s+/, ''))}</span>
                  </div>
                );
              }
              if (/^\d+\.\s+/.test(trimmed)) {
                const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
                return (
                  <div key={li} className="flex items-start gap-2 pr-1">
                    <span className="font-mono text-xs font-semibold text-[#FFB020] tabular-nums pt-0.5">
                      {match?.[1]}
                    </span>
                    <span className="flex-1">{renderInline(match?.[2] || trimmed)}</span>
                  </div>
                );
              }

              return (
                <p key={li} className="whitespace-pre-wrap">
                  {renderInline(line)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function renderInline(line: string) {
  const segments = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('`') && seg.endsWith('`')) {
      return (
        <code
          key={idx}
          dir="ltr"
          className="mx-0.5 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[0.85em] text-[#FFB020]"
        >
          {seg.slice(1, -1)}
        </code>
      );
    }
    if (seg.startsWith('**') && seg.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-[#FFF8F2]">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return seg;
  });
}
