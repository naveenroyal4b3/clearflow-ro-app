import { Stack } from 'expo-router';
import { headerWithFeedback } from '@/components/FeedbackButton';
import { colors } from '@/components/ui';
import { t } from '@/lib/i18n';

export default function MoreLayout() {
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: colors.paper }, headerTitleStyle: { color: colors.ink, fontWeight: '700' }, contentStyle: { backgroundColor: colors.canvas }, headerRight: headerWithFeedback() }}>
      <Stack.Screen name="index" options={{ title: t('More') }} />
      <Stack.Screen name="account" options={{ title: t('My account') }} />
      <Stack.Screen name="business" options={{ title: t('Business details') }} />
      <Stack.Screen name="report" options={{ title: t('Business report') }} />
      <Stack.Screen name="amc" options={{ title: t('AMC contracts') }} />
      <Stack.Screen name="amc-edit" options={{ title: t('AMC contract') }} />
      <Stack.Screen name="purchases" options={{ title: t('Purchases') }} />
      <Stack.Screen name="purchase-new" options={{ title: t('New purchase bill') }} />
      <Stack.Screen name="team" options={{ title: t('Team & access') }} />
      <Stack.Screen name="team-edit" options={{ title: t('Team member'), presentation: 'modal' }} />
      <Stack.Screen name="feedback" options={{ title: t('Feedback & issues') }} />
      <Stack.Screen name="feedback-new" options={{ title: t('Submit feedback'), presentation: 'modal' }} />
      <Stack.Screen name="language" options={{ title: t('Language') }} />
      <Stack.Screen name="activity" options={{ title: t('Activity log') }} />
      <Stack.Screen name="refer" options={{ title: t('Refer a dealer') }} />
      <Stack.Screen name="catalog-photos" options={{ title: 'Catalogue photos' }} />
      <Stack.Screen name="deliveries" options={{ title: t('Deliveries') }} />
      <Stack.Screen name="labour" options={{ title: t('Labour') }} />
      <Stack.Screen name="counter" options={{ title: t('Counter') }} />
      <Stack.Screen name="stays" options={{ title: t('Rooms') }} />
      <Stack.Screen name="travel" options={{ title: t('Trips') }} />
      <Stack.Screen name="projects" options={{ title: t('Projects') }} />
      <Stack.Screen name="businesses" options={{ title: 'Businesses' }} />
      <Stack.Screen name="partners" options={{ title: 'Partners' }} />
      <Stack.Screen name="announcements" options={{ title: 'Announcements' }} />
      <Stack.Screen name="app-feedback-inbox" options={{ title: 'App feedback' }} />
    </Stack>
  );
}
