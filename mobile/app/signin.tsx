import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui';
import { resetPassword, signIn, signUp } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

export default function SignIn() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const { refresh } = useSession();
  const [mode, setMode] = useState<'signin' | 'signup'>(params.mode === 'signup' ? 'signup' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [hidden, setHidden] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; good?: boolean } | null>(null);

  const submit = async () => {
    setMessage(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMessage({ text: 'Enter a valid email.' });
    if (mode === 'signup' && password.length < 8) return setMessage({ text: 'Use at least 8 characters for your password.' });
    if (!password) return setMessage({ text: 'Enter your password.' });
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signIn(email, password);
      } else {
        const session = await signUp(email, password, displayName);
        if (!session) {
          setBusy(false);
          return setMessage({ text: 'Check your inbox for a link to confirm your email, then sign in.', good: true });
        }
      }
      await refresh();
      router.back();
    } catch (error: any) {
      setMessage({ text: error?.status === 400 && mode === 'signin' ? 'Email or password is wrong.' : (error?.message || 'That didn’t work. Try again.') });
    }
    setBusy(false);
  };

  const forgot = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMessage({ text: 'Enter your email first.' });
    try { await resetPassword(email); } catch { /* same message either way */ }
    setMessage({ text: 'If that email has a Kete account, a reset link is on its way.', good: true });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityLabel="Close" onPress={() => router.back()} style={s.close}>
            <Ionicons name="close" size={24} color={colors.navy} />
          </Pressable>
          <View style={{ alignItems: 'center', marginBottom: 26 }}>
            <BrandLogo scale={1.4} />
            <Text style={s.title}>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</Text>
            <Text style={s.sub}>{mode === 'signin' ? 'Sign in to your Kete.' : 'Free. Takes a minute.'}</Text>
          </View>

          <View style={s.switch}>
            {(['signin', 'signup'] as const).map(m => (
              <Pressable key={m} onPress={() => { setMode(m); setMessage(null); }} style={[s.switchItem, mode === m && s.switchOn]}>
                <Text style={[s.switchText, mode === m && { color: colors.navy }]}>{m === 'signin' ? 'Sign in' : 'Sign up'}</Text>
              </Pressable>
            ))}
          </View>

          {mode === 'signup' ? (
            <Field icon="person-outline" placeholder="Your first name" value={displayName} onChangeText={setDisplayName} autoComplete="given-name" />
          ) : null}
          <Field icon="mail-outline" placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <View>
            <Field icon="lock-closed-outline" placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry={hidden} autoCapitalize="none" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} onSubmitEditing={submit} />
            <Pressable accessibilityLabel={hidden ? 'Show password' : 'Hide password'} onPress={() => setHidden(!hidden)} style={s.eye}>
              <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.muted} />
            </Pressable>
          </View>

          {message ? <Text style={[s.message, message.good && { color: colors.green }]}>{message.text}</Text> : null}

          <View style={{ marginTop: 10 }}>
            <Button label={mode === 'signin' ? 'Sign in' : 'Create account'} kind="navy" busy={busy} onPress={submit} />
          </View>
          {mode === 'signin' ? <Button label="Forgot password?" kind="ghost" onPress={forgot} /> : null}

          <View style={s.safe}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.green} />
            <Text style={s.safeText}>Kete never holds your money.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ icon, ...props }: { icon: keyof typeof Ionicons.glyphMap } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={s.field}>
      <Ionicons name={icon} size={20} color={colors.muted} />
      <TextInput placeholderTextColor="#98A2B3" style={s.input} {...props} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 24, paddingTop: 12 },
  close: { alignSelf: 'flex-end', width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '900', color: colors.navy, marginTop: 16 },
  sub: { fontSize: 15, color: colors.muted, marginTop: 4 },
  switch: { flexDirection: 'row', backgroundColor: '#ECE6DA', borderRadius: 14, padding: 4, marginBottom: 18 },
  switchItem: { flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  switchOn: { backgroundColor: '#fff' },
  switchText: { fontSize: 15, fontWeight: '800', color: colors.muted },
  field: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, height: 56, marginBottom: 12, borderWidth: 1, borderColor: colors.line },
  input: { flex: 1, fontSize: 16, color: colors.ink, marginLeft: 10, paddingRight: 36 },
  eye: { position: 'absolute', right: 12, top: 0, height: 56, justifyContent: 'center', paddingHorizontal: 6 },
  message: { color: colors.red, fontSize: 14, marginTop: 2, marginBottom: 4, fontWeight: '600' },
  safe: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 24 },
  safeText: { color: colors.muted, fontSize: 13 }
});
