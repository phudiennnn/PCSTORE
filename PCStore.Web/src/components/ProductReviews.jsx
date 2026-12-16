import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { getApiErrorMessage, reviewService } from '../services/api';

function ReviewCard({ review }) {
  return (
    <article className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="wrap-anywhere text-slate-900">{review.userName || 'Khách hàng'}</strong>
        <time dateTime={review.createdAt} className="text-xs text-slate-500">
          {new Date(review.createdAt).toLocaleDateString('vi-VN')}
        </time>
      </div>
      <p className="flex items-center gap-1 text-xs font-bold text-amber-800">
        <Star className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />
        {review.rating}/5 sao
      </p>
      {review.comment && <p className="whitespace-pre-wrap wrap-anywhere text-slate-700">{review.comment}</p>}
      {review.imageUrl && <img className="max-h-36 max-w-full rounded-lg object-contain" src={review.imageUrl} alt="Ảnh đính kèm đánh giá" loading="lazy" />}
    </article>
  );
}

export default function ProductReviews({ productId, reviewId }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const reviews = reviewId
          ? [await reviewService.getReview(productId, reviewId)]
          : await reviewService.getReviews(productId);
        if (active) setResult({ reviews });
      } catch (error) {
        if (active) setResult({ error: getApiErrorMessage(error, 'Không tải được đánh giá.') });
      }
    };
    void load();
    return () => { active = false; };
  }, [productId, reviewId, attempt]);

  return (
    <section id={reviewId ? undefined : 'product-reviews'} className="space-y-3">
      <h3 className="text-sm font-black text-slate-900">{reviewId ? 'Đánh giá của bạn' : 'Đánh giá sản phẩm'}</h3>
      {!result && <p role="status" className="text-sm text-slate-600">Đang tải đánh giá…</p>}
      {result?.error && (
        <div className="text-sm text-red-700">
          <p role="alert">{result.error}</p>
          <button type="button" className="mt-1 font-bold underline" onClick={() => {
            setResult(null);
            setAttempt(value => value + 1);
          }}>Thử lại</button>
        </div>
      )}
      {result?.reviews?.length === 0 && <p className="text-sm text-slate-600">Sản phẩm chưa có đánh giá.</p>}
      {result?.reviews?.length > 0 && (
        <>
          {!reviewId && (
            <p className="text-sm text-slate-700">
              <strong>{(result.reviews.reduce((sum, review) => sum + review.rating, 0) / result.reviews.length).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/5 sao</strong>
              {' · '}{result.reviews.length} đánh giá
            </p>
          )}
          {result.reviews.map(review => <ReviewCard key={review.id} review={review} />)}
        </>
      )}
    </section>
  );
}
