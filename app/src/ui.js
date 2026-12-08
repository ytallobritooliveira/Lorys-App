import React from "react";
import { Text, View, TextInput, Pressable, StyleSheet } from "react-native";
export const cor = {
  ink: "#182d50",
  muted: "#526279",
  blue: "#164b98",
  pink: "#a91e60",
  border: "#cfd9e5",
  paper: "#f5f6f9",
  rose: "#fce4ee",
};
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: cor.paper },
  body: {
    padding: 16,
    gap: 14,
    maxWidth: 760,
    width: "100%",
    alignSelf: "center",
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    color: cor.ink,
    letterSpacing: -1.2,
  },
  h2: { fontSize: 20, fontWeight: "700", color: cor.ink },
  text: { fontSize: 16, color: cor.ink },
  muted: { fontSize: 14, color: cor.muted, lineHeight: 20 },
  card: {
    padding: 16,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: cor.border,
    borderRadius: 16,
    gap: 10,
  },
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  between: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  label: { fontSize: 14, fontWeight: "600", color: cor.ink },
  input: {
    borderWidth: 1,
    borderColor: "#9cabc0",
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    backgroundColor: "white",
    color: cor.ink,
    fontSize: 16,
  },
  btn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: cor.border,
    minHeight: 44,
    justifyContent: "center",
  },
  primary: { backgroundColor: cor.blue, borderColor: cor.blue },
  btnText: {
    fontSize: 15,
    fontWeight: "700",
    color: cor.blue,
    textAlign: "center",
  },
  nav: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderColor: cor.border,
    padding: 8,
    gap: 8,
  },
});
export function Botao({
  text,
  accessibilityLabel = text,
  onPress,
  primary = false,
  danger = false,
  disabled = false,
  style,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        primary && s.primary,
        { opacity: disabled ? 0.5 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      <Text
        style={[
          s.btnText,
          { color: primary ? "white" : danger ? cor.pink : cor.blue },
        ]}
      >
        {text}
      </Text>
    </Pressable>
  );
}
export function Campo({
  label,
  value,
  set,
  keyboardType,
  secureTextEntry,
  multiline,
  placeholder,
  autoCapitalize,
  editable = true,
}) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={set}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        editable={editable}
        placeholder={placeholder}
        placeholderTextColor="#68778d"
        autoCapitalize={autoCapitalize || "sentences"}
        multiline={multiline}
        style={[
          s.input,
          multiline && { minHeight: 76, textAlignVertical: "top" },
        ]}
      />
    </View>
  );
}
export function Opcoes({ label, lista, value, set }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.row}>
        {lista.map(([v, n]) => (
          <Botao
            key={String(v)}
            text={n}
            primary={value === v}
            onPress={() => set(v)}
          />
        ))}
      </View>
    </View>
  );
}
export function Aviso({ text }) {
  if (!text) return null;
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        color: "#852042",
        backgroundColor: "#fce8ef",
        padding: 12,
        borderRadius: 9,
      }}
    >
      {text}
    </Text>
  );
}
export function Situacao({ status }) {
  const cores = {
    pendente: ["#fff1d1", "#795219"],
    confirmado: ["#dff4eb", "#15593e"],
    cancelado: ["#efe6ea", "#7a3855"],
  };
  const [bg, fg] = cores[status];
  return (
    <Text
      style={{
        alignSelf: "flex-start",
        color: fg,
        backgroundColor: bg,
        fontWeight: "700",
        fontSize: 13,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 12,
      }}
    >
      {status}
    </Text>
  );
}
