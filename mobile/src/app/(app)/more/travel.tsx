import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Chips } from '@/components/Chips';
import { DateField } from '@/components/DateField';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { Badge, Button, Card, CardTitle, colors, Empty, Field, Notice, Screen, Select, styles as ui } from '@/components/ui';
import { errorMessage, formatDate, money, newId, today } from '@/lib/format';
import { msg, t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import {
  addDays, billingModes, createSalesDocument, deleteLabourRecord, paperAlerts, paymentMethods, recordPayment, saveWorkspaceRecords, sortedVehicles, taxBreakup,
  travelBoard, tripBill, tripClashes, tripDays, tripsInMonth, validPhone, vehicleKinds, vehiclePapers, vehicleStatuses, walkInCustomerId
} from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { Customer, Driver, TourPackage, Trip, Vehicle } from '@/lib/types';

const sections = [msg('Today'), msg('Trips'), msg('Vehicles'), msg('Drivers'), msg('Tour packages')] as const;
type Section = (typeof sections)[number];
type VehicleDraft = { id: string; name: string; regNumber: string; kind: string; seats: string; productId: string; rate: string; status: string; insuranceUntil: string; permitUntil: string; fitnessUntil: string; pollutionUntil: string; note: string; order: string };
type DriverDraft = { id: string; name: string; phone: string; licenceNumber: string; licenceUntil: string; bata: string; active: boolean; note: string };
type PackageDraft = { id: string; name: string; productId: string; price: string; days: string; places: string; includes: string; active: boolean };
type TripDraft = { id: string; customerId: string; customerName: string; customerPhone: string; billing: string; productId: string; vehicleId: string; driverId: string; packageId: string; start: string; end: string; pickup: string; destination: string; passengers: string; rate: string; minKm: string; advance: string; note: string };
type Finish = { tripId: string; end: string; startKm: string; endKm: string; bata: string; bataProductId: string; tolls: string; tollProductId: string; extras: { productId: string; qty: string }[]; method: string; gst: boolean };
type StartDraft = { tripId: string; startKm: string };
const statusTone: Record<string, 'good' | 'bad' | 'warning' | 'neutral'> = { Booked: 'warning', 'On trip': 'neutral', Completed: 'good', Cancelled: 'bad' };
const kmValue = (value: string) => value.trim() === '' ? null : Math.max(0, Math.round(Number(value) || 0));

// Trips (travels, tours and cabs): trips to start and vehicles due back today, trips by month,
// vehicles with their papers, drivers with their licence and bata, and tour packages. Finishing a
// trip bills it with the driver bata and tolls as a GST invoice. Owner only.
export default function Travel() {
  const { data, organization, profile, reload } = useSession();
  const readOnly = useReadOnlyReason();
  const [section, setSection] = useState<Section>('Today');
  const [vehicleDraft, setVehicleDraft] = useState<VehicleDraft | null>(null);
  const [driverDraft, setDriverDraft] = useState<DriverDraft | null>(null);
  const [packageDraft, setPackageDraft] = useState<PackageDraft | null>(null);
  const [draft, setDraft] = useState<TripDraft | null>(null);
  const [starting, setStarting] = useState<StartDraft | null>(null);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const vehicles = data.vehicles || [];
  const drivers = data.drivers || [];
  const packages = data.tourPackages || [];
  const trips = data.trips || [];
  const day = today();

  if (profile?.role !== 'owner') return <Screen><Notice>{t('Only the business owner can see trips and vehicles.')}</Notice></Screen>;

  const run = async (work: () => Promise<void>) => {
    if (readOnly) { Alert.alert(t('Can’t save'), readOnly); return; }
    setError('');
    setSaving(true);
    try { await work(); await reload(); }
    catch (saveError) { setError(errorMessage(saveError, t('Save failed. Try again.'))); }
    finally { setSaving(false); }
  };
  const person = (id: string): Pick<Customer, 'name' | 'phone'> => data.customers.find(item => item.id === id) || { name: t('Unknown customer'), phone: '' };
  const vehicleName = (id: string) => id ? vehicles.find(item => item.id === id)?.name || t('Removed vehicle') : '—';
  const driverName = (id: string) => id ? drivers.find(item => item.id === id)?.name || t('Removed driver') : '—';
  const product = (id: string) => data.products.find(item => item.id === id);
  const priceOf = (id: string) => product(id)?.customer ?? 0;
  const services = (unit: string) => data.products.filter(item => item.category === 'Services').sort((a, b) => Number(b.unit === unit) - Number(a.unit === unit) || a.name.localeCompare(b.name));
  const productOptions = (unit: string) => services(unit).map(item => ({ value: item.id, label: item.name }));
  const close = () => { setVehicleDraft(null); setDriverDraft(null); setPackageDraft(null); setDraft(null); setStarting(null); setFinish(null); setError(''); };
  const remove = (table: 'vehicles' | 'drivers' | 'tour_packages', id: string, question: string) => Alert.alert(question, '', [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => run(async () => { await deleteLabourRecord(supabase, profile.organization_id || '', table, id); close(); }) }
  ]);

  // Vehicles, drivers and tour packages.
  const newVehicle = () => {
    const first = services('Km')[0];
    if (!first) { Alert.alert(t('Add a per km product first'), t('Add a per km product first, for example "Outstation trip - sedan (per km)" from the ready-made list.')); return; }
    setVehicleDraft({ id: '', name: '', regNumber: '', kind: 'Sedan', seats: '4', productId: first.id, rate: String(priceOf(first.id)), status: 'Available', insuranceUntil: '', permitUntil: '', fitnessUntil: '', pollutionUntil: '', note: '', order: String(vehicles.length + 1) });
  };
  const saveVehicle = () => {
    if (!vehicleDraft) return;
    const name = vehicleDraft.name.trim();
    if (!name) { setError(t('Enter the vehicle name.')); return; }
    run(async () => {
      await saveWorkspaceRecords(supabase, profile, 'vehicles', [{ ...vehicleDraft, id: vehicleDraft.id || newId('VH'), name, seats: Number(vehicleDraft.seats) || 1, rate: Number(vehicleDraft.rate) || 0, order: Number(vehicleDraft.order) || 0 }]);
      setVehicleDraft(null);
    });
  };
  const setVehicleStatus = (vehicle: Vehicle, status: string) => run(() => saveWorkspaceRecords(supabase, profile, 'vehicles', [{ ...vehicle, status }]));
  const saveDriver = () => {
    if (!driverDraft) return;
    const name = driverDraft.name.trim();
    if (!name) { setError(t('Enter the driver’s name.')); return; }
    const phone = driverDraft.phone.trim() ? validPhone(driverDraft.phone) : '';
    if (driverDraft.phone.trim() && !phone) { setError(t('Enter a valid mobile number and country code.')); return; }
    run(async () => {
      await saveWorkspaceRecords(supabase, profile, 'drivers', [{ ...driverDraft, id: driverDraft.id || newId('DR'), name, phone, bata: Number(driverDraft.bata) || 0 }]);
      setDriverDraft(null);
    });
  };
  const newPackage = () => {
    const first = services('Person')[0];
    if (!first) { Alert.alert(t('Add a tour product first'), t('Add a tour product first, for example "Tour package (per person)" from the ready-made list.')); return; }
    setPackageDraft({ id: '', name: '', productId: first.id, price: String(priceOf(first.id)), days: '1', places: '', includes: '', active: true });
  };
  const savePackage = () => {
    if (!packageDraft) return;
    const name = packageDraft.name.trim();
    if (!name) { setError(t('Enter the package name.')); return; }
    run(async () => {
      await saveWorkspaceRecords(supabase, profile, 'packages', [{ ...packageDraft, id: packageDraft.id || newId('TP'), name, price: Number(packageDraft.price) || 0, days: Number(packageDraft.days) || 1 }]);
      setPackageDraft(null);
    });
  };

  // Trips: book, start, finish and bill, cancel.
  const existing = (id: string) => trips.find(item => item.id === id);
  const newTrip = (tour?: TourPackage) => {
    const vehicle = sortedVehicles(vehicles).find(item => item.status === 'Available') || sortedVehicles(vehicles)[0];
    const first = services(tour ? 'Person' : 'Km')[0];
    if (!first) { Alert.alert(t('Add a per km product first'), t('Add a per km product first, for example "Outstation trip - sedan (per km)" from the ready-made list.')); return; }
    const base = { id: '', customerId: '', customerName: '', customerPhone: '', driverId: '', start: day, pickup: '', advance: '', note: '', minKm: '' };
    setDraft(tour
      ? { ...base, billing: 'Per person', productId: tour.productId, vehicleId: '', packageId: tour.id, end: addDays(day, tour.days - 1), destination: tour.name, passengers: '2', rate: String(tour.price) }
      : { ...base, billing: 'Per km', productId: vehicle?.productId || first.id, vehicleId: vehicle?.id || '', packageId: '', end: day, destination: '', passengers: '1', rate: String(vehicle ? vehicle.rate : priceOf(first.id)) });
  };
  const editTrip = (trip: Trip) => setDraft({ ...trip, customerName: '', customerPhone: '', passengers: String(trip.passengers), rate: String(trip.rate), minKm: trip.minKm ? String(trip.minKm) : '', advance: trip.advance ? String(trip.advance) : '' });
  const saveTrip = () => {
    if (!draft) return;
    if (draft.end < draft.start) { setError(t('The end date cannot be before the start date.')); return; }
    const before = existing(draft.id);
    const closed = before && (before.status === 'Completed' || before.status === 'Cancelled');
    if (!closed) {
      const clash = tripClashes(trips, draft, draft.id);
      if (clash.vehicle.length) { setError(t('{vehicle} is already on another trip on these days.', { vehicle: vehicleName(draft.vehicleId) })); return; }
      if (clash.driver.length) { setError(t('{driver} is already on another trip on these days.', { driver: driverName(draft.driverId) })); return; }
    }
    const phone = validPhone(draft.customerPhone);
    if (!draft.customerId && !draft.customerName.trim()) { setError(t('Choose a customer or enter the new customer’s name.')); return; }
    if (!draft.customerId && !phone) { setError(t('Enter a valid mobile number and country code.')); return; }
    run(async () => {
      let customerId = draft.customerId;
      if (!customerId) {
        customerId = newId('C');
        await saveWorkspaceRecords(supabase, profile, 'customers', [{ id: customerId, name: draft.customerName.trim(), phone, email: '', address: '', type: 'Residential', installed: '', purifier: '', notes: '', gstin: '', state: '' }]);
      }
      await saveWorkspaceRecords(supabase, profile, 'trips', [{
        ...(before || { startKm: null, endKm: null, tolls: 0, startedAt: '', endedAt: '', invoiceId: '' }), id: draft.id || newId('TR'), customerId, billing: draft.billing, productId: draft.productId,
        vehicleId: draft.vehicleId, driverId: draft.driverId, packageId: draft.billing === 'Per person' ? draft.packageId : '', start: draft.start, end: draft.end, pickup: draft.pickup, destination: draft.destination,
        passengers: Number(draft.passengers) || 1, status: before?.status || 'Booked', rate: Number(draft.rate) || 0, minKm: draft.billing === 'Per km' ? Number(draft.minKm) || 0 : 0, advance: Number(draft.advance) || 0, note: draft.note
      }]);
      setDraft(null);
    });
  };
  const startTrip = () => {
    const trip = starting && existing(starting.tripId);
    if (!starting || !trip) return;
    if (trip.billing === 'Per km' && !starting.startKm.trim()) { setError(t('Enter the meter reading when the vehicle leaves.')); return; }
    run(async () => { await saveWorkspaceRecords(supabase, profile, 'trips', [{ ...trip, status: 'On trip', startKm: kmValue(starting.startKm), startedAt: new Date().toISOString() }]); setStarting(null); });
  };
  const cancelTrip = (trip: Trip) => Alert.alert(t('Cancel this trip? The vehicle and driver become free for these days.'), person(trip.customerId).name, [
    { text: t('Keep'), style: 'cancel' },
    { text: t('Cancel trip'), style: 'destructive', onPress: () => run(async () => { await saveWorkspaceRecords(supabase, profile, 'trips', [{ ...trip, status: 'Cancelled' }]); setDraft(null); }) }
  ]);
  const openFinish = (trip: Trip) => {
    const list = data.products.filter(item => item.category === 'Services');
    setDraft(null);
    setFinish({
      tripId: trip.id, end: day >= trip.start ? day : trip.end, startKm: trip.startKm == null ? '' : String(trip.startKm), endKm: trip.endKm == null ? '' : String(trip.endKm),
      bata: String(drivers.find(item => item.id === trip.driverId)?.bata || ''), bataProductId: list.find(item => /bata/i.test(item.name))?.id || '',
      tolls: trip.tolls ? String(trip.tolls) : '', tollProductId: list.find(item => /toll/i.test(item.name))?.id || '', extras: [{ productId: '', qty: '1' }], method: 'Cash', gst: Boolean(organization?.gstin)
    });
  };
  const finishTrip = () => {
    const trip = finish && existing(finish.tripId);
    if (!finish || !trip) return;
    if (finish.end < trip.start) { setError(t('The end date cannot be before the start date.')); return; }
    const km = trip.billing === 'Per km';
    const done: Trip = { ...trip, end: finish.end, startKm: km ? kmValue(finish.startKm) : trip.startKm, endKm: km ? kmValue(finish.endKm) : trip.endKm, tolls: Number(finish.tolls) || 0 };
    if (km && (done.startKm === null || done.endKm === null) && !done.minKm) { setError(t('Enter the start and end km.')); return; }
    if (km && done.startKm !== null && done.endKm !== null && done.endKm < done.startKm) { setError(t('The end km cannot be less than the start km.')); return; }
    const bata = Number(finish.bata) || 0;
    if (bata > 0 && !finish.bataProductId) { setError(t('Choose the product the driver bata is billed as.')); return; }
    if (done.tolls > 0 && !finish.tollProductId) { setError(t('Choose the product the tolls are billed as.')); return; }
    run(async () => {
      const extras = finish.extras.filter(item => item.productId && Number(item.qty) > 0).map(item => ({ productId: item.productId, qty: Number(item.qty), price: priceOf(item.productId) }));
      const items = tripBill(done, { bataProductId: finish.bataProductId, bata, tollProductId: finish.tollProductId, extras });
      const invoiceId = await createSalesDocument(supabase, { type: 'Invoice', customerId: trip.customerId, date: day, due: day, gst: finish.gst, items: items.map(item => ({ ...item, section: '' })) });
      if (trip.advance > 0 && invoiceId) {
        const total = taxBreakup(items.map(item => ({ ...item, gst: product(item.productId)?.gst ?? 0 })), { gstEnabled: finish.gst }).total;
        await recordPayment(supabase, { id: newId('PAY'), documentId: invoiceId, amount: Math.min(trip.advance, total), date: day, method: finish.method, note: t('Advance for the trip'), settles: trip.advance >= total - 0.5 });
      }
      await saveWorkspaceRecords(supabase, profile, 'trips', [{ ...done, status: 'Completed', endedAt: new Date().toISOString(), invoiceId: String(invoiceId || '') }]);
      setFinish(null);
      Alert.alert(t('Trip billed'), t('Invoice {id} made for the trip.', { id: invoiceId || '' }));
    });
  };

  const when = (trip: Trip) => { const days = tripDays(trip.start, trip.end); return days > 1 ? `${formatDate(trip.start)} – ${formatDate(trip.end)} · ${t('{days} days', { days })}` : formatDate(trip.start); };
  const tripCard = (trip: Trip, action?: { label: string; onPress: () => void }) => (
    <Card key={trip.id}>
      <Pressable onPress={() => editTrip(trip)} accessibilityRole="button">
        <Text style={local.title}>{person(trip.customerId).name}</Text>
        <Text style={local.note}>{`${person(trip.customerId).phone} · ${t('{count} passengers', { count: trip.passengers })}`}</Text>
        <Text style={local.note}>{`${when(trip)} · ${trip.pickup || '—'} → ${trip.destination || '—'}`}</Text>
        <Text style={local.note}>{`${vehicleName(trip.vehicleId)} · ${driverName(trip.driverId)}`}</Text>
      </Pressable>
      <Badge label={t(trip.status)} tone={statusTone[trip.status]} />
      {action ? <Button label={action.label} onPress={action.onPress} disabled={saving} /> : null}
    </Card>
  );
  const paperBadge = (label: string, until: string) => until ? <Badge key={label} label={`${t(label)}: ${formatDate(until)}`} tone={until < day ? 'bad' : until <= addDays(day, 30) ? 'warning' : 'good'} /> : null;
  const errorNotice = error ? <Notice tone="error">{error}</Notice> : null;

  // Forms first.
  if (vehicleDraft) {
    const used = vehicleDraft.id && trips.some(trip => trip.vehicleId === vehicleDraft.id);
    return (
      <Screen>
        {errorNotice}
        <Field label={t('Vehicle name *')} value={vehicleDraft.name} onChangeText={name => setVehicleDraft({ ...vehicleDraft, name })} maxLength={60} placeholder={t('e.g. Innova white')} />
        <Field label={t('Registration number')} value={vehicleDraft.regNumber} onChangeText={regNumber => setVehicleDraft({ ...vehicleDraft, regNumber })} maxLength={20} autoCapitalize="characters" placeholder="AP 03 AB 1234" />
        <Chips label={t('Type')} options={vehicleKinds} value={vehicleDraft.kind} onChange={kind => setVehicleDraft({ ...vehicleDraft, kind })} />
        <Field label={t('Seats')} value={vehicleDraft.seats} onChangeText={seats => setVehicleDraft({ ...vehicleDraft, seats })} keyboardType="number-pad" />
        <Select label={t('Billed as *')} value={vehicleDraft.productId} onChange={productId => setVehicleDraft({ ...vehicleDraft, productId, rate: vehicleDraft.id ? vehicleDraft.rate : String(priceOf(productId)) })} options={productOptions('Km')} />
        <Field label={t('Rate per km (₹) *')} value={vehicleDraft.rate} onChangeText={rate => setVehicleDraft({ ...vehicleDraft, rate })} keyboardType="decimal-pad" />
        {vehiclePapers.map(([key, label]) => <DateField key={key} optional label={t('{paper} valid till', { paper: t(label) })} value={vehicleDraft[key]} onChange={value => setVehicleDraft({ ...vehicleDraft, [key]: value })} />)}
        <Chips label={t('Status')} options={vehicleStatuses} value={vehicleDraft.status} onChange={status => setVehicleDraft({ ...vehicleDraft, status })} />
        <Field label={t('Note')} value={vehicleDraft.note} onChangeText={note => setVehicleDraft({ ...vehicleDraft, note })} maxLength={200} placeholder={t('e.g. AC, carrier on top')} />
        <Field label={t('Order')} value={vehicleDraft.order} onChangeText={order => setVehicleDraft({ ...vehicleDraft, order })} keyboardType="number-pad" />
        <Button label={t('Save vehicle')} onPress={saveVehicle} disabled={saving} />
        <Button label={t('Cancel')} variant="secondary" onPress={close} />
        {vehicleDraft.id && !used ? <Button label={t('Delete vehicle')} variant="secondary" onPress={() => remove('vehicles', vehicleDraft.id, t('Delete this vehicle?'))} /> : null}
      </Screen>
    );
  }
  if (driverDraft) {
    const used = driverDraft.id && trips.some(trip => trip.driverId === driverDraft.id);
    return (
      <Screen>
        {errorNotice}
        <Field label={t('Driver name *')} value={driverDraft.name} onChangeText={name => setDriverDraft({ ...driverDraft, name })} maxLength={120} />
        <Field label={t('Phone number')} value={driverDraft.phone} onChangeText={phone => setDriverDraft({ ...driverDraft, phone })} keyboardType="phone-pad" maxLength={18} />
        <Field label={t('Driving licence number')} value={driverDraft.licenceNumber} onChangeText={licenceNumber => setDriverDraft({ ...driverDraft, licenceNumber })} maxLength={30} autoCapitalize="characters" />
        <DateField optional label={t('Licence valid till')} value={driverDraft.licenceUntil} onChange={licenceUntil => setDriverDraft({ ...driverDraft, licenceUntil })} />
        <Field label={t('Bata per day (₹)')} value={driverDraft.bata} onChangeText={bata => setDriverDraft({ ...driverDraft, bata })} keyboardType="decimal-pad" />
        <View style={local.switchRow}>
          <Text style={local.label}>{t('Active')}</Text>
          <Switch value={driverDraft.active} onValueChange={active => setDriverDraft({ ...driverDraft, active })} trackColor={{ true: colors.teal, false: colors.line }} accessibilityLabel={t('Active')} />
        </View>
        <Field label={t('Note')} value={driverDraft.note} onChangeText={note => setDriverDraft({ ...driverDraft, note })} maxLength={200} />
        <Button label={t('Save driver')} onPress={saveDriver} disabled={saving} />
        <Button label={t('Cancel')} variant="secondary" onPress={close} />
        {driverDraft.id && !used ? <Button label={t('Delete driver')} variant="secondary" onPress={() => remove('drivers', driverDraft.id, t('Delete this driver?'))} /> : null}
      </Screen>
    );
  }
  if (packageDraft) {
    const used = packageDraft.id && trips.some(trip => trip.packageId === packageDraft.id);
    return (
      <Screen>
        {errorNotice}
        <Field label={t('Package name *')} value={packageDraft.name} onChangeText={name => setPackageDraft({ ...packageDraft, name })} maxLength={120} placeholder={t('e.g. Tirumala darshan 1 day')} />
        <Select label={t('Billed as *')} value={packageDraft.productId} onChange={productId => setPackageDraft({ ...packageDraft, productId, price: packageDraft.id ? packageDraft.price : String(priceOf(productId)) })} options={productOptions('Person')} />
        <Field label={t('Price per person (₹) *')} value={packageDraft.price} onChangeText={price => setPackageDraft({ ...packageDraft, price })} keyboardType="decimal-pad" />
        <Field label={t('Days')} value={packageDraft.days} onChangeText={days => setPackageDraft({ ...packageDraft, days })} keyboardType="number-pad" />
        <Field label={t('Places covered')} value={packageDraft.places} onChangeText={places => setPackageDraft({ ...packageDraft, places })} maxLength={500} multiline />
        <Field label={t('Includes')} value={packageDraft.includes} onChangeText={includes => setPackageDraft({ ...packageDraft, includes })} maxLength={500} multiline placeholder={t('e.g. AC vehicle, breakfast, guide')} />
        <View style={local.switchRow}>
          <Text style={local.label}>{t('Active')}</Text>
          <Switch value={packageDraft.active} onValueChange={active => setPackageDraft({ ...packageDraft, active })} trackColor={{ true: colors.teal, false: colors.line }} accessibilityLabel={t('Active')} />
        </View>
        <Button label={t('Save tour package')} onPress={savePackage} disabled={saving} />
        <Button label={t('Cancel')} variant="secondary" onPress={close} />
        {packageDraft.id && !used ? <Button label={t('Delete tour package')} variant="secondary" onPress={() => remove('tour_packages', packageDraft.id, t('Delete this tour package?'))} /> : null}
      </Screen>
    );
  }
  if (draft) {
    const before = existing(draft.id);
    const closed = before && (before.status === 'Completed' || before.status === 'Cancelled');
    const people = data.customers.filter(item => item.id !== walkInCustomerId);
    const choosePackage = (packageId: string) => {
      const tour = packages.find(item => item.id === packageId);
      setDraft(tour ? { ...draft, packageId, productId: tour.productId, rate: String(tour.price), end: addDays(draft.start, tour.days - 1), destination: draft.destination || tour.name } : { ...draft, packageId });
    };
    const chooseVehicle = (vehicleId: string) => {
      const vehicle = vehicles.find(item => item.id === vehicleId);
      setDraft(vehicle && draft.billing === 'Per km' ? { ...draft, vehicleId, productId: vehicle.productId, rate: String(vehicle.rate) } : { ...draft, vehicleId });
    };
    return (
      <Screen>
        {errorNotice}
        {before ? <Text style={local.title}>{`${person(before.customerId).name} · ${t(before.status)}`}</Text> : (
          <>
            <Select label={t('Customer *')} value={draft.customerId} onChange={customerId => setDraft({ ...draft, customerId })} options={[{ value: '', label: t('New customer (enter below)') }, ...people.map(item => ({ value: item.id, label: `${item.name} · ${item.phone}` }))]} />
            {!draft.customerId ? (
              <>
                <Field label={t('Customer name')} value={draft.customerName} onChangeText={customerName => setDraft({ ...draft, customerName })} maxLength={160} />
                <Field label={t('Phone number')} value={draft.customerPhone} onChangeText={customerPhone => setDraft({ ...draft, customerPhone })} keyboardType="phone-pad" maxLength={18} />
              </>
            ) : null}
          </>
        )}
        <Chips label={t('Charge')} options={billingModes} value={draft.billing} onChange={billing => setDraft({ ...draft, billing })} />
        {draft.billing === 'Per person' ? <Select label={t('Tour package')} value={draft.packageId} onChange={choosePackage} options={[{ value: '', label: '—' }, ...packages.filter(item => item.active || item.id === draft.packageId).map(item => ({ value: item.id, label: `${item.name} · ${money(item.price)}` }))]} /> : null}
        <Select label={t('Billed as *')} value={draft.productId} onChange={productId => setDraft({ ...draft, productId, rate: String(priceOf(productId)) })} options={data.products.filter(item => item.category === 'Services').map(item => ({ value: item.id, label: item.name }))} />
        <Field label={t('Rate (₹) *')} hint={t('Per km, per day, the whole fare or per person.')} value={draft.rate} onChangeText={rate => setDraft({ ...draft, rate })} keyboardType="decimal-pad" />
        {draft.billing === 'Per km' ? <Field label={t('Minimum km a day')} value={draft.minKm} onChangeText={minKm => setDraft({ ...draft, minKm })} keyboardType="number-pad" placeholder={t('e.g. 250 for outstation')} /> : null}
        <Select label={t('Vehicle')} value={draft.vehicleId} onChange={chooseVehicle} options={[{ value: '', label: '—' }, ...sortedVehicles(vehicles).map(item => ({ value: item.id, label: `${item.name}${item.regNumber ? ` · ${item.regNumber}` : ''}${item.status === 'Maintenance' ? ` · ${t('Maintenance')}` : ''}` }))]} />
        <Select label={t('Driver')} value={draft.driverId} onChange={driverId => setDraft({ ...draft, driverId })} options={[{ value: '', label: '—' }, ...drivers.filter(item => item.active || item.id === draft.driverId).map(item => ({ value: item.id, label: item.name }))]} />
        <DateField label={t('Start date *')} value={draft.start} onChange={start => setDraft({ ...draft, start, end: draft.end < start ? start : draft.end })} />
        <DateField label={t('End date *')} value={draft.end} onChange={end => setDraft({ ...draft, end })} />
        <Field label={t('Pickup')} value={draft.pickup} onChangeText={pickup => setDraft({ ...draft, pickup })} maxLength={200} />
        <Field label={t('Destination')} value={draft.destination} onChangeText={destination => setDraft({ ...draft, destination })} maxLength={200} />
        <View style={ui.row}>
          <View style={ui.flex}><Field label={t('Passengers')} value={draft.passengers} onChangeText={passengers => setDraft({ ...draft, passengers })} keyboardType="number-pad" /></View>
          <View style={ui.flex}><Field label={t('Advance paid (₹)')} value={draft.advance} onChangeText={advance => setDraft({ ...draft, advance })} keyboardType="decimal-pad" /></View>
        </View>
        <Field label={t('Note')} value={draft.note} onChangeText={note => setDraft({ ...draft, note })} maxLength={200} />
        <Button label={t('Save trip')} onPress={saveTrip} disabled={saving} />
        {before?.status === 'Booked' ? <Button label={t('Start trip')} variant="secondary" onPress={() => { setDraft(null); setStarting({ tripId: before.id, startKm: before.startKm == null ? '' : String(before.startKm) }); }} disabled={saving} /> : null}
        {before?.status === 'On trip' ? <Button label={t('Finish & bill')} variant="secondary" onPress={() => openFinish(before)} disabled={saving} /> : null}
        {before?.status === 'Booked' && !closed ? <Button label={t('Cancel trip')} variant="secondary" onPress={() => cancelTrip(before)} disabled={saving} /> : null}
        {before?.invoiceId ? <Text style={local.note}>{t('Billed on invoice {id}', { id: before.invoiceId })}</Text> : null}
        <Button label={t('Close')} variant="secondary" onPress={close} />
      </Screen>
    );
  }
  if (starting) {
    const trip = existing(starting.tripId);
    if (!trip) return null;
    return (
      <Screen>
        {errorNotice}
        <Text style={local.title}>{`${person(trip.customerId).name} · ${vehicleName(trip.vehicleId)} · ${driverName(trip.driverId)}`}</Text>
        <Field label={t('Start km (meter reading)')} value={starting.startKm} onChangeText={startKm => setStarting({ ...starting, startKm })} keyboardType="number-pad" />
        <Button label={t('Start trip')} onPress={startTrip} disabled={saving} />
        <Button label={t('Cancel')} variant="secondary" onPress={close} />
      </Screen>
    );
  }
  if (finish) {
    const trip = existing(finish.tripId);
    if (!trip) return null;
    const km = trip.billing === 'Per km';
    const serviceOptions = [{ value: '', label: '—' }, ...data.products.filter(item => item.category === 'Services').map(item => ({ value: item.id, label: item.name }))];
    return (
      <Screen>
        {errorNotice}
        <Text style={local.title}>{person(trip.customerId).name}</Text>
        <Text style={local.note}>{`${product(trip.productId)?.name || ''} · ${money(trip.rate)} ${t(trip.billing).toLowerCase()}`}</Text>
        <DateField label={t('End date')} value={finish.end} onChange={end => setFinish({ ...finish, end })} />
        {km ? (
          <View style={ui.row}>
            <View style={ui.flex}><Field label={t('Start km')} value={finish.startKm} onChangeText={startKm => setFinish({ ...finish, startKm })} keyboardType="number-pad" /></View>
            <View style={ui.flex}><Field label={t('End km')} value={finish.endKm} onChangeText={endKm => setFinish({ ...finish, endKm })} keyboardType="number-pad" /></View>
          </View>
        ) : null}
        {km && trip.minKm ? <Text style={local.note}>{t('At least {km} km a day is billed.', { km: trip.minKm })}</Text> : null}
        <Field label={t('Driver bata per day (₹)')} value={finish.bata} onChangeText={bata => setFinish({ ...finish, bata })} keyboardType="decimal-pad" />
        <Select label={t('Bata billed as')} value={finish.bataProductId} onChange={bataProductId => setFinish({ ...finish, bataProductId })} options={serviceOptions} />
        <Field label={t('Tolls and parking (₹)')} value={finish.tolls} onChangeText={tolls => setFinish({ ...finish, tolls })} keyboardType="decimal-pad" />
        <Select label={t('Tolls billed as')} value={finish.tollProductId} onChange={tollProductId => setFinish({ ...finish, tollProductId })} options={serviceOptions} />
        {finish.extras.map((extra, index) => (
          <View key={index} style={ui.row}>
            <View style={{ flex: 2 }}><Select label={t('Extra charge')} value={extra.productId} onChange={productId => setFinish({ ...finish, extras: finish.extras.map((item, i) => i === index ? { ...item, productId } : item) })} options={[{ value: '', label: '—' }, ...data.products.filter(item => item.id !== trip.productId).map(item => ({ value: item.id, label: `${item.name} · ${money(item.customer ?? 0)}` }))]} /></View>
            <View style={ui.flex}><Field label={t('Qty')} value={extra.qty} onChangeText={qty => setFinish({ ...finish, extras: finish.extras.map((item, i) => i === index ? { ...item, qty } : item) })} keyboardType="decimal-pad" /></View>
          </View>
        ))}
        {trip.advance ? <Select label={t('Advance paid by')} value={finish.method} onChange={method => setFinish({ ...finish, method })} options={paymentMethods.map(method => ({ value: method, label: t(method) }))} /> : null}
        <Text style={local.note}>{trip.advance ? t('The advance of {amount} is recorded as a payment on the invoice.', { amount: money(trip.advance) }) : t('No advance was paid.')}</Text>
        <View style={local.switchRow}>
          <Text style={local.label}>{t('Apply GST at each product’s rate')}</Text>
          <Switch value={finish.gst} disabled={!organization?.gstin} onValueChange={gst => setFinish({ ...finish, gst })} trackColor={{ true: colors.teal, false: colors.line }} accessibilityLabel={t('Apply GST at each product’s rate')} />
        </View>
        <Button label={t('Make invoice')} onPress={finishTrip} disabled={saving} />
        <Button label={t('Cancel')} variant="secondary" onPress={close} />
      </Screen>
    );
  }

  const header = (
    <>
      {errorNotice}
      <Chips label={t('Trips')} options={sections} value={section} onChange={setSection} />
      <Button label={t('New trip')} onPress={() => newTrip()} />
    </>
  );
  if (section === 'Vehicles') {
    return (
      <Screen>
        {header}
        <Button label={t('Add vehicle')} variant="secondary" onPress={newVehicle} />
        <Text style={local.note}>{t('Enter the date each paper runs out. Papers due within 30 days show on Today.')}</Text>
        {vehicles.length ? sortedVehicles(vehicles).map(vehicle => (
          <Card key={vehicle.id}>
            <CardTitle title={vehicle.name} note={[vehicle.regNumber, t(vehicle.kind), t('{seats} seats', { seats: vehicle.seats }), `${money(vehicle.rate)} · ${product(vehicle.productId)?.name || ''}`].filter(Boolean).join(' · ')} action={<Button label={t('Edit')} variant="secondary" onPress={() => setVehicleDraft({ ...vehicle, seats: String(vehicle.seats), rate: String(vehicle.rate), order: String(vehicle.order) })} />} />
            <View style={local.badges}>{vehiclePapers.map(([key, label]) => paperBadge(label, vehicle[key]))}</View>
            <Chips label={t('Status of {vehicle}', { vehicle: vehicle.name })} options={vehicleStatuses} value={vehicle.status} onChange={status => setVehicleStatus(vehicle, status)} />
          </Card>
        )) : <Empty text={t('Add your cars, tempo travellers and buses with the rate per km.')} />}
      </Screen>
    );
  }
  if (section === 'Drivers') {
    return (
      <Screen>
        {header}
        <Button label={t('Add driver')} variant="secondary" onPress={() => setDriverDraft({ id: '', name: '', phone: '', licenceNumber: '', licenceUntil: '', bata: '', active: true, note: '' })} />
        {drivers.length ? drivers.map((driver: Driver) => (
          <Card key={driver.id}>
            <CardTitle title={driver.name} note={[driver.phone, driver.licenceNumber, `${t('Bata per day')}: ${money(driver.bata)}`].filter(Boolean).join(' · ')} action={<Button label={t('Edit')} variant="secondary" onPress={() => setDriverDraft({ ...driver, bata: driver.bata ? String(driver.bata) : '' })} />} />
            <View style={local.badges}>
              {paperBadge('Driving licence', driver.licenceUntil)}
              {!driver.active ? <Badge label={t('Inactive')} tone="bad" /> : null}
            </View>
          </Card>
        )) : <Empty text={t('Add your drivers with their licence and daily bata.')} />}
      </Screen>
    );
  }
  if (section === 'Tour packages') {
    return (
      <Screen>
        {header}
        <Button label={t('Add tour package')} variant="secondary" onPress={newPackage} />
        {packages.length ? packages.map(tour => (
          <Card key={tour.id}>
            <CardTitle title={tour.name} note={`${t('{days} days', { days: tour.days })} · ${money(tour.price)} ${t('Per person').toLowerCase()}`} action={<Button label={t('Edit')} variant="secondary" onPress={() => setPackageDraft({ ...tour, price: String(tour.price), days: String(tour.days) })} />} />
            {tour.places ? <Text style={local.note}>{tour.places}</Text> : null}
            {tour.includes ? <Text style={local.note}>{tour.includes}</Text> : null}
            {tour.active ? <Button label={t('Book')} onPress={() => newTrip(tour)} /> : <Badge label={t('Inactive')} tone="bad" />}
          </Card>
        )) : <Empty text={t('Add tour packages with the places covered and the price per person.')} />}
      </Screen>
    );
  }
  if (section === 'Trips') {
    const rows = tripsInMonth(trips, month);
    const shift = (by: number) => { const date = new Date(`${month}-01T00:00:00Z`); date.setUTCMonth(date.getUTCMonth() + by); setMonth(date.toISOString().slice(0, 7)); };
    return (
      <Screen>
        {header}
        <View style={ui.row}>
          <View style={ui.flex}><Button label="←" variant="secondary" onPress={() => shift(-1)} /></View>
          <Text style={[local.title, { flex: 2, textAlign: 'center', alignSelf: 'center' }]}>{new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(`${month}-01T00:00:00`))}</Text>
          <View style={ui.flex}><Button label="→" variant="secondary" onPress={() => shift(1)} /></View>
        </View>
        {rows.length ? rows.map(trip => tripCard(trip)) : <Empty text={t('No trips this month.')} />}
      </Screen>
    );
  }

  const board = travelBoard(vehicles, trips, day);
  const alerts = paperAlerts(vehicles, drivers, day);
  const onRoad = board.onTrip.filter(trip => !board.dueBack.includes(trip));
  return (
    <Screen>
      {header}
      <Card>
        <Text style={local.title}>{`${t('Vehicles free today')}: ${board.free.length}/${vehicles.length}`}</Text>
        <Text style={local.note}>{board.free.map(item => item.name).join(', ') || t('None')}</Text>
      </Card>
      {alerts.length ? (
        <Card>
          <Text style={local.title}>{t('Papers and licences due')}</Text>
          {alerts.map(item => <Text key={`${item.id}-${item.paper}`} style={[local.note, item.expired && local.bad]}>{`${item.name} · ${t(item.paper)} · ${item.expired ? t('Expired {date}', { date: formatDate(item.until) }) : t('Due {date}', { date: formatDate(item.until) })}`}</Text>)}
        </Card>
      ) : null}
      {board.dueBack.length ? <Text style={local.heading}>{t('Due back')}</Text> : null}
      {board.dueBack.map(trip => tripCard(trip, { label: t('Finish & bill'), onPress: () => openFinish(trip) }))}
      <Text style={local.heading}>{t('To start')}</Text>
      {board.toStart.length ? board.toStart.map(trip => tripCard(trip, { label: t('Start trip'), onPress: () => setStarting({ tripId: trip.id, startKm: '' }) })) : <Text style={local.note}>{t('None')}</Text>}
      <Text style={local.heading}>{t('On the road')}</Text>
      {onRoad.length ? onRoad.map(trip => tripCard(trip, { label: t('Finish & bill'), onPress: () => openFinish(trip) })) : <Text style={local.note}>{t('None')}</Text>}
      {board.upcoming.length ? <Text style={local.heading}>{t('Coming up')}</Text> : null}
      {board.upcoming.slice(0, 20).map(trip => tripCard(trip))}
    </Screen>
  );
}

const local = StyleSheet.create({
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  heading: { fontSize: 16, fontWeight: '700', color: colors.ink, marginTop: 8 },
  note: { fontSize: 12, color: colors.muted },
  bad: { color: colors.red },
  label: { fontSize: 14, color: colors.ink, flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }
});
