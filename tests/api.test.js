process.env.NODE_ENV = 'test';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db');

const CUSTOMER = '1000000001';
const MERCHANT = '2000000001';
const FEE = '9000000001';

const register = (body) => request(app).post('/api/v1/accounts').send(body);
const pay = (body, headers = {}) => request(app).post('/api/v1/payments/bills').set(headers).send(body);
const statement = (acc) => request(app).get(`/api/v1/accounts/${acc}/mini-statement`);
const balanceOf = async (acc) =>
  (await db.query('SELECT balance FROM accounts WHERE account_number = $1', [acc])).rows[0].balance;

before(async () => {
  await db.query('DROP TABLE IF EXISTS transactions, payments, accounts CASCADE');
  await db.migrate();
});
after(() => db.close());

describe('Account registration', () => {
  test('registers a customer and a merchant', async () => {
    const c = await register({ accountNumber: CUSTOMER, name: 'Jane Wanjiku', accountType: 'CUSTOMER', openingBalance: 5000 });
    assert.equal(c.status, 201);
    assert.equal(c.body.data.balance.amount, 5000);

    const m = await register({ accountNumber: MERCHANT, name: 'Kenya Power', accountType: 'MERCHANT', openingBalance: 0 });
    assert.equal(m.status, 201);
  });

  test('rejects duplicates with 409', async () => {
    const r = await register({ accountNumber: CUSTOMER, name: 'Dup', accountType: 'CUSTOMER', openingBalance: 1 });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'ACCOUNT_EXISTS');
  });

  test('validates input', async () => {
    const r = await register({ accountNumber: '12', accountType: 'SAVINGS', openingBalance: -5 });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
    const fields = r.body.error.details.map((d) => d.field);
    for (const f of ['accountNumber', 'name', 'accountType', 'openingBalance']) assert.ok(fields.includes(f), f);
  });

  test('rejects malformed JSON', async () => {
    const r = await request(app).post('/api/v1/accounts').set('Content-Type', 'application/json').send('{bad');
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'INVALID_JSON');
  });
});

describe('Bill payment', () => {
  test('debits customer (amount + 30), credits merchant and fee account', async () => {
    const r = await pay({ customerAccountNumber: CUSTOMER, merchantAccountNumber: MERCHANT, amount: 1500, billReference: 'METER-778812' });
    assert.equal(r.status, 201);
    assert.match(r.body.data.reference, /^BP-\d{8}-[0-9A-F]{8}$/);
    assert.equal(r.body.data.totalDebited.amount, 1530);

    assert.equal(await balanceOf(CUSTOMER), 347000); // 5000 - 1530 = 3470.00
    assert.equal(await balanceOf(MERCHANT), 150000);
    assert.equal(await balanceOf(FEE), 3000);
  });

  test('insufficient funds leaves every balance untouched', async () => {
    const before = await Promise.all([CUSTOMER, MERCHANT, FEE].map(balanceOf));
    const r = await pay({ customerAccountNumber: CUSTOMER, merchantAccountNumber: MERCHANT, amount: 3450 }); // needs 3480
    assert.equal(r.status, 422);
    assert.equal(r.body.error.code, 'INSUFFICIENT_FUNDS');
    assert.deepEqual(await Promise.all([CUSTOMER, MERCHANT, FEE].map(balanceOf)), before);
  });

  test('unknown merchant -> 404, wrong account type -> 422', async () => {
    const a = await pay({ customerAccountNumber: CUSTOMER, merchantAccountNumber: '2999999999', amount: 10 });
    assert.equal(a.status, 404);
    const b = await pay({ customerAccountNumber: MERCHANT, merchantAccountNumber: CUSTOMER, amount: 10 });
    assert.equal(b.status, 422);
    assert.equal(b.body.error.code, 'INVALID_ACCOUNT_TYPE');
  });

  test('Idempotency-Key prevents double charging', async () => {
    const body = { customerAccountNumber: CUSTOMER, merchantAccountNumber: MERCHANT, amount: 100 };
    const headers = { 'Idempotency-Key': 'retry-test-0001' };
    const first = await pay(body, headers);
    const second = await pay(body, headers);
    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    assert.equal(first.body.data.reference, second.body.data.reference);
    assert.equal(await balanceOf(CUSTOMER), 334000); // charged once: 3470 - 130
  });

  test('concurrent payments never overdraw the account', async () => {
    // balance 3340 -> each payment costs 1030, so only 3 of 6 can succeed
    const results = await Promise.all(
      Array.from({ length: 6 }, () => pay({ customerAccountNumber: CUSTOMER, merchantAccountNumber: MERCHANT, amount: 1000 }))
    );
    const ok = results.filter((r) => r.status === 201).length;
    assert.equal(ok, 3);
    assert.equal(await balanceOf(CUSTOMER), 334000 - 3 * 103000);
  });
});

describe('Mini-statement', () => {
  test('returns last 5 transactions with available balance', async () => {
    const r = await statement(CUSTOMER);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.transactions.length, 5);
    assert.equal(r.body.data.availableBalance.amount, 250);
    assert.equal(r.body.data.account.accountNumber, '******0001');
    assert.equal(r.body.data.transactions[0].balanceAfter.amount, 250); // newest first
  });

  test('404 for unknown account', async () => {
    const r = await statement('1234567890');
    assert.equal(r.status, 404);
  });
});
