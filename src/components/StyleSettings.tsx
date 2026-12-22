import React from 'react';
import { Plus, Trash2, Droplets, Palette, Link as LinkIcon, Sliders } from 'lucide-react';
import { DocumentConfig, FooterLink, ThemeColors } from '../types';

interface StyleSettingsProps {
  config: DocumentConfig;
  setConfig: React.Dispatch<React.SetStateAction<DocumentConfig>>;
}

export const StyleSettings: React.FC<StyleSettingsProps> = ({ config, setConfig }) => {
  const updateColor = (key: keyof ThemeColors, value: string) => {
    setConfig((prev) => ({
      ...prev,
      colors: { ...prev.colors, [key]: value },
    }));
  };

  const addFooterLink = () => {
    const next: FooterLink = {
      id: `fl-${Date.now()}`,
      label: 'Visit Website',
      sublabel: 'example.com',
      url: 'https://example.com',
      icon: 'globe',
    };
    setConfig((prev) => ({ ...prev, footerLinks: [...prev.footerLinks, next] }));
  };

  const updateFooterLink = (id: string, patch: Partial<FooterLink>) => {
    setConfig((prev) => ({
      ...prev,
      footerLinks: prev.footerLinks.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const removeFooterLink = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      footerLinks: prev.footerLinks.filter((f) => f.id !== id),
    }));
  };

  const handleWatermarkImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setConfig((prev) => ({
        ...prev,
        watermark: {
          ...prev.watermark,
          type: 'image',
          imageDataUrl: String(reader.result || ''),
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      {/* Layout & Output Mode */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-indigo-600" />
          Content & Layout Options
        </h3>

        <div className="space-y-2 text-xs">
          <label className="flex items-center justify-between cursor-pointer py-1">
            <span className="font-semibold text-slate-700">Include Solutions (Q + Options + Ans + Solution)</span>
            <input
              type="checkbox"
              checked={config.includeSolutions}
              onChange={(e) => setConfig((p) => ({ ...p, includeSolutions: e.target.checked }))}
              className="w-4 h-4 accent-indigo-600"
            />
          </label>
          <p className="text-[11px] text-slate-500 -mt-1">
            Off karne par sirf Questions + Options + Inline Answer Key aayega.
          </p>

          <label className="flex items-center justify-between cursor-pointer py-1">
            <span className="font-semibold text-slate-700">Include Clickable Index (Table of Contents)</span>
            <input
              type="checkbox"
              checked={config.includeToc}
              onChange={(e) => setConfig((p) => ({ ...p, includeToc: e.target.checked }))}
              className="w-4 h-4 accent-indigo-600"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer py-1">
            <span className="font-semibold text-slate-700">Show Exam / Shift Tag under Question</span>
            <input
              type="checkbox"
              checked={config.showExamTag}
              onChange={(e) => setConfig((p) => ({ ...p, showExamTag: e.target.checked }))}
              className="w-4 h-4 accent-indigo-600"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer py-1">
            <span className="font-semibold text-slate-700">Show "↑ Index" Jump-back link on Chapters</span>
            <input
              type="checkbox"
              checked={config.showBackToIndex}
              onChange={(e) => setConfig((p) => ({ ...p, showBackToIndex: e.target.checked }))}
              className="w-4 h-4 accent-indigo-600"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Bilingual Option Style
            </label>
            <select
              value={config.optionSeparator}
              onChange={(e) =>
                setConfig((p) => ({ ...p, optionSeparator: e.target.value as '/' | 'parens' }))
              }
              className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs bg-white"
            >
              <option value="/">Slash: 24 cm / 24 सेमी</option>
              <option value="parens">Bracket: 24 cm (24 सेमी)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Font Size Density
            </label>
            <select
              value={config.fontSizeScale}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  fontSizeScale: e.target.value as DocumentConfig['fontSizeScale'],
                }))
              }
              className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs bg-white"
            >
              <option value="compact">Compact (More Qs/page)</option>
              <option value="standard">Standard (Balanced)</option>
              <option value="large">Large (Easy reading)</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Question Separator Line (2 Questions ke beech)
            </label>
            <select
              value={config.questionSeparator || 'dotted'}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  questionSeparator: e.target.value as DocumentConfig['questionSeparator'],
                }))
              }
              className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs bg-white"
            >
              <option value="dotted">Dotted Line (••••••••••••••)</option>
              <option value="dashed">Dashed Line (- - - - - - - -)</option>
              <option value="solid">Solid Line (──────────────)</option>
              <option value="none">No Line (Blank Space)</option>
            </select>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Index Page Header Title
            </label>
            <input
              type="text"
              value={config.docTitle}
              onChange={(e) => setConfig((p) => ({ ...p, docTitle: e.target.value }))}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Index Subtitle / Note
            </label>
            <input
              type="text"
              value={config.tocNote}
              onChange={(e) => setConfig((p) => ({ ...p, tocNote: e.target.value }))}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1 text-xs"
            />
          </div>
        </div>
      </div>

      {/* All Font & Element Colors */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-indigo-600" />
          Font & Element Colors
        </h3>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['englishQuestion', 'English Q Font'],
              ['hindiQuestion', 'Hindi Q Font'],
              ['questionNumber', 'Q Number Color'],
              ['optionsText', 'Options Font'],
              ['optionLabel', '(A)(B)(C)(D) Label'],
              ['answerBadgeText', 'Ans Key Text'],
              ['answerBadgeBg', 'Ans Key BG'],
              ['chapterHeaderBg', 'Chapter Banner BG'],
              ['chapterHeaderText', 'Chapter Text'],
              ['tocHeaderBg', 'Index Table Header'],
              ['tocLinkColor', 'Click Here > Link'],
              ['solutionText', 'Solution Text'],
              ['solutionBg', 'Solution Box BG'],
              ['footerBg', 'Footer BG'],
              ['footerLinkColor', 'Footer Links'],
              ['examTagColor', 'Shift/Tag Color'],
              ['passageHeaderBg', 'Passage Header BG'],
              ['passageHeaderText', 'Passage Header Text'],
              ['passageBg', 'Passage Box BG'],
              ['passageBorder', 'Passage Border'],
              ['passageEnText', 'Passage EN Text'],
              ['passageHiText', 'Passage HI Text'],
              ['questionSeparatorColor', 'Q Separator Line'],
            ] as [keyof ThemeColors, string][]
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between text-[11px] font-medium text-slate-700 bg-slate-50 px-2 py-1.5 rounded-lg border border-slate-200"
            >
              <span className="truncate pr-1">{label}</span>
              <input
                type="color"
                value={config.colors[key]}
                onChange={(e) => updateColor(key, e.target.value)}
                className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent shrink-0"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Watermark Settings */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Droplets className="w-3.5 h-3.5 text-indigo-600" />
            Watermark (All Pages)
          </h3>
          <input
            type="checkbox"
            checked={config.watermark.enabled}
            onChange={(e) =>
              setConfig((p) => ({
                ...p,
                watermark: { ...p.watermark, enabled: e.target.checked },
              }))
            }
            className="w-4 h-4 accent-indigo-600"
          />
        </div>

        {config.watermark.enabled && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setConfig((p) => ({ ...p, watermark: { ...p.watermark, type: 'text' } }))
                }
                className={`py-1.5 rounded-lg border font-semibold ${
                  config.watermark.type === 'text'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                Text Watermark
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfig((p) => ({ ...p, watermark: { ...p.watermark, type: 'image' } }))
                }
                className={`py-1.5 rounded-lg border font-semibold ${
                  config.watermark.type === 'image'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                Logo / Image
              </button>
            </div>

            {config.watermark.type === 'text' ? (
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={config.watermark.text}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      watermark: { ...p.watermark, text: e.target.value },
                    }))
                  }
                  placeholder="Watermark text..."
                  className="col-span-2 rounded-md border border-slate-300 px-2.5 py-1.5"
                />
                <label className="flex items-center justify-between px-2 rounded-md border border-slate-300 bg-slate-50">
                  <span>Color</span>
                  <input
                    type="color"
                    value={config.watermark.color}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        watermark: { ...p.watermark, color: e.target.value },
                      }))
                    }
                    className="w-5 h-5"
                  />
                </label>
              </div>
            ) : (
              <label className="block cursor-pointer text-center rounded-lg border border-dashed border-indigo-300 bg-indigo-50/40 p-2.5 font-semibold text-indigo-700">
                Upload Watermark Logo (PNG/JPG)
                <input type="file" accept="image/*" className="hidden" onChange={handleWatermarkImage} />
              </label>
            )}

            {/* Opacity Slider */}
            <div>
              <div className="flex justify-between font-semibold text-slate-700 mb-1">
                <span>Opacity (Transparency)</span>
                <span>{Math.round(config.watermark.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.02"
                max="0.55"
                step="0.01"
                value={config.watermark.opacity}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    watermark: { ...p.watermark, opacity: parseFloat(e.target.value) },
                  }))
                }
                className="w-full accent-indigo-600"
              />
            </div>

            {/* Size & Rotation */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Size</span>
                  <span>{config.watermark.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min="24"
                  max="120"
                  step="2"
                  value={config.watermark.fontSize}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      watermark: { ...p.watermark, fontSize: parseInt(e.target.value, 10) },
                    }))
                  }
                  className="w-full accent-indigo-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Angle</span>
                  <span>{config.watermark.angle}°</span>
                </div>
                <input
                  type="range"
                  min="-60"
                  max="60"
                  step="5"
                  value={config.watermark.angle}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      watermark: { ...p.watermark, angle: parseInt(e.target.value, 10) },
                    }))
                  }
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Multiple Clickable Links */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <LinkIcon className="w-3.5 h-3.5 text-indigo-600" />
            Footer Clickable Links ({config.footerLinks.length})
          </h3>
          <button
            type="button"
            onClick={addFooterLink}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5"
          >
            <Plus className="w-3.5 h-3.5" /> Add Link
          </button>
        </div>

        <div className="space-y-2.5">
          {config.footerLinks.map((link) => (
            <div
              key={link.id}
              className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5 text-xs"
            >
              <div className="flex items-center gap-1.5">
                <select
                  value={link.icon}
                  onChange={(e) =>
                    updateFooterLink(link.id, { icon: e.target.value as FooterLink['icon'] })
                  }
                  className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                >
                  <option value="telegram">Telegram</option>
                  <option value="youtube">YouTube</option>
                  <option value="app">App</option>
                  <option value="globe">Website</option>
                  <option value="instagram">Instagram</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
                <input
                  type="text"
                  value={link.label}
                  onChange={(e) => updateFooterLink(link.id, { label: e.target.value })}
                  placeholder="Label (e.g. Join Telegram)"
                  className="flex-1 rounded border border-slate-300 bg-white px-2 py-1"
                />
                <button
                  type="button"
                  onClick={() => removeFooterLink(link.id)}
                  className="text-red-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={link.sublabel}
                  onChange={(e) => updateFooterLink(link.id, { sublabel: e.target.value })}
                  placeholder="@handle / subtext"
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                />
                <input
                  type="url"
                  value={link.url}
                  onChange={(e) => updateFooterLink(link.id, { url: e.target.value })}
                  placeholder="https://..."
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
