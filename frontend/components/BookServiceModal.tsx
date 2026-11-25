import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import api from '../services/api';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';

const CATEGORIES = [
  'Mechanic',
  'Plumber',
  'Electrician',
  'Carpenter',
  'Painter',
  'AC Technician',
  'Appliance Repair',
  'Cleaning & Maid',
];

const QUICK_TAGS: Record<string, string[]> = {
  Mechanic: ['Car won\'t start', 'Flat tire / Puncture', 'Engine oil change', 'Roadside breakdown', 'Brake issue'],
  Plumber: ['Leaking tap / pipe', 'Drain blockage', 'Water heater repair', 'Toilet flush broken'],
  Electrician: ['Power outage in room', 'Switchboard spark', 'Fan / Light installation', 'Wiring fault'],
  Carpenter: ['Door lock repair', 'Furniture assembly', 'Cabinet fixing', 'Woodwork repair'],
  Painter: ['Single room painting', 'Wall crack & touchup', 'Waterproof coating', 'Full house paint'],
  'AC Technician': ['AC not cooling', 'Gas refill required', 'Water leaking from AC', 'Filter cleaning / Service'],
  'Appliance Repair': ['Washing machine fault', 'Refrigerator not cooling', 'Microwave repair', 'TV display issue'],
  'Cleaning & Maid': ['Deep home cleaning', 'Kitchen cleaning', 'Bathroom scrubbing', 'Sofa & carpet cleaning'],
};

interface WorkerItem {
  _id: string;
  userId: string;
  name: string;
  email?: string;
  phone?: string;
  profileImage?: string;
  category: string;
  experience?: number;
  rating?: number;
  totalRatings?: number;
}

interface BookServiceModalProps {
  visible: boolean;
  onClose: () => void;
  category: string;
}

export default function BookServiceModal({ visible, onClose, category }: BookServiceModalProps) {
  const router = useRouter();

  const [selectedCat, setSelectedCat] = useState<string>(category || 'Mechanic');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('Current GPS Location, Ahmedabad');
  const [budget, setBudget] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);
  const [loading, setLoading] = useState(false);
  const [workers, setWorkers] = useState<WorkerItem[]>([]);
  const [loadingWorkers, setLoadingWorkers] = useState(false);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>({
    latitude: 23.0225,
    longitude: 72.5714,
  });

  useEffect(() => {
    if (category) {
      setSelectedCat(category);
    }
  }, [category]);

  // Fetch all online workers for this category
  const fetchWorkers = async (cat: string) => {
    try {
      setLoadingWorkers(true);
      const res = await api.get('/customer/workers/nearby', {
        params: { category: cat, all: 'true' },
      });
      if (res.data?.success && Array.isArray(res.data.data)) {
        setWorkers(res.data.data);
      } else {
        setWorkers([]);
      }
    } catch (err) {
      console.warn('Failed to load category workers:', err);
      setWorkers([]);
    } finally {
      setLoadingWorkers(false);
    }
  };

  useEffect(() => {
    if (visible) {
      fetchWorkers(selectedCat);
      setSelectedWorkerId(null);
    }
  }, [visible, selectedCat]);

  useEffect(() => {
    if (!visible) return;

    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          setCoords({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
          });

          const geocode = await Location.reverseGeocodeAsync({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
          });

          if (geocode && geocode.length > 0) {
            const p = geocode[0];
            const addr = `${p.name || ''} ${p.street || ''}, ${p.city || ''}, ${p.region || ''}`.trim();
            if (addr) {
              setAddress(addr);
            }
          }
        }
      } catch (err) {
        console.warn('Geocoding warn:', err);
      }
    })();
  }, [visible]);

  const handleSubmit = async () => {
    const finalDesc = description.trim() || `Need urgent ${selectedCat} assistance at my location`;
    const finalAddr = address.trim() || 'Current GPS Location, Ahmedabad';

    const chosenWorker = workers.find((w) => w.userId === selectedWorkerId);

    try {
      setLoading(true);
      const payload = {
        workerId: selectedWorkerId || undefined,
        category: selectedCat,
        description: finalDesc,
        address: finalAddr,
        latitude: coords.latitude,
        longitude: coords.longitude,
        budget: budget ? parseFloat(budget) : undefined,
        isEmergency,
      };

      const res = await api.post('/jobs', payload);
      if (res.data?.success) {
        const successMsg = chosenWorker
          ? `Booking request sent directly to ${chosenWorker.name}!`
          : `Booking request sent to nearest available ${selectedCat}!`;

        Alert.alert(
          'Booking Successful! 🚀',
          successMsg,
          [
            {
              text: 'View My Bookings',
              onPress: () => {
                onClose();
                router.push('/(customer)/jobs');
              },
            },
            {
              text: 'OK',
              onPress: onClose,
            },
          ]
        );
      }
    } catch (err: any) {
      console.error('Modal Booking Error:', err);
      if (err.response?.status === 401) {
        Alert.alert('Session Expired', 'Please log in to your account to confirm this booking request.', [
          {
            text: 'Log In',
            onPress: () => {
              onClose();
              router.replace('/(auth)/login');
            },
          },
        ]);
      } else {
        Alert.alert('Booking Failed', err.response?.data?.message || 'Something went wrong. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const tags = QUICK_TAGS[selectedCat] || ['Urgent assistance needed', 'General inspection & repair', 'Maintenance checkup'];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheetContainer}>
          {/* Top Bar / Drag Handle */}
          <View style={styles.dragHandle} />

          {/* Modal Header */}
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Book {selectedCat}</Text>
              <Text style={styles.headerSub}>
                {workers.length > 0 ? `${workers.length} pros available to pick` : 'Fast dispatch network'}
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={22} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Category Selector Chips */}
            <Text style={styles.sectionLabel}>Service Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
              {CATEGORIES.map((cat) => {
                const isSelected = selectedCat === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.catChip, isSelected && styles.catChipActive]}
                    onPress={() => setSelectedCat(cat)}
                  >
                    <Text style={[styles.catChipText, isSelected && styles.catChipTextActive]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Manual Worker Selection Section */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text style={styles.sectionLabel}>
                Choose Professional ({workers.length} Online)
              </Text>
              {loadingWorkers && <ActivityIndicator size="small" color={COLORS.primary} />}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
              {/* Option 0: Auto-Assign */}
              <TouchableOpacity
                style={[
                  styles.workerSelectCard,
                  selectedWorkerId === null && styles.workerSelectCardActive,
                ]}
                onPress={() => setSelectedWorkerId(null)}
              >
                <View style={[styles.workerSelectIcon, selectedWorkerId === null && { backgroundColor: COLORS.primary }]}>
                  <Ionicons name="flash" size={18} color={selectedWorkerId === null ? COLORS.surface : COLORS.primary} />
                </View>
                <Text style={styles.workerSelectName} numberOfLines={1}>⚡ Auto-Assign</Text>
                <Text style={styles.workerSelectMeta}>Fastest nearby pro</Text>
                {selectedWorkerId === null && (
                  <View style={styles.activeCheckBadge}>
                    <Ionicons name="checkmark" size={12} color={COLORS.surface} />
                  </View>
                )}
              </TouchableOpacity>

              {/* Workers List */}
              {workers.map((w) => {
                const isSelected = selectedWorkerId === w.userId;
                return (
                  <TouchableOpacity
                    key={w.userId || w._id}
                    style={[
                      styles.workerSelectCard,
                      isSelected && styles.workerSelectCardActive,
                    ]}
                    onPress={() => setSelectedWorkerId(w.userId)}
                  >
                    <View style={[styles.workerSelectIcon, isSelected && { backgroundColor: COLORS.primary }]}>
                      <Text style={{ fontWeight: 'bold', color: isSelected ? COLORS.surface : COLORS.primary, fontSize: 14 }}>
                        {w.name ? w.name.charAt(0).toUpperCase() : 'W'}
                      </Text>
                    </View>
                    <Text style={styles.workerSelectName} numberOfLines={1}>{w.name}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                      <Ionicons name="star" size={12} color="#D97706" />
                      <Text style={styles.workerSelectMeta}>
                        {' '}{w.rating && w.rating > 0 ? w.rating.toFixed(1) : 'New'} • {w.experience || 1}y exp
                      </Text>
                    </View>
                    {isSelected && (
                      <View style={styles.activeCheckBadge}>
                        <Ionicons name="checkmark" size={12} color={COLORS.surface} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Quick Issue Tap Tags */}
            <Text style={styles.sectionLabel}>Quick Problem Tag (Tap to select)</Text>
            <View style={styles.tagWrap}>
              {tags.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.tag, description === t && styles.tagSelected]}
                  onPress={() => setDescription(t)}
                >
                  <Text style={[styles.tagText, description === t && styles.tagTextSelected]}>
                    + {t}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Description Text Input */}
            <Text style={styles.sectionLabel}>Problem Details</Text>
            <TextInput
              style={styles.textArea}
              placeholder={`Describe what you need help with...`}
              placeholderTextColor={COLORS.textLight}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
            />

            {/* Service Address */}
            <Text style={styles.sectionLabel}>Your Location / Address</Text>
            <View style={styles.inputBox}>
              <Ionicons name="location-outline" size={18} color={COLORS.primary} style={{ marginRight: 8 }} />
              <TextInput
                style={styles.inputField}
                placeholder="Enter address or landmark"
                placeholderTextColor={COLORS.textLight}
                value={address}
                onChangeText={setAddress}
              />
            </View>

            {/* Budget & Emergency */}
            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.sectionLabel}>Approx. Budget (₹ Optional)</Text>
                <View style={styles.inputBox}>
                  <Text style={styles.rupeePrefix}>₹</Text>
                  <TextInput
                    style={styles.inputField}
                    placeholder="e.g. 500"
                    placeholderTextColor={COLORS.textLight}
                    keyboardType="numeric"
                    value={budget}
                    onChangeText={setBudget}
                  />
                </View>
              </View>

              <View style={styles.emergencyBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="flash" size={16} color={COLORS.error} style={{ marginRight: 4 }} />
                  <Text style={styles.emergencyLabel}>Urgent Emergency</Text>
                </View>
                <Switch
                  value={isEmergency}
                  onValueChange={setIsEmergency}
                  trackColor={{ false: COLORS.border, true: COLORS.error }}
                  thumbColor={COLORS.surface}
                  style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }}
                />
              </View>
            </View>

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.submitBtn, isEmergency && { backgroundColor: COLORS.error }]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.surface} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="paper-plane-outline" size={18} color={COLORS.surface} style={{ marginRight: 8 }} />
                  <Text style={styles.submitBtnText}>
                    {selectedWorkerId
                      ? `Book ${workers.find((w) => w.userId === selectedWorkerId)?.name || 'Pro'} Directly`
                      : 'Confirm & Send Request'}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    maxHeight: '90%',
    ...SHADOWS.card,
  },
  dragHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#CBD5E1',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    marginBottom: 14,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  headerSub: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  scrollContent: {
    paddingBottom: 20,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
    marginTop: 4,
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginRight: 8,
  },
  catChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  catChipTextActive: {
    color: COLORS.surface,
  },
  workerSelectCard: {
    width: 125,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    marginRight: 10,
    position: 'relative',
  },
  workerSelectCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#EFF6FF',
  },
  workerSelectIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E0E7FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  workerSelectName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  workerSelectMeta: {
    fontSize: 10,
    color: COLORS.textLight,
  },
  activeCheckBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  tag: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tagSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: COLORS.primary,
  },
  tagText: {
    fontSize: 11,
    color: COLORS.text,
    fontWeight: '500',
  },
  tagTextSelected: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  textArea: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: COLORS.text,
    height: 75,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  inputField: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
    padding: 0,
  },
  rupeePrefix: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
    marginRight: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  emergencyBox: {
    flex: 1,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.error,
  },
  submitBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    elevation: 3,
  },
  submitBtnText: {
    color: COLORS.surface,
    fontSize: 15,
    fontWeight: 'bold',
  },
});
