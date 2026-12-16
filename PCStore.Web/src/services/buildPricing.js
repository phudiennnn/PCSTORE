const formatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const asMinorUnits = price => Math.round(Number(price ?? 0) * 100);

export const buildLineTotal = (price, quantity = 1) => asMinorUnits(price) * quantity / 100;
export const sumBuildPrices = items => items.reduce(
    (sum, item) => sum + asMinorUnits(item.price) * (item.quantity ?? 1), 0,
) / 100;
export const formatBuildPrice = amount => `${formatter.format(amount)} đ`;
