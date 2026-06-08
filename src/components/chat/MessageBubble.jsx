import { View, Text, StyleSheet } from 'react-native';

export default function MessageBubble({ text, isOwn }) {
  return (
    <View style={[styles.container, isOwn ? styles.own : styles.other]}>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 10,
    borderRadius: 16,
    marginVertical: 4,
    maxWidth: '80%',
  },
  own: {
    alignSelf: 'flex-end',
    backgroundColor: '#DCF8C6',
  },
  other: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
  },
  text: {
    fontSize: 16,
  },
});

