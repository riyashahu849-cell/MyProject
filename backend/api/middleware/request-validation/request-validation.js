export function validate(schema, source = 'body') {
  return (request, response, next) => {
    try {
      request.validated = schema.parse(request[source]);
      next();
    } catch (error) {
      next(error);
    }
  };
}

