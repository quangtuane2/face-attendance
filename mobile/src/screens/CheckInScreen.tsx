import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ActivityIndicator, Dimensions,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import * as ImageManipulator from 'expo-image-manipulator';
import { attendanceService } from '../services/attendanceService';
import { AttendanceResult } from '../types';

const { width } = Dimensions.get('window');

//  Status label 
function statusLabel(s?: string) {
  if (s === 'ON_TIME') return '✅ Đúng giờ';
  if (s === 'LATE') return '⚠️ Đi trễ';
  if (s === 'EARLY_LEAVE') return '🔔 Về sớm';
  return '';
}

export default function CheckInScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<AttendanceResult | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const cameraRef = useRef<CameraView>(null);

  // Tự xoá kết quả sau 5 giây
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), 5000);
    return () => clearTimeout(t);
  }, [result]);

  const getCurrentLocation = async () => {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) throw new Error('Cần cấp quyền vị trí để chấm công.');

    const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    setLocationAccuracy(location.coords.accuracy == null ? null : Math.round(location.coords.accuracy));
    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
    };
  };

  //  Chụp ảnh & gửi API
  const handleCheckIn = async () => {
    if (scanning) return;

    setScanning(true);
    setResult(null);

    try {
      // Lấy GPS; backend sẽ kiểm tra tọa độ với vùng chấm công được cấu hình.
      const location = await getCurrentLocation();

      // Chụp ảnh
      const photo = await cameraRef.current?.takePictureAsync({
        quality: 0.8,
        base64: false,
      });
      if (!photo) throw new Error('Không chụp được ảnh');

      // Nén ảnh để giảm dung lượng gửi lên server
      const compressed = await ImageManipulator.manipulateAsync(
        photo.uri,
        [{ resize: { width: 640 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
      );

      // Gửi ảnh và tọa độ cùng JWT lên endpoint mobile riêng.
      const res = await attendanceService.checkIn(
        compressed.uri,
        location.latitude,
        location.longitude,
      );
      setResult(res);
    } catch (err: any) {
      setResult({
        success: false,
        message: err?.message?.includes('Network')
          ? 'Không kết nối được server'
          : err?.message || 'Lỗi không xác định',
      });
    } finally {
      setScanning(false);
    }
  };

  //  Màn hình xin quyền camera 
  if (!permission) return <View style={styles.center} />;
  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.permText}>📷 Cần quyền truy cập camera</Text>
        <TouchableOpacity style={styles.grantBtn} onPress={requestPermission}>
          <Text style={styles.grantBtnText}>Cấp quyền camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  //  Màu viền theo trạng thái 
  const borderColor = result
    ? result.success
      ? '#22c55e'
      : '#ef4444'
    : scanning
      ? '#6366f1'
      : '#334155';

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>👁️ Chấm công khuôn mặt</Text>
        <Text style={styles.headerDate}>
          {new Date().toLocaleDateString('vi-VN', {
            weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric',
          })}
        </Text>
        {locationAccuracy !== null && (
          <Text style={styles.distanceText}>
            📍 Độ chính xác GPS: ±{locationAccuracy}m
          </Text>
        )}
      </View>

      {/* Camera */}
      <View style={[styles.cameraWrapper, { borderColor }]}>
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing="front"
        />

        {/* Góc khung */}
        {(['tl', 'tr', 'bl', 'br'] as const).map((pos) => (
          <View key={pos} style={[styles.corner, styles[pos], { borderColor }]} />
        ))}

        {/* Overlay kết quả */}
        {result && (
          <View style={styles.overlay}>
            {result.success ? (
              <>
                <Text style={styles.overlayIcon}>
                  {result.checkType === 'IN' ? '👋' : '👍'}
                </Text>
                <Text style={styles.overlayName}>{result.employee?.fullName}</Text>
                <Text style={styles.overlayInfo}>{result.employee?.department}</Text>
                <Text style={styles.overlayInfo}>
                  {result.checkType === 'IN' ? '🟢 Vào làm' : '🔴 Ra về'} — {statusLabel(result.status)}
                </Text>
                <Text style={styles.overlayTime}>
                  {result.checkTime?.substring(11, 16)}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.overlayIcon}>❓</Text>
                <Text style={[styles.overlayName, { color: '#ef4444' }]}>
                  Chấm công không thành công
                </Text>
                <Text style={styles.overlayInfo}>{result.message}</Text>
              </>
            )}
          </View>
        )}

        {/* Đang xử lý */}
        {scanning && !result && (
          <View style={styles.overlay}>
            <ActivityIndicator size="large" color="#6366f1" />
            <Text style={[styles.overlayInfo, { marginTop: 12 }]}>Đang nhận diện...</Text>
          </View>
        )}
      </View>

      {/* Nút chấm công */}
      <TouchableOpacity
        style={[styles.btn, scanning && styles.btnDisabled]}
        onPress={handleCheckIn}
        disabled={scanning}
        activeOpacity={0.85}
      >
        {scanning ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.btnText}>📷 Chấm công</Text>
        )}
      </TouchableOpacity>

      <Text style={styles.hint}>Nhìn thẳng vào camera, đảm bảo ánh sáng tốt</Text>
    </View>
  );
}

const CAM_SIZE = width - 48;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  center: {
    flex: 1,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  permText: { color: '#f8fafc', fontSize: 16, marginBottom: 20, textAlign: 'center' },
  grantBtn: {
    backgroundColor: '#6366f1', paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12,
  },
  grantBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  header: { alignItems: 'center', marginBottom: 20, width: '100%' },
  headerTitle: { color: '#f8fafc', fontSize: 20, fontWeight: '800' },
  headerDate: { color: '#94a3b8', fontSize: 13, marginTop: 4 },
  distanceText: { fontSize: 13, fontWeight: '600', marginTop: 6 },
  cameraWrapper: {
    width: CAM_SIZE,
    height: CAM_SIZE,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 2,
    position: 'relative',
  },
  camera: { width: '100%', height: '100%' },
  corner: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderWidth: 3,
    borderColor: '#6366f1',
  },
  tl: { top: 12, left: 12, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 8 },
  tr: { top: 12, right: 12, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 8 },
  bl: { bottom: 12, left: 12, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 8 },
  br: { bottom: 12, right: 12, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 8 },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15,23,42,0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  overlayIcon: { fontSize: 48, marginBottom: 12 },
  overlayName: { color: '#f8fafc', fontSize: 20, fontWeight: '800', textAlign: 'center' },
  overlayInfo: { color: '#94a3b8', fontSize: 14, marginTop: 6, textAlign: 'center' },
  overlayTime: { color: '#22c55e', fontSize: 24, fontWeight: '800', marginTop: 10 },
  btn: {
    marginTop: 24,
    backgroundColor: '#6366f1',
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 14,
    shadowColor: '#6366f1',
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 6,
    minWidth: 200,
    alignItems: 'center',
  },
  btnDisabled: { backgroundColor: '#475569' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 17 },
  hint: { color: '#475569', fontSize: 12, marginTop: 14, textAlign: 'center' },
});
