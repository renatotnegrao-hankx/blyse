import 'package:flutter/material.dart';

import 'blyse_tokens.dart';

/// Tema Material 3 do BLYSE construído a partir dos tokens do Design System.
/// Magenta é cor de destaque; a base é branco e neutros.
abstract final class BlyseTheme {
  static ThemeData light() {
    const scheme = ColorScheme(
      brightness: Brightness.light,
      primary: BlyseColors.brandMagenta,
      onPrimary: BlyseColors.neutralWhite,
      primaryContainer: BlyseColors.brandTint,
      onPrimaryContainer: BlyseColors.brandWine,
      secondary: BlyseColors.brandWine,
      onSecondary: BlyseColors.neutralWhite,
      secondaryContainer: BlyseColors.brandTintStrong,
      onSecondaryContainer: BlyseColors.brandWine,
      tertiary: BlyseColors.brandPink,
      onTertiary: BlyseColors.neutralText,
      error: BlyseColors.feedbackDanger,
      onError: BlyseColors.neutralWhite,
      errorContainer: BlyseColors.feedbackDangerBg,
      onErrorContainer: BlyseColors.feedbackDanger,
      surface: BlyseColors.neutralSurface,
      onSurface: BlyseColors.neutralText,
      onSurfaceVariant: BlyseColors.neutralTextSecondary,
      surfaceContainerLowest: BlyseColors.neutralWhite,
      surfaceContainerLow: BlyseColors.neutralBg,
      surfaceContainer: BlyseColors.neutralBg,
      outline: BlyseColors.neutralBorderStrong,
      outlineVariant: BlyseColors.neutralBorder,
    );

    final radiusMd = BorderRadius.circular(BlyseRadius.md);
    const minSize = Size(BlyseLayout.touchTarget, BlyseLayout.touchTarget);

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      fontFamily: BlyseType.family,
      scaffoldBackgroundColor: BlyseColors.neutralBg,
      textTheme: const TextTheme(
        displaySmall: BlyseType.display,
        headlineSmall: BlyseType.h1,
        titleLarge: BlyseType.h2,
        titleMedium: BlyseType.h3,
        bodyLarge: BlyseType.body,
        bodyMedium: BlyseType.body,
        bodySmall: BlyseType.bodySm,
        labelLarge: BlyseType.label,
        labelSmall: BlyseType.caption,
      ).apply(bodyColor: BlyseColors.neutralText, displayColor: BlyseColors.neutralText),
      appBarTheme: const AppBarTheme(
        backgroundColor: BlyseColors.neutralBg,
        foregroundColor: BlyseColors.neutralText,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: BlyseType.h2,
      ),
      cardTheme: CardThemeData(
        color: BlyseColors.neutralSurface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BlyseRadius.lg),
          side: const BorderSide(color: BlyseColors.neutralBorder),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: minSize,
          padding: const EdgeInsets.symmetric(horizontal: BlyseSpace.s5),
          shape: RoundedRectangleBorder(borderRadius: radiusMd),
          textStyle: BlyseType.label.copyWith(fontSize: 15),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: minSize,
          foregroundColor: BlyseColors.brandMagenta,
          side: const BorderSide(color: BlyseColors.brandTintStrong),
          shape: RoundedRectangleBorder(borderRadius: radiusMd),
          textStyle: BlyseType.label.copyWith(fontSize: 15),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(minimumSize: minSize, foregroundColor: BlyseColors.brandMagenta, textStyle: BlyseType.label),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: BlyseColors.neutralWhite,
        contentPadding: const EdgeInsets.symmetric(horizontal: BlyseSpace.s3, vertical: BlyseSpace.s3),
        hintStyle: BlyseType.body.copyWith(color: BlyseColors.neutralGray),
        border: OutlineInputBorder(borderRadius: radiusMd, borderSide: const BorderSide(color: BlyseColors.neutralBorderStrong)),
        enabledBorder: OutlineInputBorder(borderRadius: radiusMd, borderSide: const BorderSide(color: BlyseColors.neutralBorderStrong)),
        focusedBorder: OutlineInputBorder(borderRadius: radiusMd, borderSide: const BorderSide(color: BlyseColors.brandMagenta, width: 1.5)),
        errorBorder: OutlineInputBorder(borderRadius: radiusMd, borderSide: const BorderSide(color: BlyseColors.feedbackDanger)),
        focusedErrorBorder: OutlineInputBorder(borderRadius: radiusMd, borderSide: const BorderSide(color: BlyseColors.feedbackDanger, width: 1.5)),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: BlyseColors.neutralWhite,
        selectedColor: BlyseColors.brandTint,
        side: const BorderSide(color: BlyseColors.neutralBorderStrong),
        shape: const StadiumBorder(),
        labelStyle: BlyseType.bodySm.copyWith(fontWeight: FontWeight.w500),
        checkmarkColor: BlyseColors.brandMagenta,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: BlyseColors.neutralWhite,
        indicatorColor: BlyseColors.brandTint,
        labelTextStyle: WidgetStateProperty.all(BlyseType.caption),
        iconTheme: WidgetStateProperty.resolveWith(
          (s) => IconThemeData(color: s.contains(WidgetState.selected) ? BlyseColors.brandMagenta : BlyseColors.neutralTextSecondary),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: radiusMd),
      ),
      dividerTheme: const DividerThemeData(color: BlyseColors.neutralBorder, space: 1),
    );
  }
}
