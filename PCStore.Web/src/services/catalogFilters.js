// Use the same query for initial loads and inventory refreshes. The PC builder
// must see every category even when the shop has a search or a category selected.
export function catalogQuery(tab, categoryType, searchTerm, sortBy) {
  return tab === 'builder'
    ? { categoryType: 'ALL', searchTerm: '', sortBy: 'default' }
    : { categoryType, searchTerm: searchTerm.trim(), sortBy };
}

function capacityLabel(gb, category) {
  if (!Number.isFinite(gb) || gb <= 0) return null;
  return category === 'SSD' && gb % 1000 === 0 ? (gb / 1000) + 'TB' : gb + 'GB';
}

export function productFacets(product) {
  const { categoryType, additionalSpecs: spec = {}, name = '' } = product;
  if (categoryType === 'Cooler') {
    const type = spec?.coolingType || name;
    const labels = [];
    if (/\bAIO\b|liquid|tản nhiệt nước/i.test(type)) labels.push('AIO');
    else if (/\bAir\b|tản nhiệt khí/i.test(type)) labels.push('Air');
    const size = Number(spec?.radiatorSizeMm ?? name.match(/\b(\d+)\s*mm\b/i)?.[1]);
    if (size > 0 && !labels.includes('Air')) labels.push(size + 'mm');
    return labels;
  }
  if (!['RAM', 'GPU', 'SSD'].includes(categoryType)) return [];
  // A 32 GB (2x16 GB) kit is sold as 32 GB, NOT as a 16 GB product.
  let gb = Number(categoryType === 'GPU' ? spec?.vramGb : spec?.capacityGb);
  if (!(gb > 0)) {
    // Older products may only have a display name. Prefer the explicit total.
    const match = name.match(/\b(?:(\d+)\s*[x×]\s*)?(\d+)\s*(GB|TB)\b/i);
    if (!match) return [];
    gb = Number(match[2]) * (match[3].toUpperCase() === 'TB' ? 1000 : 1);
    if (categoryType === 'RAM' && match[1]) gb *= Number(match[1]);
  }
  const label = capacityLabel(gb, categoryType);
  return label ? [label] : [];
}

export function facetOptions(products) {
  const weight = value => (parseFloat(value) || 0) * (value.endsWith('TB') ? 1000 : 1);
  return [...new Set(products.flatMap(productFacets))].sort((a, b) => weight(a) - weight(b));
}

export function normalizeProduct(product) {
  try {
    const specs = JSON.parse(product.additionalSpecsJson || '{}');
    return { ...product, additionalSpecs: specs && typeof specs === 'object' && !Array.isArray(specs) ? specs : {} };
  } catch {
    return { ...product, additionalSpecs: {} };
  }
}
