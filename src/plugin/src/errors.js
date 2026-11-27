export function fail(code, message) {
  const err = new Error(`${code}: ${message}`);
  err.code = code;
  throw err;
}

export function failIf(cond, code, message) {
  if (cond) fail(code, message);
}
