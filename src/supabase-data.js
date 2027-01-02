// @ts-check
import { taxBreakup, validPhone } from './gst.js';
const roleLabels = {
  owner: 'Owner',
  technician: 'Technician',
  shop: 'Shop',
  customer: 'Customer'
};

const feedbackStatusLabels = {
  new: 'New',
  in_review: 'In review',
  in_progress: 'In progress',
  planned: 'Planned',
  resolved: 'Resolved',
  closed: 'Closed'
};

function requireData(result) {
  if (result.error) throw result.error;
  return result.data || [];
}

async function selectOrganization(client, table, organizationId) {
  return requireData(await client.from(table).select('*').eq('organization_id', organizationId));
}

export async function loadWorkspace(client, profile) {
  const organizationId = profile.organization_id;
  const [customers, products, prices, jobs, documents, items, payments, feedback, profiles, contracts, suppliers, bills, billItems, deliveries, deposits, workers, attendance, workerPayments, projectStages, rooms, roomBookings, vehicles, drivers, tourPackages, trips] = await Promise.all([
    selectOrganization(client, 'customers', organizationId),
    selectOrganization(client, 'products', organizationId),
    selectOrganization(client, 'product_prices', organizationId),
    selectOrganization(client, 'service_jobs', organizationId),
    selectOrganization(client, 'sales_documents', organizationId),
    selectOrganization(client, 'sales_document_items', organizationId),
    selectOrganization(client, 'document_payments', organizationId),
    selectOrganization(client, 'feedback', organizationId),
    selectOrganization(client, 'profiles', organizationId),
    // AMC contracts, suppliers and purchase bills are the owner's; other roles read none.
    ...(profile.role === 'owner'
      ? ['amc_contracts', 'suppliers', 'purchase_bills', 'purchase_bill_items', 'deliveries', 'jar_deposits', 'workers', 'attendance', 'worker_payments', 'project_stages', 'rooms', 'room_bookings', 'vehicles', 'drivers', 'tour_packages', 'trips'].map(table => selectOrganization(client, table, organizationId))
      : [[], [], [], [], [], [], [], [], [], [], [], [], [], [], [], []])
  ]);

  const priceByProduct = new Map();
  for (const row of prices) {
    if (!priceByProduct.has(row.product_id)) priceByProduct.set(row.product_id, {});
    priceByProduct.get(row.product_id)[row.audience] = Number(row.amount);
  }

  const profileById = new Map(profiles.map(item => [item.user_id, item]));
  const itemsByDocument = new Map();
  for (const item of items) {
    if (!itemsByDocument.has(item.document_id)) itemsByDocument.set(item.document_id, []);
    itemsByDocument.get(item.document_id).push({
      productId: item.product_id,
      name: item.product_name,
      qty: Number(item.quantity),
      price: Number(item.unit_price),
      gst: Number(item.gst_rate),
      hsn: item.hsn_code || '',
      unit: item.unit || 'Nos',
      discount: Number(item.discount) || 0,
      // The BOQ section the line is in (Foundation, Plastering…), or ''.
      section: item.section || ''
    });
  }

  // Payments on each invoice (an advance, part payments), oldest first.
  const paymentsByDocument = new Map();
  for (const payment of [...payments].sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.created_at.localeCompare(b.created_at))) {
    if (!paymentsByDocument.has(payment.document_id)) paymentsByDocument.set(payment.document_id, []);
    paymentsByDocument.get(payment.document_id).push({ id: payment.id, date: payment.paid_on, amount: Number(payment.amount) || 0, method: payment.method, note: payment.note || '' });
  }

  return {
    customers: customers.map(item => ({
      id: item.id,
      name: item.name,
      phone: item.phone,
      email: item.email || '',
      address: item.address || '',
      type: item.customer_type,
      installed: item.installed_on || '',
      purifier: item.purifier || '',
      notes: item.notes || '',
      gstin: item.gstin || '',
      state: item.state_code || '',
      serviceEvery: item.service_every_months ?? null,
      nextService: item.next_service_on || ''
    })),
    products: products.map(item => ({
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description || '',
      hsn: item.hsn_code || '',
      unit: item.unit || 'Nos',
      stock: ['owner', 'technician'].includes(profile.role) ? Number(item.stock) : null,
      gst: Number(item.gst_rate),
      image: item.image_path || '',
      barcode: item.barcode || '',
      ...(priceByProduct.get(item.id) || {})
    })),
    jobs: jobs.map(item => ({
      id: item.id,
      customerId: item.customer_id,
      type: item.job_type,
      date: item.scheduled_for,
      technician: item.technician_name || profileById.get(item.technician_id)?.full_name || '',
      status: item.status,
      notes: item.notes || ''
    })),
    amc: contracts.map(item => ({
      id: item.id,
      customerId: item.customer_id,
      appliance: item.appliance || '',
      start: item.starts_on,
      end: item.ends_on,
      amount: Number(item.amount) || 0,
      visits: item.visits_included ?? 0,
      visitsUsed: item.visits_used ?? 0,
      notes: item.notes || '',
      status: item.status
    })),
    suppliers: suppliers.map(item => ({ id: item.id, name: item.name, phone: item.phone || '', gstin: item.gstin || '', state: item.state_code || '', address: item.address || '' })),
    // Water can deliveries and jar deposits (packaged drinking water businesses).
    deliveries: deliveries.map(item => ({ id: item.id, customerId: item.customer_id, productId: item.product_id, date: item.delivered_on, qty: Number(item.quantity) || 0, empties: item.empties_returned || 0, note: item.note || '', documentId: item.document_id || '' })),
    deposits: deposits.map(item => ({ id: item.id, customerId: item.customer_id, date: item.paid_on, jars: item.jars || 0, amount: Number(item.amount) || 0, method: item.method, note: item.note || '' })),
    // Labour: workers, their attendance and the advances and wages paid (contractors).
    workers: workers.map(item => ({ id: item.id, name: item.name, phone: item.phone || '', skill: item.skill || '', dailyWage: Number(item.daily_wage) || 0, active: item.active !== false })).sort((a, b) => a.name.localeCompare(b.name)),
    attendance: attendance.map(item => ({ id: item.id, workerId: item.worker_id, date: item.worked_on, status: item.status, wage: Number(item.wage) || 0, customerId: item.customer_id || '', note: item.note || '' })),
    workerPayments: workerPayments.map(item => ({ id: item.id, workerId: item.worker_id, date: item.paid_on, amount: Number(item.amount) || 0, kind: item.kind, method: item.method, note: item.note || '' })).sort((a, b) => b.date.localeCompare(a.date)),
    // Project stages for each site (builders and contractors).
    stages: projectStages.map(item => ({ id: item.id, customerId: item.customer_id, name: item.name, start: item.starts_on || '', end: item.ends_on || '', status: item.status, doneOn: item.done_on || '', amount: Number(item.amount) || 0, order: item.sort_order || 0, note: item.note || '' })),
    // Rooms and bookings (homestays, hotels and lodges).
    rooms: rooms.map(item => ({ id: item.id, name: item.name, productId: item.product_id, rate: Number(item.rate) || 0, beds: item.beds || 1, status: item.status, note: item.note || '', order: item.sort_order || 0 })),
    bookings: roomBookings.map(item => ({ id: item.id, roomId: item.room_id, customerId: item.customer_id, checkIn: item.check_in, checkOut: item.check_out, adults: item.adults || 1, children: item.children || 0, status: item.status, advance: Number(item.advance) || 0, idType: item.id_type || '', idNumber: item.id_number || '', nationality: item.nationality || 'Indian', comingFrom: item.coming_from || '', goingTo: item.going_to || '', purpose: item.purpose || '', note: item.note || '', checkedInAt: item.checked_in_at || '', checkedOutAt: item.checked_out_at || '', invoiceId: item.invoice_id || '' })).sort((a, b) => a.checkIn.localeCompare(b.checkIn)),
    // Vehicles, drivers, tour packages and trips (travels, tours and cabs).
    vehicles: vehicles.map(item => ({ id: item.id, name: item.name, regNumber: item.reg_number || '', kind: item.kind || 'Other', seats: item.seats || 1, productId: item.product_id, rate: Number(item.rate) || 0, status: item.status, insuranceUntil: item.insurance_until || '', permitUntil: item.permit_until || '', fitnessUntil: item.fitness_until || '', pollutionUntil: item.pollution_until || '', note: item.note || '', order: item.sort_order || 0 })),
    drivers: drivers.map(item => ({ id: item.id, name: item.name, phone: item.phone || '', licenceNumber: item.licence_number || '', licenceUntil: item.licence_until || '', bata: Number(item.bata) || 0, active: item.active !== false, note: item.note || '' })).sort((a, b) => a.name.localeCompare(b.name)),
    tourPackages: tourPackages.map(item => ({ id: item.id, name: item.name, productId: item.product_id, price: Number(item.price) || 0, days: item.days || 1, places: item.places || '', includes: item.includes || '', active: item.active !== false })).sort((a, b) => a.name.localeCompare(b.name)),
    trips: trips.map(item => ({ id: item.id, customerId: item.customer_id, billing: item.billing, productId: item.product_id, vehicleId: item.vehicle_id || '', driverId: item.driver_id || '', packageId: item.package_id || '', start: item.starts_on, end: item.ends_on, pickup: item.pickup || '', destination: item.destination || '', passengers: item.passengers || 1, status: item.status, rate: Number(item.rate) || 0, minKm: item.min_km || 0, startKm: item.start_km ?? null, endKm: item.end_km ?? null, tolls: Number(item.tolls) || 0, advance: Number(item.advance) || 0, startedAt: item.started_at || '', endedAt: item.ended_at || '', invoiceId: item.invoice_id || '', note: item.note || '' })).sort((a, b) => a.start.localeCompare(b.start)),
    purchases: bills.map(bill => ({
      id: bill.id,
      supplierId: bill.supplier_id,
      billNumber: bill.bill_number || '',
      date: bill.bill_date,
      gst: bill.gst_enabled,
      items: billItems.filter(item => item.bill_id === bill.id).sort((a, b) => a.line_no - b.line_no)
        .map(item => ({ productId: item.product_id, qty: Number(item.quantity), rate: Number(item.rate) || 0, gst: Number(item.gst_rate) || 0 }))
    })).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
    documents: documents.map(item => ({
      id: item.id,
      type: item.document_type,
      customerId: item.customer_id,
      date: item.document_date,
      due: item.due_date || '',
      gst: item.gst_enabled,
      status: item.status,
      seller: { name: item.seller_name, gstin: item.seller_gstin, address: item.seller_address, state: item.seller_state_code, phone: item.seller_phone },
      buyer: { name: item.buyer_name, gstin: item.buyer_gstin, address: item.buyer_address, state: item.buyer_state_code },
      items: itemsByDocument.get(item.id) || [],
      payments: paymentsByDocument.get(item.id) || [],
      // A credit note's invoice, and why the goods came back.
      originalId: item.original_document_id || '',
      reason: item.reason || ''
    })).map((doc, index, all) => doc.type !== 'Invoice' ? doc : ({
      ...doc,
      // What credit notes against this invoice have taken off it.
      credited: Math.round(all.filter(note => note.type === 'Credit note' && note.status !== 'Cancelled' && note.originalId === doc.id)
        .reduce((sum, note) => sum + taxBreakup(note.items, { gstEnabled: note.gst }).total, 0) * 100) / 100
    })),
    feedback: feedback.map(item => ({
      id: item.id,
      customerId: item.customer_id || '',
      type: item.category,
      priority: item.priority,
      title: item.title,
      description: item.description,
      reference: item.reference || '',
      name: item.submitter_name || profileById.get(item.submitter_user_id)?.full_name || '',
      phone: item.submitter_phone || profileById.get(item.submitter_user_id)?.phone || '',
      email: item.submitter_email || profileById.get(item.submitter_user_id)?.login_email || '',
      status: feedbackStatusLabels[item.status] || 'New',
      date: item.created_at.slice(0, 10),
      createdAt: item.created_at
    })),
    accounts: profiles.map(item => ({
      id: item.user_id,
      name: item.full_name,
      username: item.login_email,
      role: roleLabels[item.role] || item.role,
      phone: item.phone,
      address: item.business_address,
      gstin: item.gstin,
      linked: item.customer_id || item.business_name || '',
      status: item.active ? 'Active' : 'Inactive'
    }))
  };
}

export async function saveWorkspaceRecords(client, profile, collection, records, profiles = []) {
  const organizationId = profile.organization_id;
  const entries = Array.isArray(records) ? records : [records];
  let result;

  if (collection === 'customers') {
    result = await client.from('customers').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      name: item.name,
      phone: item.phone,
      email: item.email || null,
      address: item.address || '',
      customer_type: item.type || 'Residential',
      installed_on: item.installed || null,
      purifier: item.purifier || '',
      notes: item.notes || '',
      gstin: (item.gstin || '').trim().toUpperCase(),
      state_code: item.state || '',
      service_every_months: Number(item.serviceEvery) || null,
      next_service_on: item.nextService || null
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'products') {
    result = await client.from('products').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description || '',
      hsn_code: (item.hsn || '').trim(),
      unit: item.unit || 'Nos',
      stock: Number(item.stock) || 0,
      gst_rate: Number(item.gst) || 0,
      image_path: item.image || null,
      barcode: String(item.barcode || '').trim().slice(0, 64) || null,
      active: true
    })), { onConflict: 'organization_id,id' });
    if (result.error) throw result.error;
    const priceRows = entries.flatMap(item => ['customer', 'technician', 'shop'].map(audience => ({
      organization_id: organizationId,
      product_id: item.id,
      audience,
      amount: Number(item[audience]) || 0
    })));
    result = await client.from('product_prices').upsert(priceRows, { onConflict: 'organization_id,product_id,audience' });
  } else if (collection === 'jobs') {
    result = await client.from('service_jobs').upsert(entries.map(item => {
      const technician = profiles.find(account => account.full_name === item.technician || account.name === item.technician);
      return {
        organization_id: organizationId,
        id: item.id,
        customer_id: item.customerId,
        job_type: item.type,
        scheduled_for: item.date,
        technician_id: technician?.user_id || technician?.id || null,
        technician_name: item.technician || '',
        status: item.status || 'Scheduled',
        notes: item.notes || ''
      };
    }), { onConflict: 'organization_id,id' });
  } else if (collection === 'amc') {
    result = await client.from('amc_contracts').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      customer_id: item.customerId,
      appliance: item.appliance || '',
      starts_on: item.start,
      ends_on: item.end,
      amount: Number(item.amount) || 0,
      visits_included: Number(item.visits) || 0,
      visits_used: Number(item.visitsUsed) || 0,
      notes: item.notes || '',
      status: item.status || 'Active',
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'deliveries') {
    result = await client.from('deliveries').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      customer_id: item.customerId,
      product_id: item.productId,
      delivered_on: item.date,
      quantity: Number(item.qty) || 0,
      empties_returned: Math.max(0, Math.round(Number(item.empties) || 0)),
      note: item.note || '',
      document_id: item.documentId || null,
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'deposits') {
    result = await client.from('jar_deposits').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      customer_id: item.customerId,
      paid_on: item.date,
      jars: Math.round(Number(item.jars) || 0),
      amount: Number(item.amount),
      method: item.method || 'Cash',
      note: item.note || ''
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'workers') {
    result = await client.from('workers').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      name: String(item.name).trim(),
      phone: item.phone || '',
      skill: item.skill || '',
      daily_wage: Math.max(0, Number(item.dailyWage) || 0),
      active: item.active !== false,
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'attendance') {
    result = await client.from('attendance').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      worker_id: item.workerId,
      worked_on: item.date,
      status: item.status,
      wage: Math.max(0, Number(item.wage) || 0),
      customer_id: item.customerId || null,
      note: item.note || '',
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'workerPayments') {
    result = await client.from('worker_payments').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      worker_id: item.workerId,
      paid_on: item.date,
      amount: Number(item.amount),
      kind: item.kind || 'Wages',
      method: item.method || 'Cash',
      note: item.note || ''
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'stages') {
    result = await client.from('project_stages').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      customer_id: item.customerId,
      name: String(item.name).trim(),
      starts_on: item.start || null,
      ends_on: item.end || null,
      status: item.status || 'Not started',
      done_on: item.status === 'Done' ? (item.doneOn || new Date().toISOString().slice(0, 10)) : null,
      amount: Math.max(0, Number(item.amount) || 0),
      sort_order: Math.round(Number(item.order) || 0),
      note: item.note || '',
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'rooms') {
    result = await client.from('rooms').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      name: String(item.name).trim(),
      product_id: item.productId,
      rate: Math.max(0, Number(item.rate) || 0),
      beds: Math.min(50, Math.max(1, Math.round(Number(item.beds) || 1))),
      status: item.status || 'Clean',
      note: item.note || '',
      sort_order: Math.round(Number(item.order) || 0),
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'bookings') {
    result = await client.from('room_bookings').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      room_id: item.roomId,
      customer_id: item.customerId,
      check_in: item.checkIn,
      check_out: item.checkOut,
      adults: Math.min(50, Math.max(1, Math.round(Number(item.adults) || 1))),
      children: Math.min(50, Math.max(0, Math.round(Number(item.children) || 0))),
      status: item.status || 'Booked',
      advance: Math.max(0, Number(item.advance) || 0),
      id_type: item.idType || '',
      id_number: item.idNumber || '',
      nationality: item.nationality || 'Indian',
      coming_from: item.comingFrom || '',
      going_to: item.goingTo || '',
      purpose: item.purpose || '',
      note: item.note || '',
      checked_in_at: item.checkedInAt || null,
      checked_out_at: item.checkedOutAt || null,
      invoice_id: item.invoiceId || null,
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'vehicles') {
    result = await client.from('vehicles').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      name: String(item.name).trim(),
      reg_number: String(item.regNumber || '').trim().toUpperCase(),
      kind: item.kind || 'Other',
      seats: Math.min(80, Math.max(1, Math.round(Number(item.seats) || 1))),
      product_id: item.productId,
      rate: Math.max(0, Number(item.rate) || 0),
      status: item.status || 'Available',
      insurance_until: item.insuranceUntil || null,
      permit_until: item.permitUntil || null,
      fitness_until: item.fitnessUntil || null,
      pollution_until: item.pollutionUntil || null,
      note: item.note || '',
      sort_order: Math.round(Number(item.order) || 0),
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'drivers') {
    result = await client.from('drivers').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      name: String(item.name).trim(),
      phone: item.phone || '',
      licence_number: String(item.licenceNumber || '').trim().toUpperCase(),
      licence_until: item.licenceUntil || null,
      bata: Math.max(0, Number(item.bata) || 0),
      active: item.active !== false,
      note: item.note || '',
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'packages') {
    result = await client.from('tour_packages').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      name: String(item.name).trim(),
      product_id: item.productId,
      price: Math.max(0, Number(item.price) || 0),
      days: Math.min(60, Math.max(1, Math.round(Number(item.days) || 1))),
      places: item.places || '',
      includes: item.includes || '',
      active: item.active !== false,
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'trips') {
    const km = value => value === null || value === undefined || value === '' ? null : Math.max(0, Math.round(Number(value) || 0));
    result = await client.from('trips').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      customer_id: item.customerId,
      billing: item.billing || 'Per km',
      product_id: item.productId,
      vehicle_id: item.vehicleId || null,
      driver_id: item.driverId || null,
      package_id: item.packageId || null,
      starts_on: item.start,
      ends_on: item.end,
      pickup: item.pickup || '',
      destination: item.destination || '',
      passengers: Math.min(500, Math.max(1, Math.round(Number(item.passengers) || 1))),
      status: item.status || 'Booked',
      rate: Math.max(0, Number(item.rate) || 0),
      min_km: Math.min(2000, Math.max(0, Math.round(Number(item.minKm) || 0))),
      start_km: km(item.startKm),
      end_km: km(item.endKm),
      tolls: Math.max(0, Number(item.tolls) || 0),
      advance: Math.max(0, Number(item.advance) || 0),
      started_at: item.startedAt || null,
      ended_at: item.endedAt || null,
      invoice_id: item.invoiceId || null,
      note: item.note || '',
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'suppliers') {
    result = await client.from('suppliers').upsert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      name: item.name,
      phone: item.phone || '',
      gstin: (item.gstin || '').trim().toUpperCase(),
      state_code: item.state || '',
      address: item.address || '',
      updated_at: new Date().toISOString()
    })), { onConflict: 'organization_id,id' });
  } else if (collection === 'feedback') {
    result = await client.from('feedback').insert(entries.map(item => ({
      organization_id: organizationId,
      id: item.id,
      submitter_user_id: profile.user_id,
      customer_id: item.customerId || profile.customer_id || null,
      category: item.type,
      priority: item.priority || 'Normal',
      title: item.title,
      description: item.description,
      reference: item.reference || '',
      submitter_name: item.name || profile.full_name,
      submitter_phone: item.phone || profile.phone,
      submitter_email: profile.login_email
    })));
  } else {
    throw new Error(`Unsupported workspace collection: ${collection}`);
  }

  if (result.error) throw result.error;
}

export async function createSalesDocument(client, document) {
  const lineItems = document.items.map(item => ({
    product_id: item.productId,
    quantity: item.qty,
    unit_price: item.price,
    discount: item.discount || 0,
    section: item.section || ''
  }));
  const { data, error } = await client.rpc('create_sales_document', {
    p_document_type: document.type,
    p_customer_id: document.customerId,
    p_document_date: document.date,
    p_due_date: document.due || null,
    p_gst_enabled: document.gst,
    p_line_items: lineItems
  });
  if (error) throw error;
  return data;
}

// True when this account is already signed in on another device. If the check cannot run (for
// example before the database upgrade), sign-in is allowed rather than locking everyone out.
export async function signedInElsewhere(client) {
  const { data, error } = await client.rpc('signed_in_elsewhere');
  return !error && data === true;
}

export async function setSalesDocumentStatus(client, documentId, status) {
  const { error } = await client.rpc('set_sales_document_status', { p_document_id: documentId, p_status: status });
  if (error) throw error;
}

/**
 * Issues a credit note for goods returned against an invoice, at the invoice's prices; the goods go
 * back in stock. Returns the credit note's number.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{ invoiceId: string, date: string, reason: string, items: { productId: string, qty: number }[] }} note
 */
export async function createCreditNote(client, note) {
  const { data, error } = await client.rpc('create_credit_note', {
    p_invoice_id: note.invoiceId, p_date: note.date, p_reason: note.reason || '', p_items: note.items.map(item => ({ product_id: item.productId, quantity: item.qty }))
  });
  if (error) throw error;
  return data;
}

/**
 * Records a payment on an invoice: an advance, a part payment or the rest. settles marks the
 * invoice Paid (send it when the payments now cover the total).
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{ id: string, documentId: string, amount: number, date: string, method: string, note?: string, settles: boolean }} payment
 */
export async function recordPayment(client, payment) {
  const { error } = await client.rpc('record_payment', {
    p_id: payment.id, p_document_id: payment.documentId, p_amount: payment.amount, p_paid_on: payment.date, p_method: payment.method, p_note: payment.note || '', p_settles: payment.settles
  });
  if (error) throw error;
}

/**
 * Deletes a payment recorded by mistake; a Paid invoice goes back to Pending.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} id
 */
export async function deletePayment(client, id) {
  const { error } = await client.rpc('delete_payment', { p_id: id });
  if (error) throw error;
}

/** Ways a customer pays, as stored. */
export const paymentMethods = ['Cash', 'UPI', 'Card', 'Bank transfer', 'Cheque', 'Other'];

export async function setFeedbackStatus(client, feedbackId, status) {
  const { error } = await client.rpc('set_feedback_status', {
    feedback_id: feedbackId,
    next_status: status.toLowerCase().replace(/\s+/g, '_')
  });
  if (error) throw error;
}

export async function inviteMember(client, invite) {
  const { data, error } = await client.functions.invoke('invite-member', {
    body: {
      email: invite.email,
      full_name: invite.name,
      phone: invite.phone,
      role: invite.role.toLowerCase(),
      customer_id: invite.role === 'Customer' ? invite.linked : null,
      business_name: invite.name,
      business_address: invite.address || '',
      gstin: invite.gstin || ''
    }
  });
  if (error) throw new Error(await functionErrorMessage(error));
  if (data?.error) throw new Error(data.error);
  return data.profile;
}

export async function deleteAccount(client) {
  const { data, error } = await client.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
  if (error) throw new Error(await functionErrorMessage(error));
  if (data?.error) throw new Error(data.error);
  return data;
}

// Edge Function errors only say "non-2xx status code"; the function's own message is in the response body.
async function functionErrorMessage(error) {
  try {
    const body = await error.context?.json();
    if (body?.error) return body.error;
  } catch {
    // Fall back to the generic message below.
  }
  return error.message;
}
export async function updateOrganization(client, organizationId, details) {
  const { data, error } = await client.from('organizations').update({
    name: details.name.trim(),
    gstin: details.gstin.trim().toUpperCase() || null,
    address: details.address.trim(),
    state_code: details.state || '',
    phone: validPhone(details.phone) || details.phone.trim(),
    // Only the Business details form sends the UPI ID; business setup leaves it as it is.
    ...(details.upi === undefined ? {} : { upi_id: String(details.upi).trim() }),
    // Only the Business details form sends the types of business.
    ...(details.businessTypes === undefined ? {} : { business_types: details.businessTypes })
  }).eq('id', organizationId).select('*').single();
  if (error) throw error;
  return data;
}

// A counter sale without a customer record (general stores, walk-in buyers) goes to one shared
// "Walk-in customer", made the first time it is used. Its number is zeros, so no reminder is sent.
export const walkInCustomerId = 'C-WALKIN';
/**
 * The walk-in customer's id, saving the record first if this business has none.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{ organization_id: string }} profile
 * @param {{ id: string }[]} customers
 */
export async function ensureWalkInCustomer(client, profile, customers) {
  if (customers.some(item => item.id === walkInCustomerId)) return walkInCustomerId;
  await saveWorkspaceRecords(client, profile, 'customers', [{ id: walkInCustomerId, name: 'Walk-in customer', phone: '00000 00000', email: '', address: '', type: 'Residential', installed: '', purifier: '', notes: 'Counter sales without a customer record.', gstin: '', state: '' }]);
  return walkInCustomerId;
}

/**
 * Removes a record entered by mistake: an attendance day, a payment to a worker, a project stage,
 * a room or a room booking, a vehicle, driver, tour package or trip.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} organizationId
 * @param {'attendance' | 'worker_payments' | 'project_stages' | 'rooms' | 'room_bookings' | 'vehicles' | 'drivers' | 'tour_packages' | 'trips'} table
 * @param {string} id
 */
export async function deleteLabourRecord(client, organizationId, table, id) {
  if (!['attendance', 'worker_payments', 'project_stages', 'rooms', 'room_bookings', 'vehicles', 'drivers', 'tour_packages', 'trips'].includes(table)) throw new Error('Unknown record');
  const { error } = await client.from(table).delete().eq('organization_id', organizationId).eq('id', id);
  if (error) throw error;
}

/**
 * Removes a day's delivery row (one entered by mistake). Billed deliveries are kept.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} organizationId
 * @param {string} id
 */
export async function deleteDelivery(client, organizationId, id) {
  const { error } = await client.from('deliveries').delete().eq('organization_id', organizationId).eq('id', id).is('document_id', null);
  if (error) throw error;
}

/**
 * Bills a customer's deliveries for a month: one invoice with a line per product at the given
 * prices, then marks those deliveries as billed. Returns the invoice number.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{ customerId: string, date: string, due: string, gst: boolean, lines: { productId: string, qty: number, price: number }[], deliveryIds: string[] }} bill
 * @param {string} organizationId
 */
export async function billDeliveries(client, organizationId, bill) {
  const documentId = await createSalesDocument(client, { type: 'Invoice', customerId: bill.customerId, date: bill.date, due: bill.due, gst: bill.gst, items: bill.lines.map(line => ({ productId: line.productId, qty: line.qty, price: line.price, discount: 0 })) });
  const { error } = await client.from('deliveries').update({ document_id: documentId, updated_at: new Date().toISOString() }).eq('organization_id', organizationId).in('id', bill.deliveryIds);
  if (error) throw error;
  return documentId;
}

/**
 * Saves the types of business (keys of trades in trades.js) and returns the organisation.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} organizationId
 * @param {string[]} types
 */
export async function setBusinessTypes(client, organizationId, types) {
  const { data, error } = await client.from('organizations').update({ business_types: types }).eq('id', organizationId).select('*').single();
  if (error) throw error;
  return data;
}

export async function loadAuditLog(client, organizationId, limit = 50) {
  return requireData(await client
    .from('audit_log')
    .select('id, table_name, record_id, action, changed_by, changed_at')
    .eq('organization_id', organizationId)
    .order('changed_at', { ascending: false })
    .limit(limit));
}

// Reports an unexpected app error to the client_errors table. Never throws, and sends at most
// a few reports per page load so a crash loop cannot flood the table.
let errorReportsSent = 0;
export async function reportClientError(client, error, appVersion) {
  if (!client || errorReportsSent >= 5) return;
  errorReportsSent += 1;
  const message = String(error?.message || error || 'Unknown error').slice(0, 2000);
  try {
    await client.from('client_errors').insert({
      message,
      stack: String(error?.stack || '').slice(0, 8000),
      page: `${window.location.pathname}${window.location.hash ? '#…' : ''}`.slice(0, 500),
      user_agent: navigator.userAgent.slice(0, 500),
      app_version: String(appVersion || '').slice(0, 40)
    });
  } catch {
    // Reporting is best effort.
  }
}

// The last workspace loaded for a user, so technicians can still read their jobs without signal.
const workspaceCacheKey = userId => `clearflow-workspace-${userId}`;

export function cacheWorkspace(userId, workspace) {
  try {
    localStorage.setItem(workspaceCacheKey(userId), JSON.stringify({ savedAt: new Date().toISOString(), workspace }));
  } catch {
    // Storage full or unavailable: offline viewing just won't be available.
  }
}

export function cachedWorkspace(userId) {
  try {
    return JSON.parse(localStorage.getItem(workspaceCacheKey(userId)) || 'null');
  } catch {
    return null;
  }
}

export function clearCachedWorkspaces() {
  try {
    Object.keys(localStorage).filter(key => key.startsWith('clearflow-workspace-')).forEach(key => localStorage.removeItem(key));
  } catch {
    // Nothing cached.
  }
}

// Starts a Razorpay subscription on the website and returns the payment page to open.
export async function startSubscription(client, interval) {
  const { data, error } = await client.functions.invoke('create-subscription', { body: { interval } });
  if (error) throw new Error(await functionErrorMessage(error));
  if (data?.error) throw new Error(data.error);
  return data.url;
}

// Product photos live in the private product-images bucket under <organization id>/.
const productImages = 'product-images';

/**
 * Uploads a product photo (already resized, at most 1 MB) and returns its storage path. Each upload
 * gets a new name, so phones never show an old cached photo.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} organizationId
 * @param {string} productId
 * @param {Blob | ArrayBuffer} file
 * @param {string} [contentType]
 */
export async function uploadProductImage(client, organizationId, productId, file, contentType = 'image/jpeg') {
  const extension = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${organizationId}/${productId}-${Date.now()}.${extension}`;
  const { error } = await client.storage.from(productImages).upload(path, file, { contentType, upsert: false });
  if (error) throw error;
  return path;
}

/**
 * Deletes product photos that are no longer used. Failures are ignored: an orphaned file is harmless.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string[]} paths
 */
export async function removeProductImages(client, paths) {
  const list = paths.filter(Boolean);
  if (list.length) await client.storage.from(productImages).remove(list);
}

/**
 * Temporary links (valid for a day) to show product photos, by storage path.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string[]} paths
 * @returns {Promise<Record<string, string>>}
 */
export async function productImageUrls(client, paths) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  const { data, error } = await client.storage.from(productImages).createSignedUrls(unique, 60 * 60 * 24);
  if (error) throw error;
  return Object.fromEntries((data || []).filter(item => item.signedUrl && item.path).map(item => [item.path, item.signedUrl]));
}

// Catalogue photos: shared by every business, in the public catalog-photos bucket. Keyed by the
// catalogue product's name, or 'type:<kind>' for a product type. Only platform admins change them.
const catalogPhotos = 'catalog-photos';

/**
 * Public links to every catalogue photo, by key.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @returns {Promise<Record<string, string>>}
 */
export async function loadCatalogPhotos(client) {
  const { data, error } = await client.from('catalog_photos').select('key, path');
  if (error) throw error;
  const bucket = client.storage.from(catalogPhotos);
  return Object.fromEntries((data || []).map(row => [row.key, bucket.getPublicUrl(row.path).data.publicUrl]));
}

/**
 * Whether the signed-in user can change catalogue photos.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 */
export async function isPlatformAdmin(client) {
  const { data, error } = await client.rpc('is_platform_admin');
  if (error) throw error;
  return data === true;
}

/**
 * Sets the catalogue photo for a key (already resized, at most 1 MB), replacing any earlier one.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} key
 * @param {Blob | ArrayBuffer} file
 * @param {string} [contentType]
 */
export async function uploadCatalogPhoto(client, key, file, contentType = 'image/jpeg') {
  const extension = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  const slug = key.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'photo';
  const path = `${slug}-${Date.now()}.${extension}`;
  const { data: old } = await client.from('catalog_photos').select('path').eq('key', key).maybeSingle();
  const { error: uploadError } = await client.storage.from(catalogPhotos).upload(path, file, { contentType, upsert: false });
  if (uploadError) throw uploadError;
  const { error } = await client.from('catalog_photos').upsert({ key, path, updated_at: new Date().toISOString() });
  if (error) {
    await client.storage.from(catalogPhotos).remove([path]);
    throw error;
  }
  if (old?.path && old.path !== path) await client.storage.from(catalogPhotos).remove([old.path]);
}

/**
 * Removes the catalogue photo for a key.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} key
 */
export async function removeCatalogPhoto(client, key) {
  const { data, error } = await client.from('catalog_photos').delete().eq('key', key).select('path');
  if (error) throw error;
  const paths = (data || []).map(row => row.path);
  if (paths.length) await client.storage.from(catalogPhotos).remove(paths);
}

/**
 * Sends a suggestion or problem about the app to the TiruFix team (not to the business). The
 * database fills in who sent it. Not read back: only platform admins can read app feedback.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{ kind: 'Suggestion' | 'Problem', page: string, message: string, platform: 'web' | 'android' | 'ios', appVersion: string }} entry
 */
export async function sendAppFeedback(client, { kind, page, message, platform, appVersion }) {
  const { error } = await client.from('app_feedback').insert({
    kind, page: String(page).slice(0, 60), message: message.trim().slice(0, 2000), platform, app_version: String(appVersion).slice(0, 40)
  });
  if (error) throw error;
}

/**
 * The latest app feedback from every business, for platform admins.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 */
export async function loadBusinesses(client) {
  const { data, error } = await client.rpc('platform_businesses');
  if (error) throw error;
  return data;
}

/**
 * Businesses that signed up with a partner's referral code, with their plan payments (platform admins only).
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 */
export async function loadPartnerSales(client) {
  const { data, error } = await client.rpc('platform_partner_sales');
  if (error) throw error;
  return data;
}

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 */
export async function loadAppFeedback(client) {
  const { data, error } = await client.from('app_feedback')
    .select('id, created_at, business, role, name, email, phone, kind, page, message, platform, app_version')
    .order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  return data;
}

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} id
 */
export async function removeAppFeedback(client, id) {
  const { error } = await client.from('app_feedback').delete().eq('id', id);
  if (error) throw error;
}

/**
 * Records the referral code of the business that told this one about TiruFix (owners only,
 * once, in the first 14 days).
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} code
 */
export async function applyReferral(client, code) {
  const { error } = await client.rpc('apply_referral', { code: code.trim().toUpperCase() });
  if (error) throw error;
}

/**
 * Where the owner's referrals stand: businesses that signed up with their code, how many pay, the
 * free months given, and whether the business is a commission partner.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @returns {Promise<{ signed_up: number, paying: number, months_given: number, is_partner: boolean } | null>}
 */
export async function loadReferrals(client) {
  const { data, error } = await client.rpc('my_referrals');
  if (error) throw error;
  return (Array.isArray(data) ? data[0] : data) || null;
}

/** Where a referred dealer gets the app: the website with the code, and the Play Store. */
export const appLinks = {
  website: 'https://clearflowro.in/',
  play: 'https://play.google.com/store/apps/details?id=com.naveenroyal4b3.clearflow',
  // TiruFix support on WhatsApp.
  support: 'https://wa.me/919550131427'
};

/** A WhatsApp chat with TiruFix support, with a first message ready to send. */
export function supportLink(text) {
  return `${appLinks.support}?text=${encodeURIComponent(text)}`;
}

// Sample data: a few example customers, products and jobs so a new business can see how the app
// works. Their ids end in -SAMPLE<n>, so they can be told apart and removed in one go. The phone
// numbers are zeros so a tap on Call or WhatsApp never reaches a real person.
export const isSample = id => /-SAMPLE\d+$/.test(String(id || ''));

function sampleDate(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// The kinds of sample data a business can start with, by what it sells. Labels are English, shown with t().
export const sampleTrades = [['appliances', 'Appliances & RO'], ['paints', 'Paint shop'], ['electrical', 'Electrical & plumbing'], ['interiors', 'Interiors & carpentry'], ['construction', 'Construction']];

/** @param {string} [trade] a key of sampleTrades */
export function sampleRecords(trade = 'appliances') {
  if (trade === 'paints') return paintSamples();
  if (trade === 'electrical') return electricalSamples();
  if (trade === 'interiors') return interiorSamples();
  if (trade === 'construction') return constructionSamples();
  const customers = [
    { id: 'C-SAMPLE1', name: 'Ravi Kumar (sample)', phone: '00000 00001', email: '', address: 'Sample address', type: 'Residential', installed: sampleDate(-200), purifier: 'RO water purifier 8L', notes: 'Example customer. Remove sample data when you are ready.', gstin: '', state: '' },
    { id: 'C-SAMPLE2', name: 'Hotel Annapurna (sample)', phone: '00000 00002', email: '', address: 'Sample address', type: 'Commercial', installed: sampleDate(-60), purifier: 'Split AC 1.5 ton', notes: 'Example business customer.', gstin: '', state: '' }
  ];
  const products = [
    { id: 'P-SAMPLE1', name: 'RO water purifier 8L (sample)', category: 'Purifiers', description: 'Example appliance', hsn: '8421', unit: 'Nos', customer: 14500, technician: 12500, shop: 12000, stock: 6, gst: 18, image: '' },
    { id: 'P-SAMPLE2', name: 'Split AC 1.5 ton (sample)', category: 'Purifiers', description: 'Example appliance', hsn: '8415', unit: 'Nos', customer: 38000, technician: 35000, shop: 34000, stock: 2, gst: 18, image: '' },
    { id: 'P-SAMPLE3', name: 'RO membrane 80 GPD (sample)', category: 'Spare parts', description: 'Example spare part', hsn: '8421', unit: 'Nos', customer: 1800, technician: 1200, shop: 1100, stock: 15, gst: 18, image: '' }
  ];
  const jobs = [
    { id: 'J-SAMPLE1', customerId: 'C-SAMPLE1', type: 'Filter replacement', date: sampleDate(-1), technician: '', status: 'Scheduled', notes: 'Example job, now overdue.' },
    { id: 'J-SAMPLE2', customerId: 'C-SAMPLE2', type: 'Gas refill', date: sampleDate(2), technician: '', status: 'Scheduled', notes: 'Example job.' }
  ];
  return { customers, products, jobs };
}

// A paint shop that supplies paint and does painting work, charged per sq ft.
function paintSamples() {
  const customers = [
    { id: 'C-SAMPLE11', name: 'Ravi Kumar (sample)', phone: '00000 00011', email: '', address: 'Sample address', type: 'Residential', installed: '', purifier: '2BHK flat, about 1,200 sq ft', notes: 'Example customer. Remove sample data when you are ready.', gstin: '', state: '' },
    { id: 'C-SAMPLE12', name: 'Lakshmi Apartments (sample)', phone: '00000 00012', email: '', address: 'Sample address', type: 'Apartment', installed: '', purifier: 'Exterior repainting', notes: 'Example business customer.', gstin: '', state: '' }
  ];
  const products = [
    { id: 'P-SAMPLE11', name: 'Interior emulsion paint (sample)', category: 'Materials', description: 'Example paint', hsn: '32091090', unit: 'Ltr', customer: 420, technician: 390, shop: 380, stock: 60, gst: 18, image: '' },
    { id: 'P-SAMPLE12', name: 'Exterior emulsion paint (sample)', category: 'Materials', description: 'Example paint', hsn: '32091090', unit: 'Ltr', customer: 520, technician: 480, shop: 470, stock: 40, gst: 18, image: '' },
    { id: 'P-SAMPLE13', name: 'Acrylic wall putty (sample)', category: 'Materials', description: 'Example putty', hsn: '32141000', unit: 'Kg', customer: 28, technician: 24, shop: 23, stock: 200, gst: 18, image: '' },
    { id: 'P-SAMPLE14', name: 'Interior painting labour (per sq ft) (sample)', category: 'Services', description: 'Two coats', hsn: '9954', unit: 'Sq ft', customer: 14, technician: 12, shop: 12, stock: 0, gst: 18, image: '' },
    { id: 'P-SAMPLE15', name: 'Putty and primer work (per sq ft) (sample)', category: 'Services', description: 'Example service', hsn: '9954', unit: 'Sq ft', customer: 10, technician: 9, shop: 9, stock: 0, gst: 18, image: '' }
  ];
  const jobs = [
    { id: 'J-SAMPLE11', customerId: 'C-SAMPLE11', type: 'Site visit / measurement', date: sampleDate(1), technician: '', status: 'Scheduled', notes: 'Measure the rooms for the quotation.' },
    { id: 'J-SAMPLE12', customerId: 'C-SAMPLE12', type: 'Painting work', date: sampleDate(4), technician: '', status: 'Scheduled', notes: 'Example job.' }
  ];
  return { customers, products, jobs };
}

// An interiors business: boards and hardware, and work charged per sq ft.
function interiorSamples() {
  const customers = [
    { id: 'C-SAMPLE31', name: 'Ravi Kumar (sample)', phone: '00000 00031', email: '', address: 'Sample address', type: 'Residential', installed: '', purifier: '3BHK interiors: kitchen and wardrobes', notes: 'Example customer. Remove sample data when you are ready.', gstin: '', state: '' },
    { id: 'C-SAMPLE32', name: 'Sai Clinic (sample)', phone: '00000 00032', email: '', address: 'Sample address', type: 'Commercial', installed: '', purifier: 'Reception and false ceiling', notes: 'Example business customer.', gstin: '', state: '' }
  ];
  const products = [
    { id: 'P-SAMPLE31', name: 'Plywood 18 mm BWR (sample)', category: 'Materials', description: 'Example board', hsn: '44123100', unit: 'Sq ft', customer: 110, technician: 98, shop: 95, stock: 640, gst: 18, image: '' },
    { id: 'P-SAMPLE32', name: 'Soft-close cabinet hinge (sample)', category: 'Materials', description: 'Example hardware', hsn: '83021010', unit: 'Nos', customer: 180, technician: 150, shop: 145, stock: 80, gst: 18, image: '' },
    { id: 'P-SAMPLE33', name: 'Modular kitchen (per sq ft) (sample)', category: 'Services', description: 'Carcass, shutters and fitting', hsn: '9954', unit: 'Sq ft', customer: 1450, technician: 1300, shop: 1300, stock: 0, gst: 18, image: '' },
    { id: 'P-SAMPLE34', name: 'Wardrobe making (per sq ft) (sample)', category: 'Services', description: 'Example service', hsn: '9954', unit: 'Sq ft', customer: 1200, technician: 1100, shop: 1100, stock: 0, gst: 18, image: '' },
    { id: 'P-SAMPLE35', name: 'False ceiling work (per sq ft) (sample)', category: 'Services', description: 'Gypsum with GI frame', hsn: '9954', unit: 'Sq ft', customer: 95, technician: 85, shop: 85, stock: 0, gst: 18, image: '' }
  ];
  const jobs = [
    { id: 'J-SAMPLE31', customerId: 'C-SAMPLE31', type: 'Site visit / measurement', date: sampleDate(1), technician: '', status: 'Scheduled', notes: 'Measure the kitchen and bedrooms.' },
    { id: 'J-SAMPLE32', customerId: 'C-SAMPLE32', type: 'Carpentry / interior work', date: sampleDate(5), technician: '', status: 'Scheduled', notes: 'Example job.' }
  ];
  return { customers, products, jobs };
}

// A builder or civil contractor: materials and work per sq ft, cu ft or day.
function constructionSamples() {
  const customers = [
    { id: 'C-SAMPLE41', name: 'Ravi Kumar (sample)', phone: '00000 00041', email: '', address: 'Sample address', type: 'Residential', installed: '', purifier: 'G+1 house, 1,800 sq ft', notes: 'Example customer. Remove sample data when you are ready.', gstin: '', state: '' },
    { id: 'C-SAMPLE42', name: 'Sri Lakshmi Traders (sample)', phone: '00000 00042', email: '', address: 'Sample address', type: 'Commercial', installed: '', purifier: 'Godown roofing and compound wall', notes: 'Example business customer.', gstin: '', state: '' }
  ];
  const products = [
    { id: 'P-SAMPLE41', name: 'PPC cement 50 kg (sample)', category: 'Materials', description: 'Example material', hsn: '25232930', unit: 'Bag', customer: 380, technician: 360, shop: 355, stock: 120, gst: 18, image: '' },
    { id: 'P-SAMPLE42', name: 'TMT steel bar 12 mm (sample)', category: 'Materials', description: 'Example material', hsn: '72142090', unit: 'Kg', customer: 68, technician: 64, shop: 63, stock: 2500, gst: 18, image: '' },
    { id: 'P-SAMPLE43', name: 'River sand (sample)', category: 'Materials', description: 'Example material', hsn: '25059000', unit: 'Cu ft', customer: 55, technician: 50, shop: 50, stock: 600, gst: 5, image: '' },
    { id: 'P-SAMPLE44', name: 'Construction contract (per sq ft) (sample)', category: 'Services', description: 'Labour and supervision', hsn: '9954', unit: 'Sq ft', customer: 450, technician: 420, shop: 420, stock: 0, gst: 18, image: '' },
    { id: 'P-SAMPLE45', name: 'Mason labour (per day) (sample)', category: 'Services', description: 'Example service', hsn: '9954', unit: 'Day', customer: 1100, technician: 1000, shop: 1000, stock: 0, gst: 18, image: '' }
  ];
  const jobs = [
    { id: 'J-SAMPLE41', customerId: 'C-SAMPLE41', type: 'Civil / construction work', date: sampleDate(2), technician: '', status: 'In progress', notes: 'Slab work for the first floor.' },
    { id: 'J-SAMPLE42', customerId: 'C-SAMPLE42', type: 'Site visit / measurement', date: sampleDate(-1), technician: '', status: 'Scheduled', notes: 'Example job, now overdue.' }
  ];
  return { customers, products, jobs };
}

// An electrician and plumber who sells materials and charges per point or per visit.
function electricalSamples() {
  const customers = [
    { id: 'C-SAMPLE21', name: 'Ravi Kumar (sample)', phone: '00000 00021', email: '', address: 'Sample address', type: 'Residential', installed: '', purifier: 'New house wiring', notes: 'Example customer. Remove sample data when you are ready.', gstin: '', state: '' },
    { id: 'C-SAMPLE22', name: 'Hotel Annapurna (sample)', phone: '00000 00022', email: '', address: 'Sample address', type: 'Commercial', installed: '', purifier: 'Bathroom plumbing', notes: 'Example business customer.', gstin: '', state: '' }
  ];
  const products = [
    { id: 'P-SAMPLE21', name: 'House wire 1.5 sq mm (sample)', category: 'Materials', description: 'Example wire', hsn: '85444999', unit: 'Mtr', customer: 25, technician: 22, shop: 21, stock: 900, gst: 18, image: '' },
    { id: 'P-SAMPLE22', name: 'Modular switch 6A (sample)', category: 'Materials', description: 'Example switch', hsn: '85365090', unit: 'Nos', customer: 85, technician: 70, shop: 68, stock: 120, gst: 18, image: '' },
    { id: 'P-SAMPLE23', name: 'CPVC pipe 1/2 inch (sample)', category: 'Materials', description: 'Example pipe', hsn: '39172390', unit: 'Mtr', customer: 95, technician: 85, shop: 82, stock: 150, gst: 18, image: '' },
    { id: 'P-SAMPLE24', name: 'Electrical wiring labour (per point) (sample)', category: 'Services', description: 'Example service', hsn: '9954', unit: 'Nos', customer: 350, technician: 300, shop: 300, stock: 0, gst: 18, image: '' },
    { id: 'P-SAMPLE25', name: 'Plumbing repair visit (sample)', category: 'Services', description: 'Example service', hsn: '9987', unit: 'Visit', customer: 300, technician: 250, shop: 250, stock: 0, gst: 18, image: '' }
  ];
  const jobs = [
    { id: 'J-SAMPLE21', customerId: 'C-SAMPLE21', type: 'Electrical work', date: sampleDate(1), technician: '', status: 'Scheduled', notes: 'Example job.' },
    { id: 'J-SAMPLE22', customerId: 'C-SAMPLE22', type: 'Plumbing work', date: sampleDate(-1), technician: '', status: 'Scheduled', notes: 'Example job, now overdue.' }
  ];
  return { customers, products, jobs };
}

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{ organization_id: string }} profile
 * @param {string} [trade] a key of sampleTrades
 */
export async function addSampleData(client, profile, trade = 'appliances') {
  const records = sampleRecords(trade);
  await saveWorkspaceRecords(client, profile, 'customers', records.customers);
  await saveWorkspaceRecords(client, profile, 'products', records.products);
  await saveWorkspaceRecords(client, profile, 'jobs', records.jobs);
  return records;
}

// Removes the sample records. One already used on a quotation or invoice stays (the document needs
// it); returns how many were kept.
/**
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} organizationId
 */
export async function removeSampleData(client, organizationId) {
  // Whichever kind was added: the sample records of every kind.
  const all = sampleTrades.map(([trade]) => sampleRecords(trade));
  const customers = all.flatMap(records => records.customers);
  const products = all.flatMap(records => records.products);
  const jobs = all.flatMap(records => records.jobs);
  let kept = 0;
  const remove = async (table, ids) => {
    const { error } = await client.from(table).delete().eq('organization_id', organizationId).in('id', ids);
    if (!error) return;
    for (const id of ids) {
      const { error: oneError } = await client.from(table).delete().eq('organization_id', organizationId).eq('id', id);
      if (oneError) kept++;
    }
  };
  await remove('service_jobs', jobs.map(item => item.id));
  await remove('customers', customers.map(item => item.id));
  await remove('products', products.map(item => item.id));
  return kept;
}

/**
 * Saves a purchase bill and adds its quantities to stock (one database transaction).
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{ id: string, supplierId: string, billNumber: string, date: string, gst: boolean, items: { productId: string, qty: number, rate: number, gst: number }[] }} bill
 */
export async function createPurchaseBill(client, bill) {
  const { error } = await client.rpc('create_purchase_bill', {
    p_id: bill.id, p_supplier_id: bill.supplierId, p_bill_number: bill.billNumber, p_bill_date: bill.date, p_gst_enabled: bill.gst, p_items: bill.items
  });
  if (error) throw error;
}

/**
 * Deletes a purchase bill and takes its quantities off stock again.
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} id
 */
export async function deletePurchaseBill(client, id) {
  const { error } = await client.rpc('delete_purchase_bill', { p_id: id });
  if (error) throw error;
}
