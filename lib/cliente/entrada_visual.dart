// Entrada do Blyse no estilo do modelo: abertura magenta com o logo,
// tela de boas-vindas (Entrar / Criar conta) e o destaque "Cuide de você no Blyse".
import 'dart:async';

import 'package:flutter/material.dart';

import '../core/config.dart';

const _gradAbertura = [Color(0xFFE21B83), Color(0xFFB0005C), Color(0xFF6E003A)];

/// Abertura: fundo magenta, logo, "Beleza, Estética e Bem-estar" e barra de carregamento.
class AberturaBlyse extends StatelessWidget {
  final Duration duracao;
  const AberturaBlyse({super.key, this.duracao = const Duration(milliseconds: 1200)});

  @override
  Widget build(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    final logo = (w * .42).clamp(140.0, 220.0);
    final semAnimacao = MediaQuery.of(context).disableAnimations;
    return Scaffold(
      body: Container(
        width: double.infinity,
        decoration: const BoxDecoration(
          gradient: LinearGradient(colors: _gradAbertura, begin: Alignment.topLeft, end: Alignment.bottomRight),
        ),
        child: Stack(children: [
          // ondas claras no fundo
          Positioned(left: -80, bottom: -60, child: _bolha(260, .10)),
          Positioned(right: -70, top: -50, child: _bolha(220, .08)),
          Positioned(right: -40, bottom: 120, child: _bolha(120, .06)),
          Center(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Container(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(logo * .22),
                  boxShadow: const [BoxShadow(color: Color(0x55000000), blurRadius: 30, offset: Offset(0, 12))],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(logo * .22),
                  child: Image.asset('assets/logo_vertical_claro.png', width: logo, height: logo, fit: BoxFit.cover, semanticLabel: 'Blyse'),
                ),
              ),
              const SizedBox(height: 26),
              const Text('Beleza, Estética\ne Bem-estar',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.white, fontSize: 21, height: 1.3, fontWeight: FontWeight.w600)),
              const SizedBox(height: 34),
              ClipRRect(
                borderRadius: BorderRadius.circular(4),
                child: SizedBox(
                  width: 92,
                  height: 6,
                  child: TweenAnimationBuilder<double>(
                    tween: Tween(begin: semAnimacao ? 1 : .08, end: 1),
                    duration: semAnimacao ? Duration.zero : duracao,
                    builder: (_, v, __) => LinearProgressIndicator(
                      value: v,
                      backgroundColor: Colors.white.withValues(alpha: .28),
                      valueColor: const AlwaysStoppedAnimation(Colors.white),
                    ),
                  ),
                ),
              ),
            ]),
          ),
        ]),
      ),
    );
  }

  Widget _bolha(double d, double a) => Container(
        width: d,
        height: d,
        decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: a)),
      );
}

/// Boas-vindas antes de entrar: logo, ilustração, "Entrar", "Criar conta" e o atalho para salões.
class BoasVindasPage extends StatelessWidget {
  final VoidCallback aoEntrar;
  final VoidCallback aoCriar;
  final VoidCallback? aoTenhoSalao;
  const BoasVindasPage({super.key, required this.aoEntrar, required this.aoCriar, this.aoTenhoSalao});

  @override
  Widget build(BuildContext context) {
    final h = MediaQuery.sizeOf(context).height;
    final ilustracao = (h * .34).clamp(170.0, 300.0);
    return Scaffold(
      body: Container(
        decoration: BoxDecoration(gradient: LinearGradient(colors: gradMarca, begin: Alignment.topCenter, end: Alignment.bottomCenter)),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Center(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(28),
                      child: Image.asset('assets/logo_vertical.png', width: 128, height: 128, fit: BoxFit.cover, semanticLabel: 'Blyse'),
                    ),
                  ),
                  const SizedBox(height: 22),
                  Text('Bem-vindo ao Blyse!',
                      textAlign: TextAlign.center, style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: textoApp)),
                  const SizedBox(height: 10),
                  Text('Agende seus serviços de beleza, estética e bem-estar de forma rápida e segura.',
                      textAlign: TextAlign.center, style: TextStyle(fontSize: 15.5, height: 1.4, color: textoMedio)),
                  const SizedBox(height: 14),
                  Center(
                    child: Container(
                      height: ilustracao,
                      width: ilustracao * .8,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(ilustracao * .5),
                        boxShadow: [BoxShadow(color: dourado.withValues(alpha: .22), blurRadius: 28, offset: const Offset(0, 12))],
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: const FotoCapa(),
                    ),
                  ),
                  const SizedBox(height: 18),
                  FilledButton(
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(52),
                      shape: const StadiumBorder(),
                      textStyle: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
                    ),
                    onPressed: aoEntrar,
                    child: const Text('Entrar'),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(52),
                      shape: const StadiumBorder(),
                      backgroundColor: superficie,
                      foregroundColor: textoApp,
                      side: BorderSide(color: linhaCor),
                      textStyle: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
                    ),
                    onPressed: aoCriar,
                    child: const Text('Criar conta'),
                  ),
                  if (aoTenhoSalao != null) ...[
                    const SizedBox(height: 8),
                    TextButton(
                      onPressed: aoTenhoSalao,
                      child: Text('Tem um salão? Teste grátis por 30 dias',
                          style: TextStyle(color: douradoTexto, fontWeight: FontWeight.w700, fontSize: 14.5)),
                    ),
                  ],
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Porta de entrada sem login: boas-vindas e, ao tocar, a tela de entrar/criar conta.
/// [login] recebe se é cadastro, o cartão já escolhido e como voltar às boas-vindas.
class PortaEntrada extends StatefulWidget {
  final Widget Function(bool cadastro, String? tipo, VoidCallback voltar) login;
  final bool mostrarSalao;
  const PortaEntrada({super.key, required this.login, this.mostrarSalao = true});
  @override
  State<PortaEntrada> createState() => _PortaEntradaState();
}

class _PortaEntradaState extends State<PortaEntrada> {
  ({bool cadastro, String? tipo})? _escolha;

  void _voltar() => setState(() => _escolha = null);

  @override
  Widget build(BuildContext context) {
    final e = _escolha;
    if (e == null) {
      return BoasVindasPage(
        aoEntrar: () => setState(() => _escolha = (cadastro: false, tipo: null)),
        aoCriar: () => setState(() => _escolha = (cadastro: true, tipo: null)),
        aoTenhoSalao: widget.mostrarSalao ? () => setState(() => _escolha = (cadastro: true, tipo: 'estabelecimento')) : null,
      );
    }
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (feito, _) {
        if (!feito) _voltar();
      },
      child: KeyedSubtree(key: ValueKey('${e.cadastro}${e.tipo}'), child: widget.login(e.cadastro, e.tipo, _voltar)),
    );
  }
}

/// Destaque "Cuide de você no Blyse" do início da cliente.
class DestaqueBlyse extends StatelessWidget {
  const DestaqueBlyse({super.key});
  @override
  Widget build(BuildContext context) => Container(
        height: 300,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(24),
          gradient: const LinearGradient(colors: [Color(0xFFFFE6F1), Color(0xFFFBC4DC)], begin: Alignment.topLeft, end: Alignment.bottomRight),
        ),
        child: Stack(children: [
          Positioned(
            right: 0,
            bottom: 0,
            top: 0,
            width: 210,
            child: ShaderMask(
              // a foto entra suavemente a partir do texto
              shaderCallback: (r) => const LinearGradient(colors: [Colors.transparent, Colors.black], stops: [0, .35]).createShader(r),
              blendMode: BlendMode.dstIn,
              child: const FotoCapa(inicial: 1),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 20, 160, 20),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
              Text('Cuide de você\nno Blyse', style: TextStyle(fontSize: 28, height: 1.1, fontWeight: FontWeight.w900, color: dourado)),
              const SizedBox(height: 10),
              const Text('Beleza, estética e bem-estar em um só lugar.', style: TextStyle(fontSize: 14.5, height: 1.35, color: Color(0xFF5B4A55))),
            ]),
          ),
        ]),
      );
}

/// Fotos da capa (modelos geradas com IA: 3 loiras, 3 negras e 2 morenas), trocando suavemente a cada 4 segundos.
const fotosCapa = [
  'assets/entrada/capa_1.jpg',
  'assets/entrada/capa_2.jpg',
  'assets/entrada/capa_3.jpg',
  'assets/entrada/capa_4.jpg',
  'assets/entrada/capa_5.jpg',
  'assets/entrada/capa_6.jpg',
  'assets/entrada/capa_7.jpg',
  'assets/entrada/capa_8.jpg',
];

class FotoCapa extends StatefulWidget {
  final int inicial;
  const FotoCapa({super.key, this.inicial = 0});
  @override
  State<FotoCapa> createState() => _FotoCapaState();
}

class _FotoCapaState extends State<FotoCapa> {
  late int _i = widget.inicial % fotosCapa.length;
  Timer? _timer;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Com "reduzir movimento" ligado, a foto fica parada.
    _timer?.cancel();
    if (!MediaQuery.of(context).disableAnimations) {
      _timer = Timer.periodic(const Duration(seconds: 4), (_) {
        if (mounted) setState(() => _i = (_i + 1) % fotosCapa.length);
      });
    }
    for (final f in fotosCapa) {
      precacheImage(AssetImage(f), context);
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedSwitcher(
        duration: const Duration(milliseconds: 700),
        child: Image.asset(
          fotosCapa[_i],
          key: ValueKey(_i),
          fit: BoxFit.cover,
          alignment: Alignment.topCenter,
          width: double.infinity,
          height: double.infinity,
          excludeFromSemantics: true,
          gaplessPlayback: true,
        ),
      );
}
