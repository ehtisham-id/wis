class ApiError extends Error {
  constructor(status, message, field) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    if (field) this.field = field;
  }
}

module.exports = ApiError;
