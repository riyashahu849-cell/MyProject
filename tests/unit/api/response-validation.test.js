import { describe, expect, it } from 'vitest';
import { publicResponseSchemas } from '../../../backend/api/contracts/public-response-schemas/public-response-schemas.js';
import { sendValidated } from '../../../backend/api/middleware/response-validation/response-validation.js';

function fakeResponse() {
  return {
    statusCode: null,
    payload: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
}

describe('public API output contracts', () => {
  it('validates and sends a declared response shape', () => {
    const response = fakeResponse();
    sendValidated(response, publicResponseSchemas.lifecycleStatus, { status: 'stopped' }, 202);
    expect(response).toMatchObject({ statusCode: 202, payload: { status: 'stopped' } });
  });

  it('turns an accidental response-shape change into a typed server error', () => {
    const response = fakeResponse();
    expect(() => sendValidated(response, publicResponseSchemas.health, { status: 'ready' })).toThrowError(expect.objectContaining({
      code: 'INVALID_API_RESPONSE',
      status: 500,
    }));
    expect(response.payload).toBeNull();
  });
});
