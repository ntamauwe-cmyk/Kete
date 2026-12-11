// Brokers Kete can connect investors to. Each one serves its own markets; an order never moves between brokers,
// because holdings and cash stay with the broker that holds them. Add a broker here with its environment rule
// and an adapter in api/broker.js.
import { brokerEnvironment } from './_mystocks-broker.js';

export const brokers = Object.freeze({
  mystocks: {
    name: 'MyStocks',
    markets: ['NSE', 'NGX', 'JSE', 'GSE', 'BRVM', 'BSE', 'LuSE', 'EGX', 'DSE', 'USE', 'CSE', 'SEM'],
    environment: brokerEnvironment
  },
  alpaca: {
    name: 'Alpaca',
    markets: ['NYSE', 'NASDAQ', 'NYSE ARCA', 'CBOE BZX'],
    // Kete uses Alpaca Paper for testing only. Customer accounts need an Alpaca Broker API agreement first.
    environment: () => ({ mode: 'off', reason: 'Kete has no Alpaca Broker API agreement yet.' })
  }
});

export function brokerList(env = process.env) {
  return Object.entries(brokers).map(([id, broker]) => {
    const { mode, reason } = broker.environment(env);
    return { id, name: broker.name, markets: broker.markets, mode, ...(mode === 'off' ? { reason } : {}) };
  });
}
