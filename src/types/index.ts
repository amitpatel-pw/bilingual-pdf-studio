export interface BilingualOption {
  en: string;
  hi: string;
  imageDataUrl?: string;
}

export interface QuestionMediaBlock {
  labelEn?: string;
  labelHi?: string;
  imageDataUrl?: string;
}

export interface QuestionItem {
  id: string;
  number: number;
  // Optional Passage / Comprehension / Puzzle / Seating Arrangement / DI block shown ABOVE this question
  passageTitle?: string;
  passageEn?: string;
  passageHi?: string;
  passageImageDataUrl?: string;
  passageImages?: string[];
  // Optional diagram/graph images (1, 2, or more) for this specific question
  questionImageDataUrl?: string;
  questionImages?: string[];
  // Ordered labeled figure blocks (e.g., Figure(X) -> Img1, Alternative figures -> Img2)
  mediaBlocks?: QuestionMediaBlock[];
  // Optional structured tables (Match the Following, DI tables, etc.)
  enTables?: string[][][];
  hiTables?: string[][][];
  enText: string;
  hiText: string;
  options: {
    A: BilingualOption;
    B: BilingualOption;
    C: BilingualOption;
    D: BilingualOption;
  };
  correctAns: string; // 'A' | 'B' | 'C' | 'D' | ''
  examTag?: string;   // e.g., "23 Oct 2026 • Shift 1 • Right 42%"
  solutionEn?: string;
  solutionHi?: string;
}

export interface ChapterItem {
  id: string;
  title: string;
  subtitle?: string;
  questions: QuestionItem[];
}

export interface FooterLink {
  id: string;
  label: string;
  sublabel: string;
  url: string;
  icon: 'telegram' | 'youtube' | 'app' | 'globe' | 'instagram' | 'whatsapp';
}

export interface CoverConfig {
  mode: 'designed' | 'image' | 'none';
  customImageDataUrl: string;
  brandName: string;
  brandTagline: string;
  examTitle: string;
  bookTitle: string;
  subtitle: string;
  badgeText: string;
  authorLine: string;
  highlights: string[];
  bgPrimary: string;
  bgSecondary: string;
  accentColor: string;
  textColor: string;
}

export interface WatermarkConfig {
  enabled: boolean;
  type: 'text' | 'image';
  text: string;
  imageDataUrl: string;
  opacity: number; // 0.02 to 0.6
  color: string;
  fontSize: number;
  angle: number; // e.g., -35
}

export interface ThemeColors {
  englishQuestion: string;
  hindiQuestion: string;
  questionNumber: string;
  optionsText: string;
  optionLabel: string;
  answerBadgeBg: string;
  answerBadgeText: string;
  answerBadgeBorder: string;
  chapterHeaderBg: string;
  chapterHeaderText: string;
  tocHeaderBg: string;
  tocHeaderText: string;
  tocLinkColor: string;
  solutionBg: string;
  solutionText: string;
  solutionBorder: string;
  footerBg: string;
  footerText: string;
  footerLinkColor: string;
  examTagColor: string;
  passageHeaderBg: string;
  passageHeaderText: string;
  passageBg: string;
  passageBorder: string;
  passageEnText: string;
  passageHiText: string;
  questionSeparatorColor: string;
}

export interface DocumentConfig {
  docTitle: string;
  docSubtitle: string;
  tocHeading: string;
  tocNote: string;
  includeToc: boolean;
  includeSolutions: boolean;
  showExamTag: boolean;
  optionSeparator: '/' | 'parens';
  questionSeparator: 'dotted' | 'dashed' | 'solid' | 'none';
  fontSizeScale: 'compact' | 'standard' | 'large';
  showBackToIndex: boolean;
  cover: CoverConfig;
  watermark: WatermarkConfig;
  colors: ThemeColors;
  footerLinks: FooterLink[];
  geminiApiKey: string;
}
