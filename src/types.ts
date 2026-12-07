export type SectionType = 'text' | 'bullets' | 'numbered' | 'table' | 'warning' | 'checklist' | 'algorithm';

export interface TableContent {
  headers: string[];
  rows: string[][];
}

export interface ChecklistItem {
  id: string;
  text: string;
  note?: string;
  completed?: boolean;
}

export interface AlgorithmStep {
  id: string;
  stepNumber: number;
  title: string;
  criteria?: string;
  action: string;
  branch?: string;
  isUrgent?: boolean;
}

export interface ProtocolSection {
  id: string;
  title: string;
  type: SectionType;
  content: string | string[] | TableContent;
  order: number;
  checklistItems?: ChecklistItem[];
  algorithmSteps?: AlgorithmStep[];
  calloutType?: 'warning' | 'danger' | 'info' | 'pearl';
}

export interface Protocol {
  id: string;
  title: string;
  departmentId?: string;
  specialtyId?: string;
  categoryId?: string; // Kept for complete backward compatibility
  synonyms: string[];
  keywords: string[];
  sections: ProtocolSection[];
  createdAt: string;
  updatedAt: string;
  pinned?: boolean;
  version?: number;
  urgencyLevel?: 'emergency' | 'urgent' | 'routine';
}

export interface Department {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  order: number;
}

export interface Specialty {
  id: string;
  name: string;
  departmentId?: string;
  order: number;
}

export type AccentColor = 'blue' | 'emerald' | 'indigo' | 'rose' | 'teal' | 'amber' | 'slate' | 'violet';
export type AppTheme = 'light' | 'dark' | 'system';
export type ReadingFontSize = 'normal' | 'large';

export interface AppSettings {
  appName: string;
  appSubtitle: string;
  theme: AppTheme;
  accentColor: AccentColor;
  fontSize: ReadingFontSize;
}

export type DrugFormulationType =
  | 'Tab.'
  | 'Cap.'
  | 'Inj.'
  | 'Inf.'
  | 'Syp.'
  | 'Drops'
  | 'Cream'
  | 'Ointment'
  | 'Inhaler'
  | 'Supp.';

export interface DrugFormulation {
  id: string;
  type: DrugFormulationType;
  strength: string;
  dose: string;
  route: string;
  frequency: string;
}

export interface DrugBrandPrice {
  id: string;
  brandName: string;
  price: string;
  formulationId?: string;
}

export interface Drug {
  id: string;
  name: string;
  therapeuticClass: string;
  formulations: DrugFormulation[];
  brandPrices?: DrugBrandPrice[];
  price?: string;
  indication?: string;
  contraindication?: string;
  sideEffects?: string;
  createdAt: string;
  updatedAt: string;
}

export type GuidelineCategory = 'national' | 'international' | 'local';
export type GuidelineSourceType = 'link' | 'pdf';

export interface Guideline {
  id: string;
  name: string;
  sourceType?: GuidelineSourceType;
  url?: string;
  pdfFileId?: string;
  pdfFileName?: string;
  pdfFileSize?: number;
  pdfPageCount?: number;
  category: GuidelineCategory;
  createdAt: string;
  updatedAt: string;
}

export interface ProtocolSnippet {
  id: string;
  title: string;
  html: string;
  sourceProtocolTitle?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppDataExport {
  version: number;
  exportDate: string;
  settings: AppSettings;
  departments: Department[];
  specialties: Specialty[];
  categories?: Specialty[]; // For legacy import backward compatibility
  protocols: Protocol[];
  drugs?: Drug[];
  guidelines?: Guideline[];
  snippets?: ProtocolSnippet[];
  favorites: string[];
  recentlyViewed: string[];
}

export interface SearchMatchResult {
  protocol: Protocol;
  score: number;
  matchReasons: string[];
  snippet?: string;
}

export interface SpecialtySearchResult {
  specialty: Specialty;
  department?: Department;
  protocolCount: number;
}

export interface DepartmentSearchResult {
  department: Department;
  protocolCount: number;
}

export interface DrugSearchResult {
  drug: Drug;
  score: number;
  matchReasons: string[];
  snippet?: string;
}

export interface GuidelineSearchResult {
  guideline: Guideline;
  score: number;
  matchReasons: string[];
}

export interface SearchResultsGroup {
  specialties: SpecialtySearchResult[];
  departments: DepartmentSearchResult[];
  protocols: SearchMatchResult[];
  drugs?: DrugSearchResult[];
  guidelines?: GuidelineSearchResult[];
}

export type ActiveTab = 'home' | 'search' | 'drugs' | 'guidelines' | 'manage';
export type ManageSubTab = 'departments' | 'specialties' | 'settings';
