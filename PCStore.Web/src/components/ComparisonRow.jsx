import { formatBuildPrice } from '../services/buildPricing';

// Only rank explicitly ordered measurements. Socket names and version labels contain digits too.
function comparableNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value.trim())) return null;
  return Number(value);
}

export default function ComparisonRow({ label, values, unit = '', isPrice = false, isBetter = 'none' }) {
  const numbers = values.map(comparableNumber);
  const available = numbers.filter((value) => value !== null);
  let best = null;
  if (new Set(available).size > 1) {
    if (isBetter === 'higher') best = Math.max(...available);
    if (isBetter === 'lower') best = Math.min(...available);
  }

  return (
    <tr>
      <th scope="row" className="bg-slate-50 p-3 text-left font-semibold text-slate-600">
        {label}
      </th>
      {values.map((value, index) => {
        const highlighted = best !== null && numbers[index] === best;
        const missing = value == null || value === '' || value === 'N/A';
        return (
          <td key={index} className={highlighted ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700'}>
            {missing ? '—' : isPrice ? formatBuildPrice(value) : String(value) + unit}
            {highlighted && (
              <small className="block text-[11px] font-semibold">
                {isBetter === 'higher' ? 'Cao nhất' : 'Thấp nhất'}
              </small>
            )}
          </td>
        );
      })}
    </tr>
  );
}
