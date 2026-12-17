import React, { useState } from 'react';
import {
  BookOpen,
  Image as ImageIcon,
  Palette,
  Printer,
  Download,
  Upload,
  RotateCcw,
  FileCheck2,
} from 'lucide-react';
import { ChapterItem, DocumentConfig } from './types';
import { DEFAULT_CONFIG, SAMPLE_CHAPTERS } from './data/sampleData';
import { ChapterManager } from './components/ChapterManager';
import { CoverSettings } from './components/CoverSettings';
import { StyleSettings } from './components/StyleSettings';
import { PdfPreview } from './components/PdfPreview';

type ActiveTab = 'chapters' | 'cover' | 'style';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('chapters');
  const [chapters, setChapters] = useState<ChapterItem[]>(SAMPLE_CHAPTERS);
  const [config, setConfig] = useState<DocumentConfig>(DEFAULT_CONFIG);

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportProjectJson = () => {
    const payload = JSON.stringify({ chapters, config }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(config.docTitle || 'bilingual-book')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportProjectJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.chapters)) setChapters(parsed.chapters);
        if (parsed.config) setConfig({ ...DEFAULT_CONFIG, ...parsed.config });
      } catch {
        alert('Invalid project JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetDemo = () => {
    setChapters(SAMPLE_CHAPTERS);
    setConfig(DEFAULT_CONFIG);
  };

  const totalQs = chapters.reduce((acc, c) => acc + c.questions.length, 0);

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      {/* Top Toolbar (Hidden when printing PDF) */}
      <header className="no-print sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center font-black text-sm tracking-tight">
            Aअ
          </div>
          <div>
            <h1 className="text-sm font-extrabold leading-tight">BilingualPDF Studio</h1>
            <p className="text-[11px] text-slate-400">
              {chapters.length} Chapters • {totalQs} Questions • Clickable Index &amp; Footer Links
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            title="Load Sample Data"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Demo
          </button>

          <button
            type="button"
            onClick={handleExportProjectJson}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            title="Save Project JSON"
          >
            <Download className="w-3.5 h-3.5" /> Save JSON
          </button>

          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition">
            <Upload className="w-3.5 h-3.5" /> Load JSON
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImportProjectJson}
            />
          </label>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-slate-950 shadow transition"
          >
            <Printer className="w-4 h-4" /> Export Combined PDF
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Left Control Sidebar (Hidden in print) */}
        <aside className="no-print w-full lg:w-[410px] xl:w-[440px] shrink-0 bg-slate-50 border-r border-slate-200 flex flex-col lg:h-[calc(100vh-57px)] lg:sticky lg:top-[57px]">
          {/* Sidebar Tabs */}
          <div className="grid grid-cols-3 border-b border-slate-200 bg-white">
            {[
              { id: 'chapters', label: 'Chapters & Qs', icon: BookOpen },
              { id: 'cover', label: 'Cover Page', icon: ImageIcon },
              { id: 'style', label: 'Colors & Links', icon: Palette },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as ActiveTab)}
                  className={`flex items-center justify-center gap-1.5 py-3 text-xs font-bold border-b-2 transition ${
                    active
                      ? 'border-indigo-600 text-indigo-700 bg-indigo-50/40'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Active Tab Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {activeTab === 'chapters' && (
              <ChapterManager
                chapters={chapters}
                setChapters={setChapters}
                geminiApiKey={config.geminiApiKey}
                setGeminiApiKey={(key) => setConfig((p) => ({ ...p, geminiApiKey: key }))}
              />
            )}
            {activeTab === 'cover' && (
              <CoverSettings
                cover={config.cover}
                setCover={(cover) => setConfig((p) => ({ ...p, cover }))}
              />
            )}
            {activeTab === 'style' && (
              <StyleSettings config={config} setConfig={setConfig} />
            )}
          </div>

          {/* Quick Tip Footer */}
          <div className="border-t border-slate-200 bg-indigo-50/70 px-4 py-2 text-[11px] text-indigo-900 flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>
              <strong>Export Tip:</strong> Print dialog me <b>Save as PDF</b> +{' '}
              <b>Background graphics ON</b> select karein — saare colors, Hindi fonts, watermark &amp; clickable links perfect aayenge!
            </span>
          </div>
        </aside>

        {/* Right Live A4 Preview Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 print:p-0 print:overflow-visible">
          <div className="mx-auto max-w-[210mm] bg-white shadow-2xl ring-1 ring-slate-200 print:shadow-none print:ring-0 print:max-w-none">
            <PdfPreview chapters={chapters} config={config} />
          </div>
        </main>
      </div>
    </div>
  );
}
