import { DrugFormulation, DrugFormulationType } from '../types';

export const DRUG_FORMULATION_TYPES: DrugFormulationType[] = [
  'Tab.',
  'Cap.',
  'Inj.',
  'Inf.',
  'Syp.',
  'Drops',
  'Cream',
  'Ointment',
  'Inhaler',
  'Supp.',
];

export const COMMON_ROUTES_BY_FORMULATION: Record<DrugFormulationType, string> = {
  'Tab.': 'P/O',
  'Cap.': 'P/O',
  'Inj.': 'I/V',
  'Inf.': 'I/V',
  'Syp.': 'P/O',
  'Drops': 'Topical',
  'Cream': 'Topical',
  'Ointment': 'Topical',
  'Inhaler': 'Inhalation',
  'Supp.': 'P/R',
};

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats Line 1 of a drug prescription:
 * e.g. "Inj. Ceftriaxone 1g"
 */
export function formatDrugHeaderLine(drugName: string, formulation: DrugFormulation): string {
  const parts = [
    formulation.type?.trim(),
    drugName?.trim(),
    formulation.strength?.trim(),
  ].filter(Boolean);
  return parts.join(' ');
}

/**
 * Formats Line 2 of a drug prescription (without leading indentation):
 * e.g. "1 vial I/V stat & BD"
 */
export function formatDrugDosageLine(formulation: DrugFormulation): string {
  const parts = [
    formulation.dose?.trim(),
    formulation.route?.trim(),
    formulation.frequency?.trim(),
  ].filter(Boolean);
  return parts.join(' ');
}

/**
 * Formats the complete 2-line drug prescription for plain-text copy / display:
 * Inj. Ceftriaxone 1g
 *     1 vial I/V stat & BD
 */
export function formatDrugPlainText(drugName: string, formulation: DrugFormulation): string {
  const header = formatDrugHeaderLine(drugName, formulation);
  const dosage = formatDrugDosageLine(formulation);
  if (!dosage) return header;
  return `${header}\n    ${dosage}`;
}

/**
 * Formats the complete 2-line drug prescription as clean rich-text HTML
 * for insertion into NotionEditor and rendering in ProtocolView.
 */
export function formatDrugHtml(drugName: string, formulation: DrugFormulation): string {
  const header = escapeHtmlText(formatDrugHeaderLine(drugName, formulation));
  const dosage = escapeHtmlText(formatDrugDosageLine(formulation));
  if (!dosage) {
    return `<p><strong>${header}</strong></p><p><br/></p>`;
  }
  return `<p><strong>${header}</strong><br/>&nbsp;&nbsp;&nbsp;&nbsp;${dosage}</p><p><br/></p>`;
}
