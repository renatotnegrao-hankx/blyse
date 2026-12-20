import 'package:flutter/foundation.dart' show kIsWeb;

import 'app_base.dart';
import 'firebase_options.dart';
import 'pro/pro_app.dart';

/// Blyse — app do salão (celular e computador, pelo navegador).
Future<void> main() => iniciarApp(
      firebase: kIsWeb ? DefaultFirebaseOptions.web : DefaultFirebaseOptions.pro,
      titulo: 'Blyse',
      home: const ProGate(),
    );
