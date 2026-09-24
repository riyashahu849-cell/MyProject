export function notFoundHandler(request, response) {
  response.status(404).json({ error: { code: 'NOT_FOUND', message: `${request.method} ${request.path} was not found.` } });
}

export function errorHandler(error, request, response, next) {
  if (response.headersSent) return next(error);
  const status = error.name === 'ZodError' ? 400 : (error.status ?? 500);
  const body = {
    error: {
      code: error.code ?? (status === 400 ? 'INVALID_INPUT' : 'INTERNAL_ERROR'),
      message: status === 500 ? 'The local service could not complete the request.' : error.message,
      ...(error.issues ? { issues: error.issues } : {}),
    },
  };
  if (status === 500) console.error(error);
  response.status(status).json(body);
}

