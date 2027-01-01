import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Button, colors, Field, Notice, Screen, Select } from '@/components/ui';
import { errorMessage } from '@/lib/format';
import { usePlatformAdmin } from '@/lib/productImages';
import { loadBusinesses, type Business } from '@/lib/shared';
import { supabase } from '@/lib/supabase';

type Sent = { id: number; title: string; body: string; business: string; devices: number; created_at: string };

async function loadSent() {
  const { data, error } = await supabase.rpc('platform_announcements');
  if (error) throw error;
  return (data || []) as Sent[];
}

const when = (value: string) => new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(value));

// A push notification from the TiruFix team to every business owner, or to one business's owner.
// For platform admins only, so it is not translated.
export default function Announcements() {
  const admin = usePlatformAdmin();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [sent, setSent] = useState<Sent[]>([]);
  const [business, setBusiness] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!admin) return;
    let live = true;
    Promise.all([loadBusinesses(supabase), loadSent()])
      .then(([list, rows]) => { if (live) { setBusinesses(list); setSent(rows); } })
      .catch(loadError => { if (live) setError(errorMessage(loadError, 'Could not load.')); });
    return () => { live = false; };
  }, [admin]);

  const target = businesses.find(item => item.id === business);
  const send = () => {
    if (!title.trim() || !body.trim()) { Alert.alert('Write a title and a message'); return; }
    Alert.alert('Send this notification?', `To ${target ? target.name : 'every business owner'}:\n\n${title.trim()}\n${body.trim()}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send', onPress: async () => {
        setSending(true);
        setError('');
        try {
          const { data, error: sendError } = await supabase.rpc('send_announcement', { title, body, business: business || null });
          if (sendError) throw sendError;
          Alert.alert('Sent', `Sent to ${data ?? 0} phone(s). Owners who have not opened the new app yet, or turned notifications off, will not get it.`);
          setTitle('');
          setBody('');
          setSent(await loadSent());
        } catch (sendError) {
          setError(errorMessage(sendError, 'Not sent. Try again.'));
        } finally {
          setSending(false);
        }
      } }
    ]);
  };

  if (admin === null) return null;
  if (!admin) return <Screen><Notice tone="warning">Only the TiruFix team can send announcements.</Notice></Screen>;
  return (
    <Screen>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Select
        label="Send to"
        value={business}
        onChange={setBusiness}
        options={[{ value: '', label: 'All businesses' }, ...businesses.map(item => ({ value: item.id, label: item.name }))]}
      />
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={80} placeholder="New: Projects for builders" />
      <Field label="Message" value={body} onChangeText={setBody} maxLength={300} multiline placeholder="Track each site's stages and bill each stage in one tap. Open More > Projects." hint={`${body.length}/300`} />
      <Button label={sending ? 'Sending…' : 'Send notification'} onPress={send} disabled={sending} />
      <Text style={local.heading}>Sent</Text>
      {sent.length ? sent.map(item => (
        <View key={item.id} style={local.card}>
          <Text style={local.title}>{item.title}</Text>
          <Text style={local.body}>{item.body}</Text>
          <Text style={local.note}>{`${when(item.created_at)} · ${item.business || '—'} · ${item.devices} phone(s)`}</Text>
        </View>
      )) : <Text style={local.note}>Nothing sent yet.</Text>}
    </Screen>
  );
}

const local = StyleSheet.create({
  heading: { fontSize: 16, fontWeight: '700', color: colors.ink, marginTop: 8 },
  card: { backgroundColor: colors.paper, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 4 },
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  body: { fontSize: 14, color: colors.ink, lineHeight: 20 },
  note: { fontSize: 12, color: colors.muted }
});
