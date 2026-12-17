import React from 'react';
import { Image as ImageIcon, Palette, XCircle, Plus, Trash2 } from 'lucide-react';
import { CoverConfig } from '../types';

interface CoverSettingsProps {
  cover: CoverConfig;
  setCover: (c: CoverConfig) => void;
}

export const CoverSettings: React.FC<CoverSettingsProps> = ({ cover, setCover }) => {
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCover({
        ...cover,
        mode: 'image',
        customImageDataUrl: String(reader.result || ''),
      });
    };
    reader.readAsDataURL(file);
  };

  const updateHighlight = (idx: number, val: string) => {
    const next = [...cover.highlights];
    next[idx] = val;
    setCover({ ...cover, highlights: next });
  };

  const addHighlight = () => {
    setCover({ ...cover, highlights: [...cover.highlights, 'New Feature'] });
  };

  const removeHighlight = (idx: number) => {
    setCover({ ...cover, highlights: cover.highlights.filter((_, i) => i !== idx) });
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          Cover Page Mode
        </label>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'designed', label: 'Designer Cover', icon: Palette },
            { id: 'image', label: 'Custom Image', icon: ImageIcon },
            { id: 'none', label: 'No Cover', icon: XCircle },
          ].map((item) => {
            const Icon = item.icon;
            const active = cover.mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCover({ ...cover, mode: item.id as CoverConfig['mode'] })}
                className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {cover.mode === 'image' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <p className="text-xs text-slate-600">
            Apni marzi ka A4 cover page image (PNG/JPG) upload karein. Ye full-bleed first page par set ho jayega.
          </p>
          <label className="block cursor-pointer text-center rounded-lg border-2 border-dashed border-indigo-300 bg-indigo-50/50 hover:bg-indigo-50 p-4 text-xs font-semibold text-indigo-700">
            Click to Upload Cover Image (A4 recommended)
            <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
          </label>
          {cover.customImageDataUrl && (
            <div className="relative">
              <img
                src={cover.customImageDataUrl}
                alt="Cover preview"
                className="w-full h-44 object-contain rounded-lg border border-slate-200 bg-slate-50"
              />
              <button
                type="button"
                onClick={() => setCover({ ...cover, customImageDataUrl: '' })}
                className="mt-2 text-xs text-red-600 hover:underline"
              >
                Remove image
              </button>
            </div>
          )}
        </div>
      )}

      {cover.mode === 'designed' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Brand Name</label>
              <input
                type="text"
                value={cover.brandName}
                onChange={(e) => setCover({ ...cover, brandName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Brand Tagline</label>
              <input
                type="text"
                value={cover.brandTagline}
                onChange={(e) => setCover({ ...cover, brandTagline: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Exam Title</label>
            <input
              type="text"
              value={cover.examTitle}
              onChange={(e) => setCover({ ...cover, examTitle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Main Book Title</label>
            <input
              type="text"
              value={cover.bookTitle}
              onChange={(e) => setCover({ ...cover, bookTitle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Subtitle</label>
            <input
              type="text"
              value={cover.subtitle}
              onChange={(e) => setCover({ ...cover, subtitle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Top Badge Text</label>
              <input
                type="text"
                value={cover.badgeText}
                onChange={(e) => setCover({ ...cover, badgeText: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Author / Footer Line</label>
              <input
                type="text"
                value={cover.authorLine}
                onChange={(e) => setCover({ ...cover, authorLine: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          {/* Highlights */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-600">Cover Highlights</label>
              <button
                type="button"
                onClick={addHighlight}
                className="text-xs text-indigo-600 font-semibold flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" /> Add
              </button>
            </div>
            {cover.highlights.map((h, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={h}
                  onChange={(e) => updateHighlight(i, e.target.value)}
                  className="flex-1 rounded-md border border-slate-300 px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => removeHighlight(i)}
                  className="text-red-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Cover Colors */}
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
            {[
              { key: 'bgPrimary', label: 'BG Primary' },
              { key: 'bgSecondary', label: 'BG Secondary' },
              { key: 'accentColor', label: 'Accent Color' },
              { key: 'textColor', label: 'Text Color' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between text-xs text-slate-700 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
                <span>{item.label}</span>
                <input
                  type="color"
                  value={cover[item.key as keyof CoverConfig] as string}
                  onChange={(e) => setCover({ ...cover, [item.key]: e.target.value })}
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                />
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
