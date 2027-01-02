import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { PlanNotice } from '@/components/PlanNotice';
import { Brand, Button, colors, Screen } from '@/components/ui';
import { msg, t } from '@/lib/i18n';
import { usePlatformAdmin } from '@/lib/productImages';
import { useSession } from '@/lib/session';
import { hasCounter, labourTrades, stayTrades, supportLink, travelTrades } from '@/lib/shared';
import { roleLabels } from '@/lib/types';

type Item = { href?: Href; url?: () => string; label: string; note: string; icon: keyof typeof Ionicons.glyphMap; ownerOnly?: boolean; adminOnly?: boolean; waterOnly?: boolean; labourOnly?: boolean; staysOnly?: boolean; travelOnly?: boolean; counterOnly?: boolean };
// Labels and notes are English, shown with t().
const items: Item[] = [
  { href: '/more/account', label: msg('My account'), note: msg('Plan, other devices, delete account'), icon: 'person-circle-outline' },
  { href: '/more/business', label: msg('Business details'), note: msg('Printed as the seller on invoices'), icon: 'business-outline', ownerOnly: true },
  { href: '/more/report', label: msg('Business report'), note: msg('Sales, collections and best sellers by month'), icon: 'bar-chart-outline', ownerOnly: true },
  { href: '/more/deliveries', label: msg('Deliveries'), note: msg('Water cans each day, empties, monthly bills and deposits'), icon: 'car-outline', ownerOnly: true, waterOnly: true },
  { href: '/more/counter', label: msg('Counter'), note: msg('Scan or tap items, take the payment and print the bill.'), icon: 'barcode-outline', ownerOnly: true, counterOnly: true },
  { href: '/more/stays', label: msg('Rooms'), note: msg('Bookings, the room calendar, the guest register and housekeeping.'), icon: 'bed-outline', ownerOnly: true, staysOnly: true },
  { href: '/more/travel', label: msg('Trips'), note: msg('Trip bookings, vehicles and drivers, tour packages and papers due.'), icon: 'bus-outline', ownerOnly: true, travelOnly: true },
  { href: '/more/projects', label: msg('Projects'), note: msg('Each site’s stages, dates and stage payments'), icon: 'git-commit-outline', ownerOnly: true, labourOnly: true },
  { href: '/more/labour', label: msg('Labour'), note: msg('Site workers: daily attendance, advances and the weekly pay sheet'), icon: 'hammer-outline', ownerOnly: true, labourOnly: true },
  { href: '/more/amc', label: msg('AMC contracts'), note: msg('Yearly maintenance contracts and renewals'), icon: 'shield-checkmark-outline', ownerOnly: true },
  { href: '/more/purchases', label: msg('Purchases'), note: msg('Bills from suppliers; stock goes up by itself'), icon: 'cart-outline', ownerOnly: true },
  { href: '/more/team', label: msg('Team & access'), note: msg('Invite technicians, shops and customers'), icon: 'people-circle-outline', ownerOnly: true },
  { url: () => supportLink(t('Hi TiruFix, I need help with the app.')), label: msg('Chat with us on WhatsApp'), note: msg('Questions or help setting up: +91 95501 31427'), icon: 'logo-whatsapp' },
  { href: '/more/feedback', label: msg('Feedback & issues'), note: msg('Report a problem or share an idea'), icon: 'chatbubble-ellipses-outline' },
  { href: '/more/refer', label: msg('Refer a dealer'), note: msg('Share your code with other dealers'), icon: 'gift-outline', ownerOnly: true },
  { href: '/more/language', label: msg('Language'), note: msg('Choose the language of the app'), icon: 'language-outline' },
  { href: '/more/activity', label: msg('Activity log'), note: msg('Who changed what, and when'), icon: 'time-outline', ownerOnly: true },
  // For the TiruFix team only, so not translated.
  { href: '/more/catalog-photos', label: 'Catalogue photos', note: 'Real photos shown to every business', icon: 'camera-outline', adminOnly: true },
  { href: '/more/businesses', label: 'Businesses', note: 'Who signed up, plans and how much each one uses', icon: 'stats-chart-outline', adminOnly: true },
  { href: '/more/partners', label: 'Partners', note: 'Businesses each partner brought in, and commission due', icon: 'people-outline', adminOnly: true },
  { href: '/more/announcements', label: 'Announcements', note: 'Send a push notification to every business or one', icon: 'megaphone-outline', adminOnly: true },
  { href: '/more/app-feedback-inbox', label: 'App feedback', note: 'Suggestions and problems from every business', icon: 'mail-unread-outline', adminOnly: true }
];

// Every Play build is version 2.0.0; the build number tells which one is installed.
const version = Constants.expoConfig?.version ?? '';
const build = Constants.expoConfig?.android?.versionCode;

export default function More() {
  const { profile, organization, signOut } = useSession();
  const owner = profile?.role === 'owner';
  const admin = usePlatformAdmin();
  return (
    <Screen>
      <PlanNotice />
      <View style={local.header}>
        <Brand />
        <Text style={local.who}>{`${profile?.full_name || profile?.login_email} · ${profile ? t(roleLabels[profile.role]) : ''}`}</Text>
        <Text style={local.note}>{organization?.name}</Text>
      </View>
      <View style={local.list}>
        {items.filter(item => (owner || !item.ownerOnly) && (admin || !item.adminOnly) && (!item.waterOnly || (organization?.business_types || []).includes('water')) && (!item.labourOnly || (organization?.business_types || []).some(type => labourTrades.includes(type))) && (!item.staysOnly || (organization?.business_types || []).some(type => stayTrades.includes(type))) && (!item.travelOnly || (organization?.business_types || []).some(type => travelTrades.includes(type))) && (!item.counterOnly || hasCounter(organization?.business_types || []))).map(item => (
          <Pressable key={item.label} style={local.item} accessibilityRole="button" onPress={() => { if (item.url) Linking.openURL(item.url()); else if (item.href) router.push(item.href); }}>
            <Ionicons name={item.icon} size={24} color={colors.teal} />
            <View style={{ flex: 1 }}>
              <Text style={local.label}>{t(item.label)}</Text>
              <Text style={local.note}>{t(item.note)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ))}
      </View>
      <Button label={t('Sign out')} variant="secondary" onPress={signOut} />
      <Text style={local.version}>{t('TiruFix {version} · build {build}', { version, build: build ?? '–' })}</Text>
    </Screen>
  );
}

const local = StyleSheet.create({
  header: { gap: 4 },
  who: { fontSize: 15, fontWeight: '700', color: colors.ink },
  list: { backgroundColor: colors.paper, borderRadius: 12, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderBottomWidth: 1, borderColor: colors.line },
  label: { fontSize: 15, fontWeight: '700', color: colors.ink },
  note: { fontSize: 12, color: colors.muted, marginTop: 2 },
  version: { fontSize: 12, color: colors.muted, textAlign: 'center' }
});
