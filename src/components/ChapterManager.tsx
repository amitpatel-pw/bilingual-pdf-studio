import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Upload,
  Link2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  FileText,
  ArrowUp,
  ArrowDown,
  Loader2,
  Edit3,
  BookText,
  Image as ImageIcon,
} from 'lucide-react';
import { ChapterItem, QuestionItem } from '../types';
import {
  extractQuestionsWithGeminiOcr,
  extractTextFromDocx,
  extractTextFromPdf,
  fetchRemoteFileAsArrayBuffer,
  mergeBilingualPapers,
  ParsedSingleLang,
  parseRawPaperText,
} from '../utils/fileParser';

interface ChapterManagerProps {
  chapters: ChapterItem[];
  setChapters: React.Dispatch<React.SetStateAction<ChapterItem[]>>;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
}

export const ChapterManager: React.FC<ChapterManagerProps> = ({
  chapters,
  setChapters,
  geminiApiKey,
  setGeminiApiKey,
}) => {
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>(
    chapters[0]?.id || null
  );
  const [editingQId, setEditingQId] = useState<string | null>(null);

  // Import panel state
  const [newChapterName, setNewChapterName] = useState('');
  const [enFile, setEnFile] = useState<File | null>(null);
  const [hiFile, setHiFile] = useState<File | null>(null);
  const [enUrl, setEnUrl] = useState('');
  const [hiUrl, setHiUrl] = useState('');
  const [useAiOcr, setUseAiOcr] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const processSingleInput = async (
    file: File | null,
    url: string,
    lang: 'en' | 'hi'
  ): Promise<ParsedSingleLang | null> => {
    let buffer: ArrayBuffer | null = null;
    let isDocx = false;

    if (file) {
      buffer = await file.arrayBuffer();
      isDocx = file.name.toLowerCase().endsWith('.docx');
    } else if (url.trim()) {
      setStatusMsg(`Downloading ${lang.toUpperCase()} file from link...`);
      const remote = await fetchRemoteFileAsArrayBuffer(url.trim());
      buffer = remote.buffer;
      isDocx = remote.isDocx;
    } else {
      return null;
    }

    if (isDocx) {
      setStatusMsg(`Extracting ${lang.toUpperCase()} DOCX...`);
      const text = await extractTextFromDocx(buffer);
      return parseRawPaperText(text);
    }

    if (useAiOcr) {
      if (!geminiApiKey.trim()) {
        throw new Error('AI Smart OCR ke liye Gemini API Key enter karein (neeche box me).');
      }
      setStatusMsg(`Running AI Smart OCR on ${lang.toUpperCase()} PDF (Hindi + Math)...`);
      return await extractQuestionsWithGeminiOcr(buffer, geminiApiKey, lang, (msg) => setStatusMsg(msg));
    }

    setStatusMsg(`Extracting ${lang.toUpperCase()} PDF text...`);
    const text = await extractTextFromPdf(buffer);
    return parseRawPaperText(text);
  };

  const handleImportChapter = async () => {
    setErrorMsg('');
    if (!enFile && !hiFile && !enUrl.trim() && !hiUrl.trim()) {
      setErrorMsg('Kam se kam ek English ya Hindi PDF/DOCX file ya Google Drive link dein.');
      return;
    }

    setLoading(true);
    try {
      const enParsed = await processSingleInput(enFile, enUrl, 'en');
      const hiParsed = await processSingleInput(hiFile, hiUrl, 'hi');
      const merged = mergeBilingualPapers(enParsed, hiParsed);

      if (merged.length === 0) {
        throw new Error(
          'Koi question detect nahi hua. Agar PDF scanned hai ya legacy Hindi font hai, to "AI Smart OCR" on karein ya DOCX upload karein.'
        );
      }

      const chapterTitle =
        newChapterName.trim() ||
        enParsed?.titleGuess ||
        hiParsed?.titleGuess ||
        `Chapter ${chapters.length + 1}`;

      const newChap: ChapterItem = {
        id: `chap-${Date.now()}`,
        title: chapterTitle,
        subtitle: `${merged.length} Questions`,
        questions: merged,
      };

      setChapters((prev) => [...prev, newChap]);
      setExpandedChapterId(newChap.id);
      setNewChapterName('');
      setEnFile(null);
      setHiFile(null);
      setEnUrl('');
      setHiUrl('');
      const pCount = merged.filter((q) => q.passageTitle || q.passageEn || q.passageHi || q.passageImageDataUrl).length;
      setStatusMsg(`Added "${chapterTitle}" (${merged.length} Qs${pCount ? `, ${pCount} Passages/DI` : ""})!`);
      setTimeout(() => setStatusMsg(''), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Import failed';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const addEmptyChapter = () => {
    const newChap: ChapterItem = {
      id: `chap-${Date.now()}`,
      title: `New Chapter ${chapters.length + 1}`,
      questions: [
        {
          id: `q-${Date.now()}`,
          number: 1,
          enText: 'Type your English question here...',
          hiText: 'यहाँ अपना हिंदी प्रश्न लिखें...',
          options: {
            A: { en: 'Option A', hi: 'विकल्प A' },
            B: { en: 'Option B', hi: 'विकल्प B' },
            C: { en: 'Option C', hi: 'विकल्प C' },
            D: { en: 'Option D', hi: 'विकल्प D' },
          },
          correctAns: 'A',
          examTag: '',
          solutionEn: '',
          solutionHi: '',
        },
      ],
    };
    setChapters((prev) => [...prev, newChap]);
    setExpandedChapterId(newChap.id);
  };

  const moveChapter = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= chapters.length) return;
    const copy = [...chapters];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setChapters(copy);
  };

  const deleteChapter = (id: string) => {
    setChapters((prev) => prev.filter((c) => c.id !== id));
  };

  const updateChapterTitle = (id: string, title: string) => {
    setChapters((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  };

  const addQuestion = (chapId: string) => {
    setChapters((prev) =>
      prev.map((c) => {
        if (c.id !== chapId) return c;
        const nextNum = c.questions.length + 1;
        const newQ: QuestionItem = {
          id: `q-${Date.now()}`,
          number: nextNum,
          enText: '',
          hiText: '',
          options: {
            A: { en: '', hi: '' },
            B: { en: '', hi: '' },
            C: { en: '', hi: '' },
            D: { en: '', hi: '' },
          },
          correctAns: 'A',
          examTag: '',
          solutionEn: '',
          solutionHi: '',
        };
        setEditingQId(newQ.id);
        return { ...c, questions: [...c.questions, newQ] };
      })
    );
  };

  const updateQuestion = (chapId: string, qId: string, updater: (q: QuestionItem) => QuestionItem) => {
    setChapters((prev) =>
      prev.map((c) =>
        c.id === chapId
          ? { ...c, questions: c.questions.map((q) => (q.id === qId ? updater(q) : q)) }
          : c
      )
    );
  };

  const deleteQuestion = (chapId: string, qId: string) => {
    setChapters((prev) =>
      prev.map((c) => {
        if (c.id !== chapId) return c;
        const filtered = c.questions
          .filter((q) => q.id !== qId)
          .map((q, idx) => ({ ...q, number: idx + 1 }));
        return { ...c, questions: filtered };
      })
    );
  };

  return (
    <div className="space-y-5">
      {/* Add Chapter by Upload or Google Drive Link */}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-indigo-950 flex items-center gap-2">
            <Upload className="w-4 h-4 text-indigo-600" />
            Import Chapter (PDF / DOCX / Google Link)
          </h3>
          <button
            type="button"
            onClick={addEmptyChapter}
            className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Blank Chapter
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Chapter / Topic Name (Editable)
          </label>
          <input
            type="text"
            value={newChapterName}
            onChange={(e) => setNewChapterName(e.target.value)}
            placeholder="e.g., Number System, Percentage, Profit & Loss..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {/* English Input */}
        <div className="rounded-lg bg-white p-3 border border-slate-200 space-y-2">
          <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
            <span>English PDF / DOCX</span>
            {enFile && (
              <span className="text-emerald-700 font-medium truncate max-w-[160px]">
                {enFile.name}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-md bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700">
              <FileText className="w-3.5 h-3.5" />
              Choose File
              <input
                type="file"
                accept=".pdf,.docx"
                className="hidden"
                onChange={(e) => setEnFile(e.target.files?.[0] || null)}
              />
            </label>
            <div className="relative flex-1">
              <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="url"
                value={enUrl}
                onChange={(e) => setEnUrl(e.target.value)}
                placeholder="...ya Google Drive / Direct PDF link"
                className="w-full rounded-md border border-slate-200 pl-7 pr-2 py-1 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Hindi Input */}
        <div className="rounded-lg bg-white p-3 border border-slate-200 space-y-2">
          <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
            <span>Hindi PDF / DOCX</span>
            {hiFile && (
              <span className="text-emerald-700 font-medium truncate max-w-[160px]">
                {hiFile.name}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-md bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700">
              <FileText className="w-3.5 h-3.5" />
              Choose File
              <input
                type="file"
                accept=".pdf,.docx"
                className="hidden"
                onChange={(e) => setHiFile(e.target.files?.[0] || null)}
              />
            </label>
            <div className="relative flex-1">
              <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="url"
                value={hiUrl}
                onChange={(e) => setHiUrl(e.target.value)}
                placeholder="...ya Google Drive / Direct PDF link"
                className="w-full rounded-md border border-slate-200 pl-7 pr-2 py-1 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Optional AI Smart OCR Toggle for broken-font Hindi/Math PDFs */}
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 space-y-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={useAiOcr}
              onChange={(e) => setUseAiOcr(e.target.checked)}
              className="rounded text-amber-600"
            />
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            AI Smart OCR (Scanned / Math / Legacy Hindi PDF ke liye)
          </label>
          {useAiOcr && (
            <input
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder="Paste free Gemini API Key (aistudio.google.com)"
              className="w-full rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs focus:outline-none"
            />
          )}
        </div>

        {errorMsg && (
          <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
            {statusMsg}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleImportChapter}
          className="w-full flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold py-2 transition"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Processing...
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" /> Merge & Add Chapter
            </>
          )}
        </button>
      </div>

      {/* Existing Chapters List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Chapters ({chapters.length}) • Total Qs:{' '}
            {chapters.reduce((acc, c) => acc + c.questions.length, 0)}
          </h3>
        </div>

        {chapters.map((chap, cIdx) => {
          const isOpen = expandedChapterId === chap.id;
          return (
            <div
              key={chap.id}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm"
            >
              <div className="flex items-center gap-2 bg-slate-50 px-3 py-2.5 border-b border-slate-200">
                <span className="text-xs font-bold text-slate-400 w-5">{cIdx + 1}.</span>
                <input
                  type="text"
                  value={chap.title}
                  onChange={(e) => updateChapterTitle(chap.id, e.target.value)}
                  className="flex-1 bg-transparent font-bold text-sm text-slate-800 focus:bg-white focus:px-2 focus:border focus:border-indigo-400 rounded outline-none"
                />
                <span className="text-[11px] font-semibold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                  {chap.questions.length} Qs
                </span>
                <button
                  type="button"
                  onClick={() => moveChapter(cIdx, -1)}
                  disabled={cIdx === 0}
                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                  title="Move Up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveChapter(cIdx, 1)}
                  disabled={cIdx === chapters.length - 1}
                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                  title="Move Down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteChapter(chap.id)}
                  className="p-1 text-red-400 hover:text-red-600"
                  title="Delete Chapter"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedChapterId(isOpen ? null : chap.id)}
                  className="p-1 text-slate-500 hover:text-slate-800"
                >
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>

              {isOpen && (
                <div className="p-3 space-y-2.5 max-h-[420px] overflow-y-auto">
                  {chap.questions.map((q) => {
                    const isEditing = editingQId === q.id;
                    return (
                      <div
                        key={q.id}
                        className="rounded-lg border border-slate-200 p-2.5 bg-slate-50/50 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs text-slate-700 line-clamp-2 flex-1">
                            {(q.passageTitle || q.passageEn || q.passageHi || q.passageImageDataUrl) && (
                              <span className="inline-flex items-center gap-0.5 mr-1.5 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold align-middle">
                                <BookText className="w-2.5 h-2.5" /> Passage/DI
                              </span>
                            )}
                            <span className="font-bold text-indigo-700 mr-1">Q{q.number}.</span>
                            {q.enText || q.hiText || '(Empty question)'}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                              Ans: {q.correctAns || '?'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingQId(isEditing ? null : q.id)}
                              className="p-1 text-indigo-600 hover:bg-indigo-100 rounded"
                              title="Edit Question"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteQuestion(chap.id, q.id)}
                              className="p-1 text-red-500 hover:bg-red-100 rounded"
                              title="Delete Question"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="pt-2 border-t border-slate-200 space-y-2 text-xs">
                            {/* Passage / Directions / Puzzle / DI Graph Block */}
                            <div className="rounded-md bg-blue-50/70 border border-blue-200 p-2 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-blue-900 flex items-center gap-1">
                                  <BookText className="w-3.5 h-3.5" />
                                  Passage / Directions / Puzzle / DI Graph (Q{q.number} ke upar)
                                </span>
                              </div>
                              <input
                                type="text"
                                value={q.passageTitle || ''}
                                onChange={(e) =>
                                  updateQuestion(chap.id, q.id, (old) => ({
                                    ...old,
                                    passageTitle: e.target.value,
                                  }))
                                }
                                placeholder="e.g., Directions (1-5): Read the following passage / Study the graph..."
                                className="w-full rounded border border-blue-200 px-2 py-1 bg-white"
                              />
                              <textarea
                                rows={3}
                                value={q.passageEn || ''}
                                onChange={(e) =>
                                  updateQuestion(chap.id, q.id, (old) => ({
                                    ...old,
                                    passageEn: e.target.value,
                                  }))
                                }
                                placeholder="English Passage / Cloze Test / Puzzle / DI Table text..."
                                className="w-full rounded border border-blue-200 p-1.5 bg-white"
                              />
                              <textarea
                                rows={3}
                                value={q.passageHi || ''}
                                onChange={(e) =>
                                  updateQuestion(chap.id, q.id, (old) => ({
                                    ...old,
                                    passageHi: e.target.value,
                                  }))
                                }
                                placeholder="Hindi Passage / निर्देश / पहेली / DI विवरण (Optional)..."
                                className="w-full rounded border border-blue-200 p-1.5 bg-white"
                              />
                              <div className="flex items-center gap-2">
                                <label className="cursor-pointer inline-flex items-center gap-1 rounded bg-white border border-blue-300 px-2 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100">
                                  <ImageIcon className="w-3 h-3" />
                                  {q.passageImageDataUrl ? 'Change DI Graph / Diagram' : 'Upload DI Graph / Chart / Table Image'}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (!f) return;
                                      const r = new FileReader();
                                      r.onload = () =>
                                        updateQuestion(chap.id, q.id, (old) => ({
                                          ...old,
                                          passageImageDataUrl: String(r.result || ''),
                                        }));
                                      r.readAsDataURL(f);
                                    }}
                                  />
                                </label>
                                {q.passageImageDataUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQuestion(chap.id, q.id, (old) => ({
                                        ...old,
                                        passageImageDataUrl: '',
                                      }))
                                    }
                                    className="text-[11px] text-red-600 hover:underline"
                                  >
                                    Remove Image
                                  </button>
                                )}
                              </div>
                              {q.passageImageDataUrl && (
                                <img
                                  src={q.passageImageDataUrl}
                                  alt="DI Graph"
                                  className="max-h-28 rounded border border-blue-200 bg-white object-contain"
                                />
                              )}
                            </div>
                            <div>
                              <label className="font-semibold text-slate-600">English Question</label>
                              <textarea
                                rows={2}
                                value={q.enText}
                                onChange={(e) =>
                                  updateQuestion(chap.id, q.id, (old) => ({
                                    ...old,
                                    enText: e.target.value,
                                  }))
                                }
                                className="w-full mt-0.5 rounded border border-slate-300 p-1.5 bg-white"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-slate-600">Hindi Question</label>
                              <textarea
                                rows={2}
                                value={q.hiText}
                                onChange={(e) =>
                                  updateQuestion(chap.id, q.id, (old) => ({
                                    ...old,
                                    hiText: e.target.value,
                                  }))
                                }
                                className="w-full mt-0.5 rounded border border-slate-300 p-1.5 bg-white"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {(['A', 'B', 'C', 'D'] as const).map((optKey) => (
                                <div key={optKey} className="bg-white p-1.5 rounded border border-slate-200 space-y-1">
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-slate-600">Option ({optKey})</span>
                                    <div className="flex items-center gap-1">
                                      <label className="cursor-pointer text-[10px] font-semibold text-indigo-600 hover:underline">
                                        {q.options[optKey].imageDataUrl ? 'Change Img' : '+ Img'}
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="hidden"
                                          onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (!f) return;
                                            const r = new FileReader();
                                            r.onload = () =>
                                              updateQuestion(chap.id, q.id, (old) => ({
                                                ...old,
                                                options: {
                                                  ...old.options,
                                                  [optKey]: {
                                                    ...old.options[optKey],
                                                    imageDataUrl: String(r.result || ''),
                                                  },
                                                },
                                              }));
                                            r.readAsDataURL(f);
                                          }}
                                        />
                                      </label>
                                      {q.options[optKey].imageDataUrl && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateQuestion(chap.id, q.id, (old) => ({
                                              ...old,
                                              options: {
                                                ...old.options,
                                                [optKey]: {
                                                  ...old.options[optKey],
                                                  imageDataUrl: undefined,
                                                },
                                              },
                                            }))
                                          }
                                          className="text-[10px] text-red-500 hover:underline"
                                        >
                                          ×
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  {q.options[optKey].imageDataUrl && (
                                    <img
                                      src={q.options[optKey].imageDataUrl}
                                      alt={`Opt ${optKey}`}
                                      className="max-h-14 object-contain rounded border border-slate-200 bg-slate-50"
                                    />
                                  )}
                                  <input
                                    type="text"
                                    placeholder="English"
                                    value={q.options[optKey].en}
                                    onChange={(e) =>
                                      updateQuestion(chap.id, q.id, (old) => ({
                                        ...old,
                                        options: {
                                          ...old.options,
                                          [optKey]: { ...old.options[optKey], en: e.target.value },
                                        },
                                      }))
                                    }
                                    className="w-full rounded border border-slate-200 px-1.5 py-0.5"
                                  />
                                  <input
                                    type="text"
                                    placeholder="Hindi (same ho to auto-single)"
                                    value={q.options[optKey].hi}
                                    onChange={(e) =>
                                      updateQuestion(chap.id, q.id, (old) => ({
                                        ...old,
                                        options: {
                                          ...old.options,
                                          [optKey]: { ...old.options[optKey], hi: e.target.value },
                                        },
                                      }))
                                    }
                                    className="w-full rounded border border-slate-200 px-1.5 py-0.5"
                                  />
                                </div>
                              ))}
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="font-semibold text-slate-600">Correct Answer</label>
                                <select
                                  value={q.correctAns}
                                  onChange={(e) =>
                                    updateQuestion(chap.id, q.id, (old) => ({
                                      ...old,
                                      correctAns: e.target.value,
                                    }))
                                  }
                                  className="w-full mt-0.5 rounded border border-slate-300 p-1 bg-white"
                                >
                                  <option value="">None</option>
                                  <option value="A">A</option>
                                  <option value="B">B</option>
                                  <option value="C">C</option>
                                  <option value="D">D</option>
                                </select>
                              </div>
                              <div>
                                <label className="font-semibold text-slate-600">Exam / Shift Tag</label>
                                <input
                                  type="text"
                                  value={q.examTag || ''}
                                  onChange={(e) =>
                                    updateQuestion(chap.id, q.id, (old) => ({
                                      ...old,
                                      examTag: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g., 23 Oct 2026 Shift 1"
                                  className="w-full mt-0.5 rounded border border-slate-300 px-2 py-1 bg-white"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="font-semibold text-slate-600">Solution (English)</label>
                              <textarea
                                rows={2}
                                value={q.solutionEn || ''}
                                onChange={(e) =>
                                  updateQuestion(chap.id, q.id, (old) => ({
                                    ...old,
                                    solutionEn: e.target.value,
                                  }))
                                }
                                className="w-full mt-0.5 rounded border border-slate-300 p-1.5 bg-white"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-slate-600">Solution (Hindi)</label>
                              <textarea
                                rows={2}
                                value={q.solutionHi || ''}
                                onChange={(e) =>
                                  updateQuestion(chap.id, q.id, (old) => ({
                                    ...old,
                                    solutionHi: e.target.value,
                                  }))
                                }
                                className="w-full mt-0.5 rounded border border-slate-300 p-1.5 bg-white"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => addQuestion(chap.id)}
                    className="w-full py-1.5 rounded-lg border border-dashed border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Question
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
