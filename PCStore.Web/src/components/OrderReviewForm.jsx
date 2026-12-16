import { useId, useState } from 'react';
import { Star } from 'lucide-react';
import { getApiErrorMessage } from '../services/api';

const RATINGS = [1, 2, 3, 4, 5];

export default function OrderReviewForm({ onSubmit }) {
  const fieldId = useId();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async event => {
    event.preventDefault();
    if (!rating || saving) return;
    setSaving(true);
    setError('');
    try {
      await onSubmit(rating, comment.trim());
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, 'Không gửi được đánh giá.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <fieldset disabled={saving}>
        <legend className="mb-1 text-xs font-bold text-slate-800">Chọn số sao</legend>
        <div className="flex gap-1">
          {RATINGS.map(value => (
            <label key={value} className="cursor-pointer">
              <input className="peer sr-only" type="radio" name={fieldId} value={value} checked={rating === value} required onChange={() => setRating(value)} />
              <span className="block rounded-lg p-1.5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600">
                <span className="sr-only">{value} sao</span>
                <Star className={`h-6 w-6 ${value <= rating ? 'fill-amber-400 text-amber-500' : 'text-slate-400'}`} aria-hidden="true" />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-xs font-bold text-slate-800">
        Nhận xét (không bắt buộc)
        <textarea value={comment} onChange={event => setComment(event.target.value)} disabled={saving} maxLength={1000} rows={3}
          className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm font-normal text-slate-800 focus:border-brand-600" />
      </label>
      {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
      <button type="submit" disabled={!rating || saving} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-50">
        {saving ? 'Đang gửi…' : 'Gửi đánh giá'}
      </button>
    </form>
  );
}
