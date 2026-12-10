import { useRouter } from 'expo-router';
import React, { useId, useState } from 'react';
import { ActivityIndicator, type AccessibilityState, Image, type ImageStyle, Pressable, RefreshControl, ScrollView, Text, TextInput, type TextInputProps, type TextStyle, View, type ViewStyle } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, icons, type IconName } from './icons';
import { fonts } from '../lib/fonts';
import { useTheme } from '../lib/theme-context';
import {
  colors,
  layout,
  radius,
  sectionPalettes,
  spacing,
  touchTarget,
  type AppSection,
} from '../lib/theme';

const logoLight = require('../assets/forge-logo.png');
const logoDark = require('../assets/forge-logo-dark.png');

/** Header logo fits the 56px plate from the reference. */
export const LOGO_SIZE = { width: 52, height: 52 } as const;

/** The splash art uses the larger standalone mark from the reference. */
export const SPLASH_LOGO_SIZE = { width: 69, height: 70 } as const;

export function ForgeLogo({ style }: { style?: ImageStyle }) {
  const { mode } = useTheme();
  return (
    <Image
      key={mode}
      source={mode === 'dark' ? logoDark : logoLight}
      style={[styles.logo, style]}
      resizeMode="contain"
      accessibilityLabel="Forge logo"
    />
  );
}

/** Prices, counters and measurements use the mono face from the handoff. */
export const tabularFigures: TextStyle = {
  fontFamily: fonts.mono,
  fontVariant: ['tabular-nums'],
};

/* ------------------------------------------------------------------ layout */

export function Screen({
  children,
  style,
  edges = ['top', 'left', 'right'],
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
}) {
  const { palette } = useTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: palette.bg }, style]} edges={edges}>
      {children}
    </SafeAreaView>
  );
}

export function ScreenScroll({
  children,
  refreshing,
  onRefresh,
  contentStyle,
}: {
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: ViewStyle;
}) {
  const { palette } = useTheme();
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, contentStyle]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={palette.accent}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
    </Screen>
  );
}

export function Row({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Spacer({ height = spacing.md }: { height?: number }) {
  return <View style={{ height }} />;
}

export function Divider({ tone = 'subtle' }: { tone?: 'subtle' | 'border' }) {
  return <View style={[styles.divider, tone === 'border' && styles.dividerBorder]} />;
}

/* ------------------------------------------------------------------ header */

export function AppHeader({
  back = false,
}: {
  back?: boolean;
  /** Kept for existing call sites; every header now uses one shared layout. */
  compact?: boolean;
  /** Kept for existing call sites; section identity lives in the page content. */
  section?: AppSection;
}) {
  const router = useRouter();
  const { palette } = useTheme();
  return (
    <View style={[styles.header, { borderBottomColor: palette.border }]}>
      <View style={styles.headerSide}>
        {back ? (
          <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        ) : null}
      </View>
      <View style={styles.logoPlate}>
        <ForgeLogo />
      </View>
      <View style={styles.headerSide} />
    </View>
  );
}

export function BackButton({ onPress }: { onPress?: () => void }) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Go back"
      accessibilityHint="Returns to the previous screen"
      onPress={onPress}
      hitSlop={spacing.sm}
      style={({ pressed }) => [styles.back, pressed && styles.pressed]}
    >
      <Icon name={icons.chevronBack} size={24} color={palette.text} />
    </Pressable>
  );
}

/* -------------------------------------------------------------------- type */

export function HeroTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.heroTitle}>{children}</Text>;
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.pageTitle}>{children}</Text>;
}

/** Alias kept for older screens. */
export function H1({ children }: { children: React.ReactNode }) {
  return <Text style={styles.pageTitle}>{children}</Text>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

/** Alias kept for older screens. */
export function H2({ children }: { children: React.ReactNode }) {
  return <Text style={styles.cardTitle}>{children}</Text>;
}

export function CardTitle({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[styles.cardTitle, style]}>{children}</Text>;
}

export function Subtitle({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[styles.subtitle, style]}>{children}</Text>;
}

export function Body({
  children,
  muted,
  style,
}: {
  children: React.ReactNode;
  muted?: boolean;
  style?: object;
}) {
  return <Text style={[styles.body, muted && styles.muted, style]}>{children}</Text>;
}

export function Caption({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[styles.caption, style]}>{children}</Text>;
}

export function Label({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
}

export function LinkText({
  children,
  onPress,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.linkTarget, pressed && styles.pressed]}
    >
      <Text style={styles.link}>{children}</Text>
    </Pressable>
  );
}

/* ------------------------------------------------------------------- cards */

type CardVariant = 'outline' | 'soft' | 'plain';

export function Card({
  children,
  style,
  onPress,
  variant = 'outline',
  accessibilityLabel,
  accessibilityState,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  variant?: CardVariant;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
}) {
  const cardStyle = [
    styles.card,
    variant === 'soft' && styles.cardSoft,
    variant === 'plain' && styles.cardPlain,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
        style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={cardStyle}>{children}</View>;
}

/** A section-tinted hero used to make dashboards feel distinct. */
export function SectionHero({
  section,
  title,
  subtitle,
  action,
}: {
  section: AppSection;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  const palette = sectionPalettes[section];
  return (
    <View
      style={[
        styles.sectionHero,
        { backgroundColor: palette.soft, borderColor: palette.border },
      ]}
    >
      <View style={styles.sectionHeroCopy}>
        {title ? (
          <Text style={[styles.sectionHeroTitle, { color: palette.ink }]}>{title}</Text>
        ) : null}
        {subtitle ? (
          <Text style={[styles.sectionHeroSubtitle, { color: colors.muted }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action ? <View style={styles.sectionHeroAction}>{action}</View> : null}
    </View>
  );
}

/** The soft blue form container used by the auth screens. */
export function Panel({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

/* ----------------------------------------------------------------- buttons */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  size,
  labelSize,
  loading,
  disabled,
  style,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  labelSize?: 'md' | 'sm';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
}) {
  const isDisabled = disabled || loading;
  const resolvedSize = size ?? (variant === 'secondary' || variant === 'ghost' ? 'sm' : 'md');
  const small = resolvedSize === 'sm';
  const smallLabel = (labelSize ?? resolvedSize) === 'sm';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        small ? styles.buttonSm : styles.buttonMd,
        buttonStyles[variant],
        style,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' || variant === 'danger' ? colors.onAccent : colors.link} />
      ) : (
        <Text style={[styles.buttonText, smallLabel ? styles.buttonTextSm : styles.buttonTextMd, buttonTextStyles[variant]]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ inputs */

export function TextField({
  label,
  hint,
  icon,
  ...props
}: TextInputProps & { label?: string; hint?: string; icon?: IconName }) {
  const [hidden, setHidden] = useState(Boolean(props.secureTextEntry));
  const isSecure = Boolean(props.secureTextEntry);
  const labelId = useId();
  const constrainedInput =
    isSecure ||
    props.keyboardType === 'email-address' ||
    props.keyboardType === 'number-pad' ||
    props.keyboardType === 'decimal-pad' ||
    props.keyboardType === 'numeric';

  return (
    <View style={styles.field}>
      {label ? <Text nativeID={labelId} style={styles.fieldLabel}>{label}</Text> : null}
      <View style={[styles.input, props.multiline && styles.inputMultiline]}>
        {icon ? <Icon name={icon} size={20} color={colors.muted} /> : null}
        <TextInput
          placeholderTextColor={colors.muted}
          {...props}
          accessibilityLabel={props.accessibilityLabel ?? label ?? props.placeholder}
          accessibilityHint={props.accessibilityHint ?? hint}
          accessibilityLabelledBy={label ? props.nativeID ?? labelId : undefined}
          autoCorrect={props.autoCorrect ?? (constrainedInput ? false : undefined)}
          autoCapitalize={
            props.autoCapitalize ?? (isSecure ? 'none' : undefined)
          }
          secureTextEntry={isSecure ? hidden : undefined}
          style={[styles.inputText, props.multiline && styles.inputTextMultiline, props.style]}
        />
        {isSecure ? (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'} onPress={() => setHidden((v) => !v)} hitSlop={spacing.md}>
            <Icon name={hidden ? icons.eyeOff : icons.eye} size={20} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** Filled field used on the Become a provider screen (soft background, floating label). */
export function FilledField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: TextInputProps['keyboardType'];
}) {
  const labelId = useId();
  const constrainedInput =
    keyboardType === 'number-pad' ||
    keyboardType === 'decimal-pad' ||
    keyboardType === 'numeric' ||
    /email|password|url|link/i.test(label);

  return (
    <View style={styles.filled}>
      <Text nativeID={labelId} style={styles.filledLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={keyboardType}
        accessibilityLabel={label}
        accessibilityLabelledBy={labelId}
        autoCorrect={!constrainedInput}
        autoCapitalize={constrainedInput ? 'none' : undefined}
        style={styles.filledInput}
      />
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active ? styles.chipActive : styles.chipIdle, pressed && styles.pressed]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function Toggle({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      hitSlop={10}
      style={[styles.toggle, value ? styles.toggleOn : styles.toggleOff, disabled && styles.disabled]}
    >
      <View style={[styles.knob, value ? styles.knobOn : styles.knobOff]} />
    </Pressable>
  );
}

export function Radio({
  selected,
  onPress,
  accessibilityLabel,
}: {
  selected: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const visual = selected ? (
    <>
      <View style={styles.radioFill} />
      <View style={styles.radioDot} />
    </>
  ) : (
    <View style={styles.radioEmpty} />
  );

  // Inside a labelled row the parent owns the interaction; render only the
  // visual so screen readers do not find a second, unnamed radio control.
  if (!onPress) {
    return <View style={styles.radio}>{visual}</View>;
  }

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={12}
      style={styles.radio}
    >
      {visual}
    </Pressable>
  );
}

/* --------------------------------------------------------------- data bits */

type StatusTone = 'active' | 'queued' | 'done' | 'info' | 'danger';

/* These are resolved during render, not at module load, so a theme flip can
 * never leave a badge or status dot holding the previous palette's colour. */
function dotColor(tone: StatusTone): string {
  switch (tone) {
    case 'active':
      return colors.printing;
    case 'queued':
      return colors.queued;
    case 'done':
      return colors.success;
    case 'info':
      return colors.link;
    case 'danger':
      return colors.danger;
  }
}

export function StatusPill({ label, tone = 'active' }: { label: string; tone?: StatusTone }) {
  return (
    <View style={[styles.status, tone === 'done' && styles.statusSuccess]}>
      <View style={[styles.statusDot, { backgroundColor: dotColor(tone) }]} />
      <Text style={[styles.statusText, tone === 'done' && styles.statusTextSuccess]}>{label}</Text>
    </View>
  );
}

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

function badgeBackground(tone: BadgeTone): ViewStyle {
  switch (tone) {
    case 'success':
      return { backgroundColor: colors.successSurface };
    case 'danger':
      return { backgroundColor: colors.dangerSoft };
    default:
      return { backgroundColor: colors.surfaceSubtle };
  }
}

function badgeTextColor(tone: BadgeTone): string {
  switch (tone) {
    case 'success':
      return colors.success;
    case 'danger':
      return colors.danger;
    case 'info':
      return colors.link;
    default:
      return colors.muted;
  }
}

export function Badge({
  label,
  tone = 'neutral',
  accent,
}: {
  label: string;
  tone?: BadgeTone;
  accent?: string;
}) {
  return (
    <View style={[styles.badge, badgeBackground(tone)]}>
      <Text style={[styles.badgeText, { color: accent ?? badgeTextColor(tone) }]}>
        {label}
      </Text>
    </View>
  );
}

export function ProgressBar({
  value,
  height = 10,
  accent,
}: {
  value: number;
  height?: number;
  accent?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Build progress: ${clamped}%`}
      accessibilityValue={{ min: 0, max: 100, now: clamped, text: `${clamped}%` }}
      style={[styles.progressTrack, { height }]}
    >
      <View
        style={[
          styles.progressFill,
          { width: `${clamped}%` },
          accent ? { backgroundColor: accent } : null,
        ]}
      />
    </View>
  );
}

export function SettingRow({
  icon,
  title,
  detail,
  onPress,
  danger = false,
  accent,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  onPress?: () => void;
  danger?: boolean;
  accent?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={detail}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      hitSlop={spacing.xs}
      style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
    >
      <View style={[styles.iconWell, danger && styles.iconWellDanger]}>
        <Icon name={icon} size={18} color={danger ? colors.danger : accent ?? colors.link} />
      </View>
      <View style={styles.settingCopy}>
        <Text style={[styles.settingTitle, danger && { color: colors.danger }]}>{title}</Text>
        {detail ? <Text style={styles.settingDetail}>{detail}</Text> : null}
      </View>
      {danger ? null : <Icon name={icons.chevronRight} size={16} color={colors.muted} />}
    </Pressable>
  );
}

/** Settings row whose trailing control is a switch instead of navigation. */
export function SettingSwitchRow({
  icon,
  title,
  detail,
  value,
  onValueChange,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.iconWell}>
        <Icon name={icon} size={18} color={colors.link} />
      </View>
      <View style={styles.settingCopy}>
        <Text style={styles.settingTitle}>{title}</Text>
        {detail ? <Text style={styles.settingDetail}>{detail}</Text> : null}
      </View>
      <Toggle
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={title}
      />
    </View>
  );
}

/* ------------------------------------------------------- Figma primitives */

/** Uppercase mono label used for specifications and section eyebrows. */
export function SpecLabel({ children }: { children: React.ReactNode }) {
  return <Text style={styles.specLabel}>{children}</Text>;
}

/** Mono text for dimensions, prices, rates and order numbers. */
export function MonoText({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: object;
}) {
  return <Text style={[styles.monoText, style]}>{children}</Text>;
}

/** Reusable estimate / summary row. Values stay aligned via tabular figures. */
export function EstimateRow({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <View style={styles.estimateRow}>
      <Text style={emphasis ? styles.estimateLabelStrong : styles.estimateLabel}>
        {label}
      </Text>
      <Text style={emphasis ? styles.estimateValueStrong : styles.estimateValue}>
        {value}
      </Text>
    </View>
  );
}

/** Timeline step used by order tracking and provider job screens. */
export function TimelineItem({
  title,
  detail,
  state = 'upcoming',
  last = false,
}: {
  title: string;
  detail?: string;
  state?: 'done' | 'current' | 'upcoming';
  last?: boolean;
}) {
  const color =
    state === 'done' ? colors.success : state === 'current' ? colors.accent : colors.border;
  return (
    <View style={styles.timelineItem}>
      <View style={styles.timelineRail}>
        <View style={[styles.timelineDot, { backgroundColor: color }]}>
          {state === 'done' ? <Icon name={icons.check} size={12} color={colors.onAccent} /> : null}
        </View>
        {!last ? <View style={[styles.timelineLine, state === 'done' && styles.timelineLineDone]} /> : null}
      </View>
      <View style={styles.timelineCopy}>
        <Text style={[styles.timelineTitle, state !== 'upcoming' && styles.timelineTitleActive]}>
          {title}
        </Text>
        {detail ? <Text style={styles.timelineDetail}>{detail}</Text> : null}
      </View>
    </View>
  );
}

export type BottomNavKey = 'discover' | 'nearby' | 'upload' | 'orders' | 'profile';

const bottomNavItems: { key: BottomNavKey; label: string; icon: IconName }[] = [
  { key: 'discover', label: 'Discover', icon: icons.home },
  { key: 'nearby', label: 'Nearby', icon: icons.search },
  { key: 'upload', label: 'Upload', icon: icons.plus },
  { key: 'orders', label: 'Orders', icon: icons.orders },
  { key: 'profile', label: 'Profile', icon: icons.profile },
];

/** Five-slot navigation from the Figma customer frames. */
export function BottomNavigation({
  active,
  onPress,
}: {
  active: BottomNavKey;
  onPress: (key: BottomNavKey) => void;
}) {
  return (
    <View style={styles.bottomNav}>
      {bottomNavItems.map((item) => {
        const focused = item.key === active;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: focused }}
            onPress={() => onPress(item.key)}
            style={styles.bottomNavItem}
          >
            <Icon name={item.icon} size={20} color={focused ? colors.accent : colors.muted} />
            <Text style={[styles.bottomNavLabel, focused && styles.bottomNavLabelActive]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Neutral grey avatar with initials, used by customer and provider profiles. */
export function ForgeAvatar({ initials, size = 52 }: { initials: string; size?: number }) {
  const fontSize = size <= 40 ? 15 : size === 52 ? 18 : Math.max(14, size * 0.34);
  return (
    <View style={[styles.avatar, styles.avatarGrey, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.avatarInitials, { fontSize }]}>{initials}</Text>
    </View>
  );
}

export function Banner({ message, tone = 'danger' }: { message: string; tone?: BadgeTone }) {
  return (
    <View
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={[styles.banner, badgeBackground(tone)]}
    >
      <Text style={[styles.bannerText, { color: badgeTextColor(tone) }]}>{message}</Text>
    </View>
  );
}

export function LoadingView({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.caption}>{label}</Text>
    </View>
  );
}

export function ErrorView({
  message,
  onRetry,
  title = 'Unable to load this screen',
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <View style={styles.center} accessibilityRole="alert">
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={[styles.body, styles.muted, styles.centerText]}>{message}</Text>
      {onRetry ? <Button title="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

export function EmptyView({
  title,
  message,
  action,
}: {
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.center}>
      <Text style={styles.cardTitle}>{title}</Text>
      {message ? <Text style={[styles.body, styles.muted, styles.centerText]}>{message}</Text> : null}
      {action}
    </View>
  );
}

/* ------------------------------------------------------------------ styles */

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },

  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  divider: { height: 1, backgroundColor: colors.surfaceSubtle },
  dividerBorder: { height: 1, backgroundColor: colors.border },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },

  header: {
    height: layout.headerHeight,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerSide: { width: touchTarget, alignItems: 'flex-start' },
  logoPlate: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: LOGO_SIZE,
  logoDark: { tintColor: colors.tertiary },
  back: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },

  heroTitle: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 36, color: colors.text },
  pageTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: colors.text },
  sectionTitle: { fontFamily: fonts.display, fontSize: 17, lineHeight: 22, color: colors.text },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  muted: { color: colors.muted },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18.2, color: colors.text },
  link: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.link, textAlign: 'center' },
  linkTarget: { minHeight: touchTarget, justifyContent: 'center', alignItems: 'center' },
  centerText: { textAlign: 'center' },

  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
    gap: 10,
  },
  cardSoft: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardPlain: { borderWidth: 0, padding: 0 },

  panel: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 18,
    gap: 14,
  },

  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  buttonMd: { minHeight: 48, paddingHorizontal: 20 },
  buttonSm: { minHeight: 40, paddingHorizontal: 12 },
  buttonText: { textAlign: 'center' },
  buttonTextMd: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  buttonTextSm: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },

  field: { gap: 6 },
  fieldLabel: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.text },
  input: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  inputMultiline: { height: undefined, minHeight: 96, alignItems: 'flex-start', paddingVertical: 12 },
  inputText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.text, padding: 0 },
  inputTextMultiline: { minHeight: 72, textAlignVertical: 'top' },
  hint: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted },

  filled: { backgroundColor: colors.surfaceSubtle, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  filledLabel: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, color: colors.muted },
  filledInput: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.text, padding: 0 },

  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  chipIdle: { backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 17, color: colors.muted },
  chipTextActive: { color: colors.onAccent },

  toggle: { width: 44, height: 26, borderRadius: radius.pill, padding: 2, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.accent, alignItems: 'flex-end' },
  toggleOff: { backgroundColor: colors.track, alignItems: 'flex-start' },
  knob: { width: 22, height: 22, borderRadius: radius.pill, backgroundColor: colors.onAccent },
  knobOn: {},
  knobOff: {},

  radio: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  radioFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.pill, backgroundColor: colors.accent },
  radioDot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.onAccent },
  radioEmpty: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },

  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    alignSelf: 'flex-start',
  },
  statusDot: { width: 8, height: 8, borderRadius: radius.pill },
  statusText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.text },
  statusSuccess: { backgroundColor: colors.successSurface, borderColor: colors.success },
  statusTextSuccess: { color: colors.success },

  badge: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.border,
  },
  badgeText: { fontFamily: fonts.monoBold, fontSize: 11, lineHeight: 15, ...tabularFigures },

  progressTrack: { borderRadius: radius.pill, backgroundColor: colors.track, overflow: 'hidden', width: '100%' },
  progressFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.accent },

  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  iconWell: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWellDanger: { backgroundColor: colors.dangerSoft },
  settingCopy: { flex: 1, gap: 2 },
  settingTitle: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 18, color: colors.text },
  settingDetail: { fontFamily: fonts.regular, fontSize: 11.5, lineHeight: 16, color: colors.muted },

  banner: { borderRadius: radius.md, paddingVertical: 11, paddingHorizontal: 12 },
  bannerText: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17 },

  specLabel: {
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.8,
    color: colors.muted,
  },
  monoText: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 18, color: colors.text },
  estimateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  estimateLabel: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  estimateValue: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 18, color: colors.text },
  estimateLabelStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  estimateValueStrong: { fontFamily: fonts.monoBold, fontSize: 18, lineHeight: 23, color: colors.accent },

  timelineItem: { flexDirection: 'row', gap: 12 },
  timelineRail: { width: 18, alignItems: 'center' },
  timelineDot: { width: 18, height: 18, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  timelineLine: { width: 2, flex: 1, minHeight: 20, backgroundColor: colors.border },
  timelineLineDone: { backgroundColor: colors.success },
  timelineCopy: { flex: 1, paddingBottom: 12, gap: 2 },
  timelineTitle: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 18, color: colors.muted },
  timelineTitleActive: { fontFamily: fonts.semibold, color: colors.text },
  timelineDetail: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, color: colors.accent },

  bottomNav: {
    flexDirection: 'row',
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 6,
  },
  bottomNavItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 52 },
  bottomNavLabel: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 13, color: colors.muted },
  bottomNavLabelActive: { fontFamily: fonts.semibold, color: colors.accent },

  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarGrey: { backgroundColor: colors.muted },
  avatarInitials: { fontFamily: fonts.displayBold, color: colors.onAccent },

  sectionHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  sectionHeroCopy: { flex: 1, gap: 3 },
  sectionHeroTitle: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 23 },
  sectionHeroSubtitle: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17 },
  sectionHeroAction: { alignItems: 'flex-end' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
});

const buttonStyles = StyleSheet.create<Record<ButtonVariant, ViewStyle>>({
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.surfaceSubtle },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
  danger: { backgroundColor: colors.danger },
});

const buttonTextStyles = StyleSheet.create<Record<ButtonVariant, { color: string }>>({
  primary: { color: colors.onAccent },
  secondary: { color: colors.link },
  ghost: { color: colors.text },
  danger: { color: colors.onAccent },
});
