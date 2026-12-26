import { useCallback, useEffect, useState } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Chips } from '@/components/Chips';
import { Badge, colors, Empty, Notice, styles as ui } from '@/components/ui';
import { errorMessage, money } from '@/lib/format';
import { usePlatformAdmin } from '@/lib/productImages';
import { commissionRules, loadPartnerSales, partnerSales, type PartnerSaleRow } from '@/lib/shared';
import { supabase } from '@/lib/supabase';

// The last six months, newest first, as 'YYYY-MM' with a short label.
function lastMonths(now: Date) {
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    return { key, label: new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(date) };
  });
}
const tone = (status: string) => status === 'Converted' ? 'good' as const : status === 'Trial' || status.startsWith('Paid, in') ? 'warning' as const : status.includes('lapsed') || status === 'Trial ended' ? 'bad' as const : 'neutral' as const;
const whatsapp = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`;

// Partners (businesses whose referral code others signed up with), their businesses and the
// commission due, as in the partner agreement. For platform admins only, so it is not translated.
export default function Partners() {
  const admin = usePlatformAdmin();
  const [rows, setRows] = useState<PartnerSaleRow[]>([]);
  const [months] = useState(() => lastMonths(new Date()));
  const [month, setMonth] = useState(months[0].key);
  const [open, setOpen] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setRows(await loadPartnerSales(supabase)); }
    catch (loadError) { setError(errorMessage(loadError, 'Could not load partner sales.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    if (!admin) return;
    // Loading starts after the first render; the list fills in when it arrives.
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [admin, load]);

  if (!admin) return <View style={ui.screen}><Empty text="Only the TiruFix team can see this." /></View>;
  const partners = partnerSales(rows, month);
  const due = partners.reduce((sum, partner) => sum + partner.due, 0);
  const label = months.find(item => item.key === month)?.label || month;

  return (
    <View style={ui.screen}>
      <FlatList
        data={partners}
        keyExtractor={item => item.id}
        contentContainerStyle={ui.padded}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.teal]} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 10 }}>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Chips label="Month" options={months.map(item => item.key)} value={month} onChange={setMonth} format={key => months.find(item => item.key === key)?.label || key} />
            <Text style={local.total}>{`${money(due)} due for ${label}`}</Text>
            <Text style={local.note}>{`₹${commissionRules.oneTime} once a business is still on a plan ${commissionRules.qualifyDays} days after its first payment, plus ${commissionRules.share * 100}% of its payments for ${commissionRules.months} months. Pay by the 10th of the next month.`}</Text>
          </View>
        }
        ListEmptyComponent={loading ? undefined : <Empty text="No business has signed up with a referral code yet." />}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        renderItem={({ item }) => (
          <Pressable style={local.card} onPress={() => setOpen(current => current === item.id ? '' : item.id)} accessibilityRole="button" accessibilityHint="Shows or hides the partner's businesses">
            <View style={local.top}>
              <View style={ui.flex}>
                <Text style={local.title}>{item.name}</Text>
                <Text style={local.note}>{`Code ${item.code} · ${item.businesses.length} signed up · ${item.converted} converted · ${item.trials} on trial`}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={local.money}>{money(item.due)}</Text>
                <Text style={local.note}>{`${money(item.earned)} earned in all`}</Text>
              </View>
            </View>
            {item.phone ? <Text style={local.link} onPress={() => Linking.openURL(whatsapp(item.phone))}>{`WhatsApp ${item.phone}`}</Text> : null}
            {open === item.id ? item.businesses.map((business: ReturnType<typeof partnerSales>[number]['businesses'][number]) => (
              <View key={business.row.business_id} style={local.business}>
                <View style={local.top}>
                  <Text style={[local.name, ui.flex]}>{business.row.business_name}</Text>
                  <Badge label={business.status} tone={tone(business.status)} />
                </View>
                <Text style={local.note}>{`Paid ${money(business.paidTotal)} · earned ${money(business.earned)} · due for ${label} ${money(business.due)}`}</Text>
              </View>
            )) : null}
          </Pressable>
        )}
      />
    </View>
  );
}

const local = StyleSheet.create({
  card: { backgroundColor: colors.paper, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 8 },
  top: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  title: { fontSize: 16, fontWeight: '700', color: colors.ink },
  name: { fontSize: 14, fontWeight: '700', color: colors.ink },
  total: { fontSize: 20, fontWeight: '800', color: colors.ink },
  money: { fontSize: 17, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  note: { fontSize: 12, color: colors.muted, marginTop: 2 },
  link: { fontSize: 13, fontWeight: '700', color: colors.teal },
  business: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 8, gap: 2 }
});
