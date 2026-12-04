const ACCESS_TOKEN_KEY = 'hireflow_access_token';

export function readAccessToken() {
  return window.sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function writeAccessToken(token: string) {
  window.sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearAccessToken() {
  window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
}
