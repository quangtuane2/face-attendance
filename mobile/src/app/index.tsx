import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { getToken } from '../services/apiClient';

export default function IndexRoute() {
  const [destination, setDestination] = useState<'/(tabs)/check-in' | '/login' | null>(null);

  useEffect(() => {
    getToken()
      .then((token) => setDestination(token ? '/(tabs)/check-in' : '/login'))
      .catch(() => setDestination('/login'));
  }, []);

  if (destination) return <Redirect href={destination} />;

  return (
    <View style={{ flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' }}>
      <ActivityIndicator size="large" color="#6366f1" />
    </View>
  );
}
