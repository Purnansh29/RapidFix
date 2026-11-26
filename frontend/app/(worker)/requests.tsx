import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, Alert, TouchableOpacity, RefreshControl, Linking, Modal, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SIZES } from '../../constants/theme';
import { Ionicons } from '@expo/vector-icons';
import api from '../../services/api';
import { socketService } from '../../services/socket';
import { useRouter } from 'expo-router';
import LeafletMap, { MapMarker } from '../../components/LeafletMap';

interface Job {
  _id: string;
  category: string;
  description: string;
  address: string;
  location?: {
    type: string;
    coordinates: [number, number]; // [lng, lat]
  };
  budget?: number;
  isEmergency: boolean;
  status: 'Pending' | 'Accepted' | 'InProgress' | 'Completed' | 'Cancelled';
  customerId: {
    _id: string;
    name: string;
    phone: string;
  };
  createdAt: string;
}

export default function WorkerRequests() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedJobForMap, setSelectedJobForMap] = useState<Job | null>(null);

  useEffect(() => {
    fetchJobs();
    setupSocketListener();

    return () => {
      if (socketService.socket) {
        socketService.socket.off('job:newRequest');
        socketService.socket.off('job:statusUpdated');
      }
    };
  }, []);

  const fetchJobs = async () => {
    try {
      const response = await api.get('/jobs/my');
      if (response.data?.success) {
        setJobs(response.data.data);
      }
    } catch (error: any) {
      console.error('Error fetching jobs:', error);
      Alert.alert('Error', error.response?.data?.message || 'Failed to fetch jobs list');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const setupSocketListener = async () => {
    const socket = await socketService.connect();
    if (socket) {
      // Listen for new requests
      socket.on('job:newRequest', (data: any) => {
        // Map payload format to local Job model structure
        const newJob: Job = {
          _id: data.jobId,
          category: data.category,
          description: data.description,
          address: data.address,
          location: data.location,
          budget: data.budget,
          isEmergency: data.isEmergency,
          status: 'Pending',
          customerId: {
            _id: data.customer?._id || data.customerId || '',
            name: data.customer?.name || 'Customer',
            phone: data.customer?.phone || '',
          },
          createdAt: data.createdAt || new Date().toISOString(),
        };

        setJobs((prevJobs) => [newJob, ...prevJobs]);
        Alert.alert(
          data.isEmergency ? '🚨 EMERGENCY REQUEST' : 'New Job Request',
          `You have a new request for ${data.category} service.`
        );
      });

      // Listen for cancellations or modifications from customer
      socket.on('job:statusUpdated', (data: { jobId: string; status: Job['status'] }) => {
        setJobs((prevJobs) =>
          prevJobs.map((job) =>
            job._id === data.jobId ? { ...job, status: data.status } : job
          )
        );
        if (data.status === 'Cancelled') {
          Alert.alert('Booking Cancelled', 'The customer has cancelled this booking request.');
        }
      });
    }
  };

  const handleRespond = async (jobId: string, action: 'accept' | 'reject') => {
    try {
      const response = await api.put(`/jobs/${jobId}/respond`, { action });
      if (response.data?.success) {
        setJobs((prevJobs) =>
          prevJobs.map((job) =>
            job._id === jobId
              ? { ...job, status: action === 'accept' ? 'Accepted' : 'Cancelled' }
              : job
          )
        );
        Alert.alert('Success', `You have ${action}ed the job request.`);
      }
    } catch (error: any) {
      console.error('Response Error:', error);
      Alert.alert('Error', error.response?.data?.message || 'Failed to respond to request');
    }
  };

  const handleCompleteJob = async (jobId: string) => {
    try {
      const response = await api.put(`/jobs/${jobId}/complete`);
      if (response.data?.success) {
        setJobs((prevJobs) =>
          prevJobs.map((job) =>
            job._id === jobId ? { ...job, status: 'Completed' } : job
          )
        );
        Alert.alert('Success', 'Job marked as completed successfully!');
      }
    } catch (error: any) {
      console.error('Complete Job Error:', error);
      Alert.alert('Error', error.response?.data?.message || 'Failed to complete job');
    }
  };

  const handleCallCustomer = (phone: string) => {
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Error', 'Unable to place call on this device.');
    });
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchJobs();
  };

  const getStatusColor = (status: Job['status']) => {
    switch (status) {
      case 'Pending': return '#FFB020';
      case 'Accepted': return COLORS.primary;
      case 'InProgress': return '#9C27B0';
      case 'Completed': return COLORS.success;
      case 'Cancelled': return COLORS.error;
      default: return COLORS.textLight;
    }
  };

  const handleNavigateToCustomer = (job: Job) => {
    const lat = job.location?.coordinates?.[1];
    const lng = job.location?.coordinates?.[0];
    if (lat && lng) {
      const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
      Linking.openURL(url).catch(() => {
        Alert.alert('Error', 'Unable to open maps app for navigation.');
      });
    } else {
      Alert.alert('Location Unavailable', 'Customer GPS coordinates are not available for this job.');
    }
  };

  const renderJobRequestCard = ({ item }: { item: Job }) => {
    const isPending = item.status === 'Pending';
    const isAccepted = item.status === 'Accepted';
    const hasCoordinates = !!(item.location?.coordinates && item.location.coordinates.length === 2 && (item.location.coordinates[0] !== 0 || item.location.coordinates[1] !== 0));

    return (
      <View style={[styles.card, item.isEmergency && styles.emergencyCardBorder]}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.categoryTitle}>{item.category}</Text>
            <Text style={styles.timeText}>{new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) + '15' }]}>
            <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>{item.status}</Text>
          </View>
        </View>

        {item.isEmergency && (
          <View style={styles.emergencyLabel}>
            <Ionicons name="warning" size={14} color={COLORS.error} />
            <Text style={styles.emergencyText}>URGENT EMERGENCY</Text>
          </View>
        )}

        <Text style={styles.description}>{item.description}</Text>

        <View style={styles.detailsRow}>
          <Ionicons name="location-outline" size={16} color={COLORS.textLight} />
          <Text style={styles.detailText} numberOfLines={2}>{item.address}</Text>
        </View>

        {/* Live Customer Location Map Preview for Accepted/InProgress jobs */}
        {['Accepted', 'InProgress'].includes(item.status) && (
          <View style={styles.mapSectionContainer}>
            <View style={styles.mapSectionHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="navigate-circle" size={18} color={COLORS.primary} style={{ marginRight: 6 }} />
                <Text style={styles.mapSectionTitle}>Customer Live Location</Text>
              </View>
              {hasCoordinates && (
                <TouchableOpacity 
                  style={styles.openNavBadge}
                  onPress={() => handleNavigateToCustomer(item)}
                >
                  <Ionicons name="compass" size={14} color="#FFF" style={{ marginRight: 4 }} />
                  <Text style={styles.openNavText}>Navigate</Text>
                </TouchableOpacity>
              )}
            </View>

            {hasCoordinates ? (
              <View style={styles.miniMapWrapper}>
                <LeafletMap
                  center={{
                    latitude: item.location!.coordinates[1],
                    longitude: item.location!.coordinates[0],
                  }}
                  zoom={15}
                  markers={[
                    {
                      id: item._id,
                      latitude: item.location!.coordinates[1],
                      longitude: item.location!.coordinates[0],
                      title: item.customerId?.name || 'Customer Location',
                      description: item.address,
                      color: COLORS.primary,
                    },
                  ]}
                  style={styles.miniMap}
                />
                <TouchableOpacity 
                  style={styles.expandMapOverlayBtn}
                  onPress={() => setSelectedJobForMap(item)}
                >
                  <Ionicons name="expand" size={16} color="#FFF" style={{ marginRight: 4 }} />
                  <Text style={styles.expandMapText}>Full View</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.noCoordsContainer}>
                <Ionicons name="location" size={20} color={COLORS.textLight} />
                <Text style={styles.noCoordsText}>Address: {item.address}</Text>
              </View>
            )}
          </View>
        )}

        {item.budget && (
          <View style={styles.detailsRow}>
            <Ionicons name="cash-outline" size={16} color={COLORS.textLight} />
            <Text style={styles.detailText}>Offered Budget: ₹{item.budget}</Text>
          </View>
        )}

        <View style={styles.customerRow}>
          <View style={styles.customerInfo}>
            <Text style={styles.customerName}>{item.customerId.name}</Text>
            <Text style={styles.customerLabel}>Customer</Text>
          </View>
          {isAccepted && (
            <TouchableOpacity style={styles.callBtn} onPress={() => handleCallCustomer(item.customerId.phone)}>
              <Ionicons name="call" size={18} color={COLORS.surface} />
            </TouchableOpacity>
          )}
        </View>

        {['Accepted', 'InProgress'].includes(item.status) && item.customerId && (
          <View style={styles.actionRow}>
            <TouchableOpacity 
              style={[styles.chatBtn, { flex: 1, marginRight: 8 }]} 
              onPress={() => router.push({
                pathname: '/chat',
                params: {
                  jobId: item._id,
                  receiverId: item.customerId?._id,
                  otherUserName: item.customerId?.name,
                }
              })}
            >
              <Ionicons name="chatbubbles-outline" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
              <Text style={styles.chatBtnText}>Chat</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.actionBtn, styles.acceptBtn, { flex: 1 }]} 
              onPress={() => {
                Alert.alert(
                  'Complete Job',
                  'Are you sure you want to mark this job as completed?',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Yes, Complete', onPress: () => handleCompleteJob(item._id) }
                  ]
                );
              }}
            >
              <Ionicons name="checkmark-done" size={16} color={COLORS.surface} style={{ marginRight: 6 }} />
              <Text style={styles.acceptBtnText}>Complete</Text>
            </TouchableOpacity>
          </View>
        )}

        {isPending && (
          <View style={styles.actionRow}>
            <TouchableOpacity 
              style={[styles.actionBtn, styles.rejectBtn]} 
              onPress={() => handleRespond(item._id, 'reject')}
            >
              <Text style={styles.rejectBtnText}>Decline</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.actionBtn, styles.acceptBtn]} 
              onPress={() => handleRespond(item._id, 'accept')}
            >
              <Text style={styles.acceptBtnText}>Accept</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading requests...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={jobs}
        renderItem={renderJobRequestCard}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="notifications-off-outline" size={60} color={COLORS.textLight} />
            <Text style={styles.emptyTitle}>No Requests Yet</Text>
            <Text style={styles.emptySub}>Make sure your Work Mode toggle is active to receive jobs.</Text>
          </View>
        }
      />

      {/* Full-screen Customer Location Map Modal */}
      {selectedJobForMap && selectedJobForMap.location?.coordinates && (
        <Modal
          visible={!!selectedJobForMap}
          animationType="slide"
          onRequestClose={() => setSelectedJobForMap(null)}
        >
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setSelectedJobForMap(null)}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.text} />
              </TouchableOpacity>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.modalTitle}>Customer Location</Text>
                <Text style={styles.modalSubTitle} numberOfLines={1}>{selectedJobForMap.customerId?.name || 'Customer'}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalNavBtn}
                onPress={() => handleNavigateToCustomer(selectedJobForMap)}
              >
                <Ionicons name="navigate" size={18} color="#FFF" />
                <Text style={styles.modalNavText}>Navigate</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.fullMapWrapper}>
              <LeafletMap
                center={{
                  latitude: selectedJobForMap.location.coordinates[1],
                  longitude: selectedJobForMap.location.coordinates[0],
                }}
                zoom={16}
                markers={[
                  {
                    id: selectedJobForMap._id,
                    latitude: selectedJobForMap.location.coordinates[1],
                    longitude: selectedJobForMap.location.coordinates[0],
                    title: selectedJobForMap.customerId?.name || 'Customer',
                    description: selectedJobForMap.address,
                    color: COLORS.primary,
                  },
                ]}
                style={{ flex: 1 }}
              />
            </View>

            <View style={styles.modalFooter}>
              <View style={styles.modalAddressRow}>
                <Ionicons name="location" size={20} color={COLORS.primary} style={{ marginTop: 2, marginRight: 8 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalAddressTitle}>Job Destination</Text>
                  <Text style={styles.modalAddressText}>{selectedJobForMap.address}</Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.fullNavButton}
                onPress={() => handleNavigateToCustomer(selectedJobForMap)}
              >
                <Ionicons name="compass-outline" size={20} color="#FFF" style={{ marginRight: 8 }} />
                <Text style={styles.fullNavButtonText}>Start Google Maps Navigation</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  listContent: {
    padding: SIZES.lg,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: SIZES.md,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  emergencyCardBorder: {
    borderColor: COLORS.error,
    borderWidth: 1.5,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  categoryTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  timeText: {
    fontSize: 11,
    color: COLORS.textLight,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  emergencyLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF0F0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  emergencyText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.error,
    marginLeft: 6,
  },
  description: {
    fontSize: 14,
    color: COLORS.text,
    lineHeight: 20,
    marginBottom: 12,
  },
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  detailText: {
    fontSize: 13,
    color: COLORS.textLight,
    marginLeft: 8,
    flex: 1,
  },
  mapSectionContainer: {
    marginTop: 10,
    marginBottom: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  mapSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  mapSectionTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  openNavBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  openNavText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  miniMapWrapper: {
    height: 140,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#E2E8F0',
  },
  miniMap: {
    width: '100%',
    height: '100%',
  },
  expandMapOverlayBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.7)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  expandMapText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '600',
  },
  noCoordsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
  },
  noCoordsText: {
    fontSize: 12,
    color: COLORS.textLight,
    marginLeft: 6,
    flex: 1,
  },
  customerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F7F8FC',
    borderRadius: 8,
    padding: 10,
    marginTop: 6,
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  customerLabel: {
    fontSize: 11,
    color: COLORS.textLight,
    marginTop: 2,
  },
  callBtn: {
    backgroundColor: COLORS.success,
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  actionBtn: {
    flex: 0.48,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtn: {
    borderWidth: 1,
    borderColor: COLORS.error,
  },
  rejectBtnText: {
    color: COLORS.error,
    fontWeight: 'bold',
  },
  acceptBtn: {
    backgroundColor: COLORS.primary,
  },
  acceptBtnText: {
    color: COLORS.surface,
    fontWeight: 'bold',
  },
  chatBtn: {
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  chatBtnText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: 'bold',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  loadingText: {
    marginTop: 10,
    color: COLORS.textLight,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
    marginTop: 16,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 14,
    color: COLORS.textLight,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: COLORS.surface,
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  modalSubTitle: {
    fontSize: 12,
    color: COLORS.textLight,
    marginTop: 1,
  },
  modalNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  modalNavText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 12,
    marginLeft: 6,
  },
  fullMapWrapper: {
    flex: 1,
  },
  modalFooter: {
    backgroundColor: COLORS.surface,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  modalAddressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  modalAddressTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.textLight,
    textTransform: 'uppercase',
  },
  modalAddressText: {
    fontSize: 14,
    color: COLORS.text,
    marginTop: 2,
    lineHeight: 20,
  },
  fullNavButton: {
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 10,
  },
  fullNavButtonText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
