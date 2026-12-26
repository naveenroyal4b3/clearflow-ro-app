import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useReadOnlyReason } from './PlanNotice';
import { Button, Card, CardTitle, colors } from './ui';
import { errorMessage } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { setBusinessTypes, trades } from '@/lib/shared';
import { supabase } from '@/lib/supabase';

// Tick the types of business that apply (several can be on).
export function TradeChips({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  return (
    <View style={local.wrap}>
      {trades.map(([key, label]) => {
        const on = value.includes(key);
        return (
          <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onChange(on ? value.filter(item => item !== key) : [...value, key])} style={[local.chip, on && local.on]}>
            {on ? <Ionicons name="checkmark" size={14} color={colors.teal} /> : null}
            <Text style={[local.text, on && local.onText]}>{t(label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Asked once on Home, until the owner has chosen. The answer decides the ready-made products, job
// types and sample data they see first; it can be changed in Business details.
export function BusinessTypesCard() {
  const { profile, organization, setOrganization } = useSession();
  const readOnly = useReadOnlyReason();
  const [types, setTypes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  if (profile?.role !== 'owner' || !organization || organization.business_types?.length) return null;

  const save = async () => {
    setError('');
    setSaving(true);
    try {
      setOrganization(await setBusinessTypes(supabase, organization.id, types));
      router.push('/catalog/bulk');
    } catch (saveError) {
      setError(errorMessage(saveError, t('Save failed. Try again.')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={{ borderColor: colors.teal }}>
      <CardTitle title={t('What type of business do you have?')} note={t('Choose all that apply. TiruFix then shows you the right ready-made products and job types.')} />
      <TradeChips value={types} onChange={setTypes} />
      {error ? <Text style={local.error}>{error}</Text> : null}
      <Button label={t('Save')} onPress={save} disabled={saving || !types.length || Boolean(readOnly)} />
    </Card>
  );
}

const local = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  on: { borderColor: colors.teal, backgroundColor: colors.tealPale },
  text: { fontSize: 13, color: colors.ink },
  onText: { color: colors.teal, fontWeight: '700' },
  error: { fontSize: 13, color: colors.red }
});
