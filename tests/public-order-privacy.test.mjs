import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const api = readFileSync(new URL('../PCStore.API/Program.cs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

function mappedEndpoint(literal) {
  const start = api.indexOf('app.' + literal);
  assert.notEqual(start, -1);
  const next = api.indexOf('\napp.Map', start + 1);
  assert.notEqual(next, -1);
  return api.slice(start, next);
}

test('public order lookup selects only shipping/status fields and is not cacheable', () => {
  assert.match(mappedEndpoint('MapGet("/api/orders/lookup",'), /LookupOrderAsync/);
  const lookup = mappedEndpoint('MapPost("/api/orders/lookup",');
  assert.match(lookup, /LookupOrderAsync\(context, httpContext, dto.OrderCode, dto.ReceiverPhone/);
  assert.match(lookup, /CacheControl\s*=\s*"no-store"/);
  assert.match(lookup, /current\.ReceiverPhone\s*==\s*normalizedPhone/);
  const projection = lookup.slice(lookup.indexOf('.Select(current => new'));
  assert.match(projection, /statusHistory\s*=\s*current\.StatusHistory/);
  assert.match(projection, /trackingNumber\s*=\s*history\.TrackingNumber/);
  assert.doesNotMatch(projection, /(?:note|changedByName|shippingAddress|receiverName|receiverPhone|customerEmail)\s*=/i);
});

test('restricted order details do not permit an HTTP cache to retain the response', () => {
  const details = mappedEndpoint('MapGet("/api/orders/{id:int}",');
  assert.match(details, /CacheControl\s*=\s*"no-store"/);
});

test('shared order action event sends only its name and cancellation token', () => {
  const action = mappedEndpoint('MapPost("/api/orders/{id:int}/requests",');
  assert.equal((action.match(/"OrderActionRequested"/g) ?? []).length, 1);
  assert.match(action, /\.Clients\.All\.SendAsync\("OrderActionRequested", cancellationToken\)/);
  assert.match(api, /\.Clients\.All\.SendAsync\("InventoryUpdated", new/);
});
