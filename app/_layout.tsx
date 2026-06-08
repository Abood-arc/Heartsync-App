import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="chat-list" options={{ title: 'Chats', headerShown: true }} />
        <Stack.Screen name="connect" options={{ title: 'Connect', headerShown: true }} />
        <Stack.Screen name="pair-requests" options={{ title: 'Pair Requests', headerShown: true }} />
        <Stack.Screen name="chat" options={{ title: 'Chat', headerShown: true }} />
        <Stack.Screen name="draw" options={{ title: 'Draw', headerShown: true }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
