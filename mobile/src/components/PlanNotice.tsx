import { Linking, View } from 'react-native';
import { Button, Notice } from './ui';
import { longDate } from '@/lib/format';
import { t } from '@/lib/i18n';
import { planEndedMessage, planStatus, renewalHint, renewUrl } from '@/lib/plan';
import { useSession } from '@/lib/session';

// The plan's end, or a trial about to end, with a button for the owner to renew on the website.
export function PlanNotice() {
  const { organization, profile, offlineSince } = useSession();
  const plan = planStatus(organization);
  const notices = [];
  if (offlineSince) {
    notices.push(
      <Notice key="offline" tone="warning" title={t('Offline.')}>
        {t('Showing data last synced {time}. Changes can be made once you are back online.', { time: new Date(offlineSince).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) })}
      </Notice>
    );
  }
  if (!plan.active) {
    const action = profile?.role === 'owner' ? renewalHint() : t('Ask the business owner to renew it.');
    notices.push(<Notice key="plan" tone="warning" title={t('Plan ended.')}>{`${planEndedMessage()} ${action}`}</Notice>);
    if (profile?.role === 'owner') notices.push(<RenewButton key="renew" />);
  } else if (plan.trial && profile?.role === 'owner' && plan.daysLeft <= 3) {
    notices.push(<Notice key="plan" tone="warning" title={t('Free trial ends on {date}.', { date: longDate(plan.until) })}>{renewalHint()}</Notice>);
    notices.push(<RenewButton key="renew" />);
  }
  return <>{notices}</>;
}

export function RenewButton() {
  return <View><Button label={t('Renew on website')} onPress={() => Linking.openURL(renewUrl)} /></View>;
}

// True when changes are blocked; the caller shows why.
export function useReadOnlyReason() {
  const { organization, offlineSince } = useSession();
  if (offlineSince) return t('You are offline. Changes can be made once you are back online.');
  if (!planStatus(organization).active) return planEndedMessage();
  return '';
}
