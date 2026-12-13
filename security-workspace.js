// Account security: this device's verification, signed-in sessions, remembered devices and account activity.

const eventLabels = {
  sign_in: 'Signed in',
  device_registered: 'New device seen',
  device_verification_requested: 'Device verification email requested',
  device_verified: 'Device verified',
  device_verification_rejected: 'Device verification refused',
  device_revoked: 'Device removed',
  session_revoked: 'Session ended',
  other_sessions_revoked: 'Signed out of other sessions',
  sign_out: 'Signed out',
  password_changed: 'Password changed',
  passkey_added: 'Passkey added',
  passkey_removed: 'Passkey removed',
  authenticator_added: 'Authenticator added',
  authenticator_removed: 'Authenticator removed',
  order_blocked_unverified_device: 'Order blocked on an unverified device'
};

const rejectionReasons = {
  no_recent_email_link: 'the link was not recent',
  device_revoked: 'the device had been removed',
  session_on_other_device: 'the session belonged to another device'
};

export function describeSecurityEvent(event) {
  const label = eventLabels[event.event_type] || 'Account activity';
  const detail = event.detail || {};
  if (event.event_type === 'device_verification_rejected' && rejectionReasons[detail.reason]) return `${label}: ${rejectionReasons[detail.reason]}`;
  if (event.event_type === 'sign_in' && detail.method) {
    const method = { password: 'password', otp: 'email link', magiclink: 'email link', webauthn: 'passkey', totp: 'authenticator' }[detail.method] || detail.method;
    return `${label} with ${method}${detail.verified_device ? ' on a verified device' : ''}`;
  }
  if (event.event_type === 'other_sessions_revoked' && Number.isFinite(detail.count)) return `${label} (${detail.count})`;
  if (event.event_type === 'device_revoked' && Number.isFinite(detail.sessions_ended)) return `${label}, ${detail.sessions_ended} session${detail.sessions_ended === 1 ? '' : 's'} ended`;
  return label;
}

const when = value => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—';
};

export function mountDeviceSecurity(page, api) {
  const { escape: esc } = api;
  const heading = page.querySelector('.investor-heading');
  const section = document.createElement('div');
  section.className = 'security-sections';
  section.innerHTML = `
    <section class="investor-panel security-device" aria-labelledby="securityDeviceTitle">
      <div class="investor-panel-head"><div><span class="investor-kicker">THIS DEVICE</span><h2 id="securityDeviceTitle">Device verification</h2></div><span class="security-pill" data-device-pill>Checking…</span></div>
      <p class="investor-panel-copy" data-device-copy>Checking whether this browser is a verified device…</p>
      <button class="investor-primary investor-small" type="button" data-device-verify hidden>Email me a verification code</button>
      <form class="device-code-form" data-device-code hidden>
        <label>Code from the email<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,12}" maxlength="12" required></label>
        <button class="investor-primary investor-small" type="submit">Verify this device</button>
      </form>
      <p class="verification-status" role="status" aria-live="polite" data-device-status></p>
    </section>
    <section class="investor-panel" aria-labelledby="securitySessionsTitle">
      <div class="investor-panel-head"><div><span class="investor-kicker">SESSION MANAGEMENT</span><h2 id="securitySessionsTitle">Signed-in sessions</h2></div><button class="investor-quiet" type="button" data-revoke-others>Sign out other sessions</button></div>
      <p class="investor-panel-copy">Every active Kete sign-in on your account. Ending a session stops it from refreshing; any page already open is signed out within the hour, and order actions stop immediately.</p>
      <div class="investor-table-wrap"><table class="investor-table security-table"><thead><tr><th>Device</th><th>Network</th><th>Signed in</th><th>Last active</th><th>Expires</th><th><span class="sr-only">Action</span></th></tr></thead><tbody data-sessions><tr><td colspan="6">Loading sessions…</td></tr></tbody></table></div>
      <p class="verification-status" role="status" aria-live="polite" data-sessions-status></p>
    </section>
    <section class="investor-panel" aria-labelledby="securityDevicesTitle">
      <div class="investor-panel-head"><div><span class="investor-kicker">REMEMBERED DEVICES</span><h2 id="securityDevicesTitle">Devices</h2></div></div>
      <p class="investor-panel-copy">Removing a device ends its sessions and requires a new email verification before it can place orders again.</p>
      <div class="investor-table-wrap"><table class="investor-table security-table"><thead><tr><th>Device</th><th>Status</th><th>First seen</th><th>Last seen</th><th><span class="sr-only">Action</span></th></tr></thead><tbody data-devices><tr><td colspan="5">Loading devices…</td></tr></tbody></table></div>
    </section>
    <section class="investor-panel" aria-labelledby="securityActivityTitle">
      <div class="investor-panel-head"><div><span class="investor-kicker">ACTIVITY LOG</span><h2 id="securityActivityTitle">Recent account activity</h2></div><span class="investor-record-count" data-activity-count></span></div>
      <p class="investor-panel-copy">Security events are append-only and chained so that later changes can be detected. Entries marked “Reported by the Kete app” were sent by the app with your sign-in rather than recorded directly by Kete’s database.</p>
      <div class="investor-table-wrap"><table class="investor-table security-table"><thead><tr><th>When</th><th>Activity</th><th>Device</th><th>Recorded by</th></tr></thead><tbody data-activity><tr><td colspan="4">Loading activity…</td></tr></tbody></table></div>
    </section>`;
  heading.after(section);

  const pill = section.querySelector('[data-device-pill]');
  const copy = section.querySelector('[data-device-copy]');
  const verify = section.querySelector('[data-device-verify]');
  const codeForm = section.querySelector('[data-device-code]');
  const deviceStatus = section.querySelector('[data-device-status]');
  const sessionsBody = section.querySelector('[data-sessions]');
  const sessionsStatus = section.querySelector('[data-sessions-status]');
  const devicesBody = section.querySelector('[data-devices]');
  const activityBody = section.querySelector('[data-activity]');
  const activityCount = section.querySelector('[data-activity-count]');
  const revokeOthers = section.querySelector('[data-revoke-others]');
  let busy = false;
  let devices = [];
  let currentDeviceId = null;

  function showDevice(result) {
    const held = result.status === 'held';
    const verified = (held ? result.device_status : result.status) === 'verified';
    pill.textContent = held ? 'Orders paused' : verified ? 'Verified' : 'Not verified';
    pill.classList.toggle('verified', verified && !held);
    pill.classList.toggle('held', held);
    copy.textContent = held
      ? 'Kete paused orders and funding on your account while it reviews unusual security activity. You can still view your account and records. Contact Kete support to complete the review.'
      : verified
        ? 'This browser is a verified device. Orders and funding actions are allowed from it.'
        : 'This browser has not been verified. You can view your account, but order and funding actions need a one-time code from your email. You can read the email on any device and type the code here.';
    verify.hidden = verified;
    if (verified) codeForm.hidden = true;
  }

  async function refresh() {
    const [status, sessions, deviceRows, events] = await Promise.all([
      api.deviceStatus(), api.listSessions(), api.listDevices(), api.listEvents()
    ]);
    showDevice(status);
    currentDeviceId = status.device_id || null;
    devices = deviceRows;
    const names = new Map(deviceRows.map(device => [device.id, device.label]));
    sessionsBody.innerHTML = sessions.length ? sessions.map(item => `<tr>
      <td><strong>${esc(item.device_label || 'Unregistered browser')}${item.is_current ? ' · this session' : ''}</strong><small>${item.device_verified ? 'Verified device' : 'Not verified'} · ${esc((item.user_agent || '').slice(0, 60) || 'Unknown browser')}</small></td>
      <td>${esc(item.ip_prefix || '—')}</td><td>${esc(when(item.created_at))}</td><td>${esc(when(item.last_active_at))}</td><td>${esc(when(item.expires_at))}</td>
      <td><button class="investor-quiet" type="button" data-end-session="${esc(item.session_id)}" data-current="${item.is_current ? 'true' : 'false'}">${item.is_current ? 'Sign out' : 'End session'}</button></td>
    </tr>`).join('') : '<tr><td colspan="6">No active sessions were found.</td></tr>';
    revokeOthers.disabled = sessions.filter(item => !item.is_current).length === 0;
    devicesBody.innerHTML = deviceRows.length ? deviceRows.map(device => `<tr>
      <td><strong>${esc(device.label)}${device.id === status.device_id ? ' · this device' : ''}</strong></td>
      <td>${device.revoked_at ? 'Removed' : device.verified_at ? `Verified ${esc(when(device.verified_at))}` : 'Not verified'}</td>
      <td>${esc(when(device.created_at))}</td><td>${esc(when(device.last_seen_at))}</td>
      <td>${device.revoked_at ? '' : `<button class="investor-quiet" type="button" data-remove-device="${esc(device.id)}">Remove</button>`}</td>
    </tr>`).join('') : '<tr><td colspan="5">No devices are registered yet.</td></tr>';
    activityCount.textContent = `${events.length} RECENT`;
    activityBody.innerHTML = events.length ? events.map(event => `<tr>
      <td>${esc(when(event.occurred_at))}</td><td><strong>${esc(describeSecurityEvent(event))}</strong></td>
      <td>${esc(names.get(event.device_id) || '—')}</td><td>${event.source === 'client' ? 'Reported by the Kete app' : 'Kete database'}</td>
    </tr>`).join('') : '<tr><td colspan="4">No account activity has been recorded yet.</td></tr>';
  }

  async function run(target, action, success) {
    if (busy) return;
    busy = true;
    section.querySelectorAll('button').forEach(button => { button.disabled = true; });
    target.textContent = 'Updating…';
    try {
      const leftPage = await action();
      if (leftPage) return;
      await refresh();
      target.textContent = success;
    } catch (error) {
      target.textContent = error.message || 'Your security settings could not be updated. Reload and try again.';
    } finally {
      busy = false;
      section.querySelectorAll('button').forEach(button => { button.disabled = false; });
      if (verify.hidden === false) verify.disabled = false;
    }
  }

  verify.addEventListener('click', () => run(deviceStatus, async () => {
    await api.requestVerification();
    codeForm.hidden = false;
    verify.textContent = 'Send a new code';
    codeForm.elements.code.focus();
  }, 'We emailed you a code. Open the email on any device, such as your phone or another browser, and type the code here within 15 minutes.'));

  codeForm.addEventListener('submit', event => {
    event.preventDefault();
    void run(deviceStatus, async () => {
      await api.confirmCode(codeForm.elements.code.value);
      codeForm.reset();
      codeForm.hidden = true;
    }, 'This device is verified.');
  });

  revokeOthers.addEventListener('click', () => {
    if (!window.confirm('Sign out every other session on your account? This session stays signed in.')) return;
    void run(sessionsStatus, () => api.revokeOtherSessions(), 'Other sessions were signed out.');
  });

  section.addEventListener('click', event => {
    const end = event.target.closest('[data-end-session]');
    if (end) {
      if (end.dataset.current === 'true') { void run(sessionsStatus, async () => { await api.signOut(); return true; }, ''); return; }
      if (!window.confirm('End this session? That browser will need to sign in again.')) return;
      void run(sessionsStatus, () => api.revokeSession(end.dataset.endSession), 'The session was ended.');
      return;
    }
    const remove = event.target.closest('[data-remove-device]');
    if (remove) {
      const device = devices.find(item => item.id === remove.dataset.removeDevice);
      if (!window.confirm(`Remove ${device?.label || 'this device'}? Its sessions end now and it must be verified again by email.`)) return;
      const own = remove.dataset.removeDevice === currentDeviceId;
      void run(sessionsStatus, async () => {
        await api.revokeDevice(remove.dataset.removeDevice);
        if (!own) return false;
        await api.signOut();
        return true;
      }, 'The device was removed.');
    }
  });

  void run(deviceStatus, async () => {}, '');
  return { refresh };
}

// Administrator audit: recompute every investor's event chain and review recent security activity.
export function mountSecurityAudit(page, { verifyChain, recentEvents, escape: esc }) {
  const panel = document.createElement('section');
  panel.className = 'investor-panel provider-section security-audit';
  panel.setAttribute('aria-labelledby', 'securityAuditTitle');
  panel.innerHTML = `<div class="investor-panel-head"><div><span class="investor-kicker">SECURITY OPERATIONS</span><h2 id="securityAuditTitle">Account activity audit</h2></div>
    <button class="investor-quiet" type="button" data-audit-run>Verify activity log</button></div>
    <p class="investor-panel-copy">Recomputes each investor’s hash chain. A break means an entry was altered or removed outside Kete’s logging functions and must be investigated as a security incident.</p>
    <p class="verification-status" role="status" aria-live="polite" data-audit-status></p>
    <div class="investor-table-wrap"><table class="investor-table security-table"><thead><tr><th>When</th><th>Investor</th><th>Activity</th><th>Recorded by</th></tr></thead><tbody data-audit-events><tr><td colspan="4">Loading recent activity…</td></tr></tbody></table></div>`;
  page.append(panel);
  const status = panel.querySelector('[data-audit-status]');
  const body = panel.querySelector('[data-audit-events]');
  const button = panel.querySelector('[data-audit-run]');

  async function load() {
    button.disabled = true;
    status.textContent = 'Verifying the activity log…';
    try {
      const [chains, events] = await Promise.all([verifyChain(), recentEvents()]);
      const broken = chains.filter(chain => chain.first_break !== null);
      const total = chains.reduce((sum, chain) => sum + Number(chain.events), 0);
      status.textContent = broken.length
        ? `Integrity check failed for ${broken.length} investor${broken.length === 1 ? '' : 's'}. First altered entries: ${broken.map(chain => chain.first_break).join(', ')}.`
        : `Integrity verified: ${total} event${total === 1 ? '' : 's'} across ${chains.length} investor${chains.length === 1 ? '' : 's'}.`;
      status.classList.toggle('negative', broken.length > 0);
      body.innerHTML = events.length ? events.map(event => `<tr><td>${esc(new Date(event.occurred_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</td>
        <td><small>${esc(String(event.user_id).slice(0, 8))}…</small></td><td><strong>${esc(describeSecurityEvent(event))}</strong></td>
        <td>${event.source === 'client' ? 'Kete app report' : 'Kete database'}</td></tr>`).join('') : '<tr><td colspan="4">No security activity has been recorded.</td></tr>';
    } catch (error) {
      status.textContent = error.message || 'The activity log could not be verified.';
    } finally {
      button.disabled = false;
    }
  }
  button.addEventListener('click', load);
  void load();
}

const fraudRules = {
  verification_abuse: ['Repeated refused device verifications', 'Three or more refused verifications within an hour.'],
  new_device_burst: ['Burst of new devices', 'Three or more new devices within 24 hours.'],
  network_spread: ['Sign-ins from several networks', 'Sign-ins from three or more network prefixes within an hour.'],
  blocked_order_attempts: ['Repeated orders from an unverified device', 'Three or more orders refused on unverified devices within an hour.'],
  sensitive_change_unverified: ['Sensitive change from an unverified device', 'Password, passkey or authenticator removal, or signing out other sessions, without a verified device or fresh email proof.']
};
export const fraudRuleLabel = rule => fraudRules[rule]?.[0] || rule;

// Administrator queue: review, escalate, dismiss or resolve fraud cases. High-severity and escalated cases hold orders.
export function mountFraudQueue(page, { listCases, review, currentUserId, escape: esc }) {
  const panel = document.createElement('section');
  panel.className = 'investor-panel provider-section security-audit';
  panel.setAttribute('aria-labelledby', 'fraudQueueTitle');
  panel.innerHTML = `<div class="investor-panel-head"><div><span class="investor-kicker">FRAUD MONITORING</span><h2 id="fraudQueueTitle">Case review</h2></div>
    <button class="investor-quiet" type="button" data-fraud-refresh>Refresh</button></div>
    <p class="investor-panel-copy">Rules run on every security event. High-severity and escalated cases pause the investor’s orders and funding until another administrator dismisses or resolves them with a note. You cannot review a case on your own account.</p>
    <p class="verification-status" role="status" aria-live="polite" data-fraud-status></p>
    <div data-fraud-cases>Loading cases…</div>`;
  page.append(panel);
  const status = panel.querySelector('[data-fraud-status]');
  const list = panel.querySelector('[data-fraud-cases]');
  const refreshButton = panel.querySelector('[data-fraud-refresh]');
  const when = value => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

  async function load(message = '') {
    refreshButton.disabled = true;
    try {
      const cases = await listCases();
      const active = cases.filter(item => ['open', 'reviewing', 'escalated'].includes(item.status));
      status.textContent = message || `${active.length} active case${active.length === 1 ? '' : 's'} · ${cases.length - active.length} closed shown.`;
      list.innerHTML = cases.length ? `<div class="investor-table-wrap"><table class="investor-table security-table"><thead><tr><th>Case</th><th>Investor</th><th>Severity</th><th>Status</th><th>Signals</th><th>Opened</th><th>Last signal</th><th>Decision</th></tr></thead><tbody>${cases.map(item => {
        const closed = ['dismissed', 'resolved'].includes(item.status);
        const own = item.user_id === currentUserId;
        const holding = !closed && (item.severity === 'high' || item.status === 'escalated');
        return `<tr><td><strong>${esc(fraudRuleLabel(item.rule))}</strong><small>${esc(fraudRules[item.rule]?.[1] || '')}</small>${item.review_note ? `<small>Note: ${esc(item.review_note)}</small>` : ''}</td>
          <td><small>${esc(String(item.user_id).slice(0, 8))}…</small></td>
          <td><span class="security-pill ${item.severity === 'high' ? '' : 'medium'}">${esc(item.severity)}</span></td>
          <td>${esc(item.status)}${holding ? '<small>Orders paused</small>' : ''}</td><td>${esc(item.signals)}</td>
          <td>${esc(when(item.opened_at))}</td><td>${esc(when(item.last_signal_at))}</td>
          <td>${closed ? `<small>Closed ${item.reviewed_at ? esc(when(item.reviewed_at)) : ''}</small>` : own ? '<small>Another administrator must review this case.</small>' : `<form class="fraud-decision" data-case="${esc(item.id)}">
            <label class="sr-only" for="decision-${esc(item.id)}">Decision</label><select id="decision-${esc(item.id)}" name="decision">
              ${item.status === 'open' ? '<option value="reviewing">Start review</option>' : ''}<option value="escalated">Escalate and pause orders</option><option value="dismissed">Dismiss</option><option value="resolved">Resolve</option></select>
            <label class="sr-only" for="note-${esc(item.id)}">Note</label><input id="note-${esc(item.id)}" name="note" maxlength="500" placeholder="Note (required to close or escalate)">
            <button class="investor-quiet" type="submit">Record</button></form>`}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<p class="investor-panel-copy">No fraud cases have been opened.</p>';
    } catch (error) {
      status.textContent = error.message || 'Fraud cases could not be loaded.';
    } finally {
      refreshButton.disabled = false;
    }
  }

  list.addEventListener('submit', async event => {
    const form = event.target.closest('.fraud-decision');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'Recording the decision…';
    try {
      const result = await review(Number(form.dataset.case), form.elements.decision.value, form.elements.note.value.trim());
      await load(`Decision recorded. Orders for this investor are ${result?.hold ? 'still paused' : 'not paused by open cases'}.`);
    } catch (error) {
      status.textContent = error.message || 'The decision could not be recorded.';
      button.disabled = false;
    }
  });
  refreshButton.addEventListener('click', () => load());
  void load();
}
