import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme";
import { Sparkles, Send, Bot, Loader2 } from "lucide-react-native";
import { sendAssistantMessage } from "../services/api";

export const AssistantScreen: React.FC = () => {
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState<Array<{ sender: "ai" | "user"; text: string }>>([
    {
      sender: "ai",
      text: "Hi! I'm your AI travel companion. Ask me where to go, when to visit, what to pack, or anything about planning your next trip.",
    },
  ]);
  const scrollViewRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  const scrollToBottom = () => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isThinking]);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => {
        setTimeout(scrollToBottom, 100);
      }
    );
    return () => {
      showSub.remove();
    };
  }, []);

  const suggestions = [
    "Where should you go?",
    "Best beaches in Southeast Asia",
    "Packing list for 5 days in Tokyo",
  ];

  const handleSend = async (textToSend?: string) => {
    const query = textToSend || input;
    if (!query.trim() || isThinking) return;

    const userMsg = { sender: "user" as const, text: query.trim() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setIsThinking(true);

    try {
      const reply = await sendAssistantMessage(query.trim());
      setIsThinking(false);

      // Real-time AI typewriter streaming effect
      const words = reply.split(" ");
      let currentText = "";
      setMessages([...updated, { sender: "ai" as const, text: "" }]);

      for (let i = 0; i < words.length; i++) {
        currentText += (i === 0 ? "" : " ") + words[i];
        const nextText = currentText;
        setMessages((prev) => {
          const lastIdx = prev.length - 1;
          if (lastIdx < 0 || prev[lastIdx].sender !== "ai") return prev;
          const copy = [...prev];
          copy[lastIdx] = { sender: "ai", text: nextText };
          return copy;
        });
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    } catch (err) {
      setIsThinking(false);
      setMessages([
        ...updated,
        {
          sender: "ai" as const,
          text: "I'm having a little trouble connecting right now, but feel free to check out our Trip Planner to create a full custom itinerary!",
        },
      ]);
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
        style={styles.container}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <View style={styles.botIconContainer}>
              <Bot size={20} color="#FFFFFF" />
            </View>
            <View style={{ marginLeft: 10 }}>
              <Text style={styles.headerTitle}>Assistant</Text>
              <Text style={styles.headerSubtitle}>Your AI travel companion</Text>
            </View>
          </View>
        </View>

        {/* Message Thread */}
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesScrollView}
          contentContainerStyle={styles.messagesContainer}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((msg, index) => (
            <View
              key={index}
              style={[
                styles.messageBubble,
                msg.sender === "user" ? styles.userBubble : styles.aiBubble,
              ]}
            >
              {msg.sender === "ai" ? (
                <View style={styles.aiBadge}>
                  <Sparkles size={12} color={theme.colors.primary} />
                  <Text style={styles.aiBadgeText}>AI Assistant</Text>
                </View>
              ) : null}
              <Text
                style={[
                  styles.messageText,
                  msg.sender === "user" ? styles.userMessageText : styles.aiMessageText,
                ]}
              >
                {msg.text}
              </Text>
            </View>
          ))}

          {isThinking && (
            <View style={[styles.messageBubble, styles.aiBubble, { flexDirection: "row", alignItems: "center" }]}>
              <Sparkles size={14} color={theme.colors.primary} />
              <Text style={[styles.aiMessageText, { marginLeft: 8, fontStyle: "italic", color: theme.colors.textSecondary }]}>
                Thinking...
              </Text>
            </View>
          )}

          {/* Quick Suggestions */}
          {messages.length === 1 && (
            <View style={styles.suggestionsContainer}>
              {suggestions.map((sug, i) => (
                <TouchableOpacity
                  key={i}
                  style={styles.suggestionChip}
                  onPress={() => handleSend(sug)}
                >
                  <Text style={styles.suggestionText}>{sug}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>

        {/* Input Bar */}
        <View style={styles.inputContainer}>
          <TextInput
            placeholder="Ask me anything about travel..."
            placeholderTextColor={theme.colors.textMuted}
            value={input}
            onChangeText={setInput}
            style={styles.textInput}
            onSubmitEditing={() => handleSend()}
            onFocus={() => {
              setTimeout(scrollToBottom, 150);
            }}
          />
          <TouchableOpacity
            style={[styles.sendButton, !input.trim() && styles.sendButtonDisabled]}
            disabled={!input.trim()}
            onPress={() => handleSend()}
          >
            <Send size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  botIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...theme.typography.title3,
    color: theme.colors.textPrimary,
  },
  headerSubtitle: {
    ...theme.typography.micro,
    color: theme.colors.textSecondary,
  },
  messagesScrollView: {
    flex: 1,
  },
  messagesContainer: {
    padding: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    flexGrow: 1,
  },
  messageBubble: {
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    marginBottom: theme.spacing.md,
    maxWidth: "85%",
  },
  aiBubble: {
    backgroundColor: theme.colors.surface,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  userBubble: {
    backgroundColor: theme.colors.primary,
    alignSelf: "flex-end",
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  aiBadgeText: {
    ...theme.typography.micro,
    color: theme.colors.primary,
    fontWeight: "700",
    marginLeft: 4,
  },
  messageText: {
    ...theme.typography.body,
  },
  aiMessageText: {
    color: theme.colors.textPrimary,
  },
  userMessageText: {
    color: "#FFFFFF",
  },
  suggestionsContainer: {
    marginTop: theme.spacing.sm,
  },
  suggestionChip: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 8,
    alignSelf: "flex-start",
  },
  suggestionText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: "600",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing.md,
    paddingVertical: Platform.OS === "ios" ? 10 : 8,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  textInput: {
    flex: 1,
    backgroundColor: theme.colors.surfaceSecondary,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === "ios" ? 12 : 8,
    borderRadius: theme.borderRadius.full,
    ...theme.typography.body,
    color: theme.colors.textPrimary,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  sendButtonDisabled: {
    backgroundColor: theme.colors.border,
  },
});
