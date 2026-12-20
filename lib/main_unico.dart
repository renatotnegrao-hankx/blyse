import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import 'admin_painel/painel_admin.dart';
import 'app_base.dart';
import 'cliente/cliente_app.dart';
import 'core/link_salao.dart';
import 'core/perfil.dart';
import 'core/util.dart' show auth, usersRef;
import 'core/widgets.dart' show Carregando;
import 'firebase_options.dart';
import 'pro/pro_app.dart';

/// Blyse — app único: abertura com o logo, depois o menu
/// Salão / Profissional / Cliente, e cada um entra na sua área.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await carregarPerfil();
  // Link de agendamento de um salão (…/app/?s=ID): entra como cliente e abre o salão.
  if (kIsWeb) {
    final s = idDoLinkSalao(Uri.base.toString());
    if (s.isNotEmpty) {
      salaoDoLinkPendente.value = s;
      perfilAtual.value = Perfil.cliente;
    }
  }
  await iniciarApp(
    firebase: kIsWeb ? DefaultFirebaseOptions.web : DefaultFirebaseOptions.pro,
    titulo: 'Blyse',
    // Área restrita do site (link no rodapé): blyse-1eb55.web.app/app/?admin=1 abre o painel do administrador
    home: kIsWeb && Uri.base.queryParameters['admin'] == '1' ? const PainelAdminGate() : const AppUnico(),
  );
}

class AppUnico extends StatefulWidget {
  const AppUnico({super.key});
  @override
  State<AppUnico> createState() => _AppUnicoState();
}

class _AppUnicoState extends State<AppUnico> {
  // no navegador a abertura é a do index.html (aparece na hora); aqui só no celular
  bool _abertura = !kIsWeb;

  @override
  Widget build(BuildContext context) {
    if (_abertura) return AberturaLogo(aoTerminar: () => setState(() => _abertura = false));
    return ValueListenableBuilder<Perfil?>(
      valueListenable: perfilAtual,
      builder: (context, perfil, _) => switch (perfil) {
        null => const _EntradaAutomatica(),
        Perfil.cliente => const ClienteGate(key: ValueKey('cliente'), appUnico: true),
        Perfil.barbeiro => const ProGate(key: ValueKey('barbeiro'), barbeiro: true, appUnico: true),
        Perfil.barbearia => const ProGate(key: ValueKey('barbearia'), appUnico: true),
      },
    );
  }
}


/// Sem perfil aberto: se já há uma conta logada (e a pessoa não pediu "Trocar perfil"), abre direto
/// o perfil escolhido no cadastro; senão, mostra a escolha Cliente / Profissional & Salão.
class _EntradaAutomatica extends StatelessWidget {
  const _EntradaAutomatica();

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: auth.authStateChanges(),
      builder: (context, s) {
        if (s.connectionState == ConnectionState.waiting) return const Carregando();
        final u = s.data;
        if (u == null || u.isAnonymous || escolhaManualPerfil) return const EscolhaPerfilPage();
        return FutureBuilder<DocumentSnapshot<Map<String, dynamic>>>(
          future: usersRef.doc(u.uid).get(),
          builder: (context, d) {
            if (d.hasError) return const EscolhaPerfilPage();
            if (!d.hasData) return const Carregando();
            final perfil = perfilDaConta(d.data!.data() ?? const {});
            if (perfil == null) return const EscolhaPerfilPage();
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (perfilAtual.value == null && !escolhaManualPerfil) escolherPerfil(perfil);
            });
            return const Carregando();
          },
        );
      },
    );
  }
}
