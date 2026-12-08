const badge = document.querySelector('.preview-pill');

if (badge) {
  badge.setAttribute('role', 'status');
  badge.setAttribute('aria-live', 'polite');
  badge.title = 'Checking Kete’s Alpaca paper trading connection';

  try {
    const response = await fetch('/api/alpaca-status', { cache: 'no-store' });
    const result = await response.json();

    if (response.ok && result.connected && result.environment === 'paper') {
      badge.innerHTML = '<span></span> Alpaca paper · Active';
      badge.title = 'Connected to Alpaca paper trading. Simulated environment only.';
      badge.dataset.connection = 'active';
    } else {
      badge.innerHTML = '<span></span> Sample data';
      badge.title = 'Alpaca paper trading is not connected in this deployment.';
      badge.dataset.connection = 'inactive';
    }
  } catch {
    badge.innerHTML = '<span></span> Sample data';
    badge.title = 'Market examples are illustrative. Paper connection unavailable.';
    badge.dataset.connection = 'unavailable';
  }
}
