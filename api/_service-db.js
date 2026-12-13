// Server-only database access with the Supabase service-role key (bypasses row-level security).
// Used only for records investors must not write themselves: practice fills, subscriptions, provider updates.
const supabaseUrl = 'https://hfopxognxnydxkbhiiuz.supabase.co';

export class ServiceUnavailable extends Error {}

export function serviceDb(env = process.env, fetchImpl = fetch) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  async function request(path, { method = 'GET', body, prefer } = {}) {
    let response;
    try {
      response = await fetchImpl(supabaseUrl + '/rest/v1/' + path, {
        method, headers: { ...headers, ...(prefer ? { Prefer: prefer } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(6000)
      });
    } catch { throw new ServiceUnavailable('Kete could not reach its database.'); }
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (!response.ok) {
      const error = new Error(data?.message || 'Database request failed.');
      error.status = response.status;
      error.code = data?.code;
      error.details = data?.message;
      throw error;
    }
    return data;
  }
  return {
    select: (table, query) => request(table + '?' + query),
    insert: (table, row, { ignoreDuplicates = false, onConflict } = {}) => request(table + (onConflict ? '?on_conflict=' + onConflict : ''), {
      method: 'POST', body: row,
      prefer: (ignoreDuplicates ? 'resolution=ignore-duplicates,' : onConflict ? 'resolution=merge-duplicates,' : '') + 'return=representation'
    }),
    update: (table, query, patch) => request(table + '?' + query, { method: 'PATCH', body: patch, prefer: 'return=representation' }),
    rpc: (name, args) => request('rpc/' + name, { method: 'POST', body: args }),
    // Deletes a sign-in account through the Supabase admin API. Investor rows cascade; broker and billing
    // records stay for the legal record with the account link removed (ON DELETE SET NULL).
    deleteUser: async id => {
      let response;
      try {
        response = await fetchImpl(supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(id), {
          method: 'DELETE', headers, signal: AbortSignal.timeout(8000)
        });
      } catch { throw new ServiceUnavailable('Kete could not reach its sign-in service.'); }
      if (!response.ok && response.status !== 404) {
        const error = new Error('Account deletion failed.');
        error.status = response.status;
        throw error;
      }
    }
  };
}
