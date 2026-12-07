import {
  Protocol,
  ProtocolSection,
  Department,
  Specialty,
  Drug,
  Guideline,
  SearchMatchResult,
  DrugSearchResult,
  GuidelineSearchResult,
  SpecialtySearchResult,
  DepartmentSearchResult,
  SearchResultsGroup,
} from '../types';
import { htmlToPlainText } from '../utils/sanitize';

// Simple Levenshtein distance for fuzzy matching
function levenshteinDistance(s1: string, s2: string): number {
  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1, // deletion
        dp[i][j - 1] + 1, // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
    }
  }
  return dp[m][n];
}

// Extract full text from section content regardless of type
export function extractSectionText(content: any): string {
  if (!content) return '';
  if (typeof content === 'string') return htmlToPlainText(content);
  if (Array.isArray(content)) {
    return content
      .map((item) => (typeof item === 'string' ? htmlToPlainText(item) : JSON.stringify(item)))
      .join(' ');
  }
  if (typeof content === 'object') {
    // Table
    const headers = Array.isArray(content.headers) ? content.headers.join(' ') : '';
    const rows = Array.isArray(content.rows)
      ? content.rows.map((r: any) => (Array.isArray(r) ? r.join(' ') : '')).join(' ')
      : '';
    return `${headers} ${rows}`;
  }
  return String(content);
}

// Extract all searchable text from a protocol section including checklistItems and algorithmSteps
export function extractFullSectionText(section: ProtocolSection): string {
  const parts: string[] = [];

  const contentText = extractSectionText(section.content);
  if (contentText.trim()) parts.push(contentText.trim());

  if (section.checklistItems && section.checklistItems.length > 0) {
    const checklistText = section.checklistItems
      .map((item) => [item.text, item.note].filter(Boolean).join(' '))
      .filter(Boolean)
      .join(' · ');
    if (checklistText) parts.push(checklistText);
  }

  if (section.algorithmSteps && section.algorithmSteps.length > 0) {
    const algoText = section.algorithmSteps
      .map((step) => [step.title, step.criteria, step.action, step.branch].filter(Boolean).join(' '))
      .filter(Boolean)
      .join(' · ');
    if (algoText) parts.push(algoText);
  }

  return parts.join(' ').trim();
}

// Extract a concise snippet containing the matching query
function createSnippet(text: string, query: string, maxLength = 130): string {
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase().trim();
  const index = lowerText.indexOf(lowerQuery);

  if (index === -1) {
    return text.length > maxLength ? text.substring(0, maxLength).trim() + '...' : text;
  }

  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + lowerQuery.length + 70);
  let snippet = text.substring(start, end).trim();
  if (start > 0) snippet = '...' + snippet;
  if (end < text.length) snippet = snippet + '...';
  return snippet;
}

function fuzzyTokenMatch(text: string, query: string): { matched: boolean; dist: number; token: string } {
  const tokens = text
    .toLowerCase()
    .split(/[\s,./()\-:;]+/)
    .filter((t) => t.length >= 3);

  for (const token of tokens) {
    if (Math.abs(token.length - query.length) <= 2) {
      const dist = levenshteinDistance(token, query);
      if (dist <= (query.length >= 6 ? 2 : 1)) {
        return { matched: true, dist, token };
      }
    }
  }
  return { matched: false, dist: 99, token: '' };
}

export function searchProtocols(
  protocols: Protocol[],
  query: string,
  departmentId?: string,
  specialtyId?: string,
  departments: Department[] = [],
  specialties: Specialty[] = []
): SearchMatchResult[] {
  const trimmedQuery = query.trim().toLowerCase();
  const deptMap = new Map(departments.map((d) => [d.id, d.name.toLowerCase()]));
  const specMap = new Map(specialties.map((s) => [s.id, s.name.toLowerCase()]));

  // Filter first if department or specialty filter applied
  const candidateProtocols = protocols.filter((p) => {
    const pSpecId = p.specialtyId || p.categoryId;
    if (departmentId && p.departmentId !== departmentId) return false;
    if (specialtyId && pSpecId !== specialtyId) return false;
    return true;
  });

  if (!trimmedQuery) {
    return candidateProtocols.map((p) => ({
      protocol: p,
      score: 1,
      matchReasons: [],
    }));
  }

  const queryWords = trimmedQuery.split(/\s+/).filter(Boolean);
  const results: SearchMatchResult[] = [];

  for (const protocol of candidateProtocols) {
    let score = 0;
    const matchReasons: string[] = [];
    let bestSnippet = '';

    const lowerTitle = protocol.title.toLowerCase();
    const deptName = protocol.departmentId ? deptMap.get(protocol.departmentId) || '' : '';
    const pSpecId = protocol.specialtyId || protocol.categoryId;
    const specName = pSpecId ? specMap.get(pSpecId) || '' : '';

    // 1. Exact / Partial Title Match
    if (lowerTitle === trimmedQuery) {
      score += 1000;
      matchReasons.push('Exact Title');
    } else if (lowerTitle.startsWith(trimmedQuery)) {
      score += 650;
      matchReasons.push('Title Match');
      bestSnippet = protocol.title;
    } else if (lowerTitle.includes(trimmedQuery)) {
      score += 500;
      matchReasons.push('Title Match');
      bestSnippet = protocol.title;
    } else if (queryWords.length > 1 && queryWords.every((w) => lowerTitle.includes(w))) {
      score += 320;
      matchReasons.push('Title Keyword');
    }

    // 2. Synonyms Match
    if (protocol.synonyms && protocol.synonyms.length > 0) {
      for (const syn of protocol.synonyms) {
        const lowerSyn = syn.toLowerCase();
        if (lowerSyn === trimmedQuery) {
          score += 400;
          matchReasons.push(`Synonym: "${syn}"`);
          if (!bestSnippet) bestSnippet = `Synonym: ${syn}`;
        } else if (lowerSyn.includes(trimmedQuery)) {
          score += 250;
          matchReasons.push(`Synonym: "${syn}"`);
          if (!bestSnippet) bestSnippet = `Synonym: ${syn}`;
        } else if (queryWords.length > 1 && queryWords.every((w) => lowerSyn.includes(w))) {
          score += 200;
          matchReasons.push(`Synonym: "${syn}"`);
          if (!bestSnippet) bestSnippet = `Synonym: ${syn}`;
        }
      }
    }

    // 3. Keywords Match
    if (protocol.keywords && protocol.keywords.length > 0) {
      for (const kw of protocol.keywords) {
        const lowerKw = kw.toLowerCase();
        if (lowerKw === trimmedQuery) {
          score += 220;
          matchReasons.push(`Keyword: "${kw}"`);
        } else if (lowerKw.includes(trimmedQuery)) {
          score += 150;
          matchReasons.push(`Keyword: "${kw}"`);
        }
      }
    }

    // 4. Department & Specialty Match
    if (deptName && (deptName === trimmedQuery || deptName.includes(trimmedQuery))) {
      score += 120;
      matchReasons.push(`Department: ${departments.find((d) => d.id === protocol.departmentId)?.name}`);
    }
    if (specName && (specName === trimmedQuery || specName.includes(trimmedQuery))) {
      score += 120;
      matchReasons.push(`Specialty: ${specialties.find((s) => s.id === pSpecId)?.name}`);
    }

    // 5. Section Titles and Full Content (including Checklist Items)
    const protocolFullTextParts: string[] = [
      protocol.title,
      deptName,
      specName,
      ...(protocol.synonyms || []),
      ...(protocol.keywords || []),
    ];

    if (protocol.sections && protocol.sections.length > 0) {
      for (const section of protocol.sections) {
        const lowerSecTitle = section.title.toLowerCase();
        if (lowerSecTitle.includes(trimmedQuery)) {
          score += 110;
          matchReasons.push(`Section: ${section.title}`);
        }

        const secText = extractFullSectionText(section);
        const lowerSecText = secText.toLowerCase();
        if (lowerSecText) {
          protocolFullTextParts.push(lowerSecTitle, lowerSecText);
        }

        if (lowerSecText.includes(trimmedQuery)) {
          score += 85;
          if (!matchReasons.includes(`In: ${section.title}`)) {
            matchReasons.push(`In: ${section.title}`);
          }
          if (!bestSnippet) {
            bestSnippet = `${section.title}: ${createSnippet(secText, trimmedQuery)}`;
          }
        } else if (queryWords.length > 1) {
          const matchCount = queryWords.filter((w) => lowerSecText.includes(w) || lowerSecTitle.includes(w)).length;
          if (matchCount === queryWords.length) {
            score += 65;
            if (!matchReasons.includes(`In: ${section.title}`)) {
              matchReasons.push(`In: ${section.title}`);
            }
            if (!bestSnippet) {
              bestSnippet = `${section.title}: ${createSnippet(secText || section.title, queryWords[0])}`;
            }
          }
        }
      }
    }

    // 6. Cross-field multi-word match (e.g. "cardiology chest pain" where "cardiology" is dept and "chest pain" is in sections/title)
    if (score === 0 && queryWords.length > 1) {
      const combined = protocolFullTextParts.join(' ').toLowerCase();
      if (queryWords.every((w) => combined.includes(w))) {
        score += 90;
        matchReasons.push('Multi-field Match');
      }
    }

    // 7. Typo Tolerance (Fuzzy match if no exact hits and query >= 4 chars)
    if (score === 0 && trimmedQuery.length >= 4) {
      const titleFuzzy = fuzzyTokenMatch(lowerTitle, trimmedQuery);
      if (titleFuzzy.matched) {
        score += 70 - titleFuzzy.dist * 20;
        matchReasons.push(`Similar to "${titleFuzzy.token}"`);
        bestSnippet = protocol.title;
      }

      if (score === 0 && protocol.synonyms) {
        for (const syn of protocol.synonyms) {
          const synFuzzy = fuzzyTokenMatch(syn, trimmedQuery);
          if (synFuzzy.matched) {
            score += 55 - synFuzzy.dist * 15;
            matchReasons.push(`Similar to "${syn}"`);
            bestSnippet = `Synonym: ${syn}`;
            break;
          }
        }
      }

      if (score === 0 && protocol.keywords) {
        for (const kw of protocol.keywords) {
          const kwFuzzy = fuzzyTokenMatch(kw, trimmedQuery);
          if (kwFuzzy.matched) {
            score += 45 - kwFuzzy.dist * 15;
            matchReasons.push(`Similar to "${kw}"`);
            bestSnippet = `Keyword: ${kw}`;
            break;
          }
        }
      }
    }

    if (score > 0) {
      results.push({
        protocol,
        score,
        matchReasons: Array.from(new Set(matchReasons)),
        snippet: bestSnippet,
      });
    }
  }

  // Sort by score descending, then by title
  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.protocol.title.localeCompare(b.protocol.title);
  });
}

function normalizeClinicalText(str: string): string {
  return str.toLowerCase().replace(/[/.-]+/g, '').replace(/\s+/g, ' ').trim();
}

export function searchDrugs(drugs: Drug[], query: string): DrugSearchResult[] {
  const trimmedQuery = query.trim().toLowerCase();
  if (!trimmedQuery) {
    return [...drugs]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((drug) => ({
        drug,
        score: 1,
        matchReasons: [],
      }));
  }

  const queryWords = trimmedQuery.split(/\s+/).filter(Boolean);
  const normalizedQuery = normalizeClinicalText(trimmedQuery);
  const normalizedWords = normalizedQuery.split(/\s+/).filter(Boolean);
  const results: DrugSearchResult[] = [];

  for (const drug of drugs) {
    let score = 0;
    const matchReasons: string[] = [];
    let bestSnippet = '';

    const lowerName = drug.name.toLowerCase();
    const normalizedName = normalizeClinicalText(drug.name);
    const lowerClass = (drug.therapeuticClass || '').toLowerCase();
    const lowerIndication = (drug.indication || '').toLowerCase();
    const lowerContra = (drug.contraindication || '').toLowerCase();
    const lowerSideEffects = (drug.sideEffects || '').toLowerCase();
    const lowerLegacyPrice = (drug.price || '').toLowerCase();

    // 1. Drug Generic Name
    if (lowerName === trimmedQuery || normalizedName === normalizedQuery) {
      score += 1000;
      matchReasons.push('Exact Drug');
    } else if (
      lowerName.startsWith(trimmedQuery) ||
      (normalizedQuery && normalizedName.startsWith(normalizedQuery))
    ) {
      score += 650;
      matchReasons.push('Drug Name');
    } else if (
      lowerName.includes(trimmedQuery) ||
      (normalizedQuery && normalizedName.includes(normalizedQuery))
    ) {
      score += 500;
      matchReasons.push('Drug Name');
    } else if (
      queryWords.length > 1 &&
      (queryWords.every((w) => lowerName.includes(w)) ||
        normalizedWords.every((w) => normalizedName.includes(w)))
    ) {
      score += 320;
      matchReasons.push('Drug Name');
    }

    // 2. Brand Names & Prices
    if (drug.brandPrices && drug.brandPrices.length > 0) {
      for (const bp of drug.brandPrices) {
        const lowerBrand = (bp.brandName || '').toLowerCase();
        const lowerPrice = (bp.price || '').toLowerCase();
        if (lowerBrand === trimmedQuery) {
          score += 550;
          matchReasons.push(`Brand: ${bp.brandName}`);
          if (!bestSnippet) bestSnippet = `${bp.brandName}${bp.price ? ` — ${bp.price}` : ''}`;
        } else if (lowerBrand.includes(trimmedQuery)) {
          score += 350;
          matchReasons.push(`Brand: ${bp.brandName}`);
          if (!bestSnippet) bestSnippet = `${bp.brandName}${bp.price ? ` — ${bp.price}` : ''}`;
        } else if (lowerPrice && lowerPrice.includes(trimmedQuery)) {
          score += 120;
          matchReasons.push(`Price: ${bp.price}`);
          if (!bestSnippet) bestSnippet = [bp.brandName, bp.price].filter(Boolean).join(' — ');
        }
      }
    } else if (lowerLegacyPrice.includes(trimmedQuery)) {
      score += 120;
      matchReasons.push('Brand / Price');
      if (!bestSnippet) bestSnippet = drug.price || '';
    }

    // 3. Therapeutic Class
    if (lowerClass) {
      if (lowerClass === trimmedQuery) {
        score += 350;
        matchReasons.push(`Class: ${drug.therapeuticClass}`);
      } else if (lowerClass.includes(trimmedQuery)) {
        score += 220;
        matchReasons.push(`Class: ${drug.therapeuticClass}`);
      } else if (queryWords.length > 1 && queryWords.every((w) => lowerClass.includes(w))) {
        score += 180;
        matchReasons.push(`Class: ${drug.therapeuticClass}`);
      }
    }

    // 4. Formulations (type, strength, dose, route, frequency & combined line)
    const formulationStrings: string[] = [];
    for (const form of drug.formulations || []) {
      const fullLine = [form.type, drug.name, form.strength, form.dose, form.route, form.frequency]
        .filter(Boolean)
        .join(' ');
      const shortLabel = [form.type, form.strength].filter(Boolean).join(' ');
      formulationStrings.push(fullLine);
      const lowerFull = fullLine.toLowerCase();
      const normalizedFull = normalizeClinicalText(fullLine);

      if (
        (form.type || '').toLowerCase().includes(trimmedQuery) ||
        (form.strength || '').toLowerCase().includes(trimmedQuery) ||
        (form.route || '').toLowerCase().includes(trimmedQuery) ||
        (normalizedQuery &&
          (normalizeClinicalText(form.route || '').includes(normalizedQuery) ||
            normalizeClinicalText(form.type || '').includes(normalizedQuery))) ||
        (form.frequency || '').toLowerCase().includes(trimmedQuery) ||
        (form.dose || '').toLowerCase().includes(trimmedQuery) ||
        lowerFull.includes(trimmedQuery) ||
        (normalizedQuery && normalizedFull.includes(normalizedQuery)) ||
        (queryWords.length > 1 &&
          (queryWords.every((w) => lowerFull.includes(w)) ||
            (normalizedWords.length > 0 &&
              normalizedWords.every((w) => normalizedFull.includes(w)))))
      ) {
        score += 180;
        matchReasons.push(`Formulation: ${shortLabel || form.type || ''}`);
        if (!bestSnippet) {
          bestSnippet = [shortLabel, form.dose, form.route, form.frequency].filter(Boolean).join(' · ');
        }
      }
    }

    // 5. Clinical fields: Indication, Contraindication, Side Effects
    if (
      lowerIndication.includes(trimmedQuery) ||
      (queryWords.length > 1 && queryWords.every((w) => lowerIndication.includes(w)))
    ) {
      score += 160;
      matchReasons.push('Indication');
      if (!bestSnippet && drug.indication) {
        bestSnippet = `Indication: ${createSnippet(drug.indication, queryWords[0] || trimmedQuery)}`;
      }
    }

    if (
      lowerContra.includes(trimmedQuery) ||
      (queryWords.length > 1 && queryWords.every((w) => lowerContra.includes(w)))
    ) {
      score += 130;
      matchReasons.push('Contra-indication');
      if (!bestSnippet && drug.contraindication) {
        bestSnippet = `Contra-indication: ${createSnippet(drug.contraindication, queryWords[0] || trimmedQuery)}`;
      }
    }

    if (
      lowerSideEffects.includes(trimmedQuery) ||
      (queryWords.length > 1 && queryWords.every((w) => lowerSideEffects.includes(w)))
    ) {
      score += 110;
      matchReasons.push('Side Effects');
      if (!bestSnippet && drug.sideEffects) {
        bestSnippet = `Side Effects: ${createSnippet(drug.sideEffects, queryWords[0] || trimmedQuery)}`;
      }
    }

    // 6. Cross-field multi-word match (e.g. "ceftriaxone 1g iv" or "antibiotic meningitis")
    if (score === 0 && queryWords.length > 1) {
      const combined = [
        lowerName,
        lowerClass,
        lowerIndication,
        lowerContra,
        lowerSideEffects,
        lowerLegacyPrice,
        ...(drug.brandPrices || []).map((bp) => `${bp.brandName} ${bp.price}`.toLowerCase()),
        ...formulationStrings.map((s) => s.toLowerCase()),
      ].join(' ');
      const normalizedCombined = normalizeClinicalText(combined);
      if (
        queryWords.every((w) => combined.includes(w)) ||
        normalizedWords.every((w) => normalizedCombined.includes(w))
      ) {
        score += 100;
        matchReasons.push('Multi-field Match');
      }
    }

    // 7. Typo Tolerance
    if (score === 0 && trimmedQuery.length >= 4) {
      const nameFuzzy = fuzzyTokenMatch(lowerName, trimmedQuery);
      if (nameFuzzy.matched) {
        score += 75 - nameFuzzy.dist * 20;
        matchReasons.push(`Similar to "${nameFuzzy.token}"`);
      }

      if (score === 0 && drug.brandPrices) {
        for (const bp of drug.brandPrices) {
          const brandFuzzy = fuzzyTokenMatch(bp.brandName || '', trimmedQuery);
          if (brandFuzzy.matched) {
            score += 65 - brandFuzzy.dist * 15;
            matchReasons.push(`Similar brand "${bp.brandName}"`);
            break;
          }
        }
      }

      if (score === 0 && lowerClass) {
        const classFuzzy = fuzzyTokenMatch(lowerClass, trimmedQuery);
        if (classFuzzy.matched) {
          score += 50 - classFuzzy.dist * 15;
          matchReasons.push(`Similar class "${drug.therapeuticClass}"`);
        }
      }
    }

    if (score > 0) {
      results.push({
        drug,
        score,
        matchReasons: Array.from(new Set(matchReasons)),
        snippet: bestSnippet,
      });
    }
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.drug.name.localeCompare(b.drug.name);
  });
}

export function searchGuidelines(guidelines: Guideline[], query: string): GuidelineSearchResult[] {
  const trimmedQuery = query.trim().toLowerCase();
  if (!trimmedQuery) {
    return guidelines.map((guideline) => ({
      guideline,
      score: 1,
      matchReasons: [],
    }));
  }

  const queryWords = trimmedQuery.split(/\s+/).filter(Boolean);
  const results: GuidelineSearchResult[] = [];

  for (const guideline of guidelines) {
    let score = 0;
    const matchReasons: string[] = [];

    const lowerName = guideline.name.toLowerCase();
    const lowerUrl = (guideline.url || '').toLowerCase();
    const lowerPdfName = (guideline.pdfFileName || '').toLowerCase();
    const isPdf = guideline.sourceType === 'pdf' || Boolean(guideline.pdfFileId);
    const categoryDisplay =
      guideline.category === 'national'
        ? 'National'
        : guideline.category === 'local'
        ? 'Local'
        : 'International';
    const categoryLabel = `${categoryDisplay.toLowerCase()} guideline`;

    if (lowerName === trimmedQuery) {
      score += 900;
      matchReasons.push('Exact Name');
    } else if (lowerName.startsWith(trimmedQuery)) {
      score += 600;
      matchReasons.push('Guideline Name');
    } else if (lowerName.includes(trimmedQuery)) {
      score += 450;
      matchReasons.push('Guideline Name');
    } else if (queryWords.length > 1 && queryWords.every((w) => lowerName.includes(w))) {
      score += 300;
      matchReasons.push('Guideline Keyword');
    }

    if (categoryLabel.includes(trimmedQuery) || (queryWords.length > 0 && queryWords.every((w) => `${lowerName} ${categoryLabel}`.includes(w)))) {
      score += 180;
      matchReasons.push(categoryDisplay);
    }

    if (lowerUrl && lowerUrl.includes(trimmedQuery)) {
      score += 140;
      matchReasons.push('Source Link');
    }

    if (isPdf && (lowerPdfName.includes(trimmedQuery) || trimmedQuery === 'pdf')) {
      score += 140;
      matchReasons.push('PDF Document');
    }

    if (score === 0 && trimmedQuery.length >= 4) {
      const fuzzy = fuzzyTokenMatch(lowerName, trimmedQuery);
      if (fuzzy.matched) {
        score += 65 - fuzzy.dist * 15;
        matchReasons.push(`Similar to "${fuzzy.token}"`);
      }
    }

    if (score > 0) {
      results.push({
        guideline,
        score,
        matchReasons: Array.from(new Set(matchReasons)),
      });
    }
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.guideline.name.localeCompare(b.guideline.name);
  });
}



function searchAll(
  protocols: Protocol[],
  query: string,
  departments: Department[] = [],
  specialties: Specialty[] = [],
  departmentId?: string,
  specialtyId?: string,
  drugs: Drug[] = [],
  guidelines: Guideline[] = []
): SearchResultsGroup {
  const trimmedQuery = query.trim().toLowerCase();

  if (!trimmedQuery) {
    const protocolMatches = searchProtocols(protocols, '', departmentId, specialtyId, departments, specialties);
    return {
      specialties: [],
      departments: [],
      protocols: protocolMatches,
      drugs: [],
      guidelines: [],
    };
  }

  const queryWords = trimmedQuery.split(/\s+/).filter(Boolean);

  // 1. Match Specialties
  const matchedSpecialties: SpecialtySearchResult[] = [];
  for (const spec of specialties) {
    if (departmentId && spec.departmentId && spec.departmentId !== departmentId) continue;
    if (specialtyId && spec.id !== specialtyId) continue;

    const lowerSpecName = spec.name.toLowerCase();
    const isExact = lowerSpecName === trimmedQuery;
    const isPartial = lowerSpecName.includes(trimmedQuery);
    const allWordsMatch = queryWords.length > 1 && queryWords.every((w) => lowerSpecName.includes(w));

    let isMatch = isExact || isPartial || allWordsMatch;

    if (!isMatch && trimmedQuery.length >= 4) {
      const fuzzy = fuzzyTokenMatch(lowerSpecName, trimmedQuery);
      if (fuzzy.matched || levenshteinDistance(lowerSpecName, trimmedQuery) <= 2) {
        isMatch = true;
      }
    }

    if (isMatch) {
      const dept = departments.find((d) => d.id === spec.departmentId);
      const protocolCount = protocols.filter((p) => (p.specialtyId || p.categoryId) === spec.id).length;
      const res: SpecialtySearchResult = {
        specialty: spec,
        department: dept,
        protocolCount,
      };
      matchedSpecialties.push(res);
    }
  }

  // 2. Match Departments
  const matchedDepartments: DepartmentSearchResult[] = [];
  for (const dept of departments) {
    if (departmentId && dept.id !== departmentId) continue;

    const lowerDeptName = dept.name.toLowerCase();
    const isExact = lowerDeptName === trimmedQuery;
    const isPartial = lowerDeptName.includes(trimmedQuery);
    const allWordsMatch = queryWords.length > 1 && queryWords.every((w) => lowerDeptName.includes(w));

    let isMatch = isExact || isPartial || allWordsMatch;

    if (!isMatch && trimmedQuery.length >= 4) {
      const fuzzy = fuzzyTokenMatch(lowerDeptName, trimmedQuery);
      if (fuzzy.matched || levenshteinDistance(lowerDeptName, trimmedQuery) <= 2) {
        isMatch = true;
      }
    }

    if (isMatch) {
      const protocolCount = protocols.filter((p) => p.departmentId === dept.id).length;
      matchedDepartments.push({
        department: dept,
        protocolCount,
      });
    }
  }

  // 3. Match Protocols (includes full section/checklist/algorithm/specialty/department hits)
  const matchedProtocols = searchProtocols(protocols, query, departmentId, specialtyId, departments, specialties);

  // 4. Match Drugs (when not scoped strictly to a protocol-only dept/specialty filter)
  const matchedDrugs =
    !departmentId && !specialtyId && drugs.length > 0 ? searchDrugs(drugs, query) : [];

  // 5. Match Clinical Guidelines (when not scoped to a dept/specialty filter)
  const matchedGuidelines =
    !departmentId && !specialtyId && guidelines.length > 0 ? searchGuidelines(guidelines, query) : [];

  return {
    specialties: matchedSpecialties,
    departments: matchedDepartments,
    protocols: matchedProtocols,
    drugs: matchedDrugs,
    guidelines: matchedGuidelines,
  };
}

export function masterSearch(
  query: string,
  protocols: Protocol[],
  drugs: Drug[],
  departments: Department[],
  specialties: Specialty[],
  guidelines: Guideline[] = []
): SearchResultsGroup {
  return searchAll(protocols, query, departments, specialties, undefined, undefined, drugs, guidelines);
}
