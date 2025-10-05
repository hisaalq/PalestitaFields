import { Tabs } from "expo-router";
import { Image, View, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "../../src/theme/colors";

const TabIcon = ({
  source,
  color,
  size,
  focused,
}: {
  source: any; color: string; size: number; focused: boolean;
}) => (
  <View style={{ alignItems: "center", justifyContent: "center" }}>
    <Image
      source={source}
      style={{
        width: size,
        height: size,
        opacity: focused ? 1 : 0.7,
      }}
      resizeMode="contain"
    />
  </View>
);

export default function RootLayout() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }} edges={['bottom']}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: COLORS.primary,
          tabBarInactiveTintColor: COLORS.muted,
          tabBarStyle: { 
            height: Platform.OS === 'android' ? 65 : 60, 
            paddingBottom: Platform.OS === 'android' ? 15 : 10, 
            paddingTop: Platform.OS === 'android' ? 15 : 10, 
            backgroundColor: COLORS.bg,
            borderTopWidth: 1,
            borderTopColor: COLORS.muted + '30', // 30% opacity
          },
        }}
      >
      <Tabs.Screen
        name="game"
        options={{
          title: "Palestia",
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              source={require("../../assets/icons/game.png")}
              color={color}
              size={24}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: "Chat",
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              source={require("../../assets/icons/chat.png")}
              color={color}
              size={24}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="satellite"
        options={{
          title: "Nasa",
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              source={require("../../assets/icons/satellite.png")}
              color={color}
              size={24}
              focused={focused}
            />
          ),
        }}
      />
      </Tabs>
    </SafeAreaView>
  );
}
