const allowedRoles = new Set([
  'super_admin', 'pastor', 'admin', 'treasurer', 'usher', 'ministry_leader', 'viewer',
]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidEmail(email: string): boolean {
  if (!email || email.length > 254 || [...email].some((character) => character.trim() === '')) return false;
  const parts = email.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1] || parts[0].length > 64) return false;
  const [localPart, domain] = parts;
  if (localPart.startsWith('.') || localPart.endsWith('.') || localPart.includes('..')) return false;
  const labels = domain.split('.');
  return labels.length > 1 && labels.every((label) =>
    label.length > 0 && label.length <= 63 && !label.startsWith('-') && !label.endsWith('-')
  );
}
const requestTimeoutMs = 12_000;

type ApiResult<T> = { data: T | null; error: any | null; status: number };

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function allowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  if (origin === 'https://ihtcms.vercel.app' || origin === 'http://localhost:3000' || origin === 'http://127.0.0.1:3000') return origin;
  const previewPrefix = 'https://ihtcms-';
  const previewSuffix = '.vercel.app';
  if (origin.startsWith(previewPrefix) && origin.endsWith(previewSuffix)) {
    const deployment = origin.slice(previewPrefix.length, -previewSuffix.length);
    if (deployment && /^[a-z0-9-]+$/i.test(deployment)) return origin;
  }
  return null;
}

function jsonResponse(body: unknown, status: number, origin: string | null): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  });
  if (origin) headers.set('Access-Control-Allow-Origin', origin);
  return new Response(JSON.stringify(body), { status, headers });
}

function corsHeaders(origin: string | null): Headers {
  const headers = new Headers({
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  });
  if (origin) headers.set('Access-Control-Allow-Origin', origin);
  return headers;
}

function apiHeaders(apiKey: string, authorization: string, extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: apiKey, Authorization: authorization, ...extra };
}

function responseError(payload: unknown, status: number): Record<string, unknown> {
  if (payload && typeof payload === 'object') return payload as Record<string, unknown>;
  if (typeof payload === 'string' && payload) return { message: payload };
  return { message: `Supabase returned HTTP ${status}.` };
}

async function requestJson<T>(url: string, init: RequestInit): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
  } catch (error) {
    return {
      data: null,
      error: { message: error instanceof Error ? error.message : 'The Supabase request could not be sent.' },
      status: 0,
    };
  }

  const bodyText = await response.text();
  let payload: unknown = null;
  if (bodyText) {
    try {
      payload = JSON.parse(bodyText);
    } catch {
      payload = { message: bodyText.slice(0, 500) };
    }
  }
  if (!response.ok) return { data: null, error: responseError(payload, response.status), status: response.status };
  return { data: payload as T, error: null, status: response.status };
}

function baseUrl(supabaseUrl: string): string {
  let normalized = supabaseUrl;
  while (normalized.endsWith('/')) normalized = normalized.slice(0, -1);
  return normalized;
}

function normalizeAuthUser(value: any): any | null {
  if (!value || typeof value !== 'object') return null;
  if (value.user && typeof value.user === 'object') return value.user;
  return value;
}

async function authAdminRequest<T>(
  supabaseUrl: string,
  serviceKey: string,
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<ApiResult<T>> {
  const hasBody = body !== undefined;
  return requestJson<T>(`${baseUrl(supabaseUrl)}/auth/v1/admin${path}`, {
    method,
    headers: apiHeaders(serviceKey, `Bearer ${serviceKey}`, hasBody ? { 'Content-Type': 'application/json' } : {}),
    ...(hasBody ? { body: JSON.stringify(body) } : {}),
  });
}

async function findAuthUserByEmail(supabaseUrl: string, serviceKey: string, email: string): Promise<any | null> {
  for (let page = 1; page <= 100; page += 1) {
    const params = new URLSearchParams({ page: String(page), per_page: '1000' });
    const { data, error } = await authAdminRequest<any>(supabaseUrl, serviceKey, `/users?${params.toString()}`);
    if (error) throw new HttpError(502, 'The existing Supabase account could not be verified. Please try again later.');
    const users = Array.isArray(data?.users) ? data.users : [];
    const user = users.find((item: any) => String(item.email ?? '').toLowerCase() === email);
    if (user) return user;
    if (users.length < 1000) return null;
  }
  throw new HttpError(503, 'The shared Auth directory is too large to search. Ask the project administrator to provision this account.');
}

async function churchRpc<T>(
  supabaseUrl: string,
  anonKey: string,
  authorization: string,
  rpcName: string,
  args: Record<string, unknown>,
): Promise<ApiResult<T>> {
  return requestJson<T>(`${baseUrl(supabaseUrl)}/rest/v1/rpc/${encodeURIComponent(rpcName)}`, {
    method: 'POST',
    headers: apiHeaders(anonKey, authorization, {
      'Accept-Profile': 'ihtcms',
      'Content-Profile': 'ihtcms',
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify(args),
  });
}

function fromRpcError(error: any, fallback: string): HttpError {
  const message = String(error?.message ?? '');
  const code = String(error?.code ?? '');
  const status = code === '42501' ? 403 : code === 'P0002' ? 404 : (code === '23514' || code === '23505') ? 409 : code === '22023' ? 400 : 502;
  return new HttpError(status, message || fallback);
}

function newTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*()-_';
  const required = [/[A-Z]/, /[a-z]/, /[0-9]/, /[!@#$%^&*()_-]/];
  while (true) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const password = [...bytes].map((byte) => alphabet[byte % alphabet.length]).join('');
    if (required.every((pattern) => pattern.test(password))) return password;
  }
}

// The Supabase gateway's verify_jwt setting is disabled so browser OPTIONS
// preflights reach this handler. Every POST still requires and validates a
// signed-in user's bearer token with Auth getUser() before role or admin work.
Deno.serve(async (request: Request) => {
  const originHeader = request.headers.get('Origin');
  const origin = allowedOrigin(originHeader);
  if (originHeader && !origin) return new Response('Origin not allowed', { status: 403, headers: { 'Cache-Control': 'no-store' } });

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, origin);

  try {
    const authorization = request.headers.get('Authorization') ?? '';
    const normalizedAuthorization = authorization.trim();
    const token = normalizedAuthorization.slice(0, 7).toLowerCase() === 'bearer '
      ? normalizedAuthorization.slice(7).trim()
      : '';
    if (!token) throw new HttpError(401, 'A valid signed-in IHTCMS account is required.');

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !anonKey) throw new HttpError(503, 'The secure user-management service is not configured.');
    const projectUrl = baseUrl(supabaseUrl);

    // Validate the caller's access token through Supabase Auth, independent of
    // the Edge gateway's verify_jwt flag (which must permit OPTIONS requests).
    const { data: authData, error: authError, status: authStatus } = await requestJson<any>(`${projectUrl}/auth/v1/user`, {
      method: 'GET',
      headers: apiHeaders(anonKey, `Bearer ${token}`),
    });
    if (authError || !authData?.id) {
      if (authStatus === 0 || authStatus >= 500) throw new HttpError(502, 'Supabase Auth could not verify your sign-in. Please retry.');
      throw new HttpError(401, 'Your sign-in has expired. Sign in again and retry.');
    }
    const actor = authData;

    // Auth Admin uses the server secret. IHTCMS database calls use the caller's
    // JWT and tenant-checked RPCs; service_role never receives IHTCMS table access.
    const requestData = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!requestData || typeof requestData.churchId !== 'string' || !uuidPattern.test(requestData.churchId)) {
      throw new HttpError(400, 'A valid church workspace is required.');
    }
    const churchId = requestData.churchId;
    const validatedRolesUrl = new URL(`${projectUrl}/rest/v1/user_church_roles`);
    validatedRolesUrl.searchParams.set('select', 'role');
    validatedRolesUrl.searchParams.set('church_id', `eq.${churchId}`);
    validatedRolesUrl.searchParams.set('user_id', `eq.${actor.id}`);
    validatedRolesUrl.searchParams.set('is_active', 'eq.true');
    const { data: memberships, error: membershipError, status: membershipStatus } = await requestJson<Array<{ role: string }>>(validatedRolesUrl.toString(), {
      method: 'GET',
      headers: apiHeaders(anonKey, authorization, { 'Accept-Profile': 'ihtcms' }),
    });
    if (membershipError) {
      if (membershipStatus === 0 || membershipStatus >= 500) throw new HttpError(502, 'Your church access could not be verified. Please retry.');
      throw new HttpError(502, 'Your church access could not be verified.');
    }
    if (!memberships?.length) throw new HttpError(403, 'An active IHTCMS church role is required.');
    const activeRoles = new Set<string>(memberships.map((item) => String(item.role)));
    const isSuperAdmin = activeRoles.has('super_admin');
    const isAdmin = activeRoles.has('admin');

    if (requestData.action === 'change_own_password') {
      if (!serviceKey) throw new HttpError(503, 'Supabase Auth Admin is not configured.');
      const password = typeof requestData.password === 'string' ? requestData.password : '';
      if (password.length < 10 || password.length > 128) throw new HttpError(400, 'Choose a password between 10 and 128 characters.');
      const accountResult = await authAdminRequest<any>(supabaseUrl, serviceKey, `/users/${encodeURIComponent(actor.id)}`);
      const account = normalizeAuthUser(accountResult.data);
      if (accountResult.error || !account) throw new HttpError(502, 'Your Auth account could not be checked.');
      const appMetadata = account.app_metadata ?? {};
      const { error: passwordUpdateError } = await authAdminRequest<any>(
        supabaseUrl,
        serviceKey,
        `/users/${encodeURIComponent(actor.id)}`,
        'PUT',
        { password, app_metadata: { ...appMetadata, ihtcms_password_change_required: false } },
      );
      if (passwordUpdateError) throw new HttpError(400, 'The password did not meet the shared Auth project requirements. Choose another password and retry.');
      return jsonResponse({ message: 'Password updated.' }, 200, origin);
    }

    if (!isSuperAdmin && !isAdmin) throw new HttpError(403, 'Only an active Admin or Super Admin of this church can manage user access.');

    if (requestData.action === 'list_users') {
      const { data, error } = await churchRpc<any[]>(supabaseUrl, anonKey, authorization, 'list_church_users', { _church_id: churchId });
      if (error) throw fromRpcError(error, 'Church user details could not be loaded.');
      const userMap = new Map<string, { id: string; email: string; username: string; firstName: string; lastName: string; roles: Array<{ role: string; isActive: boolean }> }>();
      for (const row of data ?? []) {
        const userId = String(row.user_id);
        const current = userMap.get(userId) ?? {
          id: userId, email: String(row.email ?? ''), username: String(row.username ?? ''),
          firstName: String(row.first_name ?? ''), lastName: String(row.last_name ?? ''), roles: [],
        };
        current.roles.push({ role: String(row.role), isActive: Boolean(row.is_active) });
        userMap.set(userId, current);
      }
      const compareUsers = (a: { firstName: string; lastName: string; username: string; email: string }, b: { firstName: string; lastName: string; username: string; email: string }) =>
        a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName) || a.username.localeCompare(b.username) || a.email.localeCompare(b.email);
      return jsonResponse({ users: [...userMap.values()].sort(compareUsers) }, 200, origin);
    }

    if (requestData.action === 'create_user') {
      const email = typeof requestData.email === 'string' ? requestData.email.trim().toLowerCase() : '';
      const username = typeof requestData.username === 'string' ? requestData.username.trim() : '';
      const firstName = typeof requestData.firstName === 'string' ? requestData.firstName.trim() : '';
      const lastName = typeof requestData.lastName === 'string' ? requestData.lastName.trim() : '';
      const role = typeof requestData.role === 'string' ? requestData.role : '';
      if (!isValidEmail(email)) throw new HttpError(400, 'Enter a valid email address.');
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$/.test(username)) throw new HttpError(400, 'Choose a username with 3–30 letters, numbers, dots, underscores or hyphens.');
      if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80) throw new HttpError(400, 'Enter a first name and a last name of up to 80 characters each.');
      if (!allowedRoles.has(role)) throw new HttpError(400, 'Choose a valid church role.');
      if (role === 'super_admin' && !isSuperAdmin) throw new HttpError(403, 'Only a Super Admin may grant Super Admin access.');
      if (!serviceKey) throw new HttpError(503, 'Supabase Auth Admin is not configured.');

      let authUser: any | null = null;
      let temporaryPassword: string | null = newTemporaryPassword();
      let createdAuthUser = false;
      const createResult = await authAdminRequest<any>(supabaseUrl, serviceKey, '/users', 'POST', {
        email,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: { username, first_name: firstName, last_name: lastName },
        app_metadata: { ihtcms_password_change_required: true },
      });
      const createdUser = createResult.error ? null : normalizeAuthUser(createResult.data);
      if (!createResult.error && createdUser?.id) {
        authUser = createdUser;
        createdAuthUser = true;
      } else {
        temporaryPassword = null;
        const message = String(createResult.error?.message ?? '');
        if (createResult.status === 0 || createResult.status >= 500) {
          throw new HttpError(502, 'Supabase Auth Admin could not create the account. Please retry in a moment.');
        }
        if (!/already (?:been )?registered|already exists|email_exists|duplicate/i.test(message)) {
          throw new HttpError(400, 'The Auth account could not be created. Check the email and retry.');
        }
        authUser = await findAuthUserByEmail(supabaseUrl, serviceKey, email);
        if (!authUser) throw new HttpError(409, 'An Auth account already uses that email, but it could not be matched. Ask the project administrator to verify it.');
      }

      const rpcArgs = {
        _church_id: churchId,
        _user_id: authUser.id,
        _email: authUser.email ?? email,
        _username: username,
        _first_name: firstName,
        _last_name: lastName,
        _role: role,
        _new_auth_account: createdAuthUser,
      };
      const { error: provisionError } = await churchRpc(supabaseUrl, anonKey, authorization, 'provision_church_user', rpcArgs);
      if (provisionError) {
        if (createdAuthUser) {
          return jsonResponse({
            message: 'The Auth account was created but its church role was not saved. Retry adding the same email; the existing password will be preserved.',
            initialPassword: temporaryPassword,
            createdAuthUser: true,
            provisioningWarning: true,
          }, 200, origin);
        }
        throw fromRpcError(provisionError, 'The existing Auth identity could not be assigned to this church.');
      }

      return jsonResponse({
        user: { id: authUser.id, email: authUser.email ?? email, username, firstName, lastName, roles: [{ role, isActive: true }] },
        initialPassword: temporaryPassword,
        createdAuthUser,
        message: createdAuthUser
          ? 'A new IHTCMS sign-in account was created. The user must change the temporary password at first sign-in.'
          : 'The existing Supabase identity was linked to IHTCMS. Its password and other app access were not changed.',
      }, 200, origin);
    }

    if (requestData.action === 'remove_access' || requestData.action === 'restore_access') {
      const targetUserId = typeof requestData.userId === 'string' ? requestData.userId : '';
      if (!uuidPattern.test(targetUserId)) throw new HttpError(400, 'A valid church user is required.');
      const rpcName = requestData.action === 'remove_access' ? 'deactivate_church_user' : 'reactivate_church_user';
      const { error } = await churchRpc(supabaseUrl, anonKey, authorization, rpcName, { _church_id: churchId, _user_id: targetUserId });
      if (error) throw fromRpcError(error, 'The church user access could not be changed.');
      return jsonResponse({
        message: requestData.action === 'remove_access'
          ? 'IHTCMS access was removed. The shared Supabase Auth account remains unchanged.'
          : 'IHTCMS access was restored.',
      }, 200, origin);
    }

    throw new HttpError(400, 'Unsupported user-management action.');
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    const message = error instanceof HttpError ? error.message : 'The secure user-management request failed. Try again or contact the system administrator.';
    if (!(error instanceof HttpError)) console.error('IHTCMS user-management request failed:', error instanceof Error ? error.message : 'Unknown error');
    return jsonResponse({ error: message }, status, origin);
  }
});
