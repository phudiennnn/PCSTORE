export const orderStatusLabels = {
  Pending: 'Chờ xử lý',
  Confirmed: 'Đã xác nhận / Đang đóng gói',
  Shipping: 'Đang giao hàng',
  Completed: 'Đã giao hàng thành công',
  Cancelled: 'Đã hủy đơn',
  DeliveryFailed: 'Giao hàng thất bại',
  Refunded: 'Đã hoàn tiền',
};

export function recordSubmittedOrderRequest(orders, orderId, acceptedRequest) {
  return orders.map(order => {
    if (order.id !== orderId) return order;
    const requests = order.actionRequests ?? [];
    if (requests.some(request => request.id === acceptedRequest.id)) return order;
    return { ...order, actionRequests: [...requests, acceptedRequest] };
  });
}

export function orderLookupInput(code, phone) {
  const orderCode = code.trim();
  const receiverPhone = phone.trim();
  return orderCode && receiverPhone ? { orderCode, receiverPhone } : null;
}
