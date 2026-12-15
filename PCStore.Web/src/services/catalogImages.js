import catalogImageCounts from '../assets/catalog-image-counts.json';

export function getProductImages(product) {
    const sku = product.sku?.toLowerCase();
    const localImageCount = sku && Object.hasOwn(catalogImageCounts, sku) ? catalogImageCounts[sku] : 0;
    const localImages = Array.from({ length: localImageCount }, (_, index) => (
        `${import.meta.env.BASE_URL}products/${encodeURIComponent(sku)}-${index + 1}.webp`
    ));

    return [...new Set([
        product.imageUrl,
        ...(product.imageUrls || []),
        ...localImages,
    ].filter(Boolean))].slice(0, 3);
}

export function withProductImages(product) {
    const imageUrls = getProductImages(product);
    return { ...product, imageUrl: imageUrls[0] || '', imageUrls };
}
