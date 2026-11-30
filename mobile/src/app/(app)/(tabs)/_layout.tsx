import { Tabs } from 'expo-router';
import { History, ListChecks, Settings } from 'lucide-react-native';

import { useNavigationStyles } from '@/theme';

export default function TabsLayout() {
  const nav = useNavigationStyles();
  return (
    <Tabs screenOptions={{ ...nav.header, ...nav.tabBar }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ color, size }) => <ListChecks color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="days"
        options={{
          title: 'History',
          tabBarIcon: ({ color, size }) => <History color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
