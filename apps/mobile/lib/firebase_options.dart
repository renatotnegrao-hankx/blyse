// ARQUIVO PROVISÓRIO — substitua rodando, na pasta apps/mobile:
//   dart pub global activate flutterfire_cli
//   flutterfire configure --project=<id-do-projeto-firebase> --platforms=android,ios
// O comando gera este arquivo com as chaves reais de Android e iOS.
import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;

class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform => throw UnsupportedError(
        'Firebase ainda não configurado: rode "flutterfire configure" em apps/mobile.',
      );
}
