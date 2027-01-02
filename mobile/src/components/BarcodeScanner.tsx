import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Button, colors } from './ui';
import { t } from '@/lib/i18n';

// A full-screen camera that reads one barcode (EAN/UPC on packs, Code 128/39, QR) and returns it.
// Asks for the camera permission the first time.
export function BarcodeScanner({ visible, onScan, onClose }: { visible: boolean; onScan: (code: string) => void; onClose: () => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const done = useRef(false);
  const scanned = (code: string) => {
    if (done.current || !code) return;
    done.current = true;
    onScan(code);
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} onShow={() => { done.current = false; }}>
      <View style={local.screen}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'] }}
            onBarcodeScanned={result => scanned(result.data)}
          />
        ) : (
          <View style={local.ask}>
            <Text style={local.text}>{t('Allow the camera to scan barcodes.')}</Text>
            <Button label={t('Allow camera')} onPress={() => { requestPermission(); }} />
          </View>
        )}
        {permission?.granted ? <View style={local.frame} pointerEvents="none" /> : null}
        <View style={local.bottom}>
          {permission?.granted ? <Text style={local.hint}>{t('Point the camera at the barcode.')}</Text> : null}
          <Button label={t('Close')} variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const local = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  ask: { flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: colors.paper },
  text: { fontSize: 16, color: colors.ink, textAlign: 'center' },
  frame: { position: 'absolute', left: '12%', right: '12%', top: '35%', height: 160, borderWidth: 3, borderColor: '#ffffff', borderRadius: 12 },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 32, gap: 10 },
  hint: { color: '#fff', textAlign: 'center', fontSize: 14 }
});
