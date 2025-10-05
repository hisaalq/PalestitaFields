import { useState } from "react";
import { View, Text, FlatList, TextInput, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Constants from "expo-constants";
import OpenAI from "openai";
import { COLORS } from "../../src/theme/colors";

/** ---------- Configuration ---------- */
const getApiKey = () => {
  // Debug logging (remove in production)
  console.log('Constants.extra:', Constants.extra);
  console.log('Constants.expoConfig?.extra:', Constants.expoConfig?.extra);
  console.log('process.env.OPENAI_KEY:', process.env.OPENAI_KEY);
  
  // Try multiple sources for the API key
  if (Constants.extra?.OPENAI_KEY) {
    console.log('Using Constants.extra.OPENAI_KEY');
    return Constants.extra.OPENAI_KEY;
  }
  if (Constants.expoConfig?.extra?.OPENAI_KEY) {
    console.log('Using Constants.expoConfig.extra.OPENAI_KEY');
    return Constants.expoConfig.extra.OPENAI_KEY;
  }
  const envKey = process.env.OPENAI_KEY;
  console.log('Using env key:', envKey ? 'Found' : 'Not found');
  return envKey;
};

const getNasaKey = () => {
  if (Constants.extra?.NASA_KEY) return Constants.extra.NASA_KEY;
  if (Constants.expoConfig?.extra?.NASA_KEY) return Constants.expoConfig.extra.NASA_KEY;
  return process.env.NASA_KEY || "DEMO_KEY";
};

// Create OpenAI client only when needed
const createOpenAIClient = () => {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("API key not found");
  }
  return new OpenAI({
    apiKey: apiKey,
    dangerouslyAllowBrowser: true, // Expo client
  });
};

const NASA_KEY = getNasaKey();

/** ---------- Tool implementations (run on-device) ---------- */
// 1) ISS current position (Open Notify, no key)
async function tool_getISSNow() {
  const r = await fetch("http://api.open-notify.org/iss-now.json");
  const data = await r.json();
  return { position: data.iss_position, timestamp: data.timestamp };
}

// 2) NASA APOD (needs key)
async function tool_getAPOD(date?: string) {
  const url = `https://api.nasa.gov/planetary/apod?api_key=${NASA_KEY}${date ? `&date=${date}` : ""}`;
  const r = await fetch(url);
  const data = await r.json();
  return { title: data.title, explanation: data.explanation, url: data.url, date: data.date };
}

// 3) NASA Image Library search (needs key)
async function tool_searchNasaImages(query: string) {
  const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}`;
  const r = await fetch(url);
  const data = await r.json();
  const items = data.collection?.items?.slice(0, 5) || [];
  return { query, results: items.map((item: any) => ({ title: item.data?.[0]?.title, href: item.links?.[0]?.href })) };
}

/** ---------- OpenAI Tools Schema ---------- */
const tools = [
  {
    type: "function" as const,
    function: {
      name: "getISSNow",
      description: "Get current International Space Station position and timestamp",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "getAPOD",
      description: "Get NASA Astronomy Picture of the Day. Optionally specify a date (YYYY-MM-DD)",
      parameters: {
        type: "object",
        properties: { date: { type: "string", description: "Date in YYYY-MM-DD format (optional)" } },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "searchNasaImages",
      description: "Search NASA's image library for space, astronomy, or Earth images",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Search term (e.g., 'Mars rover', 'nebula', 'Earth')" } },
        required: ["query"],
      },
    },
  },
];

/** ---------- UI + chat orchestration ---------- */
type Msg = { id: string; role: "user" | "assistant"; content: string };

export default function ChatScreen() {
  const apiKey = getApiKey();
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      id: "intro",
      role: "assistant",
      content: apiKey 
        ? "Hi! I can use live NASA data. Try: \"Where is the ISS right now?\", \"APOD for today\", or \"Show Mars rover images.\""
        : "⚠️ Please configure your NASA OpenAI API key in the .env file to use the chat feature.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const send = async () => {
    if (!input.trim() || loading) return;
    
    // Check if API key is available
    if (!apiKey) {
      setMsgs((m) => [
        ...m,
        { id: `err-${Date.now()}`, role: "assistant", content: "❌ API key not configured. Please add your NASA OpenAI API key to the .env file." },
      ]);
      return;
    }

    const userMsg: Msg = { id: Date.now().toString(), role: "user", content: input.trim() };
    setMsgs((m) => [...m, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const openai = createOpenAIClient();
      // 1) First call — model may request tool(s)
      let first = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        tools,
        tool_choice: "auto",
        messages: [
          {
            role: "system",
            content:
              "You are a helpful assistant for a farming/space game. When appropriate, call the provided tools to fetch LIVE data from NASA/space endpoints, then explain clearly.",
          },
          ...msgs.map((m) => ({ role: m.role, content: m.content })),
          { role: "user", content: userMsg.content },
        ],
      });

      let assistantMsg = first.choices[0].message;

      // 2) If model requested tools, run them and ask for a follow-up
      if (assistantMsg.tool_calls && assistantMsg.tool_calls.length > 0) {
        const followups: any[] = [
          { role: "user", content: userMsg.content },
          { role: "assistant", content: assistantMsg.content || "", tool_calls: assistantMsg.tool_calls },
        ];

        for (const call of assistantMsg.tool_calls) {
          const name = call.type === "function" ? call.function.name : "";
          const args = call.type === "function" ? JSON.parse(call.function.arguments) : {};

          let result: any = null;
          if (name === "getISSNow") result = await tool_getISSNow();
          if (name === "getAPOD") result = await tool_getAPOD(args?.date);
          if (name === "searchNasaImages") result = await tool_searchNasaImages(args?.query);

          followups.push({
            role: "tool",
            tool_call_id: call.id,
            content: JSON.stringify(result),
          });
        }

        // 3) Ask model to compose the final answer using tool results
        const second = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [{ role: "system", content: "Compose a concise, helpful reply." }, ...followups],
        });
        assistantMsg = second.choices[0].message;
      }

      const reply = assistantMsg.content ?? "I couldn't produce a reply.";
      setMsgs((m) => [...m, { id: `a-${Date.now()}`, role: "assistant", content: reply }]);
    } catch (err: any) {
      setMsgs((m) => [
        ...m,
        { id: `err-${Date.now()}`, role: "assistant", content: `⚠️ ${err.message ?? "Request failed"}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={msgs}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.role === "user" ? styles.right : styles.left]}>
            <Text style={styles.bubbleText}>{item.content}</Text>
          </View>
        )}
      />
      <View style={styles.inputRow}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={apiKey ?  "Ask NASA about space and farming" : "Configure API key to start chatting…"}
          style={[styles.input, !apiKey && styles.disabledInput]}
          onSubmitEditing={send}
          returnKeyType="send"
          editable={!!apiKey}
        />
        <Pressable style={[styles.sendBtn, !apiKey && styles.disabledBtn]} onPress={send} disabled={loading || !apiKey}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "700" }}>Send</Text>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** ---------- Styles ---------- */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  bubble: { maxWidth: "80%", padding: 12, borderRadius: 14 },
  left: { alignSelf: "flex-start", backgroundColor: "#fff" },
  right: { alignSelf: "flex-end", backgroundColor: COLORS.cta },
  bubbleText: { color: COLORS.textDark },
  inputRow: { flexDirection: "row", gap: 8, padding: 12, borderTopWidth: 1, borderColor: "#eadfda", backgroundColor: "#fff" },
  input: { flex: 1, backgroundColor: "#f7f2ef", padding: 12, borderRadius: 12 },
  disabledInput: { backgroundColor: "#e0e0e0", color: "#999" },
  sendBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 16, borderRadius: 12, justifyContent: "center" },
  disabledBtn: { backgroundColor: "#ccc" },
});