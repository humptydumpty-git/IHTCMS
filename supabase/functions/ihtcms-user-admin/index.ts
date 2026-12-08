import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const allowedRoles = new Set([
  'super_admin', 'pastor', 'admin', 'treasurer', 'usher', 'ministry_leader', 'viewer',
]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  if (/^https:\/\/ihtcms-[a-z0-9-]+\.vercel\.app$/i.test(origin)) return origin;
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

function newTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*()-_';
  const required = [/[A-Z]/, /[a-z]/, /[0-9]/, /[!@#$%^&*()_-]/];
  while (true) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const password = [...bytes].map((byte) => alphabet[byte % alphabet.length]).join('');
    if (required.every((pattern) => pattern.test(password))) return password;
  }
}

async function findAuthUserByEmail(admin: any, email: string): Promise<any | null> {
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new HttpError(502, 'The existing Supabase account could not be verified. Please try again later.');
    const users = data?.users ?? [];
    const user = users.find((item: any) => String(item.email ?? '').toLowerCase() === email);
    if (user) return user;
    if (users.length < 1000) return null;
  }
  throw new HttpError(503, 'The shared Auth directory is too large to search. Ask the project administrator to provision this account.');
}

function fromRpcError(error: any, fallback: string): HttpError {
  const message = String(error?.message ?? '');
  const code = String(error?.code ?? '');
  const status = code === '42501' ? 403 : code === 'P0002' ? 404 : code === '23514' ? 409 : code === '22023' ? 400 : 502;
  return new HttpError(status, message || fallback);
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
    const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch) throw new HttpError(401, 'A valid signed-in IHTCMS account is required.');

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !anonKey) throw new HttpError(503, 'The secure user-management service is not configured.');

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(tokenMatch[1]);
    if (authError || !authData.user) throw new HttpError(401, 'Your sign-in has expired. Sign in again and retry.');
    const actor = authData.user;

    // Auth Admin uses the server secret. All IHTCMS database calls use the
    // caller's JWT and narrow SECURITY DEFINER RPCs; service_role gets no
    // general table privileges on the shared IHTCMS schema.
    const userClient = createClient(supabaseUrl, anonKey, {
      db: { schema: 'ihtcms' },
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    }) as any;
    let authAdmin: any = null;
    const getAuthAdmin = () => {
      if (!authAdmin) {
        if (!serviceKey) throw new HttpError(503, 'Supabase Auth Admin is not configured.');
        authAdmin = createClient(supabaseUrl, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        }) as any;
      }
      return authAdmin;
    };

    const requestData = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!requestData || typeof requestData.churchId !== 'string' || !uuidPattern.test(requestData.churchId)) {
      throw new HttpError(400, 'A valid church workspace is required.');
    }
    const churchId = requestData.churchId;
    const action = requestData.action;

    const { data: memberships, error: membershipError } = await userClient.from('user_church_roles')
      .select('role')
      .eq('church_id', churchId)
      .eq('user_id', actor.id)
      .eq('is_active', true);
    if (membershipError) throw new HttpError(502, 'Your church access could not be verified.');
    if (!memberships?.length) throw new HttpError(403, 'An active IHTCMS church role is required.');
    const activeRoles = new Set<string>((memberships ?? []).map((item: any) => String(item.role)));
    const isSuperAdmin = activeRoles.has('super_admin');
    const isAdmin = activeRoles.has('admin');

    if (action === 'change_own_password') {
      const authAdmin = getAuthAdmin();
      const password = typeof requestData.password === 'string' ? requestData.password : '';
      if (password.length < 10 || password.length > 128) throw new HttpError(400, 'Choose a password between 10 and 128 characters.');
      const { data: accountData, error: accountError } = await authAdmin.auth.admin.getUserById(actor.id);
      if (accountError || !accountData.user) throw new HttpError(502, 'Your Auth account could not be checked.');
      const appMetadata = accountData.user.app_metadata ?? {};
      const { error: passwordUpdateError } = await authAdmin.auth.admin.updateUserById(actor.id, {
        password,
        app_metadata: { ...appMetadata, ihtcms_password_change_required: false },
      });
      if (passwordUpdateError) throw new HttpError(400, 'The password did not meet the shared Auth project requirements. Choose another password and retry.');
      return jsonResponse({ message: 'Password updated.' }, 200, origin);
    }

    if (!isSuperAdmin && !isAdmin) throw new HttpError(403, 'Only an active Admin or Super Admin of this church can manage user access.');

    if (action === 'list_users') {
      const { data, error } = await userClient.rpc('list_church_users', { _church_id: churchId });
      if (error) throw fromRpcError(error, 'Church user details could not be loaded.');
      const userMap = new Map<string, { id: string; email: string; fullName: string; roles: Array<{ role: string; isActive: boolean }> }>();
      for (const row of data ?? []) {
        const userId = String(row.user_id);
        const current = userMap.get(userId) ?? { id: userId, email: String(row.email ?? ''), fullName: String(row.full_name ?? ''), roles: [] };
        current.roles.push({ role: String(row.role), isActive: Boolean(row.is_active) });
        userMap.set(userId, current);
      }
      return jsonResponse({ users: [...userMap.values()].sort((a, b) => a.fullName.localeCompare(b.fullName)) }, 200, origin);
    }

    if (action === 'create_user') {
      const email = typeof requestData.email === 'string' ? requestData.email.trim().toLowerCase() : '';
      const fullName = typeof requestData.fullName === 'string' ? requestData.fullName.trim() : '';
      const role = typeof requestData.role === 'string' ? requestData.role : '';
      if (!emailPattern.test(email) || email.length > 254) throw new HttpError(400, 'Enter a valid email address.');
      if (!fullName || fullName.length > 120) throw new HttpError(400, 'Enter a name of up to 120 characters.');
      if (!allowedRoles.has(role)) throw new HttpError(400, 'Choose a valid church role.');
      if (role === 'super_admin' && !isSuperAdmin) throw new HttpError(403, 'Only a Super Admin may grant Super Admin access.');

      const authAdmin = getAuthAdmin();
      let authUser: any | null = null;
      let temporaryPassword: string | null = newTemporaryPassword();
      let createdAuthUser = false;
      const { data: created, error: createError } = await authAdmin.auth.admin.createUser({
        email,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: { full_name: fullName },
        app_metadata: { ihtcms_password_change_required: true },
      });
      if (!createError && created?.user) {
        authUser = created.user;
        createdAuthUser = true;
      } else {
        temporaryPassword = null;
        const message = String(createError?.message ?? '');
        if (!/already (?:been )?registered|already exists|email_exists|duplicate/i.test(message)) {
          throw new HttpError(400, 'The Auth account could not be created. Check the email and retry.');
        }
        authUser = await findAuthUserByEmail(authAdmin, email);
        if (!authUser) throw new HttpError(409, 'An Auth account already uses that email, but it could not be matched. Ask the project administrator to verify it.');
      }

      const rpcArgs = {
        _church_id: churchId,
        _user_id: authUser.id,
        _email: authUser.email ?? email,
        _full_name: fullName,
        _role: role,
        _new_auth_account: createdAuthUser,
      };
      const { error: provisionError } = await userClient.rpc('provision_church_user', rpcArgs);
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
        user: { id: authUser.id, email: authUser.email ?? email, fullName, roles: [{ role, isActive: true }] },
        initialPassword: temporaryPassword,
        createdAuthUser,
        message: createdAuthUser
          ? 'A new IHTCMS sign-in account was created. The user must change the temporary password at first sign-in.'
          : 'The existing Supabase identity was linked to IHTCMS. Its password and other app access were not changed.',
      }, 200, origin);
    }

    if (action === 'remove_access' || action === 'restore_access') {
      const targetUserId = typeof requestData.userId === 'string' ? requestData.userId : '';
      if (!uuidPattern.test(targetUserId)) throw new HttpError(400, 'A valid church user is required.');
      const rpcName = action === 'remove_access' ? 'deactivate_church_user' : 'reactivate_church_user';
      const { error } = await userClient.rpc(rpcName, { _church_id: churchId, _user_id: targetUserId });
      if (error) throw fromRpcError(error, 'The church user access could not be changed.');
      return jsonResponse({
        message: action === 'remove_access'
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
