import React from 'react';
import {
  Send,
  Youtube,
  Smartphone,
  Globe,
  Instagram,
  MessageCircle,
  CheckCircle2,
} from 'lucide-react';
import { ChapterItem, DocumentConfig, FooterLink } from '../types';
import { formatBilingualOption } from '../utils/optionMerger';
import { MathText } from './MathText';

interface PdfPreviewProps {
  chapters: ChapterItem[];
  config: DocumentConfig;
}

const FooterIcon: React.FC<{ icon: FooterLink['icon']; color: string }> = ({ icon, color }) => {
  const props = { className: 'w-3.5 h-3.5 shrink-0', style: { color } };
  switch (icon) {
    case 'telegram':
      return <Send {...props} />;
    case 'youtube':
      return <Youtube {...props} />;
    case 'app':
      return <Smartphone {...props} />;
    case 'instagram':
      return <Instagram {...props} />;
    case 'whatsapp':
      return <MessageCircle {...props} />;
    default:
      return <Globe {...props} />;
  }
};


function normCell(s: string): string {
  return (s || '').replace(/\s+/g, '').replace(/[.,।]+$/g, '').toLowerCase();
}

const QuestionTables: React.FC<{
  enTables?: string[][][];
  hiTables?: string[][][];
  enColor: string;
  hiColor: string;
}> = ({ enTables, hiTables, enColor, hiColor }) => {
  const enList = enTables || [];
  const hiList = hiTables || [];
  const count = Math.max(enList.length, hiList.length);
  if (count === 0) return null;

  const renderSingleTable = (rows: string[][], color: string, key: string, isHindi = false) => (
    <div key={key} className="overflow-x-auto my-2">
      <table
        className={`w-full border-collapse border border-slate-400 text-[11.5px] ${
          isHindi ? 'font-devanagari' : ''
        }`}
        style={{ color }}
      >
        <tbody>
          {rows.map((row, rIdx) => (
            <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-bold' : 'bg-white'}>
              {row.map((cell, cIdx) => (
                <td key={cIdx} className="border border-slate-400 px-2.5 py-1 align-top">
                  <MathText text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="pl-4 my-1.5 space-y-2">
      {Array.from({ length: count }).map((_, idx) => {
        const enT = enList[idx];
        const hiT = hiList[idx];
        if (enT && !hiT) return renderSingleTable(enT, enColor, `en-${idx}`);
        if (!enT && hiT) return renderSingleTable(hiT, hiColor, `hi-${idx}`, true);
        if (!enT || !hiT) return null;

        // Check if same dimensions and data rows (rows 1..N) are mostly identical (e.g. numbers in DI tables)
        const sameDims =
          enT.length === hiT.length &&
          enT.every((row, r) => row.length === hiT[r].length);

        let identicalDataCells = 0;
        let totalDataCells = 0;
        if (sameDims && enT.length > 1) {
          for (let r = 1; r < enT.length; r++) {
            for (let c = 0; c < enT[r].length; c++) {
              totalDataCells++;
              if (normCell(enT[r][c]) === normCell(hiT[r][c])) identicalDataCells++;
            }
          }
        }

        // If >= 60% of data cells are identical (numbers/values), render ONE combined table with EN / HI headings
        if (sameDims && totalDataCells > 0 && identicalDataCells / totalDataCells >= 0.6) {
          return (
            <div key={`comb-${idx}`} className="overflow-x-auto my-2">
              <table className="w-full border-collapse border border-slate-400 text-[11.5px]">
                <tbody>
                  {enT.map((row, rIdx) => (
                    <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-bold' : 'bg-white'}>
                      {row.map((enCell, cIdx) => {
                        const hiCell = hiT[rIdx][cIdx] || '';
                        const same = normCell(enCell) === normCell(hiCell) || !hiCell;
                        return (
                          <td key={cIdx} className="border border-slate-400 px-2.5 py-1 align-top">
                            <MathText text={enCell} style={{ color: enColor }} />
                            {!same && (
                              <>
                                <span className="text-slate-400 mx-1">/</span>
                                <MathText
                                  text={hiCell}
                                  className="font-devanagari"
                                  style={{ color: hiColor }}
                                />
                              </>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        // Otherwise (e.g. Match the Following with different English & Hindi text), render separate EN and HI tables
        return (
          <div key={`sep-${idx}`} className="space-y-1.5">
            {renderSingleTable(enT, enColor, `en-${idx}`)}
            {renderSingleTable(hiT, hiColor, `hi-${idx}`, true)}
          </div>
        );
      })}
    </div>
  );
};

export const PdfPreview: React.FC<PdfPreviewProps> = ({ chapters, config }) => {
  const totalQuestions = chapters.reduce((sum, c) => sum + c.questions.length, 0);
  const { colors, cover, watermark, footerLinks } = config;

  const scaleClasses =
    config.fontSizeScale === 'compact'
      ? { q: 'text-[11.5px] leading-[1.42]', opt: 'text-[11px] leading-[1.35]', sol: 'text-[10.5px]' }
      : config.fontSizeScale === 'large'
      ? { q: 'text-[14px] leading-[1.55]', opt: 'text-[13px] leading-[1.45]', sol: 'text-[12.5px]' }
      : { q: 'text-[12.5px] leading-[1.48]', opt: 'text-[12px] leading-[1.4]', sol: 'text-[11.5px]' };

  return (
    <div id="pdf-print-root" className="relative bg-white text-slate-900 font-sans">
      {/* Repeating Watermark Layer (Fixed across all printed pages + centered in preview) */}
      {watermark.enabled && (
        <div
          aria-hidden="true"
          className="pdf-watermark pointer-events-none select-none flex items-center justify-center"
          style={{ opacity: watermark.opacity }}
        >
          {watermark.type === 'image' && watermark.imageDataUrl ? (
            <img
              src={watermark.imageDataUrl}
              alt=""
              style={{
                width: `${watermark.fontSize * 4}px`,
                transform: `rotate(${watermark.angle}deg)`,
                maxWidth: '75%',
              }}
            />
          ) : (
            <div
              className="font-black tracking-wider whitespace-nowrap"
              style={{
                color: watermark.color,
                fontSize: `${watermark.fontSize}px`,
                transform: `rotate(${watermark.angle}deg)`,
              }}
            >
              {watermark.text}
            </div>
          )}
        </div>
      )}

      {/* ==================== PAGE 1: COVER PAGE ==================== */}
      {cover.mode === 'image' && cover.customImageDataUrl && (
        <section className="pdf-cover-page pdf-page-break relative w-full min-h-[297mm] flex items-center justify-center bg-white overflow-hidden">
          <img
            src={cover.customImageDataUrl}
            alt="Cover Page"
            className="w-full h-[297mm] object-cover"
          />
        </section>
      )}

      {cover.mode === 'designed' && (
        <section
          className="pdf-cover-page pdf-page-break relative w-full min-h-[296mm] flex flex-col justify-between p-12 overflow-hidden"
          style={{
            background: `linear-gradient(145deg, ${cover.bgPrimary} 0%, ${cover.bgSecondary} 100%)`,
            color: cover.textColor,
          }}
        >
          {/* Decorative Math/Academic Background Circles */}
          <div
            className="absolute -right-24 -top-24 w-80 h-80 rounded-full opacity-15 pointer-events-none"
            style={{ backgroundColor: cover.accentColor }}
          />
          <div
            className="absolute -left-20 bottom-20 w-64 h-64 rounded-full opacity-10 pointer-events-none"
            style={{ backgroundColor: cover.accentColor }}
          />

          {/* Top Brand Bar */}
          <div className="relative z-10 flex items-center justify-between border-b border-white/20 pb-5">
            <div>
              <div className="text-2xl font-black tracking-tight">{cover.brandName}</div>
              <div className="text-xs uppercase tracking-[0.2em] opacity-80">
                {cover.brandTagline}
              </div>
            </div>
            <div
              className="px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider"
              style={{ backgroundColor: cover.accentColor, color: '#0f172a' }}
            >
              {cover.badgeText}
            </div>
          </div>

          {/* Main Center Content */}
          <div className="relative z-10 my-auto py-10 space-y-6">
            <div
              className="inline-block px-4 py-1 rounded-md text-sm font-bold tracking-wide"
              style={{ backgroundColor: 'rgba(255,255,255,0.12)', border: `1px solid ${cover.accentColor}` }}
            >
              {cover.examTitle}
            </div>

            <h1 className="text-5xl font-black leading-[1.12] tracking-tight">
              {cover.bookTitle}
            </h1>

            <p className="text-lg opacity-85 max-w-xl leading-relaxed">{cover.subtitle}</p>

            {/* Stats Row */}
            <div className="flex flex-wrap gap-4 pt-2">
              <div
                className="rounded-xl px-6 py-4 text-center min-w-[140px]"
                style={{ backgroundColor: cover.accentColor, color: '#0f172a' }}
              >
                <div className="text-3xl font-black">{totalQuestions}</div>
                <div className="text-xs font-bold uppercase tracking-wider">Questions</div>
              </div>
              <div className="rounded-xl px-6 py-4 text-center min-w-[140px] bg-white/10 border border-white/20">
                <div className="text-3xl font-black">{chapters.length}</div>
                <div className="text-xs font-bold uppercase tracking-wider opacity-85">
                  Topics / Chapters
                </div>
              </div>
              <div className="rounded-xl px-6 py-4 text-center min-w-[140px] bg-white/10 border border-white/20">
                <div className="text-3xl font-black">A अ</div>
                <div className="text-xs font-bold uppercase tracking-wider opacity-85">
                  Bilingual Edition
                </div>
              </div>
            </div>

            {/* Highlights Grid */}
            {cover.highlights.length > 0 && (
              <div className="grid grid-cols-2 gap-3 pt-4 max-w-xl">
                {cover.highlights.map((h, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 rounded-lg bg-white/10 px-3.5 py-2.5 text-sm font-semibold"
                  >
                    <CheckCircle2
                      className="w-4 h-4 shrink-0"
                      style={{ color: cover.accentColor }}
                    />
                    <span>{h}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Author Bar */}
          <div className="relative z-10 flex items-center justify-between border-t border-white/20 pt-5">
            <div className="text-lg font-extrabold tracking-wide">{cover.authorLine}</div>
            <div className="text-xs opacity-75">
              {config.includeSolutions ? 'With Detailed Solutions' : 'Questions & Inline Answer Key'}
            </div>
          </div>
        </section>
      )}

      {/* ==================== MAIN CONTENT WRAPPER (WITH REPEATING FOOTER TABLE) ==================== */}
      <table className="w-full border-collapse pdf-layout-table">
        <tbody>
          <tr>
            <td className="align-top p-0">
              {/* ==================== TABLE OF CONTENTS (INDEX) ==================== */}
              {config.includeToc && (
                <section
                  id="pdf-toc"
                  className="pdf-page-break px-7 pt-6 pb-8 relative z-10"
                >
                  {/* Top Title Banner */}
                  <div
                    className="rounded-xl p-5 mb-5 text-center"
                    style={{
                      backgroundColor: colors.tocHeaderBg,
                      color: colors.tocHeaderText,
                    }}
                  >
                    <h2 className="text-xl font-extrabold tracking-tight">{config.docTitle}</h2>
                    <p className="text-xs opacity-90 mt-1">{config.docSubtitle}</p>
                    <div className="flex items-center justify-center gap-3 mt-3 text-[11px] font-bold">
                      <span className="bg-white/20 px-3 py-1 rounded-full">
                        {chapters.length} Topics
                      </span>
                      <span className="bg-white/20 px-3 py-1 rounded-full">
                        {totalQuestions} Questions
                      </span>
                      <span className="bg-white/20 px-3 py-1 rounded-full">
                        Complete Bilingual (EN + HI)
                      </span>
                    </div>
                  </div>

                  <div className="mb-3 flex items-baseline justify-between">
                    <h3 className="text-base font-extrabold text-slate-800">{config.tocHeading}</h3>
                    <span className="text-[11px] text-slate-500">{config.tocNote}</span>
                  </div>

                  {/* Clickable Index Table */}
                  <table className="w-full border-collapse text-xs overflow-hidden rounded-lg border border-slate-300">
                    <thead>
                      <tr
                        style={{
                          backgroundColor: colors.tocHeaderBg,
                          color: colors.tocHeaderText,
                        }}
                      >
                        <th className="py-2 px-3 text-left w-14 font-bold border-b border-slate-300">
                          S. No.
                        </th>
                        <th className="py-2 px-3 text-left font-bold border-b border-slate-300">
                          Topic / Chapter
                        </th>
                        <th className="py-2 px-3 text-center w-24 font-bold border-b border-slate-300">
                          Questions
                        </th>
                        <th className="py-2 px-3 text-right w-28 font-bold border-b border-slate-300">
                          Go To
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {chapters.map((chap, idx) => (
                        <tr
                          key={chap.id}
                          className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/80'}
                        >
                          <td className="py-2 px-3 font-bold text-slate-600 border-b border-slate-200">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-800 border-b border-slate-200">
                            {chap.title}
                          </td>
                          <td className="py-2 px-3 text-center font-bold text-slate-700 border-b border-slate-200">
                            {chap.questions.length}
                          </td>
                          <td className="py-2 px-3 text-right border-b border-slate-200">
                            <a
                              href={`#chapter-${chap.id}`}
                              className="font-bold hover:underline inline-flex items-center gap-0.5"
                              style={{ color: colors.tocLinkColor }}
                            >
                              Click Here &gt;
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}

              {/* ==================== CHAPTERS & BILINGUAL QUESTIONS ==================== */}
              {chapters.map((chap, chapIdx) => (
                <section
                  key={chap.id}
                  id={`chapter-${chap.id}`}
                  className={`px-7 pt-5 pb-6 relative z-10 ${chapIdx > 0 ? 'pdf-page-break-before' : ''}`}
                >
                  {/* Chapter Banner */}
                  <div
                    className="rounded-lg px-4 py-2.5 mb-4 flex items-center justify-between"
                    style={{
                      backgroundColor: colors.chapterHeaderBg,
                      color: colors.chapterHeaderText,
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-black bg-white/20 px-2 py-0.5 rounded">
                        CH {chapIdx + 1}
                      </span>
                      <h2 className="text-base font-extrabold tracking-tight">{chap.title}</h2>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
                        {chap.questions.length} Questions
                      </span>
                      {config.includeToc && config.showBackToIndex && (
                        <a
                          href="#pdf-toc"
                          className="text-[11px] font-bold underline opacity-90 hover:opacity-100"
                          style={{ color: colors.chapterHeaderText }}
                        >
                          ↑ Index
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Questions List */}
                  <div className="space-y-3.5">
                    {chap.questions.map((q) => {
                      const optEntries = (['A', 'B', 'C', 'D'] as const).map((k) => ({
                        key: k,
                        display: formatBilingualOption(q.options[k], config.optionSeparator),
                        imageDataUrl: q.options[k].imageDataUrl,
                      }));
                      const hasLongOption = optEntries.some((o) => o.display.length > 42);

                      const hasPassage = Boolean(
                        q.passageTitle || q.passageEn || q.passageHi || q.passageImageDataUrl
                      );

                      return (
                        <React.Fragment key={q.id}>
                          {/* Passage / Comprehension / Cloze Test / Puzzle / DI Card */}
                          {hasPassage && (
                            <div
                              className="pdf-passage-card rounded-lg border overflow-hidden mb-3"
                              style={{
                                backgroundColor: colors.passageBg || '#f8fafc',
                                borderColor: colors.passageBorder || '#c7d2fe',
                              }}
                            >
                              {q.passageTitle && (
                                <div
                                  className="pdf-passage-header px-3.5 py-1.5 text-[11.5px] font-extrabold border-b"
                                  style={{
                                    backgroundColor: colors.passageHeaderBg || '#e0e7ff',
                                    color: colors.passageHeaderText || '#1e3a8a',
                                    borderColor: colors.passageBorder || '#c7d2fe',
                                  }}
                                >
                                  <MathText text={q.passageTitle} />
                                </div>
                              )}
                              <div className="px-3.5 py-2.5 space-y-2">
                                {(q.passageImages?.length
                                  ? q.passageImages
                                  : q.passageImageDataUrl
                                  ? [q.passageImageDataUrl]
                                  : []
                                ).map((imgSrc, imgIdx) => (
                                  <div key={imgIdx} className="flex justify-center py-1">
                                    <img
                                      src={imgSrc}
                                      alt={`Diagram ${imgIdx + 1}`}
                                      className="max-h-[260px] max-w-full object-contain rounded border border-slate-200 bg-white"
                                    />
                                  </div>
                                ))}
                                {q.passageEn && (
                                  <div
                                    className={`${scaleClasses.q} whitespace-pre-line text-justify`}
                                    style={{ color: colors.passageEnText || '#1e293b' }}
                                  >
                                    <MathText text={q.passageEn} />
                                  </div>
                                )}
                                {q.passageHi && (
                                  <div
                                    className={`${scaleClasses.q} font-devanagari whitespace-pre-line text-justify ${
                                      q.passageEn ? 'pt-1.5 border-t border-slate-200/80' : ''
                                    }`}
                                    style={{ color: colors.passageHiText || '#1d4ed8' }}
                                  >
                                    <MathText text={q.passageHi} />
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          <article
                            className="pdf-question-card pb-3"
                            style={{
                              borderBottom:
                                (config.questionSeparator || 'dotted') === 'none'
                                  ? 'none'
                                  : `1.5px ${config.questionSeparator || 'dotted'} ${
                                      colors.questionSeparatorColor || '#94a3b8'
                                    }`,
                            }}
                          >

                          {/* English Question */}
                          {q.enText && (
                            <div className={`${scaleClasses.q} font-medium flex gap-1.5`}>
                              <span
                                className="font-extrabold shrink-0"
                                style={{ color: colors.questionNumber }}
                              >
                                {q.number}.
                              </span>
                              <MathText
                                text={q.enText}
                                className="whitespace-pre-line"
                                style={{ color: colors.englishQuestion }}
                              />
                            </div>
                          )}

                          {/* Hindi Question */}
                          {q.hiText && (
                            <div
                              className={`${scaleClasses.q} font-devanagari mt-0.5 flex gap-1.5 ${
                                q.enText ? 'pl-4' : ''
                              }`}
                            >
                              {!q.enText && (
                                <span
                                  className="font-extrabold shrink-0"
                                  style={{ color: colors.questionNumber }}
                                >
                                  {q.number}.
                                </span>
                              )}
                              <MathText
                                text={q.hiText}
                                className="whitespace-pre-line"
                                style={{ color: colors.hindiQuestion }}
                              />
                            </div>
                          )}

                          {/* Ordered Labeled Figure Blocks (e.g., Figure(X) / आकृति (X) -> Img 1, Alternative figures / विकल्प आकृतियाँ -> Img 2) */}
                          {q.mediaBlocks && q.mediaBlocks.length > 0 ? (
                            <div className="my-2 pl-4 space-y-2.5">
                              {q.mediaBlocks.map((blk, bIdx) => (
                                <div key={bIdx} className="space-y-1">
                                  {(blk.labelEn || blk.labelHi) && (
                                    <div className={`${scaleClasses.q} font-semibold`}>
                                      {blk.labelEn && (
                                        <MathText
                                          text={blk.labelEn}
                                          className="whitespace-pre-line"
                                          style={{ color: colors.englishQuestion }}
                                        />
                                      )}
                                      {blk.labelEn && blk.labelHi && (
                                        <span className="text-slate-400 mx-1.5">/</span>
                                      )}
                                      {blk.labelHi && (
                                        <MathText
                                          text={blk.labelHi}
                                          className="font-devanagari whitespace-pre-line"
                                          style={{ color: colors.hindiQuestion }}
                                        />
                                      )}
                                    </div>
                                  )}
                                  {blk.imageDataUrl && (
                                    <div>
                                      <img
                                        src={blk.imageDataUrl}
                                        alt={`Figure ${bIdx + 1}`}
                                        className="max-h-[220px] max-w-full object-contain rounded border border-slate-200 bg-white p-0.5"
                                      />
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (q.questionImages?.length
                              ? q.questionImages
                              : q.questionImageDataUrl
                              ? [q.questionImageDataUrl]
                              : []
                            ).length > 0 && (
                            <div className="my-2 pl-4 flex flex-wrap items-center gap-3">
                              {(q.questionImages?.length
                                ? q.questionImages
                                : q.questionImageDataUrl
                                ? [q.questionImageDataUrl]
                                : []
                              ).map((imgSrc, imgIdx) => (
                                <img
                                  key={imgIdx}
                                  src={imgSrc}
                                  alt={`Question Figure ${imgIdx + 1}`}
                                  className="max-h-[220px] max-w-full object-contain rounded border border-slate-200 bg-white p-0.5"
                                />
                              ))}
                            </div>
                          )}

                          {/* Structured Tables (Match the Following / DI Tables) */}
                          <QuestionTables
                            enTables={q.enTables}
                            hiTables={q.hiTables}
                            enColor={colors.englishQuestion}
                            hiColor={colors.hindiQuestion}
                          />

                          {/* Options + Inline Answer Key Row (Matches Reference PDF!) */}
                          <div className="mt-2 pl-4 flex items-start justify-between gap-3">
                            <div
                              className={`flex-1 grid gap-x-4 gap-y-1 ${
                                hasLongOption ? 'grid-cols-1' : 'grid-cols-2'
                              } ${scaleClasses.opt}`}
                            >
                              {optEntries.map((opt) => (
                                <div key={opt.key} className="flex items-start gap-1.5">
                                  <span
                                    className="font-bold shrink-0"
                                    style={{ color: colors.optionLabel }}
                                  >
                                    ({opt.key})
                                  </span>
                                  <div className="flex flex-col gap-1">
                                    {opt.imageDataUrl && (
                                      <img
                                        src={opt.imageDataUrl}
                                        alt={`Option ${opt.key}`}
                                        className="max-h-[95px] max-w-[180px] object-contain rounded border border-slate-200 bg-white p-0.5"
                                      />
                                    )}
                                    {opt.display && (
                                      <MathText
                                        text={opt.display}
                                        style={{ color: colors.optionsText }}
                                      />
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>

                            {/* Right Side Inline Answer Key & Shift Tag */}
                            {(q.correctAns || (config.showExamTag && q.examTag)) && (
                              <div className="shrink-0 flex flex-col items-end gap-1 min-w-[98px]">
                                {q.correctAns && (
                                  <span
                                    className="px-2.5 py-0.5 rounded text-[11px] font-extrabold border whitespace-nowrap"
                                    style={{
                                      backgroundColor: colors.answerBadgeBg,
                                      color: colors.answerBadgeText,
                                      borderColor: colors.answerBadgeBorder,
                                    }}
                                  >
                                    Correct Ans: {q.correctAns}
                                  </span>
                                )}
                                {config.showExamTag && q.examTag && (
                                  <span
                                    className="text-[9.5px] font-semibold text-right leading-tight"
                                    style={{ color: colors.examTagColor }}
                                  >
                                    {q.examTag}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Optional Solution Block */}
                          {config.includeSolutions && (q.solutionEn || q.solutionHi) && (
                            <div
                              className={`mt-2 ml-4 rounded-md px-3 py-2 border ${scaleClasses.sol} space-y-1`}
                              style={{
                                backgroundColor: colors.solutionBg,
                                color: colors.solutionText,
                                borderColor: colors.solutionBorder,
                              }}
                            >
                              <div className="font-extrabold uppercase tracking-wider text-[10px] opacity-75">
                                Solution
                              </div>
                              {q.solutionEn && (
                                <div>
                                  <MathText text={q.solutionEn} />
                                </div>
                              )}
                              {q.solutionHi && (
                                <div className="font-devanagari">
                                  <MathText text={q.solutionHi} />
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </section>
              ))}
            </td>
          </tr>
        </tbody>

        {/* ==================== REPEATING CLICKABLE FOOTER (EVERY PRINTED PAGE) ==================== */}
        {footerLinks.length > 0 && (
          <tfoot className="pdf-repeating-footer">
            <tr>
              <td className="pt-3">
                <div
                  className="px-6 py-2.5 border-t border-slate-300 flex flex-wrap items-center justify-between gap-3 text-[11px]"
                  style={{
                    backgroundColor: colors.footerBg,
                    color: colors.footerText,
                  }}
                >
                  <div className="flex flex-wrap items-center gap-5">
                    {footerLinks.map((fl) => (
                      <a
                        key={fl.id}
                        href={fl.url || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 hover:underline"
                        style={{ color: colors.footerLinkColor }}
                      >
                        <FooterIcon icon={fl.icon} color={colors.footerLinkColor} />
                        <span className="leading-tight">
                          <span className="font-bold block text-[10.5px]">{fl.label}</span>
                          {fl.sublabel && (
                            <span
                              className="block text-[9.5px] opacity-80"
                              style={{ color: colors.footerText }}
                            >
                              {fl.sublabel}
                            </span>
                          )}
                        </span>
                      </a>
                    ))}
                  </div>
                  <div className="text-[10px] font-bold opacity-75">{cover.brandName}</div>
                </div>
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
};
