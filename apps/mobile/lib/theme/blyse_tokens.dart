// GERADO AUTOMATICAMENTE por packages/design-tokens/build.mjs — não edite à mão.
// ignore_for_file: public_member_api_docs
import 'package:flutter/painting.dart';

/// Cores da marca e semânticas do BLYSE.
abstract final class BlyseColors {
  static const brandMagenta = Color(0xFFD00072);
  static const brandMagentaHover = Color(0xFFB80065);
  static const brandMagentaPressed = Color(0xFF9E0057);
  static const brandPink = Color(0xFFF34B9B);
  static const brandWine = Color(0xFF76003F);
  static const brandTint = Color(0xFFFDE8F2);
  static const brandTintStrong = Color(0xFFF9CFE3);
  static const neutralWhite = Color(0xFFFFFFFF);
  static const neutralBg = Color(0xFFF7F7F9);
  static const neutralSurface = Color(0xFFFFFFFF);
  static const neutralBorder = Color(0xFFE7E7EC);
  static const neutralBorderStrong = Color(0xFFD4D4DB);
  static const neutralGray = Color(0xFF777777);
  static const neutralTextSecondary = Color(0xFF6B6B72);
  static const neutralText = Color(0xFF1A1A1F);
  static const feedbackSuccess = Color(0xFF178048);
  static const feedbackSuccessBg = Color(0xFFE8F5EE);
  static const feedbackDanger = Color(0xFFC42531);
  static const feedbackDangerBg = Color(0xFFFDECEE);
  static const feedbackWarning = Color(0xFFB45309);
  static const feedbackWarningBg = Color(0xFFFEF3E2);
  static const feedbackInfo = Color(0xFF2457C5);
  static const feedbackInfoBg = Color(0xFFEAF0FC);
}

/// Raios de borda (px lógicos).
abstract final class BlyseRadius {
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 24;
  static const double pill = 999;
}

/// Escala de espaçamento (múltiplos de 4).
abstract final class BlyseSpace {
  static const double s1 = 4;
  static const double s2 = 8;
  static const double s3 = 12;
  static const double s4 = 16;
  static const double s5 = 20;
  static const double s6 = 24;
  static const double s8 = 32;
  static const double s10 = 40;
  static const double s12 = 48;
  static const double s16 = 64;
}

/// Tipografia.
abstract final class BlyseType {
  static const family = 'Plus Jakarta Sans';
  static const display = TextStyle(fontFamily: family, fontSize: 32, height: 1.2500, fontWeight: FontWeight.w800);
  static const h1 = TextStyle(fontFamily: family, fontSize: 24, height: 1.3333, fontWeight: FontWeight.w700);
  static const h2 = TextStyle(fontFamily: family, fontSize: 20, height: 1.4000, fontWeight: FontWeight.w700);
  static const h3 = TextStyle(fontFamily: family, fontSize: 17, height: 1.4118, fontWeight: FontWeight.w600);
  static const body = TextStyle(fontFamily: family, fontSize: 15, height: 1.4667, fontWeight: FontWeight.w400);
  static const bodySm = TextStyle(fontFamily: family, fontSize: 13, height: 1.3846, fontWeight: FontWeight.w400);
  static const label = TextStyle(fontFamily: family, fontSize: 13, height: 1.2308, fontWeight: FontWeight.w600);
  static const caption = TextStyle(fontFamily: family, fontSize: 12, height: 1.3333, fontWeight: FontWeight.w500);
}

/// Durações de animação (ms).
abstract final class BlyseMotion {
  static const fast = Duration(milliseconds: 120);
  static const base = Duration(milliseconds: 200);
  static const slow = Duration(milliseconds: 320);
}

/// Medidas de layout.
abstract final class BlyseLayout {
  static const double sidebar = 248;
  static const double sidebarCollapsed = 72;
  static const double contentMax = 1280;
  static const double touchTarget = 44;
}
