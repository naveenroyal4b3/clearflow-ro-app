// Checks the database's row-level security directly, the way a tampered app or script would call it.
import { createClient } from '@supabase/supabase-js';
import { test, expect, uniqueEmail, password } from './helpers.mjs';

const url = process.env.E2E_SUPABASE_URL;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.E2E_SECRET_KEY, options);

async function signedIn(email) {
  const client = createClient(url, process.env.E2E_PUBLISHABLE_KEY, options);
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return client;
}

async function member(organizationId, role, customerId = null) {
  const email = uniqueEmail(role);
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const update = await admin.from('profiles').update({ organization_id: organizationId, role, customer_id: customerId }).eq('user_id', data.user.id);
  if (update.error) throw update.error;
  return { id: data.user.id, client: await signedIn(email) };
}

let business;

test.beforeAll(async () => {
  const ownerEmail = uniqueEmail('owner');
  const created = await admin.auth.admin.createUser({ email: ownerEmail, password, email_confirm: true });
  if (created.error) throw created.error;
  const owner = await signedIn(ownerEmail);
  const { data: organizationId, error } = await owner.rpc('create_organization', { organization_name: 'Security RO', organization_gstin: '36ABCDE1234F1Z5' });
  if (error) throw error;
  const must = result => { if (result.error) throw result.error; };
  must(await owner.from('customers').insert([
    { organization_id: organizationId, id: 'C-1', name: 'Customer One', phone: '1' },
    { organization_id: organizationId, id: 'C-2', name: 'Customer Two', phone: '2' }
  ]));
  must(await owner.from('products').insert({ organization_id: organizationId, id: 'P-1', name: 'Filter', category: 'Spare parts', hsn_code: '8421', stock: 10 }));
  must(await owner.from('product_prices').insert(['customer', 'technician', 'shop'].map((audience, index) => ({ organization_id: organizationId, product_id: 'P-1', audience, amount: 300 - index * 50 }))));
  for (const customerId of ['C-1', 'C-2']) {
    must(await owner.rpc('create_sales_document', { p_document_type: 'Invoice', p_customer_id: customerId, p_document_date: '2026-10-28', p_due_date: null, p_gst_enabled: true, p_line_items: [{ product_id: 'P-1', quantity: 1, unit_price: 300 }] }));
  }
  business = {
    organizationId,
    owner,
    technician: await member(organizationId, 'technician'),
    shop: await member(organizationId, 'shop'),
    customer: await member(organizationId, 'customer', 'C-1')
  };
});

test('each role reads only its own price tier', async () => {
  for (const role of ['technician', 'shop', 'customer']) {
    const { data } = await business[role].client.from('product_prices').select('audience');
    expect(data.map(row => row.audience)).toEqual([role]);
  }
});

test('customers see only their own customer record and invoices', async () => {
  const { client } = business.customer;
  expect((await client.from('customers').select('id')).data.map(row => row.id)).toEqual(['C-1']);
  const documents = (await client.from('sales_documents').select('customer_id')).data;
  expect(documents.map(row => row.customer_id)).toEqual(['C-1']);
});

test('shops and unassigned technicians cannot read customers', async () => {
  expect((await business.shop.client.from('customers').select('id')).data).toEqual([]);
  expect((await business.technician.client.from('customers').select('id')).data).toEqual([]);
});

test('only owners can change prices, products and customers', async () => {
  for (const role of ['technician', 'shop', 'customer']) {
    const { client } = business[role];
    await client.from('product_prices').update({ amount: 1 }).eq('product_id', 'P-1');
    await client.from('products').update({ stock: 0 }).eq('id', 'P-1');
    await client.from('customers').update({ name: 'Hacked' }).eq('id', 'C-1');
  }
  const { data: prices } = await admin.from('product_prices').select('amount').eq('organization_id', business.organizationId);
  expect(prices.map(row => Number(row.amount)).sort()).toEqual([200, 250, 300]);
  const { data: product } = await admin.from('products').select('stock').eq('organization_id', business.organizationId).single();
  expect(product.stock).toBe(8);
  const { data: customer } = await admin.from('customers').select('name').eq('organization_id', business.organizationId).eq('id', 'C-1').single();
  expect(customer.name).toBe('Customer One');
});

test('team members cannot promote themselves to owner', async () => {
  const { client, id } = business.technician;
  await client.from('profiles').update({ role: 'owner' }).eq('user_id', id);
  const { data } = await admin.from('profiles').select('role').eq('user_id', id).single();
  expect(data.role).toBe('technician');
});

test('only owners can create invoices', async () => {
  const { error } = await business.shop.client.rpc('create_sales_document', { p_document_type: 'Invoice', p_customer_id: 'C-1', p_document_date: '2026-10-28', p_due_date: null, p_gst_enabled: true, p_line_items: [{ product_id: 'P-1', quantity: 1, unit_price: 1 }] });
  expect(error?.message).toMatch(/only an owner/i);
});

test('the audit log records changes and only owners can read it', async () => {
  const { data: ownerView } = await business.owner.from('audit_log').select('table_name, action');
  expect(ownerView).toEqual(expect.arrayContaining([
    { table_name: 'customers', action: 'insert' },
    { table_name: 'sales_documents', action: 'insert' }
  ]));
  expect((await business.technician.client.from('audit_log').select('id')).data).toEqual([]);
});

test('app errors can be reported but not read back', async () => {
  const anonymous = createClient(url, process.env.E2E_PUBLISHABLE_KEY, options);
  expect((await anonymous.from('client_errors').insert({ message: 'e2e anonymous error' })).error).toBeNull();
  const message = `e2e signed-in error ${Date.now()}`;
  expect((await business.customer.client.from('client_errors').insert({ message })).error).toBeNull();
  expect((await business.owner.from('client_errors').select('id')).data).toEqual([]);
  const { data } = await admin.from('client_errors').select('user_id').eq('message', message).single();
  expect(data.user_id).toBe(business.customer.id);
});

test('nobody can read another business', async () => {
  const outsiderEmail = uniqueEmail('outsider');
  await admin.auth.admin.createUser({ email: outsiderEmail, password, email_confirm: true });
  const outsider = await signedIn(outsiderEmail);
  await outsider.rpc('create_organization', { organization_name: 'Other RO' });
  for (const table of ['customers', 'products', 'product_prices', 'sales_documents', 'audit_log']) {
    const { data } = await outsider.from(table).select('organization_id').eq('organization_id', business.organizationId);
    expect(data, table).toEqual([]);
  }
});

test('only platform admins can change the shared catalogue photos', async () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const key = `e2e security ${Date.now()}`;
  // A business owner can read the list but not add to it.
  expect((await business.owner.from('catalog_photos').select('key')).error).toBeNull();
  expect((await business.owner.from('catalog_photos').insert({ key, path: 'x.jpg' })).error).not.toBeNull();
  expect((await business.owner.storage.from('catalog-photos').upload(`${Date.now()}.png`, png, { contentType: 'image/png' })).error).not.toBeNull();
  expect((await business.owner.rpc('is_platform_admin')).data).toBe(false);

  const email = uniqueEmail('platform-admin');
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  expect((await admin.from('platform_admins').insert({ user_id: data.user.id })).error).toBeNull();
  const operator = await signedIn(email);
  expect((await operator.rpc('is_platform_admin')).data).toBe(true);
  expect((await operator.from('catalog_photos').insert({ key, path: 'x.jpg' })).error).toBeNull();
  expect((await operator.from('catalog_photos').delete().eq('key', key)).error).toBeNull();
  // Nobody can make themselves an admin.
  expect((await business.owner.from('platform_admins').insert({ user_id: data.user.id })).error).not.toBeNull();
});

test('app feedback reaches only platform admins and its sender cannot be faked', async () => {
  const sender = business.technician.client;
  const message = `e2e app feedback ${Date.now()}`;
  const entry = { kind: 'Problem', page: 'jobs', message, platform: 'web', app_version: '2.0.0' };
  // Who sent it is filled in by the database; the sender cannot set it.
  expect((await sender.from('app_feedback').insert({ ...entry, business: 'Someone else' })).error).not.toBeNull();
  expect((await sender.from('app_feedback').insert(entry)).error).toBeNull();
  // Nobody in the business can read it, including the owner.
  for (const client of [sender, business.owner]) {
    expect((await client.from('app_feedback').select('id').eq('message', message)).data).toEqual([]);
    await client.from('app_feedback').delete().eq('message', message);
  }
  const { data } = await admin.from('app_feedback').select('business, role, user_id').eq('message', message);
  expect(data).toEqual([{ business: 'Security RO', role: 'technician', user_id: business.technician.id }]);
  await admin.from('app_feedback').delete().eq('message', message);
});

test('every 10 paying referrals give the referrer 1 free month, the referral cannot be faked, and partners get none', async () => {
  const { data: referrer } = await admin.from('organizations').select('referral_code, paid_until, trial_ends_at').eq('id', business.organizationId).single();
  expect(referrer.referral_code).toMatch(/^[A-Z0-9]{6}$/);
  const email = uniqueEmail('referred-owner');
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const owner = await signedIn(email);
  const { data: organizationId } = await owner.rpc('create_organization', { organization_name: 'Referred RO', organization_gstin: null });
  // Owners cannot set the referral columns themselves, or use their own code or a wrong one.
  expect((await owner.from('organizations').update({ referred_by: business.organizationId }).eq('id', organizationId)).error).not.toBeNull();
  expect((await owner.from('organizations').update({ is_partner: true }).eq('id', organizationId)).error).not.toBeNull();
  const { data: own } = await owner.from('organizations').select('referral_code').eq('id', organizationId).single();
  expect((await owner.rpc('apply_referral', { code: own.referral_code })).error).not.toBeNull();
  expect((await owner.rpc('apply_referral', { code: 'ZZZZZZ' })).error).not.toBeNull();
  // A technician cannot enter one for the business.
  expect((await business.technician.client.rpc('apply_referral', { code: own.referral_code })).error).not.toBeNull();
  expect((await owner.rpc('apply_referral', { code: referrer.referral_code.toLowerCase() })).error).toBeNull();
  expect((await owner.rpc('apply_referral', { code: referrer.referral_code })).error).not.toBeNull();

  // The first payment counts the referral; the new business gets no extra days.
  const before = await admin.from('organizations').select('paid_until, referral_months_given').eq('id', business.organizationId).single();
  const paidUntil = new Date(Date.now() + 30 * 86400000);
  expect((await admin.from('organizations').update({ paid_until: paidUntil.toISOString() }).eq('id', organizationId)).error).toBeNull();
  const { data: referred } = await admin.from('organizations').select('paid_until, referral_rewarded_at').eq('id', organizationId).single();
  expect(Date.parse(referred.paid_until)).toBe(paidUntil.getTime());
  expect(referred.referral_rewarded_at).not.toBeNull();
  const { data: stats } = await business.owner.rpc('my_referrals');
  const progress = Array.isArray(stats) ? stats[0] : stats;
  expect(progress.paying).toBeGreaterThanOrEqual(1);
  expect(progress.is_partner).toBe(false);

  // More paying referrals up to the next multiple of 10: then exactly 1 month is added for the referrer.
  const others = [];
  for (let index = progress.paying; index % 10 !== 0; index++) {
    const { data: extra, error } = await admin.from('organizations').insert({ name: `Referred RO ${index + 1}`, created_by: created.data.user.id, referred_by: business.organizationId }).select('id').single();
    if (error) throw error;
    others.push(extra.id);
  }
  const last = others.pop();
  for (const id of others) await admin.from('organizations').update({ paid_until: paidUntil.toISOString() }).eq('id', id);
  const { data: almost } = await admin.from('organizations').select('paid_until, referral_months_given').eq('id', business.organizationId).single();
  expect(almost.referral_months_given).toBe(before.data.referral_months_given);
  expect(almost.paid_until).toBe(before.data.paid_until);
  if (last) {
    await admin.from('organizations').update({ paid_until: paidUntil.toISOString() }).eq('id', last);
    const { data: after } = await admin.from('organizations').select('paid_until, referral_months_given').eq('id', business.organizationId).single();
    expect(after.referral_months_given).toBe(before.data.referral_months_given + 1);
    const base = Math.max(Date.parse(referrer.trial_ends_at), referrer.paid_until ? Date.parse(referrer.paid_until) : 0, Date.now() - 60000);
    expect(Date.parse(after.paid_until)).toBeGreaterThanOrEqual(base + 28 * 86400000 - 120000);
    expect(Date.parse(after.paid_until)).toBeLessThanOrEqual(Date.now() + 400 * 86400000);
  }
  // A later renewal of a referred business gives no second count.
  const renewed = new Date(Date.now() + 400 * 86400000).toISOString();
  await admin.from('organizations').update({ paid_until: renewed }).eq('id', organizationId);
  const { data: again } = await admin.from('organizations').select('paid_until').eq('id', organizationId).single();
  expect(Date.parse(again.paid_until)).toBe(Date.parse(renewed));

  // A partner's referrals earn commission, never free months.
  const partnerOwner = uniqueEmail('partner-owner');
  const partnerUser = await admin.auth.admin.createUser({ email: partnerOwner, password, email_confirm: true });
  if (partnerUser.error) throw partnerUser.error;
  const { data: partner } = await admin.from('organizations').insert({ name: 'Partner Sales', created_by: partnerUser.data.user.id, is_partner: true }).select('id, paid_until').single();
  const referredByPartner = [];
  for (let index = 0; index < 10; index++) {
    const { data: extra } = await admin.from('organizations').insert({ name: `Partner lead ${index + 1}`, created_by: partnerUser.data.user.id, referred_by: partner.id }).select('id').single();
    referredByPartner.push(extra.id);
    await admin.from('organizations').update({ paid_until: paidUntil.toISOString() }).eq('id', extra.id);
  }
  const { data: partnerAfter } = await admin.from('organizations').select('paid_until, referral_months_given').eq('id', partner.id).single();
  expect(partnerAfter).toEqual({ paid_until: partner.paid_until, referral_months_given: 0 });
  await admin.from('organizations').delete().in('id', [...referredByPartner, partner.id, ...others, ...(last ? [last] : [])]);
});
