import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Chips } from '@/components/Chips';
import { DateField } from '@/components/DateField';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { Badge, Button, Card, CardTitle, colors, Empty, Field, Notice, Screen, Select, styles as ui } from '@/components/ui';
import { errorMessage, formatDate, money, newId, today } from '@/lib/format';
import { msg, t } from '@/lib/i18n';
import { shareTextFile } from '@/lib/pdf';
import { useSession } from '@/lib/session';
import {
  addDays, clashes, createSalesDocument, dayBoard, deleteLabourRecord, guestRegister, idTypes, nationalities, nightsBetween, paymentMethods,
  recordPayment, registerCsv, roomCalendar, roomStatuses, saveWorkspaceRecords, sortedRooms, stayBill, taxBreakup, validPhone, walkInCustomerId
} from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { Booking, Customer, Room } from '@/lib/types';

const sections = [msg('Today'), msg('Calendar'), msg('Guest register'), msg('Rooms')] as const;
type Section = (typeof sections)[number];
type RoomDraft = { id: string; name: string; productId: string; rate: string; beds: string; status: string; note: string; order: string };
type BookingDraft = { id: string; roomId: string; customerId: string; guestName: string; guestPhone: string; guestAddress: string; checkIn: string; checkOut: string; adults: string; children: string; advance: string; idType: string; idNumber: string; nationality: string; comingFrom: string; goingTo: string; purpose: string; note: string };
type CheckOut = { bookingId: string; date: string; extras: { productId: string; qty: string }[]; method: string; gst: boolean };

// Rooms (homestays, hotels and lodges): today's arrivals and departures, the room calendar, the
// guest register for the police, and rooms with their housekeeping status. Checking out bills the
// nights and extras as a GST invoice and marks the room for cleaning. Owner only.
export default function Stays() {
  const { data, organization, profile, reload } = useSession();
  const readOnly = useReadOnlyReason();
  const [section, setSection] = useState<Section>('Today');
  const [roomDraft, setRoomDraft] = useState<RoomDraft | null>(null);
  const [draft, setDraft] = useState<BookingDraft | null>(null);
  const [checkout, setCheckout] = useState<CheckOut | null>(null);
  const [start, setStart] = useState(today());
  const [month, setMonth] = useState(today().slice(0, 7));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const rooms = data.rooms || [];
  const bookings = data.bookings || [];
  const day = today();

  if (profile?.role !== 'owner') return <Screen><Notice>{t('Only the business owner can see rooms and guests.')}</Notice></Screen>;

  const run = async (work: () => Promise<void>) => {
    if (readOnly) { Alert.alert(t('Can’t save'), readOnly); return; }
    setError('');
    setSaving(true);
    try { await work(); await reload(); }
    catch (saveError) { setError(errorMessage(saveError, t('Save failed. Try again.'))); }
    finally { setSaving(false); }
  };
  const guest = (id: string): Pick<Customer, 'name' | 'phone' | 'address'> => data.customers.find(item => item.id === id) || { name: t('Unknown customer'), phone: '', address: '' };
  const roomName = (id: string) => rooms.find(room => room.id === id)?.name || t('Removed room');
  const product = (id: string) => data.products.find(item => item.id === id);
  const priceOf = (id: string) => product(id)?.customer ?? 0;
  const tariffs = data.products.filter(item => item.category === 'Services').sort((a, b) => Number(b.unit === 'Night') - Number(a.unit === 'Night'));

  const newRoom = () => {
    const first = tariffs[0];
    if (!first) { Alert.alert(t('Add a room tariff product first'), t('Add a room tariff product first, for example "Room rent - standard room (per night)" from the ready-made list.')); return; }
    setRoomDraft({ id: '', name: '', productId: first.id, rate: String(priceOf(first.id)), beds: '2', status: 'Clean', note: '', order: String(rooms.length + 1) });
  };
  const saveRoom = () => {
    if (!roomDraft) return;
    const name = roomDraft.name.trim();
    if (!name) { setError(t('Enter the room name or number.')); return; }
    if (rooms.some(room => room.id !== roomDraft.id && room.name.toLowerCase() === name.toLowerCase())) { setError(t('There is already a room with this name.')); return; }
    run(async () => {
      await saveWorkspaceRecords(supabase, profile, 'rooms', [{ id: roomDraft.id || newId('RM'), name, productId: roomDraft.productId, rate: Number(roomDraft.rate) || 0, beds: Number(roomDraft.beds) || 1, status: roomDraft.status, note: roomDraft.note, order: Number(roomDraft.order) || 0 }]);
      setRoomDraft(null);
    });
  };
  const setRoomStatus = (room: Room, status: string) => run(() => saveWorkspaceRecords(supabase, profile, 'rooms', [{ ...room, status }]));
  const removeRoom = (room: Room) => Alert.alert(t('Delete this room?'), room.name, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete room'), style: 'destructive', onPress: () => run(async () => { await deleteLabourRecord(supabase, profile.organization_id || '', 'rooms', room.id); setRoomDraft(null); }) }
  ]);

  const newBooking = (roomId = sortedRooms(rooms)[0]?.id || '', date = day) => setDraft({ id: '', roomId, customerId: '', guestName: '', guestPhone: '', guestAddress: '', checkIn: date, checkOut: addDays(date, 1), adults: '2', children: '0', advance: '', idType: 'Aadhaar', idNumber: '', nationality: 'Indian', comingFrom: '', goingTo: '', purpose: '', note: '' });
  const editBooking = (booking: Booking) => setDraft({ ...booking, guestName: '', guestPhone: '', guestAddress: '', adults: String(booking.adults), children: String(booking.children), advance: booking.advance ? String(booking.advance) : '' });
  const existing = (id: string) => bookings.find(item => item.id === id);
  const saveBooking = () => {
    if (!draft) return;
    if (!(draft.checkOut > draft.checkIn)) { setError(t('Check-out must be after check-in.')); return; }
    const before = existing(draft.id);
    const closed = before && (before.status === 'Checked out' || before.status === 'Cancelled');
    if (!closed && clashes(bookings, draft.roomId, draft.checkIn, draft.checkOut, draft.id).length) { setError(t('{room} is already booked for some of these nights.', { room: roomName(draft.roomId) })); return; }
    const phone = validPhone(draft.guestPhone);
    if (!draft.customerId && !draft.guestName.trim()) { setError(t('Choose a guest or enter the new guest’s name.')); return; }
    if (!draft.customerId && !phone) { setError(t('Enter a valid mobile number and country code.')); return; }
    run(async () => {
      let customerId = draft.customerId;
      if (!customerId) {
        customerId = newId('C');
        await saveWorkspaceRecords(supabase, profile, 'customers', [{ id: customerId, name: draft.guestName.trim(), phone, email: '', address: draft.guestAddress, type: 'Residential', installed: '', purifier: '', notes: '', gstin: '', state: '' }]);
      }
      await saveWorkspaceRecords(supabase, profile, 'bookings', [{
        ...(before || { checkedInAt: '', checkedOutAt: '', invoiceId: '' }), id: draft.id || newId('BK'), roomId: draft.roomId, customerId, checkIn: draft.checkIn, checkOut: draft.checkOut,
        adults: Number(draft.adults) || 1, children: Number(draft.children) || 0, status: before?.status || 'Booked', advance: Number(draft.advance) || 0, idType: draft.idType, idNumber: draft.idNumber.trim(),
        nationality: draft.nationality, comingFrom: draft.comingFrom, goingTo: draft.goingTo, purpose: draft.purpose, note: draft.note
      }]);
      setDraft(null);
    });
  };
  const checkIn = (booking: Booking) => {
    if (!booking.idNumber) { Alert.alert(t('ID proof needed'), t('Enter the guest’s ID proof number first, for the guest register.')); editBooking(booking); return; }
    run(async () => { await saveWorkspaceRecords(supabase, profile, 'bookings', [{ ...booking, status: 'Checked in', checkedInAt: new Date().toISOString() }]); setDraft(null); });
  };
  const cancel = (booking: Booking) => Alert.alert(t('Cancel this booking? The room becomes free for these nights.'), guest(booking.customerId).name, [
    { text: t('Keep'), style: 'cancel' },
    { text: t('Cancel booking'), style: 'destructive', onPress: () => run(async () => { await saveWorkspaceRecords(supabase, profile, 'bookings', [{ ...booking, status: 'Cancelled' }]); setDraft(null); }) }
  ]);
  const openCheckout = (booking: Booking) => {
    // Leaving early or late bills the nights actually stayed.
    const date = day > booking.checkIn && day !== booking.checkOut ? day : booking.checkOut;
    setDraft(null);
    setCheckout({ bookingId: booking.id, date, extras: [{ productId: '', qty: '1' }, { productId: '', qty: '1' }], method: 'Cash', gst: Boolean(organization?.gstin) });
  };
  const finishCheckout = () => {
    if (!checkout) return;
    const booking = existing(checkout.bookingId);
    const room = booking && rooms.find(item => item.id === booking.roomId);
    if (!booking || !room) return;
    if (!(checkout.date > booking.checkIn)) { setError(t('Check-out must be after check-in.')); return; }
    run(async () => {
      const stay = { ...booking, checkOut: checkout.date };
      const extras = checkout.extras.filter(item => item.productId && Number(item.qty) > 0).map(item => ({ productId: item.productId, qty: Number(item.qty), price: priceOf(item.productId) }));
      const items = stayBill(stay, room, extras);
      const invoiceId = await createSalesDocument(supabase, { type: 'Invoice', customerId: booking.customerId, date: day, due: day, gst: checkout.gst, items: items.map(item => ({ ...item, section: '' })) });
      if (booking.advance > 0 && invoiceId) {
        const total = taxBreakup(items.map(item => ({ ...item, gst: product(item.productId)?.gst ?? 0 })), { gstEnabled: checkout.gst }).total;
        await recordPayment(supabase, { id: newId('PAY'), documentId: invoiceId, amount: Math.min(booking.advance, total), date: day, method: checkout.method, note: t('Advance for the stay'), settles: booking.advance >= total - 0.5 });
      }
      await saveWorkspaceRecords(supabase, profile, 'bookings', [{ ...stay, status: 'Checked out', checkedOutAt: new Date().toISOString(), invoiceId: String(invoiceId || '') }]);
      await saveWorkspaceRecords(supabase, profile, 'rooms', [{ ...room, status: 'Dirty' }]);
      setCheckout(null);
      Alert.alert(t('Checked out'), t('Invoice {id} made. {room} is marked for cleaning.', { id: invoiceId || '', room: room.name }));
    });
  };
  const shareRegister = (rows: Booking[]) => shareTextFile(`guest-register-${month}.csv`, `\uFEFF${registerCsv(rows, guest, roomName)}`)
    .catch(shareError => Alert.alert(t('Could not share'), errorMessage(shareError, t('Try again.'))));

  const guestLine = (booking: Booking) => `${guest(booking.customerId).phone} · ${t('{adults} adults', { adults: booking.adults })}${booking.children ? ` · ${t('{children} children', { children: booking.children })}` : ''}`;
  const stayLine = (booking: Booking) => `${roomName(booking.roomId)} · ${formatDate(booking.checkIn)} – ${formatDate(booking.checkOut)} · ${t('{nights} nights', { nights: nightsBetween(booking.checkIn, booking.checkOut) })}`;
  const bookingCard = (booking: Booking, action?: { label: string; onPress: () => void }) => (
    <Card key={booking.id}>
      <Pressable onPress={() => editBooking(booking)} accessibilityRole="button">
        <Text style={local.title}>{guest(booking.customerId).name}</Text>
        <Text style={local.note}>{guestLine(booking)}</Text>
        <Text style={local.note}>{stayLine(booking)}{booking.advance ? ` · ${t('Advance {amount}', { amount: money(booking.advance) })}` : ''}</Text>
      </Pressable>
      {action ? <Button label={action.label} onPress={action.onPress} disabled={saving} /> : null}
    </Card>
  );

  // Forms first: a room, a booking, or a check-out.
  if (roomDraft) {
    const used = roomDraft.id && bookings.some(booking => booking.roomId === roomDraft.id);
    return (
      <Screen>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Field label={t('Room name or number *')} value={roomDraft.name} onChangeText={name => setRoomDraft({ ...roomDraft, name })} maxLength={40} placeholder={t('e.g. 101 or Garden cottage')} />
        <Select label={t('Billed as *')} value={roomDraft.productId} onChange={productId => setRoomDraft({ ...roomDraft, productId, rate: roomDraft.id ? roomDraft.rate : String(priceOf(productId)) })} options={tariffs.map(item => ({ value: item.id, label: item.name }))} />
        <Field label={t('Rate per night (₹) *')} value={roomDraft.rate} onChangeText={rate => setRoomDraft({ ...roomDraft, rate })} keyboardType="decimal-pad" />
        <Field label={t('Beds')} value={roomDraft.beds} onChangeText={beds => setRoomDraft({ ...roomDraft, beds })} keyboardType="number-pad" />
        <Chips label={t('Housekeeping')} options={roomStatuses} value={roomDraft.status} onChange={status => setRoomDraft({ ...roomDraft, status })} />
        <Field label={t('Note')} value={roomDraft.note} onChangeText={note => setRoomDraft({ ...roomDraft, note })} maxLength={200} placeholder={t('e.g. AC, sea view, first floor')} />
        <Field label={t('Order')} value={roomDraft.order} onChangeText={order => setRoomDraft({ ...roomDraft, order })} keyboardType="number-pad" />
        <Button label={t('Save room')} onPress={saveRoom} disabled={saving} />
        <Button label={t('Cancel')} variant="secondary" onPress={() => { setRoomDraft(null); setError(''); }} />
        {roomDraft.id && !used ? <Button label={t('Delete room')} variant="secondary" onPress={() => { const room = rooms.find(item => item.id === roomDraft.id); if (room) removeRoom(room); }} /> : null}
      </Screen>
    );
  }
  if (draft) {
    const before = existing(draft.id);
    const guests = data.customers.filter(item => item.id !== walkInCustomerId);
    return (
      <Screen>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {before ? <Text style={local.title}>{`${guest(before.customerId).name} · ${t(before.status)}`}</Text> : (
          <>
            <Select label={t('Guest *')} value={draft.customerId} onChange={customerId => setDraft({ ...draft, customerId })} options={[{ value: '', label: t('New guest (enter below)') }, ...guests.map(item => ({ value: item.id, label: `${item.name} · ${item.phone}` }))]} />
            {!draft.customerId ? (
              <>
                <Field label={t('Guest name')} value={draft.guestName} onChangeText={guestName => setDraft({ ...draft, guestName })} maxLength={160} />
                <Field label={t('Phone number')} value={draft.guestPhone} onChangeText={guestPhone => setDraft({ ...draft, guestPhone })} keyboardType="phone-pad" maxLength={18} />
                <Field label={t('Address')} value={draft.guestAddress} onChangeText={guestAddress => setDraft({ ...draft, guestAddress })} maxLength={300} />
              </>
            ) : null}
          </>
        )}
        <Select label={t('Room *')} value={draft.roomId} onChange={roomId => setDraft({ ...draft, roomId })} options={sortedRooms(rooms).map(room => ({ value: room.id, label: `${room.name} · ${money(room.rate)}` }))} />
        <DateField label={t('Check-in *')} value={draft.checkIn} onChange={checkIn => setDraft({ ...draft, checkIn, checkOut: draft.checkOut > checkIn ? draft.checkOut : addDays(checkIn, 1) })} />
        <DateField label={t('Check-out *')} value={draft.checkOut} onChange={checkOut => setDraft({ ...draft, checkOut })} />
        <View style={ui.row}>
          <View style={ui.flex}><Field label={t('Adults')} value={draft.adults} onChangeText={adults => setDraft({ ...draft, adults })} keyboardType="number-pad" /></View>
          <View style={ui.flex}><Field label={t('Children')} value={draft.children} onChangeText={children => setDraft({ ...draft, children })} keyboardType="number-pad" /></View>
        </View>
        <Field label={t('Advance paid (₹)')} value={draft.advance} onChangeText={advance => setDraft({ ...draft, advance })} keyboardType="decimal-pad" />
        <Chips label={t('ID proof')} options={idTypes} value={draft.idType} onChange={idType => setDraft({ ...draft, idType })} />
        <Field label={t('ID number')} value={draft.idNumber} onChangeText={idNumber => setDraft({ ...draft, idNumber })} maxLength={40} autoCapitalize="characters" />
        <Chips label={t('Nationality')} options={nationalities} value={draft.nationality} onChange={nationality => setDraft({ ...draft, nationality })} />
        <Field label={t('Purpose of visit')} value={draft.purpose} onChangeText={purpose => setDraft({ ...draft, purpose })} maxLength={80} placeholder={t('e.g. Darshan, business, family')} />
        <Field label={t('Coming from')} value={draft.comingFrom} onChangeText={comingFrom => setDraft({ ...draft, comingFrom })} maxLength={80} />
        <Field label={t('Going to')} value={draft.goingTo} onChangeText={goingTo => setDraft({ ...draft, goingTo })} maxLength={80} />
        <Field label={t('Note')} value={draft.note} onChangeText={note => setDraft({ ...draft, note })} maxLength={200} />
        <Button label={t('Save booking')} onPress={saveBooking} disabled={saving} />
        {before?.status === 'Booked' ? <Button label={t('Check in')} variant="secondary" onPress={() => checkIn(before)} disabled={saving} /> : null}
        {before?.status === 'Checked in' ? <Button label={t('Check out & bill')} variant="secondary" onPress={() => openCheckout(before)} disabled={saving} /> : null}
        {before?.status === 'Booked' ? <Button label={t('Cancel booking')} variant="secondary" onPress={() => cancel(before)} disabled={saving} /> : null}
        {before?.invoiceId ? <Text style={local.note}>{t('Billed on invoice {id}', { id: before.invoiceId })}</Text> : null}
        <Button label={t('Close')} variant="secondary" onPress={() => { setDraft(null); setError(''); }} />
      </Screen>
    );
  }
  if (checkout) {
    const booking = existing(checkout.bookingId);
    const room = booking && rooms.find(item => item.id === booking.roomId);
    if (!booking || !room) return null;
    const extras = data.products.filter(item => item.id !== room.productId);
    return (
      <Screen>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Text style={local.title}>{`${guest(booking.customerId).name} · ${room.name}`}</Text>
        <Text style={local.note}>{`${product(room.productId)?.name || ''} · ${money(room.rate)} ${t('per night')}`}</Text>
        <DateField label={t('Check-out date')} value={checkout.date} onChange={date => setCheckout({ ...checkout, date })} />
        <Text style={local.note}>{t('{nights} nights', { nights: nightsBetween(booking.checkIn, checkout.date) })}</Text>
        {checkout.extras.map((extra, index) => (
          <View key={index} style={ui.row}>
            <View style={{ flex: 2 }}><Select label={t('Extra charge')} value={extra.productId} onChange={productId => setCheckout({ ...checkout, extras: checkout.extras.map((item, i) => i === index ? { ...item, productId } : item) })} options={[{ value: '', label: '—' }, ...extras.map(item => ({ value: item.id, label: `${item.name} · ${money(item.customer ?? 0)}` }))]} /></View>
            <View style={ui.flex}><Field label={t('Qty')} value={extra.qty} onChangeText={qty => setCheckout({ ...checkout, extras: checkout.extras.map((item, i) => i === index ? { ...item, qty } : item) })} keyboardType="decimal-pad" /></View>
          </View>
        ))}
        {booking.advance ? <Select label={t('Advance paid by')} value={checkout.method} onChange={method => setCheckout({ ...checkout, method })} options={paymentMethods.map(method => ({ value: method, label: t(method) }))} /> : null}
        <Text style={local.note}>{booking.advance ? t('The advance of {amount} is recorded as a payment on the invoice.', { amount: money(booking.advance) }) : t('No advance was paid.')}</Text>
        <View style={local.switchRow}>
          <Text style={local.label}>{t('Apply GST at each product’s rate')}</Text>
          <Switch value={checkout.gst} disabled={!organization?.gstin} onValueChange={gst => setCheckout({ ...checkout, gst })} trackColor={{ true: colors.teal, false: colors.line }} accessibilityLabel={t('Apply GST at each product’s rate')} />
        </View>
        <Button label={t('Make invoice')} onPress={finishCheckout} disabled={saving} />
        <Button label={t('Cancel')} variant="secondary" onPress={() => { setCheckout(null); setError(''); }} />
      </Screen>
    );
  }

  const header = (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Chips label={t('Rooms')} options={sections} value={section} onChange={setSection} />
      <View style={ui.row}>
        <View style={ui.flex}><Button label={t('Add room')} variant="secondary" onPress={newRoom} /></View>
        {rooms.length ? <View style={ui.flex}><Button label={t('New booking')} onPress={() => newBooking()} /></View> : null}
      </View>
    </>
  );
  if (!rooms.length) return <Screen>{header}<Empty text={t('Add your rooms first: a name or number, the room tariff product and the rate per night.')} /></Screen>;

  if (section === 'Rooms') {
    return (
      <Screen>
        {header}
        {sortedRooms(rooms).map(room => (
          <Card key={room.id}>
            <CardTitle title={room.name} note={`${product(room.productId)?.name || ''} · ${money(room.rate)} · ${t('Beds')}: ${room.beds}`} action={<Button label={t('Edit')} variant="secondary" onPress={() => setRoomDraft({ ...room, rate: String(room.rate), beds: String(room.beds), order: String(room.order) })} />} />
            <Chips label={t('Housekeeping for {room}', { room: room.name })} options={roomStatuses} value={room.status} onChange={status => setRoomStatus(room, status)} />
          </Card>
        ))}
      </Screen>
    );
  }
  if (section === 'Calendar') {
    const calendar = roomCalendar(rooms, bookings, start, 7);
    return (
      <Screen>
        {header}
        <View style={ui.row}>
          <View style={ui.flex}><Button label={`← ${t('Earlier')}`} variant="secondary" onPress={() => setStart(addDays(start, -7))} /></View>
          <View style={ui.flex}><Button label={`${t('Later')} →`} variant="secondary" onPress={() => setStart(addDays(start, 7))} /></View>
        </View>
        <Text style={local.note}>{t('Tap a free day to book it.')}</Text>
        <ScrollView horizontal>
          <View>
            <View style={local.calendarRow}>
              <Text style={[local.roomCell, local.note]}>{t('Room')}</Text>
              {calendar.dates.map(date => <Text key={date} style={[local.dayHead, date === day && local.today]}>{`${new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(new Date(`${date}T00:00:00`))}\n${Number(date.slice(8))}`}</Text>)}
            </View>
            {calendar.rows.map(row => (
              <View key={row.room.id} style={local.calendarRow}>
                <Text style={local.roomCell} numberOfLines={2}>{row.room.name}</Text>
                {row.cells.map(cell => (
                  <Pressable key={cell.date} style={[local.cell, cell.booking ? (cell.booking.status === 'Checked in' ? local.cellIn : local.cellBooked) : null]} accessibilityRole="button"
                    accessibilityLabel={cell.booking ? guest(cell.booking.customerId).name : t('Book {room} on {date}', { room: row.room.name, date: formatDate(cell.date) })}
                    onPress={() => cell.booking ? editBooking(cell.booking) : newBooking(row.room.id, cell.date)}>
                    <Text style={local.cellText} numberOfLines={1}>{cell.booking && (cell.booking.checkIn === cell.date || cell.date === start) ? guest(cell.booking.customerId).name.split(' ')[0] : ''}</Text>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </Screen>
    );
  }
  if (section === 'Guest register') {
    const rows = guestRegister(bookings, `${month}-01`, `${month}-31`);
    const shift = (by: number) => { const date = new Date(`${month}-01T00:00:00Z`); date.setUTCMonth(date.getUTCMonth() + by); setMonth(date.toISOString().slice(0, 7)); };
    return (
      <Screen>
        {header}
        <View style={ui.row}>
          <View style={ui.flex}><Button label="←" variant="secondary" onPress={() => shift(-1)} /></View>
          <Text style={[local.title, { flex: 2, textAlign: 'center', alignSelf: 'center' }]}>{new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(`${month}-01T00:00:00`))}</Text>
          <View style={ui.flex}><Button label="→" variant="secondary" onPress={() => shift(1)} /></View>
        </View>
        <Text style={local.note}>{t('Keep this register for the police. Foreign guests also need Form C within 24 hours.')}</Text>
        {rows.length ? <Button label={t('Share register (Excel)')} variant="secondary" onPress={() => shareRegister(rows)} /> : null}
        {rows.length ? rows.map((booking, index) => (
          <Card key={booking.id}>
            <Text style={local.title}>{`${index + 1}. ${guest(booking.customerId).name}`}</Text>
            <Text style={local.note}>{guestLine(booking)}</Text>
            <Text style={local.note}>{guest(booking.customerId).address || '—'}</Text>
            <Text style={local.note}>{`${t(booking.idType || 'Other')}: ${booking.idNumber || '—'} · ${t(booking.nationality)}`}</Text>
            <Text style={local.note}>{stayLine(booking)}</Text>
            <Text style={local.note}>{`${booking.comingFrom || '—'} → ${booking.goingTo || '—'} · ${booking.purpose || '—'}`}</Text>
            {booking.nationality === 'Foreign' ? <Badge label={t('Foreign')} tone="bad" /> : null}
          </Card>
        )) : <Empty text={t('No guests checked in this month.')} />}
      </Screen>
    );
  }

  const board = dayBoard(rooms, bookings, day);
  return (
    <Screen>
      {header}
      <Card>
        <Text style={local.title}>{t('Occupancy tonight')}: {board.occupancy}%</Text>
        <Text style={local.note}>{t('{free} rooms free', { free: board.free.length })}{board.free.length ? ` · ${board.free.map(room => room.name).join(', ')}` : ''}</Text>
      </Card>
      {board.departures.length ? <Text style={local.heading}>{t('Check-outs due')}</Text> : null}
      {board.departures.map(booking => bookingCard(booking, { label: t('Check out & bill'), onPress: () => openCheckout(booking) }))}
      <Text style={local.heading}>{t('Arriving today')}</Text>
      {board.arrivals.length ? board.arrivals.map(booking => bookingCard(booking, { label: t('Check in'), onPress: () => checkIn(booking) })) : <Text style={local.note}>{t('None')}</Text>}
      <Text style={local.heading}>{t('Staying now')}</Text>
      {board.inHouse.filter(booking => !board.departures.includes(booking)).length
        ? board.inHouse.filter(booking => !board.departures.includes(booking)).map(booking => bookingCard(booking, { label: t('Check out & bill'), onPress: () => openCheckout(booking) }))
        : <Text style={local.note}>{t('None')}</Text>}
      {board.dirty.length ? <Text style={local.heading}>{t('Rooms to clean')}</Text> : null}
      {board.dirty.map(room => <Button key={room.id} label={t('Mark {room} clean', { room: room.name })} variant="secondary" onPress={() => setRoomStatus(room, 'Clean')} />)}
      {board.upcoming.length ? <Text style={local.heading}>{t('Coming up')}</Text> : null}
      {board.upcoming.slice(0, 20).map(booking => bookingCard(booking))}
    </Screen>
  );
}

const local = StyleSheet.create({
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  heading: { fontSize: 16, fontWeight: '700', color: colors.ink, marginTop: 8 },
  note: { fontSize: 12, color: colors.muted },
  label: { fontSize: 14, color: colors.ink, flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  calendarRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  roomCell: { width: 70, fontSize: 13, fontWeight: '700', color: colors.ink },
  dayHead: { width: 44, fontSize: 11, textAlign: 'center', color: colors.muted },
  today: { color: colors.teal, fontWeight: '700' },
  cell: { width: 44, height: 36, borderRadius: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, justifyContent: 'center', paddingHorizontal: 2 },
  cellBooked: { backgroundColor: '#fdf0d5', borderColor: '#f0c36d' },
  cellIn: { backgroundColor: '#d8efe9', borderColor: colors.teal },
  cellText: { fontSize: 10, fontWeight: '700', color: colors.ink, textAlign: 'center' }
});
