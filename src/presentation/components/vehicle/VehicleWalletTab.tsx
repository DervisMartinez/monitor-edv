import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useMyMoto } from '../../context/MotoContext';
import { supabase } from '../../../data/supabaseClient';
import { resolveMediaUri, uploadImageToPredefinedPath } from '../../../services/localMediaService';
import { VehicleDocument, VehicleDocCategory } from '../../../domain/entities/Vehicle';

type FilterStatus = 'all' | 'valid' | 'expiring' | 'expired';

const getDocumentStatus = (doc: VehicleDocument) => {
  if (doc.isPermanent || !doc.expiryDate || doc.expiryDate.toUpperCase() === 'PERMANENTE') {
    return {
      key: 'valid' as const,
      label: 'PERMANENTE',
      badgeColor: '#60A5FA',
      gradient: ['#1E3A8A', '#0F172A'] as [string, string],
    };
  }
  const exp = new Date(doc.expiryDate);
  if (isNaN(exp.getTime())) {
    return {
      key: 'valid' as const,
      label: 'VIGENTE',
      badgeColor: '#10B981',
      gradient: ['#064E3B', '#0F172A'] as [string, string],
    };
  }
  const diffDays = Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return {
      key: 'expired' as const,
      label: 'VENCIDO',
      badgeColor: '#EF4444',
      gradient: ['#7F1D1D', '#18181B'] as [string, string],
    };
  }
  if (diffDays <= 30) {
    return {
      key: 'expiring' as const,
      label: `POR VENCER (${diffDays}d)`,
      badgeColor: '#F59E0B',
      gradient: ['#78350F', '#18181B'] as [string, string],
    };
  }
  return {
    key: 'valid' as const,
    label: 'VIGENTE',
    badgeColor: '#10B981',
    gradient: ['#0F2942', '#0B111E'] as [string, string],
  };
};

export const VehicleWalletTab: React.FC = () => {
  const { colors, isDark } = useTheme();
  const {
    activeVehicle,
    currentUser,
    vehicleDocuments,
    saveVehicleDocument,
    updateVehicleDocument,
    deleteVehicleDocument,
  } = useMyMoto();
  const { width: windowWidth } = useWindowDimensions();
  const isSmallPhone = windowWidth < 365;

  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [uploading, setUploading] = useState(false);
  const [selectedDocImage, setSelectedDocImage] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<VehicleDocument | null>(null);

  // Form states
  const [docCategory, setDocCategory] = useState<VehicleDocCategory>('vehicle');
  const [title, setTitle] = useState('Carnet de Circulación');
  const [docNumber, setDocNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('2027-12-31');
  const [isPermanent, setIsPermanent] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');

  const F = {
    extrabold: 'Montserrat_800ExtraBold',
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  const scopedDocs = useMemo(() => {
    if (!activeVehicle) return [];
    return vehicleDocuments.filter(
      d =>
        d.vehicleId === activeVehicle.id ||
        (d.docCategory === 'driver' && currentUser?.id && d.userId === currentUser.id)
    );
  }, [vehicleDocuments, activeVehicle, currentUser]);

  const counts = useMemo(() => {
    let valid = 0;
    let expiring = 0;
    let expired = 0;
    scopedDocs.forEach(d => {
      const s = getDocumentStatus(d).key;
      if (s === 'valid') valid++;
      else if (s === 'expiring') expiring++;
      else if (s === 'expired') expired++;
    });
    return { all: scopedDocs.length, valid, expiring, expired };
  }, [scopedDocs]);

  const filteredDocs = useMemo(() => {
    if (statusFilter === 'all') return scopedDocs;
    return scopedDocs.filter(d => getDocumentStatus(d).key === statusFilter);
  }, [scopedDocs, statusFilter]);

  const uploadImageToStorage = async (asset: ImagePicker.ImagePickerAsset): Promise<string | undefined> => {
    try {
      setUploading(true);
      if (asset.base64) {
        const mime = asset.mimeType || 'image/jpeg';
        const rawDataUrl = `data:${mime};base64,${asset.base64}`;
        try {
          const uploaded = await uploadImageToPredefinedPath(rawDataUrl, {
            folder: 'vehicle-docs',
            fileName: activeVehicle?.plate || activeVehicle?.id || 'vehicle-doc',
            compressOnWeb: true,
          });
          if (uploaded?.relativePath) {
            return uploaded.relativePath;
          }
        } catch {}

        const ext = (asset.fileName?.split('.').pop() || 'jpg').toLowerCase();
        const filePath = `${activeVehicle?.id || 'general'}/doc-${Date.now()}.${ext}`;
        const { error } = await supabase.storage
          .from('vehicle-docs')
          .upload(filePath, decode(asset.base64), {
            contentType: mime,
            upsert: true,
          });
        if (!error) {
          const { data } = supabase.storage.from('vehicle-docs').getPublicUrl(filePath);
          if (data?.publicUrl) return data.publicUrl;
        }
        return rawDataUrl;
      }
      return asset.uri;
    } catch {
      return asset.uri;
    } finally {
      setUploading(false);
    }
  };

  const handlePickImage = async (fromCamera = false) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permiso requerido', 'Habilita la cámara para fotografiar tu documento.');
          return;
        }
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, base64: true });

      if (!res.canceled && res.assets?.[0]) {
        const uploaded = await uploadImageToStorage(res.assets[0]);
        setImageUrl(uploaded);
      }
    } catch (e: any) {
      Alert.alert('Error al adjuntar imagen', e?.message || 'No se pudo cargar la foto.');
    }
  };

  const handleOpenAdd = () => {
    setEditingDoc(null);
    setDocCategory('vehicle');
    setTitle('Carnet de Circulación');
    setDocNumber('');
    setExpiryDate('2027-12-31');
    setIsPermanent(false);
    setImageUrl(undefined);
    setNotes('');
    setShowAddModal(true);
  };

  const handleOpenEdit = (doc: VehicleDocument) => {
    setEditingDoc(doc);
    setDocCategory(doc.docCategory);
    setTitle(doc.title);
    setDocNumber(doc.docNumber);
    setExpiryDate(doc.isPermanent ? 'PERMANENTE' : doc.expiryDate);
    setIsPermanent(Boolean(doc.isPermanent));
    setImageUrl(doc.imageUrl);
    setNotes(doc.notes || '');
    setShowAddModal(true);
  };

  const handleSaveDoc = async () => {
    if (!activeVehicle) return;
    if (!title.trim() || !docNumber.trim()) {
      Alert.alert('Campos requeridos', 'Ingresa el tipo y número de documento.');
      return;
    }

    if (editingDoc) {
      await updateVehicleDocument(editingDoc.id, {
        docCategory,
        title: title.trim(),
        docNumber: docNumber.trim(),
        expiryDate: isPermanent ? 'PERMANENTE' : (expiryDate.trim() || '2027-12-31'),
        isPermanent,
        imageUrl,
        notes: notes.trim() || undefined,
      });
    } else {
      const newDoc: VehicleDocument = {
        id: `vdoc-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        vehicleId: activeVehicle.id,
        userId: currentUser?.id,
        driverName: currentUser?.fullName || activeVehicle.assignedUserName,
        docCategory,
        title: title.trim(),
        docNumber: docNumber.trim(),
        expiryDate: isPermanent ? 'PERMANENTE' : (expiryDate.trim() || '2027-12-31'),
        isPermanent,
        imageUrl,
        notes: notes.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      await saveVehicleDocument(newDoc);
    }

    setShowAddModal(false);
    setEditingDoc(null);
  };

  const cardBg = isDark ? '#151E32' : '#FFFFFF';
  const inputBg = isDark ? '#0B111E' : '#F1F5F9';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;

  if (!activeVehicle) return null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView
        contentContainerStyle={{ padding: isSmallPhone ? 12 : 16, paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ fontFamily: F.bold, color: colors.primary, fontSize: 10.5, letterSpacing: 1 }}>
              GUANTERA DIGITAL CORPORATIVA
            </Text>
            <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontSize: 19, marginTop: 2 }}>
              Documentos Legales
            </Text>
          </View>
          <TouchableOpacity onPress={handleOpenAdd} style={[styles.addBtn, { backgroundColor: colors.primary }]}>
            <MaterialIcons name="add" size={18} color={colors.onPrimary} />
            <Text style={{ fontFamily: F.bold, color: colors.onPrimary, fontSize: 12 }}>Añadir</Text>
          </TouchableOpacity>
        </View>

        {/* Filter Bar */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
          {([
            { id: 'all', label: `Todos (${counts.all})` },
            { id: 'valid', label: `Vigentes (${counts.valid})` },
            { id: 'expiring', label: `Por vencer (${counts.expiring})` },
            { id: 'expired', label: `Vencidos (${counts.expired})` },
          ] as { id: FilterStatus; label: string }[]).map(f => {
            const isSel = statusFilter === f.id;
            return (
              <TouchableOpacity
                key={f.id}
                onPress={() => setStatusFilter(f.id)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: isSel ? colors.primary : cardBg,
                    borderColor: isSel ? colors.primary : colors.outlineVariant,
                  },
                ]}
              >
                <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: isSel ? colors.onPrimary : textSecondary }}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {uploading && (
          <View style={[styles.uploadBanner, { backgroundColor: cardBg, borderColor: colors.primary }]}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={{ fontFamily: F.medium, color: textPrimary, fontSize: 12 }}>
              Subiendo respaldo digital del documento...
            </Text>
          </View>
        )}

        {filteredDocs.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
            <MaterialIcons name="credit-card" size={44} color={colors.primary} />
            <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 15, marginTop: 10 }}>
              Sin documentos en esta vista
            </Text>
            <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
              Registra la Póliza RCV, Carnet de Circulación, Licencia o Certificado Médico del piloto.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {filteredDocs.map(doc => {
              const st = getDocumentStatus(doc);
              return (
                <LinearGradient key={doc.id} colors={st.gradient} style={styles.walletCard}>
                  <View style={styles.cardTopRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                      <MaterialCommunityIcons
                        name={doc.docCategory === 'driver' ? 'card-account-details' : 'file-certificate'}
                        size={20}
                        color="#93C5FD"
                      />
                      <Text style={{ fontFamily: F.bold, color: '#93C5FD', fontSize: 10, letterSpacing: 1 }}>
                        {doc.docCategory === 'driver' ? 'DOCUMENTO DE PILOTO' : 'DOCUMENTO VEHICULAR'}
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: `${st.badgeColor}28`, borderColor: st.badgeColor }]}>
                      <Text style={{ fontFamily: F.bold, color: st.badgeColor, fontSize: 9.5 }}>{st.label}</Text>
                    </View>
                  </View>

                  <Text style={{ fontFamily: F.extrabold, color: '#FFFFFF', fontSize: 18, marginTop: 10 }}>
                    {doc.title}
                  </Text>
                  <Text style={{ fontFamily: F.semibold, color: '#CBD5E1', fontSize: 13, marginTop: 4 }}>
                    N° {doc.docNumber}
                  </Text>

                  <View style={styles.cardBottomRow}>
                    <View>
                      <Text style={{ fontFamily: F.medium, color: '#94A3B8', fontSize: 10 }}>VENCIMIENTO</Text>
                      <Text style={{ fontFamily: F.bold, color: '#FFFFFF', fontSize: 12.5 }}>
                        {doc.isPermanent ? 'PERMANENTE' : doc.expiryDate}
                      </Text>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {doc.imageUrl && (
                        <TouchableOpacity
                          onPress={() => setSelectedDocImage(doc.imageUrl || null)}
                          style={styles.cardIconBtn}
                        >
                          <MaterialIcons name="visibility" size={16} color="#FFFFFF" />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity onPress={() => handleOpenEdit(doc)} style={styles.cardIconBtn}>
                        <MaterialIcons name="edit" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          Alert.alert('Eliminar Documento', `¿Deseas eliminar "${doc.title}"?`, [
                            { text: 'Cancelar', style: 'cancel' },
                            { text: 'Eliminar', style: 'destructive', onPress: () => deleteVehicleDocument(doc.id) },
                          ]);
                        }}
                        style={[styles.cardIconBtn, { backgroundColor: 'rgba(239,68,68,0.28)' }]}
                      >
                        <MaterialIcons name="delete-outline" size={16} color="#FCA5A5" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </LinearGradient>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Fullscreen Image Preview */}
      {selectedDocImage && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setSelectedDocImage(null)}>
          <View style={styles.photoBackdrop}>
            <TouchableOpacity onPress={() => setSelectedDocImage(null)} style={styles.photoCloseBtn}>
              <MaterialIcons name="close" size={26} color="#FFFFFF" />
            </TouchableOpacity>
            <Image source={{ uri: resolveMediaUri(selectedDocImage) || selectedDocImage }} style={{ width: '94%', height: '82%' }} resizeMode="contain" />
          </View>
        </Modal>
      )}

      {/* Add / Edit Modal */}
      <Modal visible={showAddModal} transparent animationType="fade" onRequestClose={() => setShowAddModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 16 }}>
                {editingDoc ? 'Editar Documento' : 'Nuevo Documento Legal'}
              </Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <MaterialIcons name="close" size={20} color={textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {[
                  { label: 'Carnet de Circulación', cat: 'vehicle' as const, perm: false },
                  { label: 'Póliza de Seguro RCV', cat: 'vehicle' as const, perm: false },
                  { label: 'Título de Propiedad', cat: 'vehicle' as const, perm: true },
                  { label: 'Licencia de Conducir', cat: 'driver' as const, perm: false },
                  { label: 'Certificado Médico Vial', cat: 'driver' as const, perm: false },
                ].map(item => {
                  const isSel = title === item.label;
                  return (
                    <TouchableOpacity
                      key={item.label}
                      onPress={() => {
                        setTitle(item.label);
                        setDocCategory(item.cat);
                        setIsPermanent(item.perm);
                      }}
                      style={[
                        styles.presetChip,
                        { backgroundColor: isSel ? colors.primary : inputBg, borderColor: colors.outlineVariant },
                      ]}
                    >
                      <Text style={{ fontFamily: F.bold, fontSize: 11, color: isSel ? colors.onPrimary : textPrimary }}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TextInput
                style={[styles.input, { backgroundColor: inputBg, color: textPrimary, fontFamily: F.semibold }]}
                value={title}
                onChangeText={setTitle}
                placeholder="Nombre del documento"
                placeholderTextColor={textSecondary}
              />

              <TextInput
                style={[styles.input, { backgroundColor: inputBg, color: textPrimary, fontFamily: F.bold }]}
                value={docNumber}
                onChangeText={setDocNumber}
                placeholder="N° de documento / póliza"
                placeholderTextColor={textSecondary}
              />

              <TouchableOpacity
                onPress={() => setIsPermanent(!isPermanent)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}
              >
                <MaterialIcons
                  name={isPermanent ? 'check-box' : 'check-box-outline-blank'}
                  size={20}
                  color={colors.primary}
                />
                <Text style={{ fontFamily: F.semibold, color: textPrimary, fontSize: 12 }}>
                  Documento Permanente (Sin vencimiento)
                </Text>
              </TouchableOpacity>

              {!isPermanent && (
                <TextInput
                  style={[styles.input, { backgroundColor: inputBg, color: textPrimary, fontFamily: F.bold }]}
                  value={expiryDate}
                  onChangeText={setExpiryDate}
                  placeholder="Vencimiento AAAA-MM-DD"
                  placeholderTextColor={textSecondary}
                />
              )}

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <TouchableOpacity
                  onPress={() => handlePickImage(false)}
                  style={[styles.attachBtn, { backgroundColor: inputBg, borderColor: colors.outlineVariant }]}
                >
                  <MaterialIcons name="photo-library" size={16} color={colors.primary} />
                  <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: textPrimary }}>Galería</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handlePickImage(true)}
                  style={[styles.attachBtn, { backgroundColor: inputBg, borderColor: colors.outlineVariant }]}
                >
                  <MaterialIcons name="camera-alt" size={16} color="#10B981" />
                  <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: textPrimary }}>Cámara</Text>
                </TouchableOpacity>
              </View>

              {imageUrl && (
                <Image
                  source={{ uri: resolveMediaUri(imageUrl) || imageUrl }}
                  style={{ width: '100%', height: 120, borderRadius: 12, marginTop: 10 }}
                  resizeMode="cover"
                />
              )}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                <TouchableOpacity
                  onPress={() => setShowAddModal(false)}
                  style={[styles.modalBtn, { borderWidth: 1, borderColor: colors.outlineVariant }]}
                >
                  <Text style={{ fontFamily: F.semibold, color: textSecondary }}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSaveDoc}
                  style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ fontFamily: F.bold, color: colors.onPrimary }}>Guardar</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999 },
  filterPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  uploadBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 12 },
  emptyBox: { borderRadius: 20, padding: 28, borderWidth: 1, alignItems: 'center' },
  walletCard: { borderRadius: 20, padding: 18 },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  cardBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 18 },
  cardIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' },
  photoCloseBtn: { position: 'absolute', top: 44, right: 20, padding: 8, zIndex: 10 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 18 },
  modalBox: { borderRadius: 22, padding: 18, borderWidth: 1, maxHeight: '88%' },
  presetChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  input: { height: 46, borderRadius: 12, paddingHorizontal: 12, marginTop: 10 },
  attachBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 42, borderRadius: 12, borderWidth: 1 },
  modalBtn: { flex: 1, height: 46, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
});
