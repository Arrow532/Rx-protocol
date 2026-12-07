import {
  Drug,
  DrugBrandPrice,
  DrugFormulation,
  DrugFormulationType,
} from '../../types';
import { COMMON_ROUTES_BY_FORMULATION } from '../../utils/drugFormat';

export function createEmptyFormulation(
  type: DrugFormulationType = 'Tab.'
): DrugFormulation {
  return {
    id: `form-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    strength: '',
    dose: '',
    route: COMMON_ROUTES_BY_FORMULATION[type] || '',
    frequency: '',
  };
}

export function createEmptyBrandPrice(formulationId?: string): DrugBrandPrice {
  return {
    id: `bp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    brandName: '',
    price: '',
    ...(formulationId ? { formulationId } : {}),
  };
}

export function parseLegacyBrandPrices(legacyPrice?: string): DrugBrandPrice[] {
  const raw = (legacyPrice || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((chunk, idx) => {
      const trimmed = chunk.trim();
      if (!trimmed) return null;
      const sepMatch = trimmed.match(/^(.+?)\s*[—–-]\s*(.+)$/);
      if (sepMatch) {
        return {
          id: `bp-legacy-${Date.now()}-${idx}`,
          brandName: sepMatch[1].trim(),
          price: sepMatch[2].trim(),
        };
      }
      return {
        id: `bp-legacy-${Date.now()}-${idx}`,
        brandName: '',
        price: trimmed,
      };
    })
    .filter((bp): bp is DrugBrandPrice => Boolean(bp));
}

export function getFormulationLabel(form: DrugFormulation): string {
  return [form.type, form.strength].filter(Boolean).join(' ') || form.type;
}

export function getResolvedBrandPrices(drug: Drug): DrugBrandPrice[] {
  if (drug.brandPrices && drug.brandPrices.length > 0) {
    return drug.brandPrices.filter((bp) => bp.brandName?.trim() || bp.price?.trim());
  }
  return parseLegacyBrandPrices(drug.price);
}

export function getBrandsForActiveFormulation(
  drug: Drug,
  activeForm?: DrugFormulation
): DrugBrandPrice[] {
  const all = getResolvedBrandPrices(drug);
  if (!activeForm) return all;
  const validFormIds = new Set(drug.formulations.map((f) => f.id));
  const matched = all.filter((bp) => bp.formulationId === activeForm.id);
  const unlinked = all.filter(
    (bp) => !bp.formulationId || !validFormIds.has(bp.formulationId)
  );
  return [...matched, ...unlinked];
}
