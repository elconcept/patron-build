import { randomBytes } from 'node:crypto';

// All credentials stay on the loopback paths of this Compose project.
export function loopback(port) {
  if (!/^[1-9][0-9]{0,4}$/.test(port) || Number(port) > 65535) throw new Error('Invalid local port');
  return 'http://127.0.0.1:' + port;
}

async function json(url, headers={}, method='GET', body) {
  const response = await fetch(url,{
    method, redirect:'error', signal:AbortSignal.timeout(90000),
    // Compose can restart a service synchronously between two calls. Never
    // reuse a socket from the previous process or retry a state-changing call.
    headers:{...headers,connection:'close',...(body === undefined ? {} : {'content-type':'application/json'})},
    body:body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  const retry = response.headers.get('retry-after');
  const retryAfter = /^\d{1,8}$/.test(retry ?? '') ? Number(retry) : undefined;
  return {status:response.status,data,retryAfter};
}

function requireStatus(response, status, stage) {
  if (response.status !== status) throw new Error(stage + ' HTTP ' + response.status);
}

export function accounts(config) {
  const gateway = loopback(config.SUPABASE_PORT || '8800');
  const backend = loopback(config.BACKEND_PORT || '3101');
  const apikey = config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY;
  const service = {apikey:config.SERVICE_ROLE_KEY,authorization:'Bearer ' + config.SERVICE_ROLE_KEY};
  const admin = {email:config.PATRON_ADMIN_EMAIL,password:config.PATRON_ADMIN_PASSWORD};

  async function dashboard() {
    const url = gateway + '/api/platform/profile';
    requireStatus(await json(url),401,'Studio without session');
    const basic = Buffer.from(config.DASHBOARD_USERNAME + ':' + config.DASHBOARD_PASSWORD).toString('base64');
    const result = await json(url,{authorization:'Basic ' + basic});
    requireStatus(result,200,'Studio login');
    if (!result.data?.id) throw new Error('Missing Studio profile');
  }

  async function create(credentials) {
    const result = await json(gateway + '/auth/v1/admin/users',service,'POST',
      {...credentials,email_confirm:true});
    requireStatus(result,200,'GoTrue account creation');
    if (!result.data?.id || result.data.email !== credentials.email.toLowerCase()) {
      throw new Error('Invalid GoTrue account');
    }
    return result.data.id;
  }

  async function session(credentials = admin, allowCreate = false) {
    const login = () => json(gateway + '/auth/v1/token?grant_type=password',{apikey},'POST',credentials);
    let response = await login();
    if (allowCreate && response.status === 400 && response.data?.error_code === 'invalid_credentials') {
      // Creation never resets a password. An existing account with a different
      // password or an unconfirmed login is an error, not a recovery request.
      await create(credentials);
      response = await login();
    }
    requireStatus(response,200,'GoTrue login');
    const {user, access_token:token} = response.data ?? {};
    if (!token || !user?.id || !user.email_confirmed_at || user.email !== credentials.email.toLowerCase()) {
      throw new Error('Invalid GoTrue session');
    }
    return {token,id:user.id};
  }

  const api = token => (path, method, body) => {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Invalid API path');
    return json(backend + path, token ? {authorization:'Bearer ' + token} : {},method,body);
  };
  const rest = token => (table, authenticated) => {
    if (!['user_profiles','installed_skills'].includes(table)) throw new Error('Unexpected ACL test table');
    return json(gateway + '/rest/v1/' + table + '?select=*&limit=1',
      {apikey,...(authenticated ? {authorization:'Bearer ' + token} : {})});
  };

  async function operator() {
    await dashboard();
    requireStatus(await api()('/user/profile'),401,'Patron without session');
    const identity = await session(admin,true);
    requireStatus(await api(identity.token)('/user/profile'),200,'Patron profile');
    return identity;
  }

  async function temporaryUser(verify) {
    const credentials = {email:'patron-test-' + randomBytes(12).toString('hex') + '@patron.local',
      password:randomBytes(32).toString('hex')};
    const created = await create(credentials);
    try {
      const identity = await session(credentials);
      if (identity.id !== created) throw new Error('Wrong synthetic account');
      return await verify(identity);
    } finally {
      requireStatus(await json(gateway + '/auth/v1/admin/users/' + encodeURIComponent(created),
        service,'DELETE'),200,'GoTrue synthetic user cleanup');
    }
  }

  return {api,rest,operator,session,temporaryUser};
}
