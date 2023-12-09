class ApiError extends Error {
  constructor(statusCode, message = "", errorCode = undefined) {
    super(message);
    this.status = statusCode;
    this.errorCode = errorCode;
  }
}

module.exports = ApiError;
