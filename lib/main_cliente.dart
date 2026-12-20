import 'app_base.dart';
import 'firebase_options.dart';
import 'cliente/cliente_app.dart';

/// Blyse — app grátis do cliente.
Future<void> main() => iniciarApp(firebase: DefaultFirebaseOptions.cliente, titulo: 'Blyse', home: const ClienteGate());
