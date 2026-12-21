// Keep admin auth token strictly in JS memory across SPA navigation (never localStorage/sessionStorage)
let adminToken = '';

export function getAdminAuthToken(): string {
  return adminToken;
}

export function setAdminAuthToken(token: string | null): void {
  adminToken = token ? token.trim() : '';
}
