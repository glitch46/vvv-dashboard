// Run with: node --test scripts/test_unstaker_activity_ui.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'unstaker_activity.js'), 'utf8');

class Element {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.classList = { toggle() {} };
    this.text = '';
  }
  set textContent(value) { this.text = String(value); this.children = []; }
  get textContent() { return this.text + this.children.map(child => child.textContent).join(''); }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); return child; }
  replaceChildren(...children) { this.text = ''; this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  querySelectorAll() { return this.children; }
  addEventListener() {}
  createCaption() { return this.appendChild(new Element()); }
  createTHead() { return this.appendChild(new Element()); }
  createTBody() { return this.appendChild(new Element()); }
  insertRow() { return this.appendChild(new Element()); }
  insertCell() { return this.appendChild(new Element()); }
}

async function render(rankingDays, wallets, options = {}) {
  const ids = ['unstakerStatus', 'unstakerWallets', 'unstakerSummary', 'unstakerHistory',
    'topUnstakersChart', 'unstakerEmpty', 'unstakerContext', 'unstakerWalletHistory',
    'unstakerWalletDetails', 'unstakerRankingDays', 'unstakerPosition', 'unstakerInitiations', 'unstakerFunding'];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  const document = {
    getElementById: id => elements[id],
    createElement: () => new Element(),
    createTextNode: text => ({ textContent: text })
  };
  const data = { schema_version: 2, ranking_complete: true, ranking_days: rankingDays,
    history_scope: 'all', as_of: new Date().toISOString(), wallets };
  const timers = [];
  await vm.runInNewContext(source, {
    document, fetch: async () => ({ ok: true, json: async () => options.getData ? options.getData(data) : data }), console,
    window: options.poll ? { setInterval(callback) { timers.push(callback); } } : undefined
  });
  elements.refresh = timers[0];
  return elements;
}

const wallet = { address: '0x' + '1'.repeat(40), initiated_amount: 500, status: 'indexing' };

test('wallet labels use the actual 30-day ranking', async () => {
  const elements = await render(30, [wallet]);
  assert.match(elements.unstakerStatus.textContent, /500 VVV initiated in the last 30 days/);
  assert.doesNotMatch(elements.unstakerStatus.textContent, /awaiting its first refresh/);
  assert.equal(elements.unstakerRankingDays.textContent, '30');
  assert.match(elements.unstakerWallets.attributes['aria-label'], /last 30 days/);
  assert.match(elements.unstakerWallets.children[0].title, /initiated in 30 days/);
});

test('previous seven-day snapshots stay correctly labeled during migration', async () => {
  const elements = await render(7, [wallet]);
  assert.match(elements.unstakerStatus.textContent, /initiated in the last 7 days/);
  assert.match(elements.unstakerStatus.textContent, /30-day ranking is awaiting its first refresh/);
  assert.equal(elements.unstakerRankingDays.textContent, '7');
  assert.match(elements.unstakerWallets.children[0].title, /initiated in 7 days/);
});

test('an empty snapshot describes the window actually scanned', async () => {
  const elements = await render(7, []);
  assert.match(elements.unstakerStatus.textContent, /last 7 days/);
  assert.match(elements.unstakerStatus.textContent, /30-day ranking is awaiting its first refresh/);
});

const cooling = {
  address: '0x' + '2'.repeat(40), initiated_amount: 303309.92654307, status: 'complete', claim_count: 0,
  staking_position: { status: 'verified', pending_unstake_vvv: 303309.92654307,
    liquid_vvv: 519.32248093, staked_svvv: 0, claimable_at: '2026-12-17T06:10:09Z',
    cooldown_state: 'cooling_down', as_of: '2026-12-12T16:00:00Z', block: 69500000 },
  initiations: [{ at: '2026-12-10T06:10:09Z', amount: 303309.92654307, tx: '0x' + 'a'.repeat(64) }]
};

test('largest pending cooldown is selected instead of an older larger initiation', async () => {
  const elements = await render(30, [{ ...wallet, initiated_amount: 500001 }, cooling]);
  assert.match(elements.unstakerStatus.textContent, new RegExp(cooling.address));
  assert.match(elements.unstakerPosition.textContent, /Cooling down: 303,309.93 VVV/);
  assert.match(elements.unstakerPosition.textContent, /2026-12-17 06:10:09 UTC/);
  assert.match(elements.unstakerInitiations.textContent, /303,309.93/);
  assert.match(elements.unstakerSummary.textContent, /No verified unstake claims/);
});

test('missing current-position fields are unavailable, not zero balances', async () => {
  const elements = await render(30, [wallet]);
  assert.match(elements.unstakerPosition.textContent, /unavailable does not mean zero/);
});

test('a public funding label is attributed to its source, not recipient ownership', async () => {
  const elements = await render(30, [{ ...cooling, funding_sources: [{
    address: '0x' + '3'.repeat(40), received_vvv: 190000, transactions: 7,
    public_label: { label: 'Wintermute 4', source: 'https://etherscan.io/address/0x' + '3'.repeat(40),
      source_chain: 'Ethereum', checked_on: '2026-12-12' }
  }] }]);
  assert.match(elements.unstakerFunding.textContent, /Wintermute 4/);
  assert.match(elements.unstakerFunding.textContent, /Public label source/);
  assert.match(elements.unstakerFunding.textContent, /do not establish this wallet’s owner/);
});

test('polling replaces buttons and updates the selected position without duplication', async () => {
  let current = cooling;
  const elements = await render(30, [cooling], { poll: true, getData: data => ({ ...data, wallets: [current] }) });
  current = { ...cooling, staking_position: { ...cooling.staking_position, pending_unstake_vvv: 0, cooldown_state: 'no_pending_unstake' } };
  await elements.refresh();
  assert.equal(elements.unstakerWallets.children.length, 1);
  assert.match(elements.unstakerPosition.textContent, /No pending unstake/);
});
