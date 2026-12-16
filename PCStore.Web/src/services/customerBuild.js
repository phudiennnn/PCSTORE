const positive = value => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
const normalized = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const normalizeSocket = value => normalized(value).replace(/\s+/g, '');
const ramStandards = value => normalized(value).match(/\bddr\d+\b/g) || [];

export function ramTypesMatch(supported, installed) {
  const boardTypes = ramStandards(supported);
  const ramTypes = ramStandards(installed);
  if (!boardTypes.length || !ramTypes.length) return null;
  return ramTypes.some(type => boardTypes.includes(type));
}

export function analyzeBuild(parts) {
  const { CPU: cpu, Mainboard: board, RAM: ram, GPU: gpu, PSU: psu, Case: chassis, Cooler: cooler } = parts;
  const errors = [];
  let checks = 0;
  const check = (compatible, message) => {
    checks += 1;
    if (!compatible) errors.push(message);
  };
  const cpuSocket = normalizeSocket(cpu?.socket);
  const boardSocket = normalizeSocket(board?.socket);
  if (cpuSocket && boardSocket) {
    check(cpuSocket === boardSocket, 'Socket CPU (' + cpu.socket + ') không khớp bo mạch chủ (' + board.socket + ').');
  }
  const ramMatches = ramTypesMatch(board?.ramType, ram?.ramType);
  if (ramMatches !== null) {
    check(ramMatches, 'Chuẩn RAM (' + ram.ramType + ') không khớp bo mạch chủ (' + board.ramType + ').');
  }
  const psuWatts = positive(psu?.additionalSpecs?.wattage) || positive(psu?.tdpWattage) || positive(psu?.recommendedPsu);
  const cpuWatts = positive(cpu?.tdpWattage);
  const gpuWatts = positive(gpu?.tdpWattage);
  const estimatedWatts = Object.values(parts).some(Boolean)
    ? cpuWatts + gpuWatts + (ram ? positive(ram.tdpWattage) || 10 : 0) + 50
    : 0;
  if (psuWatts && (cpuWatts || gpuWatts)) {
    check(psuWatts >= estimatedWatts, 'Công suất tiêu thụ ước tính (' + estimatedWatts + 'W) vượt công suất nguồn (' + psuWatts + 'W).');
  }
  const gpuLength = positive(gpu?.lengthMm ?? gpu?.additionalSpecs?.lengthMm);
  const gpuClearance = positive(chassis?.additionalSpecs?.maxGpuLengthMm);
  if (gpuLength && gpuClearance) {
    check(gpuLength <= gpuClearance, 'Card đồ họa dài ' + gpuLength + ' mm, vượt giới hạn ' + gpuClearance + ' mm của vỏ máy.');
  }
  const height = positive(cooler?.additionalSpecs?.heightMm);
  const heightClearance = positive(chassis?.additionalSpecs?.maxCpuCoolerHeightMm);
  if (height && heightClearance && /\bair\b/.test(normalized(cooler?.additionalSpecs?.coolingType))) {
    check(height <= heightClearance, 'Tản nhiệt khí cao ' + height + ' mm, vượt giới hạn ' + heightClearance + ' mm của vỏ máy.');
  }
  return { errors, checks, estimatedWatts, psuWatts };
}

export const getCompatibilityErrors = parts => analyzeBuild(parts).errors;

export function rankReplacementCandidates(part, products, isCompatible) {
  const price = positive(part?.price);
  if (!price) return [];
  return products.filter(product =>
    product.id !== part.id &&
    product.categoryType === part.categoryType &&
    positive(product.stockQuantity) &&
    positive(product.price) >= price * 0.8 &&
    positive(product.price) <= price * 1.2 &&
    isCompatible(product),
  ).sort((a, b) =>
    Math.abs(a.price - price) - Math.abs(b.price - price) || a.price - b.price || a.id - b.id,
  ).slice(0, 5);
}
