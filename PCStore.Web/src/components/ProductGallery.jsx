import { useState } from 'react';

export default function ProductGallery({ images, productName, fallback, frameClassName }) {
  const [selectedUrl, setSelectedUrl] = useState(null);
  const [failedUrls, setFailedUrls] = useState([]);
  const availableImages = images.filter(url => !failedUrls.includes(url));
  const currentUrl = availableImages.includes(selectedUrl) ? selectedUrl : availableImages[0];
  const photoNumber = images.indexOf(currentUrl) + 1;
  const markFailed = url => setFailedUrls(current => current.includes(url) ? current : [...current, url]);

  return (
    <div>
      <div className={frameClassName}>
        {currentUrl ? (
          <img
            key={currentUrl}
            src={currentUrl}
            alt={`${productName} – ảnh ${photoNumber}`}
            onError={() => markFailed(currentUrl)}
            className="h-full w-full object-contain"
          />
        ) : fallback}
      </div>
      {availableImages.length > 1 && (
        <div className="mt-2 flex justify-center gap-2" role="group" aria-label="Ảnh sản phẩm">
          {availableImages.map(url => (
            <button
              key={url}
              type="button"
              aria-label={`Xem ảnh ${images.indexOf(url) + 1} của ${productName}`}
              aria-pressed={url === currentUrl}
              onClick={() => setSelectedUrl(url)}
              className={`h-14 w-14 rounded-lg border bg-white p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${url === currentUrl ? 'border-brand-600' : 'border-slate-200 hover:border-brand-400'}`}
            >
              <img src={url} alt="" loading="lazy" onError={() => markFailed(url)} className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
