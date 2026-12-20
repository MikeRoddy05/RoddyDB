export function apiFetch(auth, input, init = {}) {
  if (!auth) {
    throw new Error("Authentication context is required");
  }
  const headers = new Headers(init.headers);

  return fetch(input, { ...init, credentials: "include", headers });
}
