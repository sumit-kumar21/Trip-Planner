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
  Animated,
  Modal,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "../theme";
import { Send, Bot, Trash2 } from "lucide-react-native";
import { useAuth } from "../services/authContext";
import {
  AssistantMessageItem,
  deleteAssistantMessages,
  getAssistantMessages,
  streamAssistantMessage,
} from "../services/api";

const WELCOME_MESSAGE: AssistantMessageItem = {
  sender: "ai",
  text: "Hi! I'm your AI travel companion. Ask me where to go, when to visit, what to pack, or anything about planning your next trip.",
};

function splitChunkIntoTokens(chunk: string): string[] {
  const parts = chunk.match(/\S+\s*|\s+/g);
  return parts && parts.length > 0 ? parts : [chunk];
}

const TypingDots: React.FC = () => {
  const dot1 = useRef(new Animated.Value(0.35)).current;
  const dot2 = useRef(new Animated.Value(0.35)).current;
  const dot3 = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const createPulse = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.35,
            duration: 300,
            useNativeDriver: true,
          }),
          Animated.delay(360 - delay),
        ])
      );

    const a1 = createPulse(dot1, 0);
    const a2 = createPulse(dot2, 160);
    const a3 = createPulse(dot3, 320);

    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

  return (
    <View style={styles.typingDotsRow}>
      <Animated.View style={[styles.typingDot, { opacity: dot1 }]} />
      <Animated.View style={[styles.typingDot, { opacity: dot2 }]} />
      <Animated.View style={[styles.typingDot, { opacity: dot3 }]} />
    </View>
  );
};

export const AssistantScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteSheetVisible, setIsDeleteSheetVisible] = useState(false);
  const [messages, setMessages] = useState<AssistantMessageItem[]>([WELCOME_MESSAGE]);

  const scrollViewRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const cancelStreamRef = useRef<(() => void) | null>(null);
  const tokenQueueRef = useRef<string[]>([]);
  const streamDoneRef = useRef(false);
  const drainTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scrollToBottom = (animated = false) => {
    scrollViewRef.current?.scrollToEnd({ animated });
  };

  const stopDrainTimer = () => {
    if (drainTimerRef.current) {
      clearInterval(drainTimerRef.current);
      drainTimerRef.current = null;
    }
  };

  // Load persisted messages for current user
  useEffect(() => {
    let isMounted = true;

    const loadHistory = async () => {
      if (!user?.sessionId) {
        setMessages([WELCOME_MESSAGE]);
        setIsLoadingHistory(false);
        return;
      }

      setIsLoadingHistory(true);
      try {
        const saved = await getAssistantMessages(user.sessionId);
        if (isMounted) {
          setMessages([WELCOME_MESSAGE, ...saved]);
        }
      } finally {
        if (isMounted) {
          setIsLoadingHistory(false);
        }
      }
    };

    loadHistory();
    return () => {
      isMounted = false;
    };
  }, [user?.sessionId]);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => {
        setTimeout(() => scrollToBottom(true), 100);
      }
    );
    return () => {
      showSub.remove();
      cancelStreamRef.current?.();
      cancelStreamRef.current = null;
      stopDrainTimer();
    };
  }, []);

  const startDrainLoop = () => {
    if (drainTimerRef.current) return;
    drainTimerRef.current = setInterval(() => {
      if (tokenQueueRef.current.length > 0) {
        // Release 1-2 words per tick for smooth chunk-by-chunk appearance
        const nextSlice = tokenQueueRef.current.splice(0, 2).join("");
        setMessages((prev) => {
          const lastIdx = prev.length - 1;
          if (lastIdx < 0 || prev[lastIdx].sender !== "ai") return prev;
          const next = [...prev];
          next[lastIdx] = {
            ...next[lastIdx],
            text: next[lastIdx].text + nextSlice,
          };
          return next;
        });
        return;
      }

      if (streamDoneRef.current) {
        stopDrainTimer();
        setIsStreaming(false);
      }
    }, 28);
  };

  const handleSend = (textToSend?: string) => {
    const query = (textToSend || input).trim();
    if (!query || isStreaming || isDeleting) return;

    cancelStreamRef.current?.();
    stopDrainTimer();
    tokenQueueRef.current = [];
    streamDoneRef.current = false;

    setInput("");
    setIsStreaming(true);
    setMessages((prev) => [
      ...prev,
      { sender: "user", text: query },
      { sender: "ai", text: "" },
    ]);

    requestAnimationFrame(() => {
      scrollToBottom(true);
    });

    cancelStreamRef.current = streamAssistantMessage(
      query,
      {
        onChunk: (chunk) => {
          tokenQueueRef.current.push(...splitChunkIntoTokens(chunk));
          startDrainLoop();
        },
        onComplete: () => {
          cancelStreamRef.current = null;
          streamDoneRef.current = true;
          if (tokenQueueRef.current.length === 0) {
            stopDrainTimer();
            setIsStreaming(false);
          } else {
            startDrainLoop();
          }
        },
        onError: () => {
          cancelStreamRef.current = null;
          streamDoneRef.current = true;
          if (tokenQueueRef.current.length === 0) {
            stopDrainTimer();
            setIsStreaming(false);
          }
        },
      },
      user?.sessionId
    );
  };

  const handleDeleteMessages = async () => {
    if (isDeleting || isStreaming) return;
    setIsDeleting(true);
    try {
      if (user?.sessionId) {
        const ok = await deleteAssistantMessages(user.sessionId);
        if (!ok) {
          Alert.alert("Delete Failed", "Could not delete chat messages. Please try again.");
          return;
        }
      }
      setMessages([WELCOME_MESSAGE]);
    } finally {
      setIsDeleting(false);
    }
  };

  const hasSavedHistory = messages.length > 1;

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
            <View style={styles.headerTextGroup}>
              <Text style={styles.headerTitle}>Assistant</Text>
              <Text style={styles.headerSubtitle}>Your AI travel companion</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.deleteHeaderButton,
              (!hasSavedHistory || isStreaming || isDeleting) && styles.deleteHeaderButtonDisabled,
            ]}
            disabled={!hasSavedHistory || isStreaming || isDeleting}
            onPress={() => setIsDeleteSheetVisible(true)}
            activeOpacity={0.75}
          >
            {isDeleting ? (
              <ActivityIndicator size="small" color={theme.colors.error} />
            ) : (
              <Trash2
                size={19}
                color={hasSavedHistory ? theme.colors.error : theme.colors.textMuted}
              />
            )}
          </TouchableOpacity>
        </View>

        {/* Message Thread */}
        {isLoadingHistory ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
          </View>
        ) : (
          <ScrollView
            ref={scrollViewRef}
            style={styles.messagesScrollView}
            contentContainerStyle={styles.messagesContainer}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => scrollToBottom(false)}
          >
            {messages.map((msg, index) => {
              const isTypingPlaceholder =
                isStreaming && index === messages.length - 1 && msg.sender === "ai" && msg.text === "";

              if (isTypingPlaceholder) {
                return (
                  <View key={index} style={styles.typingBubble}>
                    <TypingDots />
                  </View>
                );
              }

              return (
                <View
                  key={msg.id || index}
                  style={[
                    styles.messageBubble,
                    msg.sender === "user" ? styles.userBubble : styles.aiBubble,
                  ]}
                >
                  <Text
                    style={[
                      styles.messageText,
                      msg.sender === "user" ? styles.userMessageText : styles.aiMessageText,
                    ]}
                  >
                    {msg.text}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
        )}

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
              setTimeout(() => scrollToBottom(true), 150);
            }}
          />
          <TouchableOpacity
            style={[
              styles.sendButton,
              (!input.trim() || isStreaming || isDeleting) && styles.sendButtonDisabled,
            ]}
            disabled={!input.trim() || isStreaming || isDeleting}
            onPress={() => handleSend()}
          >
            <Send size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Delete Chat Confirmation Action Sheet */}
      <Modal
        visible={isDeleteSheetVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsDeleteSheetVisible(false)}
      >
        <TouchableOpacity
          style={styles.sheetBackdrop}
          activeOpacity={1}
          onPress={() => setIsDeleteSheetVisible(false)}
        >
          <View style={[styles.sheetContainer, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetCard}>
              <Text style={styles.sheetTitle}>
                Delete all chat messages? This action cannot be undone.
              </Text>
              <TouchableOpacity
                style={styles.sheetOption}
                activeOpacity={0.75}
                onPress={() => {
                  setIsDeleteSheetVisible(false);
                  handleDeleteMessages();
                }}
              >
                <Trash2 size={19} color={theme.colors.error} />
                <Text style={styles.sheetConfirmText}>Delete Messages</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.sheetCancelBtn}
              activeOpacity={0.85}
              onPress={() => setIsDeleteSheetVisible(false)}
            >
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
    backgroundColor: "#FFFFFF",
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerTextGroup: {
    marginLeft: 10,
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
  deleteHeaderButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteHeaderButtonDisabled: {
    backgroundColor: "#F8FAFC",
    opacity: 0.55,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  messagesScrollView: {
    flex: 1,
  },
  messagesContainer: {
    padding: theme.spacing.lg,
    paddingBottom: 24,
    flexGrow: 1,
  },
  messageBubble: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    marginBottom: 12,
    maxWidth: "85%",
  },
  aiBubble: {
    backgroundColor: "#F1F5F9",
    alignSelf: "flex-start",
  },
  userBubble: {
    backgroundColor: "#3B82F6",
    alignSelf: "flex-end",
  },
  typingBubble: {
    backgroundColor: "#F1F5F9",
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 20,
    marginBottom: 12,
  },
  typingDotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  typingDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#9CA3AF",
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
  },
  aiMessageText: {
    color: "#1F2937",
  },
  userMessageText: {
    color: "#FFFFFF",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing.md,
    paddingVertical: Platform.OS === "ios" ? 10 : 8,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  textInput: {
    flex: 1,
    backgroundColor: "#F1F5F9",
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
    backgroundColor: "#3B82F6",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  sendButtonDisabled: {
    backgroundColor: theme.colors.border,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "flex-end",
  },
  sheetContainer: {
    paddingHorizontal: theme.spacing.lg,
    gap: 10,
  },
  sheetCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    overflow: "hidden",
  },
  sheetTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.colors.textSecondary,
    textAlign: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  sheetOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    gap: 10,
  },
  sheetConfirmText: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.error,
  },
  sheetCancelBtn: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
  },
  sheetCancelText: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.textPrimary,
  },
});
