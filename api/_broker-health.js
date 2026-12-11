// Broker service health from MyStocks' own status feed (GET /sla: overallStatus, services, activeIncidents,
// maintenance). New orders pause during an outage, a serious incident or maintenance; Kete never queues them to
// send later and never routes them to another broker.
const critical = /trad|order|broker|settle|wallet|market|quote|partner|platform|gateway|core/i;
const cache = new Map();
const okTtl = 60000;
const failTtl = 15000;

const text = (value, max = 160) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const iso = value => Number.isFinite(Date.parse(value)) ? new Date(Date.parse(value)).toISOString() : null;
const touchesTrading = services => !Array.isArray(services) || !services.length || services.some(id => critical.test(String(id)));

export function assessHealth(sla, now = Date.now()) {
  if (!sla || typeof sla !== 'object') return { state: 'unknown', paused: false, message: 'MyStocks service status is unavailable right now.', checkedAt: new Date(now).toISOString() };
  const services = Array.isArray(sla.services) ? sla.services : [];
  const incidents = (Array.isArray(sla.activeIncidents) ? sla.activeIncidents : [])
    .filter(item => item && !item.resolvedAt && String(item.status).toLowerCase() !== 'resolved');
  const maintenance = (Array.isArray(sla.maintenance) ? sla.maintenance : []).filter(item => {
    const start = Date.parse(item?.scheduledStart);
    const end = Date.parse(item?.scheduledEnd);
    return String(item?.status).toLowerCase() === 'in_progress' || (start <= now && (!Number.isFinite(end) || now < end));
  });
  const serious = incidents.filter(item => ['P0', 'P1'].includes(item.severity) && touchesTrading(item.affectedServices));
  const down = services.filter(item => item?.status === 'outage' && critical.test(String(item.id ?? item.name)));
  const slow = services.filter(item => item?.status === 'degraded' && critical.test(String(item.id ?? item.name)));
  const paused = sla.overallStatus === 'major_outage' || down.length > 0 || serious.length > 0 || maintenance.length > 0;
  const degraded = !paused && (sla.overallStatus === 'partial_outage' || slow.length > 0 || incidents.length > 0);
  const window = maintenance[0];
  const title = text(serious[0]?.title ?? incidents[0]?.title);
  const message = maintenance.length
    ? `MyStocks is in scheduled maintenance${iso(window.scheduledEnd) ? ' until ' + iso(window.scheduledEnd).slice(11, 16) + ' UTC' : ''}. New orders are paused.`
    : paused ? `MyStocks is having a service problem${title ? ' (' + title + ')' : ''}. New orders are paused until it is resolved.`
    : degraded ? `MyStocks reports slower service${title ? ' (' + title + ')' : ''}. Orders may take longer to confirm.`
    : 'MyStocks reports all services operational.';
  return {
    state: paused ? 'paused' : degraded ? 'degraded' : 'operational', paused, message,
    incidents: incidents.slice(0, 3).map(item => ({ title: text(item.title), severity: text(item.severity, 4), startedAt: iso(item.startedAt) })),
    checkedAt: iso(sla.checkedAt) ?? new Date(now).toISOString()
  };
}

// call: a providerClient bound to one MyStocks environment. Cached per environment so each request stays fast.
export async function serviceHealth(call, root, now = Date.now()) {
  const hit = cache.get(root);
  if (hit && hit.expires > now) return hit.value;
  let sla = null;
  try { sla = await call('/sla', { timeoutMs: 2500 }); } catch { sla = null; }
  const value = assessHealth(sla, now);
  cache.set(root, { value, expires: now + (sla ? okTtl : failTtl) });
  return value;
}

export function clearHealthCache() { cache.clear(); }
