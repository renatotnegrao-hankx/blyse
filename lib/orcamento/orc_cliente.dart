// Orçamento Inteligente — jornada da cliente "FAÇA SEU ORÇAMENTO" (8 etapas) e o Simulador Visual de Cabelo.
// O app só coleta as escolhas; o valor é calculado no servidor com a tabela do salão.
import 'dart:convert';
import 'dart:typed_data';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../core/config.dart';
import '../core/util.dart';
import '../core/widgets.dart';
import 'orc_base.dart';
import 'orc_resultado.dart';

/// Botões "Faça seu orçamento" e "Meus orçamentos" no início do app da cliente (só se o salão ativou).
class BotaoOrcamento extends StatelessWidget {
  final String uid;
  const BotaoOrcamento({super.key, required this.uid});
  @override
  Widget build(BuildContext context) {
    final bid = barbeariaId;
    if (bid.isEmpty) return const SizedBox.shrink();
    return StreamBuilder<OrcConfig>(
      stream: orcConfig(bid),
      builder: (c, s) {
        if (s.data?.ativo != true) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Row(children: [
            Expanded(
              child: FilledButton.tonalIcon(
                onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => FacaOrcamentoPage(bid: bid, uid: uid))),
                icon: const Icon(Icons.auto_awesome),
                label: const Text('FAÇA SEU ORÇAMENTO'),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.outlined(
              tooltip: 'Meus orçamentos',
              onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => MeusOrcamentosPage(bid: bid, uid: uid))),
              icon: const Icon(Icons.request_quote_outlined),
            ),
          ]),
        );
      },
    );
  }
}

/// Banner do orçamento inteligente no início da cliente. Aparece quando algum salão da cliente
/// oferece o orçamento on-line; ao tocar, abre os salões e profissionais que configuraram o orçamento.
class OrcamentoNoInicio extends StatefulWidget {
  final String uid;
  final List<({String id, String nome})> saloes;
  const OrcamentoNoInicio({super.key, required this.uid, required this.saloes});
  @override
  State<OrcamentoNoInicio> createState() => _OrcamentoNoInicioState();
}

class _OrcamentoNoInicioState extends State<OrcamentoNoInicio> {
  // um stream por salão, guardado para não piscar a cada atualização do início
  final _configs = <String, Stream<OrcConfig>>{};
  final _ativos = <String>{};

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        // escuta a configuração de cada salão (não desenha nada; só marca quem oferece o orçamento)
        for (final b in widget.saloes)
          StreamBuilder<OrcConfig>(
            stream: _configs.putIfAbsent(b.id, () => orcConfig(b.id)),
            builder: (c, s) {
              final ativo = s.data?.ativo == true;
              if (ativo != _ativos.contains(b.id)) {
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (mounted) setState(() => ativo ? _ativos.add(b.id) : _ativos.remove(b.id));
                });
              }
              return const SizedBox.shrink();
            },
          ),
        if (_ativos.isNotEmpty)
          BannerOrcamento(
            onTap: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => OrcamentoSaloesPage(uid: widget.uid, saloes: widget.saloes.where((b) => _ativos.contains(b.id)).toList()),
              ),
            ),
          ),
      ]);
}

/// Banner "Orçamento inteligente": fotos dos tipos de cabelo e a chamada.
class BannerOrcamento extends StatelessWidget {
  final VoidCallback onTap;
  const BannerOrcamento({super.key, required this.onTap});
  @override
  Widget build(BuildContext context) {
    const texturas = ['liso', 'ondulado', 'cacheado', 'crespo'];
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: Semantics(
        button: true,
        label: 'Orçamento inteligente: descubra o valor do seu serviço',
        excludeSemantics: true,
        child: Material(
          borderRadius: BorderRadius.circular(22),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Ink(
              padding: const EdgeInsets.fromLTRB(18, 18, 14, 18),
              decoration: BoxDecoration(gradient: LinearGradient(colors: [dourado, corSecundaria], begin: Alignment.topLeft, end: Alignment.bottomRight)),
              child: Row(children: [
                const Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Icon(Icons.auto_awesome, color: Colors.white, size: 20),
                      SizedBox(width: 6),
                      Flexible(child: Text('Orçamento inteligente', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 18))),
                    ]),
                    SizedBox(height: 6),
                    Text('Mostre seu cabelo e descubra o valor do serviço. Receba por e-mail e agende.',
                        style: TextStyle(color: Colors.white, fontSize: 13.5, height: 1.3)),
                    SizedBox(height: 10),
                    Text('FAÇA SEU ORÇAMENTO  ›', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 13.5)),
                  ]),
                ),
                const SizedBox(width: 8),
                SizedBox(
                  width: 92,
                  height: 92,
                  child: Stack(children: [
                    for (final (i, t) in texturas.indexed)
                      Positioned(
                        left: (i % 2) * 40.0,
                        top: (i ~/ 2) * 40.0,
                        child: Container(
                          width: 50,
                          height: 50,
                          decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2)),
                          child: ClipOval(child: Image.asset('assets/orc/textura_$t.jpg', fit: BoxFit.cover, alignment: Alignment.topCenter)),
                        ),
                      ),
                  ]),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// Salões e profissionais que oferecem o orçamento inteligente, com os valores configurados.
class OrcamentoSaloesPage extends StatelessWidget {
  final String uid;
  final List<({String id, String nome})> saloes;
  const OrcamentoSaloesPage({super.key, required this.uid, required this.saloes});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Orçamento inteligente')),
        body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 24), children: [
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 720),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('Escolha o salão ou a profissional. Você recebe o valor na hora, pode receber por e-mail e já agendar.',
                    style: TextStyle(color: textoSuave, fontSize: 14)),
                for (final b in saloes) _SalaoOrcamento(uid: uid, bid: b.id, nome: b.nome),
              ]),
            ),
          ),
        ]),
      );
}

class _SalaoOrcamento extends StatelessWidget {
  final String uid, bid, nome;
  const _SalaoOrcamento({required this.uid, required this.bid, required this.nome});

  void _abrir(BuildContext context, [String prof = '']) =>
      Navigator.push(context, MaterialPageRoute(builder: (_) => FacaOrcamentoPage(bid: bid, uid: uid, profissionalId: prof)));

  @override
  Widget build(BuildContext context) => FutureBuilder<List<QuerySnapshot<Map<String, dynamic>>>>(
        future: Future.wait([orcCol(bid, 'servicos').get(), orcCol(bid, 'profissionais').orderBy('nome').get()]),
        builder: (c, s) {
          final servicos = (s.data?[0].docs ?? <Doc>[])
              .where((d) => d.data()['ativo'] != false && mapa(d.data()['orcamento'])['online'] == true)
              .toList()
            ..sort((x, y) => str(x.data()['nome']).compareTo(str(y.data()['nome'])));
          final profs = (s.data?[1].docs ?? <Doc>[]).where((d) => d.data()['ativo'] != false).toList();
          return Card(
            margin: const EdgeInsets.only(top: 14),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: BorderSide(color: linhaCor)),
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Row(children: [
                  Icon(Icons.storefront_outlined, color: dourado),
                  const SizedBox(width: 8),
                  Expanded(child: Text(nome, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: textoApp))),
                ]),
                if (!s.hasData)
                  const Padding(padding: EdgeInsets.all(12), child: Center(child: CircularProgressIndicator()))
                else ...[
                  for (final d in servicos.take(6))
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Row(children: [
                        Expanded(child: Text(str(d.data()['nome']), style: TextStyle(color: textoApp))),
                        Text(precoOrcamento(d.data()), style: TextStyle(fontWeight: FontWeight.w900, color: douradoTexto)),
                      ]),
                    ),
                  if (servicos.length > 6)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text('e mais ${servicos.length - 6} serviço(s)', style: TextStyle(color: textoSuave, fontSize: 12.5)),
                    ),
                  if (profs.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Text('Fazer com a profissional:', style: TextStyle(fontWeight: FontWeight.w700, color: textoMedio, fontSize: 13)),
                    const SizedBox(height: 6),
                    Wrap(spacing: 8, runSpacing: 8, children: [
                      for (final p in profs)
                        ActionChip(
                          avatar: CircleAvatar(
                            backgroundColor: dourado,
                            child: Text(str(p.data()['nome']).isEmpty ? '?' : str(p.data()['nome'])[0].toUpperCase(),
                                style: const TextStyle(color: Colors.white, fontSize: 12)),
                          ),
                          label: Text(str(p.data()['nome'])),
                          onPressed: () => _abrir(context, p.id),
                        ),
                    ]),
                  ],
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48), shape: const StadiumBorder()),
                    onPressed: () => _abrir(context),
                    icon: const Icon(Icons.auto_awesome),
                    label: const Text('FAÇA SEU ORÇAMENTO'),
                  ),
                  TextButton.icon(
                    onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => MeusOrcamentosPage(bid: bid, uid: uid))),
                    icon: const Icon(Icons.request_quote_outlined),
                    label: const Text('Meus orçamentos neste salão'),
                  ),
                ],
              ]),
            ),
          );
        },
      );
}

class _Dados {
  final List<Doc> servicos, profs, modelos, adicionais;
  const _Dados(this.servicos, this.profs, this.modelos, this.adicionais);
}

class FacaOrcamentoPage extends StatefulWidget {
  final String bid, uid;
  /// Profissional já escolhida (vindo da lista de salões e profissionais).
  final String profissionalId;
  const FacaOrcamentoPage({super.key, required this.bid, required this.uid, this.profissionalId = ''});
  @override
  State<FacaOrcamentoPage> createState() => _FacaOrcamentoPageState();
}

class _FacaOrcamentoPageState extends State<FacaOrcamentoPage> {
  late final Future<_Dados> _dados = Future.wait([
    orcCol(widget.bid, 'servicos').get(),
    orcCol(widget.bid, 'profissionais').orderBy('nome').get(),
    orcCol(widget.bid, 'orc_modelos').get(),
    orcCol(widget.bid, 'orc_adicionais').get(),
  ]).then((r) => _Dados(
        r[0].docs.where((d) => d.data()['ativo'] != false && mapa(d.data()['orcamento'])['online'] == true).toList()
          ..sort((a, b) => str(a.data()['nome']).compareTo(str(b.data()['nome']))),
        r[1].docs.where((d) => d.data()['ativo'] != false).toList(),
        r[2].docs.where((d) => d.data()['ativo'] != false).toList(),
        r[3].docs.where((d) => d.data()['ativo'] != false && d.data()['aplicacao'] == 'cliente').toList(),
      ));

  int _passo = 0;
  late String _prof = widget.profissionalId;
  final List<String> _sel = [];
  final Map<String, dynamic> _carac = {};
  final Map<String, String> _quimica = {};
  final List<(String, Uint8List)> _fotos = [];
  final Map<String, int> _adic = {};
  final _desejado = TextEditingController();
  final _obs = TextEditingController();
  String _categoria = '';
  bool _enviando = false;

  Map<String, dynamic> _o(Doc s) => mapa(s.data()['orcamento']);

  List<Doc> _escolhidos(_Dados d) => [for (final id in _sel) ...d.servicos.where((s) => s.id == id)];

  /// Características pedidas pelos serviços escolhidos (critérios da tabela + as marcadas para perguntar).
  List<Carac> _pedidas(_Dados d, List<Carac> caracs) {
    final chaves = <String>{};
    for (final s in _escolhidos(d)) {
      chaves.addAll(listaTextos(_o(s)['criterios']));
      chaves.addAll(listaTextos(_o(s)['pedir']));
    }
    return caracs.where((c) => c.ativo && chaves.contains(c.chave) && c.ativas.isNotEmpty).toList();
  }

  bool _temQuimica(_Dados d) => _escolhidos(d).any((s) => _o(s)['perguntasQuimicas'] == true);

  List<String> _etapas(_Dados d, List<Carac> caracs) => [
        'prof',
        'servicos',
        if (_pedidas(d, caracs).isNotEmpty) 'simulador',
        if (_temQuimica(d)) 'quimica',
        'fotos',
        'desejado',
        'revisao',
      ];

  static const _titulos = {
    'prof': 'Onde e com quem',
    'servicos': 'Serviços',
    'simulador': 'Simulador visual de cabelo',
    'quimica': 'Histórico químico',
    'fotos': 'Fotos',
    'desejado': 'Resultado desejado',
    'revisao': 'Revisão',
  };

  /// Motivo para não poder escolher o serviço (incompatível, orçamento só sozinho...).
  String? _bloqueio(Doc s, _Dados d, OrcConfig cfg) {
    if (_sel.contains(s.id) || _sel.isEmpty) return null;
    if (!cfg.multiplo) return 'Um serviço por orçamento';
    if (_o(s)['multiplo'] == false) return 'Orçado sozinho';
    for (final o in _escolhidos(d)) {
      if (_o(o)['multiplo'] == false) return 'Orçado sozinho';
      if (listaTextos(_o(o)['incompativeis']).contains(s.id) || listaTextos(_o(s)['incompativeis']).contains(o.id)) {
        return 'Não combina com ${o.data()['nome']}';
      }
    }
    return null;
  }

  String? _faltando(String etapa, _Dados d, List<Carac> caracs, OrcConfig cfg) {
    switch (etapa) {
      case 'servicos':
        return _sel.isEmpty ? 'Escolha pelo menos um serviço.' : null;
      case 'simulador':
        for (final c in _pedidas(d, caracs)) {
          final v = _carac[c.chave];
          if (v == null || (v is List && v.isEmpty)) return 'Escolha: ${c.nome}.';
        }
        return null;
      case 'quimica':
        for (final p in perguntasQuimicas) {
          if (_quimica[p.chave] == null) return 'Responda: ${p.texto} (pode escolher "$naoSei").';
        }
        return null;
      case 'fotos':
        return cfg.fotosObrigatorias && !_fotos.any((f) => f.$1 != 'referencia') ? 'Este salão pede pelo menos uma foto do seu cabelo.' : null;
      case 'desejado':
        return cfg.desejadoObrigatorio && _desejado.text.trim().isEmpty ? 'Conte qual resultado você deseja.' : null;
    }
    return null;
  }

  Future<void> _addFoto(String tipo) async {
    if (_fotos.length >= 8) return aviso(context, 'No máximo 8 fotos por orçamento.');
    ImageSource fonte = ImageSource.gallery;
    if (!kIsWeb) {
      final f = await showModalBottomSheet<ImageSource>(
        context: context,
        builder: (c) => SafeArea(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            ListTile(leading: const Icon(Icons.photo_camera_outlined), title: const Text('Tirar foto'), onTap: () => Navigator.pop(c, ImageSource.camera)),
            ListTile(leading: const Icon(Icons.photo_library_outlined), title: const Text('Escolher da galeria'), onTap: () => Navigator.pop(c, ImageSource.gallery)),
          ]),
        ),
      );
      if (f == null) return;
      fonte = f;
    }
    final img = await ImagePicker().pickImage(source: fonte, maxWidth: 1100, maxHeight: 1100, imageQuality: 68);
    if (img == null) return;
    var b = await img.readAsBytes();
    if (b.length > 500000) {
      final menor = await ImagePicker().pickImage(source: fonte, maxWidth: 800, maxHeight: 800, imageQuality: 55);
      if (menor == null) return;
      b = await menor.readAsBytes();
      if (b.length > 500000) {
        if (mounted) aviso(context, 'A foto ficou grande demais. Tente outra.');
        return;
      }
    }
    setState(() => _fotos.add((tipo, b)));
  }

  Future<void> _calcular(_Dados d) async {
    setState(() => _enviando = true);
    try {
      final r = await orcChamar('orcCriar', {
        'barbeariaId': widget.bid,
        'profissionalId': _prof,
        'servicoIds': _sel,
        'caracteristicas': _carac,
        'adicionais': [for (final e in _adic.entries) if (e.value > 0) {'id': e.key, 'qtd': e.value}],
        'quimica': _quimica,
        'desejado': _desejado.text.trim(),
        'observacoes': _obs.text.trim(),
      });
      final oid = str(r['id']);
      var falhas = 0;
      for (final (tipo, bytes) in _fotos) {
        try {
          await orcCol(widget.bid, 'orcamentos').doc(oid).collection('fotos').add({
            'b64': base64Encode(bytes),
            'tipo': tipo,
            'clienteUid': widget.uid,
            'criadoEm': FieldValue.serverTimestamp(),
          });
        } catch (_) {
          falhas++;
        }
      }
      if (!mounted) return;
      if (falhas > 0) aviso(context, '$falhas foto(s) não foram enviadas. O orçamento foi salvo.');
      Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => ResultadoOrcamentoPage(bid: widget.bid, oid: oid, recemCriado: true)));
    } catch (e) {
      if (mounted) aviso(context, '$e');
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  // ------------------------------------------------------------------ etapas

  Widget _etapaProf(_Dados d) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        FutureBuilder<String>(
          future: nomeDoSalao(widget.bid),
          builder: (c, s) => Card(
            child: ListTile(leading: const Icon(Icons.storefront_outlined), title: Text(s.data ?? ''), subtitle: const Text('Estabelecimento')),
          ),
        ),
        const Secao('Profissional'),
        Wrap(spacing: 8, runSpacing: 6, children: [
          ChoiceChip(label: const Text('Sem preferência'), selected: _prof.isEmpty, onSelected: (_) => setState(() => _prof = '')),
          for (final p in d.profs)
            ChoiceChip(
              avatar: AvatarProf(p.data(), raio: 12),
              label: Text(str(p.data()['nome'])),
              selected: _prof == p.id,
              onSelected: (_) => setState(() => _prof = p.id),
            ),
        ]),
        if (d.modelos.isNotEmpty) ...[
          const Secao('Modelos prontos'),
          Text('Escolha um modelo ou monte o seu na próxima etapa.', style: TextStyle(color: textoSuave)),
          const SizedBox(height: 6),
          for (final m in d.modelos)
            Builder(builder: (context) {
              final ids = listaTextos(m.data()['servicoIds']).where((id) => d.servicos.any((s) => s.id == id)).toList();
              if (ids.isEmpty) return const SizedBox.shrink();
              return Card(
                child: ListTile(
                  leading: Icon(Icons.dashboard_customize_outlined, color: dourado),
                  title: Text(str(m.data()['nome']), style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text(str(m.data()['descricao']).isEmpty
                      ? ids.map((id) => str(d.servicos.firstWhere((s) => s.id == id).data()['nome'])).join(' + ')
                      : str(m.data()['descricao'])),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => setState(() {
                    _sel
                      ..clear()
                      ..addAll(ids);
                    _passo = 1;
                  }),
                ),
              );
            }),
        ],
      ]);

  Widget _etapaServicos(_Dados d, OrcConfig cfg) {
    final cats = <String>{for (final s in d.servicos) str(s.data()['categoria']).isEmpty ? 'Outros' : str(s.data()['categoria'])}.toList();
    final lista = d.servicos.where((s) => _categoria.isEmpty || (str(s.data()['categoria']).isEmpty ? 'Outros' : str(s.data()['categoria'])) == _categoria).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (cats.length > 1)
        Wrap(spacing: 6, runSpacing: 4, children: [
          ChoiceChip(label: const Text('Todos'), selected: _categoria.isEmpty, onSelected: (_) => setState(() => _categoria = '')),
          for (final c in cats) ChoiceChip(label: Text(c), selected: _categoria == c, onSelected: (_) => setState(() => _categoria = c)),
        ]),
      const SizedBox(height: 8),
      LayoutBuilder(builder: (context, cx) {
        final porLinha = (cx.maxWidth / 220).floor().clamp(2, 4);
        final w = (cx.maxWidth - 10 * (porLinha - 1)) / porLinha;
        return Wrap(spacing: 10, runSpacing: 10, children: [
          for (final s in lista)
            SizedBox(
              width: w,
              child: Builder(builder: (context) {
                final sel = _sel.contains(s.id);
                final bloq = _bloqueio(s, d, cfg);
                final foto = bytesB64(str(s.data()['fotoB64']));
                return Opacity(
                  opacity: bloq == null ? 1 : .45,
                  child: Material(
                    color: sel ? dourado.withAlpha(22) : superficie,
                    clipBehavior: Clip.antiAlias,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(20),
                      side: BorderSide(color: sel ? dourado : linhaCor, width: sel ? 2 : 1),
                    ),
                    child: InkWell(
                      onTap: () {
                        if (bloq != null) return aviso(context, bloq);
                        setState(() {
                          if (sel) {
                            _sel.remove(s.id);
                          } else {
                            _sel.add(s.id);
                          }
                        });
                      },
                      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        SizedBox(
                          height: 96,
                          child: foto != null && foto.isNotEmpty
                              ? Image.memory(foto, fit: BoxFit.cover)
                              : Container(color: superficie2, child: Icon(Icons.spa_outlined, color: dourado, size: 34)),
                        ),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Row(children: [
                              Expanded(child: Text(str(s.data()['nome']), style: const TextStyle(fontWeight: FontWeight.w800))),
                              Icon(sel ? Icons.check_circle : Icons.add_circle_outline, color: sel ? dourado : textoSuave, size: 20),
                            ]),
                            if (str(s.data()['descricao']).isNotEmpty)
                              Text(str(s.data()['descricao']), maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: textoSuave, fontSize: 12)),
                            Text(bloq ?? duracaoTexto(toInt(s.data()['duracaoMin'])), style: TextStyle(color: textoSuave, fontSize: 12)),
                          ]),
                        ),
                      ]),
                    ),
                  ),
                );
              }),
            ),
        ]);
      }),
    ]);
  }

  Widget _etapaSimulador(_Dados d, List<Carac> caracs) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Toque na imagem que mais se parece com o seu cabelo hoje. As imagens são ilustrativas.', style: TextStyle(color: textoSuave)),
        for (final c in _pedidas(d, caracs)) ...[
          const SizedBox(height: 14),
          Row(children: [
            Expanded(child: Text(c.nome, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
            if (c.ativas.length >= 2)
              TextButton.icon(onPressed: () => _comparar(c), icon: const Icon(Icons.compare_outlined, size: 18), label: const Text('Comparar')),
          ]),
          if (c.ajuda.isNotEmpty) Text(c.ajuda, style: TextStyle(color: textoSuave, fontSize: 12.5)),
          const SizedBox(height: 8),
          LayoutBuilder(builder: (context, cx) {
            final porLinha = (cx.maxWidth / 170).floor().clamp(2, 5);
            final w = (cx.maxWidth - 8 * (porLinha - 1)) / porLinha;
            return Wrap(spacing: 8, runSpacing: 8, children: [
              for (final op in c.ativas)
                SizedBox(
                  width: w,
                  child: Builder(builder: (context) {
                    final v = _carac[c.chave];
                    final sel = c.multi ? (v is List && v.contains(op.id)) : v == op.id;
                    return Semantics(
                      selected: sel,
                      button: true,
                      label: '${c.nome}: ${op.nome}',
                      child: Material(
                        color: superficie,
                        clipBehavior: Clip.antiAlias,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(18),
                          side: BorderSide(color: sel ? dourado : linhaCor, width: sel ? 3 : 1),
                        ),
                        child: InkWell(
                          onTap: () => setState(() {
                            if (c.multi) {
                              final l = (v is List ? v.map((e) => e.toString()).toList() : <String>[]);
                              if (sel) {
                                l.remove(op.id);
                              } else {
                                l.add(op.id);
                              }
                              _carac[c.chave] = l;
                            } else {
                              _carac[c.chave] = op.id;
                            }
                          }),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                            Stack(children: [
                              ImagemOpcao(chave: c.chave, opcao: op, altura: c.chave == 'condicao' ? 70 : 140),
                              if (sel)
                                Positioned(
                                  right: 6,
                                  top: 6,
                                  child: CircleAvatar(radius: 13, backgroundColor: dourado, child: const Icon(Icons.check, size: 16, color: Colors.white)),
                                ),
                            ]),
                            Padding(
                              padding: const EdgeInsets.fromLTRB(8, 6, 8, 8),
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(op.nome, style: TextStyle(fontWeight: FontWeight.w800, color: sel ? dourado : textoApp)),
                                if (op.descricao.isNotEmpty) Text(op.descricao, style: TextStyle(fontSize: 11.5, color: textoSuave)),
                              ]),
                            ),
                          ]),
                        ),
                      ),
                    );
                  }),
                ),
            ]);
          }),
        ],
      ]);

  /// Comparação lado a lado (ex.: curto x longo, liso x ondulado).
  Future<void> _comparar(Carac c) async {
    final ops = c.ativas;
    var a = ops.first, b = ops.last;
    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) {
          Widget lado(OpcaoCarac atual, ValueChanged<OpcaoCarac> mudar) => Expanded(
                child: Column(children: [
                  ClipRRect(borderRadius: BorderRadius.circular(16), child: ImagemOpcao(chave: c.chave, opcao: atual, altura: 230)),
                  const SizedBox(height: 6),
                  DropdownButton<String>(
                    isExpanded: true,
                    value: atual.id,
                    items: [for (final o in ops) DropdownMenuItem(value: o.id, child: Text(o.nome, overflow: TextOverflow.ellipsis))],
                    onChanged: (id) => set(() => mudar(ops.firstWhere((o) => o.id == id))),
                  ),
                  Text(atual.descricao, textAlign: TextAlign.center, style: TextStyle(fontSize: 12, color: textoSuave)),
                  TextButton(
                    onPressed: () {
                      setState(() {
                        if (c.multi) {
                          final v = _carac[c.chave];
                          final l = (v is List ? v.map((e) => e.toString()).toList() : <String>[]);
                          if (!l.contains(atual.id)) l.add(atual.id);
                          _carac[c.chave] = l;
                        } else {
                          _carac[c.chave] = atual.id;
                        }
                      });
                      Navigator.pop(ctx);
                    },
                    child: const Text('É o meu'),
                  ),
                ]),
              );
          return AlertDialog(
            title: Text('Comparar ${c.nome.toLowerCase()}'),
            content: SizedBox(
              width: 560,
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                lado(a, (o) => a = o),
                const SizedBox(width: 10),
                lado(b, (o) => b = o),
              ]),
            ),
            actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Fechar'))],
          );
        },
      ),
    );
  }

  Widget _etapaQuimica() => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Essas respostas ajudam a profissional a indicar o procedimento certo e seguro.', style: TextStyle(color: textoSuave)),
        for (final p in perguntasQuimicas) ...[
          const SizedBox(height: 14),
          Text(p.texto, style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          Wrap(spacing: 6, runSpacing: 4, children: [
            for (final o in p.opcoes)
              ChoiceChip(label: Text(o), selected: _quimica[p.chave] == o, onSelected: (_) => setState(() => _quimica[p.chave] = o)),
          ]),
        ],
      ]);

  Widget _etapaFotos(OrcConfig cfg) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('UTILIZAR FOTO DO MEU CABELO', style: TextStyle(fontWeight: FontWeight.w900, color: dourado)),
        Text(
            'As fotos ficam privadas: só você e as profissionais do salão veem. '
            '${cfg.fotosObrigatorias ? 'Este salão pede pelo menos uma foto do cabelo.' : 'Opcional, mas ajuda muito na avaliação.'}',
            style: TextStyle(color: textoSuave)),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final t in tiposFoto.entries)
            OutlinedButton.icon(
              onPressed: () => _addFoto(t.key),
              icon: Icon(t.key == 'referencia' ? Icons.favorite_border : Icons.add_a_photo_outlined),
              label: Text(t.value),
            ),
        ]),
        const SizedBox(height: 12),
        Wrap(spacing: 10, runSpacing: 10, children: [
          for (var i = 0; i < _fotos.length; i++)
            Column(children: [
              ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.memory(_fotos[i].$2, width: 110, height: 110, fit: BoxFit.cover)),
              Text(tiposFoto[_fotos[i].$1] ?? '', style: const TextStyle(fontSize: 12)),
              Row(mainAxisSize: MainAxisSize.min, children: [
                IconButton(
                  tooltip: 'Substituir',
                  icon: const Icon(Icons.swap_horiz, size: 20),
                  onPressed: () async {
                    final tipo = _fotos[i].$1;
                    final antes = _fotos.length;
                    await _addFoto(tipo);
                    if (_fotos.length > antes) setState(() => _fotos.removeAt(i));
                  },
                ),
                IconButton(tooltip: 'Excluir', icon: const Icon(Icons.delete_outline, size: 20), onPressed: () => setState(() => _fotos.removeAt(i))),
              ]),
            ]),
        ]),
      ]);

  Widget _etapaDesejado(_Dados d, OrcConfig cfg) {
    final escolhidos = _escolhidos(d);
    final ads = d.adicionais.where((a) => escolhidos.any((s) => listaTextos(_o(s)['adicionais']).contains(a.id))).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextField(
        controller: _desejado,
        maxLines: 4,
        maxLength: 1000,
        textCapitalization: TextCapitalization.sentences,
        decoration: rotulo('Qual resultado você deseja?${cfg.desejadoObrigatorio ? '' : ' (opcional)'}',
            ajuda: 'Ex.: Quero clarear o cabelo, mantendo a raiz natural e criando mechas discretas.'),
      ),
      espaco,
      TextField(controller: _obs, maxLines: 2, maxLength: 1000, textCapitalization: TextCapitalization.sentences, decoration: rotulo('Outras observações (opcional)')),
      if (ads.isNotEmpty) ...[
        const Secao('Quer incluir algum adicional?'),
        for (final a in ads)
          a.data()['cobranca'] == 'porQtd'
              ? ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(str(a.data()['nome'])),
                  subtitle: Text('${brl(toDouble(a.data()['valor']))} por unidade'),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    IconButton(
                      icon: const Icon(Icons.remove_circle_outline),
                      onPressed: () => setState(() => _adic[a.id] = ((_adic[a.id] ?? 0) - 1).clamp(0, 20)),
                    ),
                    Text('${_adic[a.id] ?? 0}'),
                    IconButton(
                      icon: const Icon(Icons.add_circle_outline),
                      onPressed: () => setState(() => _adic[a.id] = ((_adic[a.id] ?? 0) + 1).clamp(0, 20)),
                    ),
                  ]),
                )
              : CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(str(a.data()['nome'])),
                  value: (_adic[a.id] ?? 0) > 0,
                  onChanged: (v) => setState(() => _adic[a.id] = v == true ? 1 : 0),
                ),
      ],
    ]);
  }

  Widget _etapaRevisao(_Dados d, List<Carac> caracs, List<String> etapas) {
    Widget bloco(String titulo, String etapa, List<Widget> filhos) => Card(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(14, 8, 6, 10),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [
                Expanded(child: Text(titulo, style: const TextStyle(fontWeight: FontWeight.w800))),
                if (etapas.contains(etapa)) TextButton(onPressed: () => setState(() => _passo = etapas.indexOf(etapa)), child: const Text('Editar')),
              ]),
              ...filhos,
            ]),
          ),
        );
    final prof = d.profs.where((p) => p.id == _prof).map((p) => str(p.data()['nome'])).firstOrNull;
    final ads = d.adicionais.where((a) => (_adic[a.id] ?? 0) > 0).map((a) => '${a.data()['nome']}${(_adic[a.id] ?? 0) > 1 ? ' x${_adic[a.id]}' : ''}');
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      bloco('Profissional', 'prof', [Text(prof ?? 'Sem preferência')]),
      bloco('Serviços', 'servicos', [for (final s in _escolhidos(d)) Text('• ${s.data()['nome']}')]),
      if (etapas.contains('simulador'))
        bloco('Seu cabelo', 'simulador', [for (final (k, v) in caracteristicasTexto(_carac, caracs)) Text('$k: $v')]),
      if (etapas.contains('quimica'))
        bloco('Histórico químico', 'quimica', [for (final p in perguntasQuimicas) if (_quimica[p.chave] != null) Text('${p.texto} ${_quimica[p.chave]}')]),
      bloco('Fotos', 'fotos', [Text(_fotos.isEmpty ? 'Nenhuma foto' : '${_fotos.length} foto(s)')]),
      bloco('Resultado desejado e observações', 'desejado', [
        Text(_desejado.text.trim().isEmpty ? '—' : _desejado.text.trim()),
        if (_obs.text.trim().isNotEmpty) Text(_obs.text.trim(), style: TextStyle(color: textoSuave)),
        if (ads.isNotEmpty) Text('Adicionais: ${ads.join(', ')}'),
      ]),
      const SizedBox(height: 6),
      Text('Ao calcular, o salão recebe o seu orçamento. Os valores seguem a tabela do salão; '
          'quando depender de avaliação, você vê uma estimativa (não é preço garantido).', style: TextStyle(color: textoSuave, fontSize: 12.5)),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<OrcConfig>(
      stream: orcConfig(widget.bid),
      builder: (c, sc) => StreamBuilder<List<Carac>>(
        stream: caracteristicasDe(widget.bid),
        builder: (c, sk) => FutureBuilder<_Dados>(
          future: _dados,
          builder: (c, s) {
            if (s.hasError) return Scaffold(appBar: AppBar(), body: ErroTela(s.error));
            if (!s.hasData || !sc.hasData) return const Scaffold(body: Center(child: CircularProgressIndicator()));
            final d = s.data!;
            final cfg = sc.data!;
            final caracs = sk.data ?? caracteristicasPadrao;
            if (!cfg.ativo || d.servicos.isEmpty) {
              return Scaffold(
                appBar: AppBar(title: const Text('Faça seu orçamento')),
                body: const Vazio('Este salão ainda não está recebendo orçamentos on-line.', icone: Icons.request_quote_outlined),
              );
            }
            final etapas = _etapas(d, caracs);
            if (_passo >= etapas.length) _passo = etapas.length - 1;
            final etapa = etapas[_passo];
            final ultima = _passo == etapas.length - 1;
            final corpo = switch (etapa) {
              'prof' => _etapaProf(d),
              'servicos' => _etapaServicos(d, cfg),
              'simulador' => _etapaSimulador(d, caracs),
              'quimica' => _etapaQuimica(),
              'fotos' => _etapaFotos(cfg),
              'desejado' => _etapaDesejado(d, cfg),
              _ => _etapaRevisao(d, caracs, etapas),
            };
            return PopScope(
              canPop: _passo == 0,
              onPopInvokedWithResult: (pop, _) {
                if (!pop) setState(() => _passo--);
              },
              child: Scaffold(
                appBar: AppBar(title: const Text('Faça seu orçamento')),
                body: Column(children: [
                  LinearProgressIndicator(value: (_passo + 1) / (etapas.length + 1), minHeight: 4),
                  Expanded(
                    child: ListView(padding: const EdgeInsets.fromLTRB(16, 14, 16, 24), children: [
                      Center(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 860),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                            Text('Etapa ${_passo + 1} de ${etapas.length + 1}', style: TextStyle(color: textoSuave, fontSize: 12.5)),
                            Text(_titulos[etapa] ?? '', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
                            const SizedBox(height: 12),
                            corpo,
                          ]),
                        ),
                      ),
                    ]),
                  ),
                  SafeArea(
                    top: false,
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
                      child: Center(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 860),
                          child: Row(children: [
                            if (_passo > 0)
                              OutlinedButton(onPressed: _enviando ? null : () => setState(() => _passo--), child: const Text('Voltar')),
                            const Spacer(),
                            FilledButton.icon(
                              onPressed: _enviando
                                  ? null
                                  : () {
                                      final falta = _faltando(etapa, d, caracs, cfg);
                                      if (falta != null) return aviso(context, falta);
                                      if (ultima) {
                                        // confere de novo todas as etapas antes de calcular
                                        for (final e in etapas) {
                                          final f = _faltando(e, d, caracs, cfg);
                                          if (f != null) {
                                            setState(() => _passo = etapas.indexOf(e));
                                            return aviso(context, f);
                                          }
                                        }
                                        _calcular(d);
                                      } else {
                                        setState(() => _passo++);
                                      }
                                    },
                              icon: Icon(ultima ? Icons.calculate_outlined : Icons.arrow_forward),
                              label: Text(_enviando ? 'Calculando...' : (ultima ? 'CALCULAR MEU ORÇAMENTO' : 'Continuar')),
                            ),
                          ]),
                        ),
                      ),
                    ),
                  ),
                ]),
              ),
            );
          },
        ),
      ),
    );
  }
}
