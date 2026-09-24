export function sendValidated(response, schema, payload, status = 200) {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const error = new Error('The server produced a response that does not match its public API contract.');
    error.status = 500;
    error.code = 'INVALID_API_RESPONSE';
    error.cause = result.error;
    throw error;
  }
  return response.status(status).json(result.data);
}
