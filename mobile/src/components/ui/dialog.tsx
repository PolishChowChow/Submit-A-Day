import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet } from 'react-native';
import { H4 } from 'tamagui';

import { ChunkyCard } from './chunky';

type DialogProps = {
  open: boolean;
  /** Called for every "dismiss": backdrop tap, Android back, Escape on web. */
  onClose: () => void;
  title: string;
  /** Body and buttons. */
  children: ReactNode;
};

/**
 * Centered modal card over a dimmed backdrop (React Native `Modal`: iOS, Android and web).
 * Put the actions (Cancel / confirm) in `children`; to block dismissing (e.g. while a request
 * runs), make `onClose` a no-op.
 */
export function Dialog({ open, onClose, title, children }: DialogProps) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Tapping outside the card dismisses. Hidden from screen readers: they use Cancel. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          testID="dialog-backdrop"
          accessible={false}
          importantForAccessibility="no"
        />
        <ChunkyCard
          role="dialog"
          aria-modal
          aria-label={title}
          width="100%"
          maxWidth={480}
          alignSelf="center"
          borderRadius={24}
          depth={6}
        >
          <H4>{title}</H4>
          {children}
        </ChunkyCard>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
    // Deep indigo rather than black: keeps the playful palette behind the card.
    backgroundColor: 'rgba(20, 24, 51, 0.6)',
  },
});
