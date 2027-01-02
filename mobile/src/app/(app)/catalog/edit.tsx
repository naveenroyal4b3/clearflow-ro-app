import { router, Stack, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BarcodeScanner } from '@/components/BarcodeScanner';
import { Chips } from '@/components/Chips';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { ProductImage } from '@/components/ProductImage';
import { catalogItem, isService, productCategories, productUnits } from '@/lib/catalog';
import { Button, Card, CardTitle, colors, Field, Notice, Screen, Select, styles as ui } from '@/components/ui';
import { errorMessage, newId } from '@/lib/format';
import { msg, t } from '@/lib/i18n';
import { photoBytes, pickProductPhoto, useProductImageUrls, type PickedPhoto } from '@/lib/productImages';
import { useSession } from '@/lib/session';
import { removeProductImages, saveWorkspaceRecords, uploadProductImage } from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { Product } from '@/lib/types';

// Stored categories, shown with t(); services (labour, visits) keep no stock.
const categories = productCategories;
msg('Purifiers'); msg('Materials'); msg('Spare parts'); msg('Accessories'); msg('Services');
// Unit codes are printed on GST invoices as they are.
const units = productUnits.map(value => ({ value, label: value }));
// The GST rates in use; a product saved with another rate keeps it as an extra choice.
const gstRates = ['0', '5', '12', '18', '28'];
type Form = { name: string; category: string; description: string; hsn: string; unit: string; customer: string; technician: string; shop: string; stock: string; gst: string; barcode: string };

const isAmount = (value: string) => value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;

export default function EditProduct() {
  // id edits a product; from starts a new one from a catalogue item.
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const { data, profile, setData } = useSession();
  const readOnly = useReadOnlyReason();
  const existing = data.products.find(item => item.id === id);
  const template = existing ? undefined : catalogItem(from || '');
  const [form, setForm] = useState<Form>({
    name: existing?.name || template?.name || '', category: existing?.category || template?.category || 'Purifiers', description: existing?.description || '', hsn: existing?.hsn || template?.hsn || '',
    unit: existing?.unit || template?.unit || 'Nos', customer: String(existing?.customer ?? ''), technician: String(existing?.technician ?? ''), shop: String(existing?.shop ?? ''),
    stock: String(existing?.stock ?? 0), gst: String(existing?.gst ?? template?.gst ?? 18), barcode: existing?.barcode || ''
  });
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  // A newly taken or chosen photo (uploaded on save), or removed: true to drop the saved one.
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [removed, setRemoved] = useState(false);
  const savedUrls = useProductImageUrls(existing ? [existing] : []);
  const owner = profile?.role === 'owner';
  const oldImage = existing?.image || '';
  const shownUrl = photo ? photo.uri : removed || !oldImage ? undefined : savedUrls[oldImage];
  const hasPhoto = Boolean(photo) || (!removed && Boolean(oldImage));
  const set = (key: keyof Form) => (value: string) => setForm(current => ({ ...current, [key]: value }));
  const service = isService(form);
  const valid = form.name.trim() && ['customer', 'technician', 'shop', 'stock'].every(key => isAmount(form[key as keyof Form]))
    && isAmount(form.gst) && Number(form.gst) <= 100 && /^\d{0,8}$/.test(form.hsn.trim());

  const choosePhoto = async (source: 'camera' | 'library') => {
    setError('');
    try {
      const picked = await pickProductPhoto(source);
      if (picked) { setPhoto(picked); setRemoved(false); }
    } catch (pickError) {
      setError(errorMessage(pickError, t('Could not get the photo. Try again.')));
    }
  };

  const removePhoto = () => { setPhoto(null); setRemoved(true); };

  const save = async () => {
    setError('');
    if (!profile) return;
    const productId = existing?.id || newId('P');
    let image = removed ? '' : oldImage;
    if (photo) {
      if (!profile.organization_id) return;
      try {
        image = await uploadProductImage(supabase, profile.organization_id, productId, await photoBytes(photo.uri), 'image/jpeg');
      } catch (uploadError) {
        setError(errorMessage(uploadError, t('Photo upload failed. Try again.')));
        return;
      }
    }
    const next: Product = {
      id: productId, name: form.name.trim(), category: form.category, description: form.description.trim(), hsn: form.hsn.trim(), unit: form.unit,
      customer: Number(form.customer), technician: Number(form.technician), shop: Number(form.shop), stock: service ? 0 : Number(form.stock), gst: Number(form.gst), image, barcode: form.barcode.trim()
    };
    if (next.barcode && data.products.some(item => item.id !== productId && item.barcode && item.barcode.replace(/\W/g, '').toUpperCase() === next.barcode?.replace(/\W/g, '').toUpperCase())) { setError(t('Another product already has this barcode.')); return; }
    try {
      await saveWorkspaceRecords(supabase, profile, 'products', [next]);
    } catch (saveError) {
      // The new photo isn't used by any product, so delete it.
      if (photo && image) removeProductImages(supabase, [image]).catch(() => {});
      setError(errorMessage(saveError, t('Save failed. Try again.')));
      return;
    }
    if (oldImage && oldImage !== image) removeProductImages(supabase, [oldImage]).catch(() => {});
    setData(current => ({ ...current, products: existing ? current.products.map(item => item.id === next.id ? next : item) : [...current.products, next] }));
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? t('Edit product') : t('Add product') }} />
      {readOnly ? <Notice tone="warning">{readOnly}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <View style={local.photo}>
        <ProductImage product={{ name: form.name, category: form.category }} url={shownUrl} size={120} />
        {owner ? (
          <View style={local.photoButtons}>
            <Button label={t('Take photo')} variant="secondary" icon={<Ionicons name="camera-outline" size={18} color={colors.teal} />} onPress={() => choosePhoto('camera')} disabled={Boolean(readOnly)} />
            <Button label={t('Choose photo')} variant="secondary" icon={<Ionicons name="image-outline" size={18} color={colors.teal} />} onPress={() => choosePhoto('library')} disabled={Boolean(readOnly)} />
            {hasPhoto ? <Button label={t('Remove photo')} variant="link" onPress={removePhoto} disabled={Boolean(readOnly)} /> : null}
          </View>
        ) : null}
      </View>
      <Card>
        <CardTitle title={t('Details')} />
        <Field label={t('Product name *')} value={form.name} onChangeText={set('name')} />
        <View style={ui.field}>
          <Text style={ui.label}>{t('Category')}</Text>
          <Chips label={t('Category')} options={categories} value={form.category} onChange={set('category')} />
        </View>
        <Field label={t('Description')} value={form.description} onChangeText={set('description')} />
        <View style={local.row}>
          <View style={local.wide}><Field label={t('Barcode')} value={form.barcode} onChangeText={set('barcode')} maxLength={64} autoCapitalize="characters" placeholder={t('Scan or type the code on the pack')} /></View>
          <View style={[ui.flex, { justifyContent: 'flex-end' }]}><Button label={t('Scan')} variant="secondary" onPress={() => setScanning(true)} /></View>
        </View>
        <BarcodeScanner visible={scanning} onClose={() => setScanning(false)} onScan={code => { setScanning(false); set('barcode')(code); }} />
        <View style={local.row}>
          <View style={local.wide}><Field label={t('HSN / SAC code')} value={form.hsn} onChangeText={set('hsn')} keyboardType="number-pad" maxLength={8} placeholder={t('e.g. 8421')} /></View>
          <View style={ui.flex}><Select label={t('Unit')} value={form.unit} options={units} onChange={set('unit')} /></View>
        </View>
      </Card>
      <Card>
        <CardTitle title={t('Prices (₹)')} note={t('Each role sees only its own price.')} />
        <View style={local.row}>
          <View style={ui.flex}><Field label={t('Customer *')} value={form.customer} onChangeText={set('customer')} keyboardType="decimal-pad" placeholder="0" /></View>
          <View style={ui.flex}><Field label={t('Technician *')} value={form.technician} onChangeText={set('technician')} keyboardType="decimal-pad" placeholder="0" /></View>
          <View style={ui.flex}><Field label={t('Shop *')} value={form.shop} onChangeText={set('shop')} keyboardType="decimal-pad" placeholder="0" /></View>
        </View>
      </Card>
      <Card>
        <CardTitle title={service ? t('GST') : t('Stock & GST')} />
        {service ? null : <Field label={t('Stock quantity')} value={form.stock} onChangeText={set('stock')} keyboardType="decimal-pad" />}
        <View style={ui.field}>
          <Text style={ui.label}>{t('GST rate')}</Text>
          <Chips label={t('GST rate')} options={gstRates.includes(form.gst) ? gstRates : [...gstRates, form.gst]} value={form.gst} onChange={set('gst')} format={rate => `${rate}%`} />
          <Text style={ui.hint}>{t('The HSN code and GST rate are printed on GST invoices.')}</Text>
        </View>
      </Card>
      <Button label={existing ? t('Save changes') : t('Add product')} onPress={save} disabled={Boolean(readOnly) || !valid} />
    </Screen>
  );
}

const local = StyleSheet.create({
  photo: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photoButtons: { flex: 1, gap: 8 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  wide: { flex: 1.4 }
});
