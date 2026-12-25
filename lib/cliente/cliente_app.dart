import 'dart:async';
import 'dart:convert';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:share_plus/share_plus.dart';

import '../auth/login_page.dart';
import '../chat/chat_pages.dart';
import '../orcamento/orc_cliente.dart';
import '../core/conta.dart';
import '../core/agenda_service.dart';
import '../core/notificacoes.dart';
import 'lembretes.dart';
import '../core/pagamento_app.dart';
import '../core/pendentes.dart' show aguardandoResposta;
import '../core/config.dart';
import '../core/pacotes_service.dart';
import '../core/link_salao.dart';
import '../core/localizacao.dart';
import '../core/perfil.dart' show BotaoTema, BotaoTrocarPerfilDestaque, ItemTema, sairDaConta;
import '../core/seletor_horario.dart';
import '../core/util.dart';
import '../core/widgets.dart';
import 'cliente_visual.dart';
import 'entrada_visual.dart';

/// Marca o salão como favorita (ou tira dos favoritos) e avisa o salão
/// (ela passa a ver o cliente em "Clientes").
Future<void> favoritar(String bid, Map<String, dynamic> dados, bool sim) async {
  final u = auth.currentUser!;
  final batch = db.batch();
  batch.update(usersRef.doc(u.uid), {
    'favoritas': sim ? FieldValue.arrayUnion([bid]) : FieldValue.arrayRemove([bid]),
  });
  final ref = db.collection('barbearias').doc(bid).collection('clientes').doc(u.uid);
  if (sim) {
    batch.set(ref, {
      'nome': str(dados['nome']),
      'telefone': str(dados['telefone']),
      'email': u.email,
      'desde': FieldValue.serverTimestamp(),
    }, SetOptions(merge: true));
  } else {
    batch.delete(ref);
  }
  await batch.commit();
}

/// Guarda o agendamento na lista "últimos agendamentos" do cliente (máx. 10),
/// usada na tela inicial para agendar de novo com um toque.
Future<void> registrarUltimo(String uid, Map<String, dynamic> dados, Map<String, dynamic> item) async {
  final atual = ((dados['ultimos'] as List?) ?? const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  final nova = [item, ...atual].take(10).toList();
  await usersRef.doc(uid).update({'ultimos': nova});
}

/// Porta de entrada do app Blyse (cliente, grátis):
/// logo esmaecendo → login → meus salões favoritos → salão escolhido.
class ClienteGate extends StatefulWidget {
  final bool appUnico; // app único: a abertura e a escolha de perfil já aconteceram
  const ClienteGate({super.key, this.appUnico = false});
  @override
  State<ClienteGate> createState() => _ClienteGateState();
}

class _ClienteGateState extends State<ClienteGate> {
  late bool _abertura = !widget.appUnico;
  String? _aberta;
  String? _uidAberta;
  Map<String, dynamic>? _pre; // serviço/barbeiro já escolhidos ao "agendar de novo"

  void _voltarParaLista() {
    setState(() {
      _aberta = null;
      _pre = null;
    });
    barbeariaAtual.value = '';
    temaAtual.value = 'azul';
  }

  @override
  Widget build(BuildContext context) {
    if (_abertura) return AberturaLogo(aoTerminar: () => setState(() => _abertura = false));
    return StreamBuilder<User?>(
      stream: auth.authStateChanges(),
      builder: (context, s) {
        if (s.connectionState == ConnectionState.waiting) return const Carregando();
        final user = s.data;
        if (user == null) {
          return PortaEntrada(
            mostrarSalao: false,
            login: (cadastro, tipo, voltar) => LoginPage(pro: false, podeTrocarPerfil: widget.appUnico, iniciarCadastro: cadastro, aoVoltar: voltar),
          );
        }
        return StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
          stream: usersRef.doc(user.uid).snapshots(),
          builder: (context, us) {
            final sair = TextButton.icon(onPressed: sairDaConta, icon: const Icon(Icons.logout), label: const Text('Sair'));
            if (us.hasError) return Carregando(texto: 'Erro ao abrir sua conta.', acao: sair);
            if (us.hasData && !us.data!.exists) garantirCadastroDaConta(user);
            if (!us.hasData || !us.data!.exists) return Carregando(texto: 'Preparando sua conta...', acao: sair);
            final dados = us.data!.data()!;
            final bid = _uidAberta == user.uid ? _aberta : null;
            if (bid == null) {
              return MinhasBarbeariasPage(
                dados: dados,
                aoAbrir: (id, [pre]) => setState(() {
                  _aberta = id;
                  _uidAberta = user.uid;
                  _pre = pre;
                }),
              );
            }
            return BarbeariaScope(
              id: bid,
              builder: (context, cfg) {
                if (!cfg.existe) return Carregando(texto: 'Carregando o salão...', acao: sair);
                return ClienteShell(key: ValueKey(bid), uid: user.uid, dados: dados, aoVoltar: _voltarParaLista, pre: _pre);
              },
            );
          },
        );
      },
    );
  }
}

/// Abertura: logo do app aparecendo e esmaecendo.
class AberturaLogo extends StatefulWidget {
  final VoidCallback aoTerminar;
  const AberturaLogo({super.key, required this.aoTerminar});
  @override
  State<AberturaLogo> createState() => _AberturaLogoState();
}

class _AberturaLogoState extends State<AberturaLogo> {
  // Só o logo do site, parado e nítido (sem aparecer/esmaecer), por pouco tempo.
  bool _pronto = false;
  bool _terminou = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_pronto) return;
    _pronto = true;
    // carrega a imagem antes, para não "piscar"
    const img = AssetImage('assets/logo_vertical_claro.png');
    precacheImage(img, context).whenComplete(() {
      Future.delayed(const Duration(milliseconds: 1200), () {
        if (mounted && !_terminou) {
          _terminou = true;
          widget.aoTerminar();
        }
      });
    });
  }

  @override
  Widget build(BuildContext context) => const AberturaBlyse();
}

/// Meus salões: favoritas no topo e busca/filtro para encontrar outras.
class MinhasBarbeariasPage extends StatefulWidget {
  final Map<String, dynamic> dados;
  final void Function(String id, [Map<String, dynamic>? pre]) aoAbrir;
  const MinhasBarbeariasPage({super.key, required this.dados, required this.aoAbrir});
  @override
  State<MinhasBarbeariasPage> createState() => _MinhasBarbeariasPageState();
}

class _MinhasBarbeariasPageState extends State<MinhasBarbeariasPage> {
  // Todos os salões ativos ficam visíveis para todas as clientes, com os mais próximos primeiro
  // (posição do celular × localização marcada pelo salão em Empresa). Sem localização: favoritos e ordem alfabética.
  StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? _subTodos;
  ({double lat, double lng})? _minhaPos;
  bool _pedindoPos = false;
  final _subsSalao = <String, StreamSubscription<DocumentSnapshot<Map<String, dynamic>>>>{};
  final _salaoPorId = <String, AppConfig>{};
  final _codigo = TextEditingController();
  bool _abrindo = false;
  // Início no estilo Blyse: busca nos seus salões e serviços, categorias e serviços em destaque
  String _busca = '';
  String _grupo = '';
  final _subsServ = <String, StreamSubscription<QuerySnapshot<Map<String, dynamic>>>>{};
  final _servPorBid = <String, List<Doc>>{};

  void _acompanharServicos(Iterable<String> ids) {
    for (final id in ids) {
      if (id.isEmpty || _subsServ.containsKey(id)) continue;
      _subsServ[id] = db.collection('barbearias').doc(id).collection('servicos').limit(40).snapshots().listen(
        (q) {
          if (mounted) setState(() => _servPorBid[id] = q.docs);
        },
        onError: (_) {},
      );
    }
  }

  void _acompanharSaloes(Iterable<String> ids) {
    for (final id in ids) {
      if (id.isEmpty || _subsSalao.containsKey(id)) continue;
      _subsSalao[id] = db.collection('barbearias').doc(id).snapshots().listen(
        (d) {
          if (!mounted) return;
          setState(() {
            if (d.exists && d.data()?['demo'] != true) {
              _salaoPorId[id] = AppConfig.fromMap(d.id, d.data());
            } else {
              _salaoPorId.remove(id);
            }
          });
        },
        onError: (_) {},
      );
    }
  }

  /// Abre um salão pelo link (…/app/?s=ID), pelo código (ID) ou pelo QR code lido.
  Future<void> _abrirPorCodigo([String? texto]) async {
    final id = idDoLinkSalao(texto ?? _codigo.text);
    if (id.isEmpty) {
      aviso(context, 'Cole o link do salão ou digite o código que ele te passou.');
      return;
    }
    setState(() => _abrindo = true);
    try {
      final d = await db.collection('barbearias').doc(id).get();
      if (!d.exists || d.data()?['demo'] == true) throw 'Salão não encontrado. Confira o link ou o código com o salão.';
      final cfg = AppConfig.fromMap(d.id, d.data());
      if (!cfg.ativa) throw 'Este salão não está recebendo agendamentos pelo app no momento.';
      await favoritar(id, widget.dados, true);
      _codigo.clear();
      widget.aoAbrir(id);
    } catch (e) {
      if (mounted) aviso(context, e is String ? e : 'Não foi possível abrir o salão. Confira o link.');
    } finally {
      if (mounted) setState(() => _abrindo = false);
    }
  }

  @override
  void initState() {
    super.initState();
    // Link de um salão aberto no navegador/app (…/app/?s=ID): abre direto
    final pendente = salaoDoLinkPendente.value;
    if (pendente != null && pendente.isNotEmpty) {
      salaoDoLinkPendente.value = null;
      WidgetsBinding.instance.addPostFrameCallback((_) => _abrirPorCodigo(pendente));
    }
    _subTodos = db.collection('saloesPublicos').limit(500).snapshots().listen(
      (q) {
        if (!mounted) return;
        setState(() {
          for (final d in q.docs) {
            if (_subsSalao.containsKey(d.id)) continue; // já tem o cadastro completo
            _salaoPorId[d.id] = AppConfig.fromMap(d.id, d.data());
          }
        });
      },
      onError: (_) {},
    );
    WidgetsBinding.instance.addPostFrameCallback((_) => _pegarPosicao());
  }

  /// Pega a posição da cliente para ordenar os salões pelos mais próximos.
  /// Sem [avisar], falha em silêncio (a lista continua em ordem alfabética).
  Future<void> _pegarPosicao({bool avisar = false}) async {
    if (_pedindoPos) return;
    setState(() => _pedindoPos = true);
    try {
      final p = await posicaoAtual();
      if (mounted) setState(() => _minhaPos = (lat: p.latitude, lng: p.longitude));
    } catch (e) {
      if (avisar && mounted) aviso(context, e is String ? e : 'Não foi possível pegar a sua localização.');
    } finally {
      if (mounted) setState(() => _pedindoPos = false);
    }
  }

  double? _distancia(AppConfig b) {
    final p = _minhaPos;
    if (p == null || b.lat == null || b.lng == null) return null;
    return distanciaKm(p.lat, p.lng, b.lat!, b.lng!);
  }

  /// Mais próximos primeiro; salões sem localização marcada vão para o fim, em ordem alfabética.
  int _porProximidade(AppConfig a, AppConfig b) {
    final da = _distancia(a), dbb = _distancia(b);
    if (da != null && dbb != null) return da.compareTo(dbb);
    if (da != null) return -1;
    if (dbb != null) return 1;
    return a.nome.toLowerCase().compareTo(b.nome.toLowerCase());
  }

  /// Título da lista de salões, com o atalho para ativar a localização.
  Widget _tituloSaloes(String t) => Padding(
        padding: const EdgeInsets.only(top: 18, bottom: 8),
        child: Row(children: [
          Expanded(child: Text(t, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: textoApp))),
          if (_minhaPos == null)
            TextButton.icon(
              onPressed: _pedindoPos ? null : () => _pegarPosicao(avisar: true),
              icon: const Icon(Icons.my_location, size: 18),
              label: Text('Ver mais próximos', style: TextStyle(color: douradoTexto, fontWeight: FontWeight.w700)),
            ),
        ]),
      );

  // "Meus agendamentos" do Início: situação real de cada horário, lida dos salões onde o cliente agenda
  // (a cópia guardada em users.ultimos não sabe se o horário foi cancelado ou concluído depois).
  final _subsAg = <String, StreamSubscription<QuerySnapshot<Map<String, dynamic>>>>{};
  final _agPorBid = <String, List<Map<String, dynamic>>>{};

  void _acompanharAgendamentos(Set<String> bids) {
    final uid = auth.currentUser?.uid;
    if (uid == null) return;
    for (final bid in bids) {
      if (bid.isEmpty || _subsAg.containsKey(bid)) continue;
      _subsAg[bid] = db.collection('barbearias').doc(bid).collection('agendamentos').where('clienteUid', isEqualTo: uid).snapshots().listen(
        (q) {
          if (!mounted) return;
          setState(() => _agPorBid[bid] = [for (final d in q.docs) {...d.data(), 'id': d.id, 'bid': bid}]);
        },
        onError: (_) {
          if (mounted) setState(() => _agPorBid[bid] = const []);
        },
      );
    }
  }

  @override
  void dispose() {
    _subTodos?.cancel();
    for (final s in _subsAg.values) {
      s.cancel();
    }
    for (final s in _subsSalao.values) {
      s.cancel();
    }
    for (final s in _subsServ.values) {
      s.cancel();
    }
    _codigo.dispose();
    super.dispose();
  }

  Widget _adicionarSalao({required bool destaque}) => Card(
        margin: const EdgeInsets.fromLTRB(12, 8, 12, 8),
        color: destaque ? tintRoxo : null,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(Icons.storefront_outlined, color: douradoTexto),
              const SizedBox(width: 8),
              Expanded(child: Text(destaque ? 'Abra o seu salão' : 'Adicionar outro salão', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
            ]),
            const SizedBox(height: 6),
            Text('Peça ao seu salão o link de agendamento (ou o QR code) e abra por ele. Também dá para colar o link ou digitar o código aqui:',
                style: TextStyle(color: textoSuave)),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(
                child: TextField(
                  controller: _codigo,
                  textInputAction: TextInputAction.go,
                  onSubmitted: (_) => _abrirPorCodigo(),
                  decoration: InputDecoration(
                    isDense: true,
                    hintText: 'Link ou código do salão',
                    prefixIcon: const Icon(Icons.link),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(30)),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(onPressed: _abrindo ? null : () => _abrirPorCodigo(), child: _abrindo ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('Abrir')),
            ]),
          ]),
        ),
      );

  Widget _ultimos(List<Map<String, dynamic>> ultimos, Map<String, AppConfig> porId, Set<String> favoritas) {
    final agora = DateTime.now();
    final bids = {for (final u in ultimos) str(u['bid']), ...favoritas.take(10)}..remove('');
    _acompanharAgendamentos(bids);
    bool ativo(Map<String, dynamic> m) =>
        m['tipo'] != 'bloqueio' &&
        const {'agendado', 'confirmado'}.contains(str(m['status']).isEmpty ? 'agendado' : str(m['status'])) &&
        m['resposta'] != 'recusado' &&
        (toDate(m['data'])?.isAfter(agora) ?? false);
    // Próximos: só horários ainda marcados (cancelado, concluído ou recusado sai da lista)
    final prox = <Map<String, dynamic>>[];
    for (final bid in bids) {
      final l = _agPorBid[bid];
      if (l != null) {
        for (final m in l) {
          if (ativo(m)) prox.add({...m, 'barbeariaNome': porId[bid]?.nome ?? ''});
        }
      } else {
        // ainda carregando este salão: usa o item guardado, se for futuro
        for (final u in ultimos) {
          if (str(u['bid']) == bid && (toDate(u['data'])?.isAfter(agora) ?? false)) prox.add(u);
        }
      }
    }
    prox.sort((a, b) => toDate(a['data'])!.compareTo(toDate(b['data'])!));
    final chavesProx = {for (final m in prox) '${m['bid']}|${toDate(m['data'])?.millisecondsSinceEpoch}'};
    // Anteriores: só os 2 últimos atendimentos concluídos (com "Agendar de novo")
    final ant = <Map<String, dynamic>>[];
    for (final bid in bids) {
      for (final m in _agPorBid[bid] ?? const <Map<String, dynamic>>[]) {
        if (m['status'] == 'concluido' && m['tipo'] != 'bloqueio') ant.add({...m, 'barbeariaNome': porId[bid]?.nome ?? ''});
      }
    }
    ant.sort((a, b) => toDate(b['data'])!.compareTo(toDate(a['data'])!));
    if (ant.length > 2) ant.removeRange(2, ant.length);
    if (prox.isEmpty && ant.isEmpty) return const SizedBox();
    String rotuloStatus(Map<String, dynamic> u, bool futuro) {
      if (futuro && !u.containsKey('status')) return 'Status: aguardando confirmação';
      return switch (str(u['status'])) {
        'concluido' => 'Status: concluído',
        'cancelado' => 'Status: cancelado pelo salão',
        'recusado' => 'Status: recusado',
        'agendado' || 'confirmado' => !futuro
            ? 'Status: realizado/encerrado'
            : aguardandoResposta(u, agora)
                ? 'Status: aguardando confirmação'
                : 'Status: confirmado',
        _ => 'Status: realizado/encerrado',
      };
    }

    Widget card(Map<String, dynamic> u) {
      final quando = toDate(u['data']);
      final b = porId[str(u['bid'])];
      final futuro = quando != null && quando.isAfter(agora) && prox.contains(u);
      return Card(
        child: ListTile(
          contentPadding: const EdgeInsets.fromLTRB(12, 4, 8, 4),
          leading: CircleAvatar(
            backgroundColor: futuro ? dourado : superficie2,
            child: Icon(futuro ? Icons.event_available : Icons.history, color: futuro ? corSobreAcao : douradoTexto),
          ),
          title: Text(str(u['barbeariaNome']), style: const TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Text([
            if (quando != null) '${fmtData(quando)} às ${fmtHora(quando)}',
            '${str(u['servicoNome'])}${str(u['profissionalNome']).isEmpty ? '' : ' com ${str(u['profissionalNome'])}'}',
            rotuloStatus(u, futuro),
          ].join('\n')),
          isThreeLine: true,
          trailing: b == null
              ? null
              : TextButton(
                  onPressed: () => widget.aoAbrir(b.id, futuro ? {'aba': 2} : {'servicoId': u['servicoId'], 'profissionalId': u['profissionalId']}),
                  child: Text(futuro ? 'Ver' : 'Agendar\nde novo', textAlign: TextAlign.center),
                ),
          onTap: b == null ? null : () => widget.aoAbrir(b.id),
        ),
      );
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Secao('Meus agendamentos'),
      if (prox.isNotEmpty) ...[
        Padding(padding: EdgeInsets.fromLTRB(16, 4, 16, 2), child: Text('Próximos', style: TextStyle(color: douradoTexto, fontWeight: FontWeight.w800))),
        for (final u in prox) card(u),
      ],
      if (ant.isNotEmpty) ...[
        Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 2), child: Text('Anteriores', style: TextStyle(color: textoSuave, fontWeight: FontWeight.w800))),
        for (final u in ant) card(u),
      ],
      Align(
        alignment: Alignment.centerRight,
        child: TextButton.icon(
          onPressed: () => Navigator.push(context, MaterialPageRoute(
            builder: (_) => HistoricoClientePage(
              uid: auth.currentUser!.uid,
              barbearias: {
                for (final u in ultimos)
                  if (str(u['bid']).isNotEmpty) str(u['bid']): str(u['barbeariaNome']),
                for (final f in ((widget.dados['favoritas'] as List?) ?? const []))
                  if (porId[str(f)] != null) str(f): porId[str(f)]!.nome,
              },
            ),
          )),
          icon: const Icon(Icons.history),
          label: const Text('Ver histórico completo'),
        ),
      ),
    ]);
  }

  Widget _logo(AppConfig b) => ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: SizedBox(
          width: 54,
          height: 54,
          child: b.logo != null
              ? Image.memory(b.logo!, fit: BoxFit.cover)
              : Container(
                  color: corDoNome(b.nome),
                  alignment: Alignment.center,
                  child: Text(b.nome.split(' ').where((x) => x.isNotEmpty).take(2).map((x) => x[0].toUpperCase()).join(),
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 18)),
                ),
        ),
      );

  Widget _item(AppConfig b, bool fav) {
    return Card(
      margin: const EdgeInsets.fromLTRB(12, 6, 12, 6),
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        InkWell(
          onTap: () => widget.aoAbrir(b.id),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 12, 4, 6),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              _logo(b),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(b.nome, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16.5)),
                  const SizedBox(height: 3),
                  Wrap(spacing: 8, runSpacing: 2, crossAxisAlignment: WrapCrossAlignment.center, children: [
                    SeloAberto(cfg: b),
                    if (_distancia(b) != null)
                      Text(fmtDistancia(_distancia(b)!), style: TextStyle(color: douradoTexto, fontWeight: FontWeight.w700, fontSize: 12.5)),
                  ]),
                  if (b.endereco.isNotEmpty)
                    Text(b.endereco, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: textoSuave, fontSize: 12.5)),
                ]),
              ),
              IconButton(
                tooltip: fav ? 'Tirar dos favoritos' : 'Favoritar',
                icon: Icon(fav ? Icons.star : Icons.star_border, color: fav ? const Color(0xFFF2B01E) : null),
                onPressed: () => favoritar(b.id, widget.dados, !fav),
              ),
            ]),
          ),
        ),
        ServicosPrecos(bid: b.id, aoEscolher: (servicoId) => widget.aoAbrir(b.id, {'servicoId': servicoId, 'aba': 1})),
        Padding(
          padding: const EdgeInsets.fromLTRB(8, 0, 8, 6),
          child: Row(children: [
            TextButton.icon(onPressed: () => widget.aoAbrir(b.id, {'aba': 1}), icon: const Icon(Icons.calendar_month, size: 18), label: const Text('Agendar')),
            if (b.lat != null || b.endereco.isNotEmpty)
              TextButton.icon(
                onPressed: () => abrirRota(lat: b.lat, lng: b.lng, endereco: b.endereco),
                icon: const Icon(Icons.directions, size: 18),
                label: const Text('Como chegar'),
              ),
            const Spacer(),
            TextButton(onPressed: () => widget.aoAbrir(b.id), child: const Text('Ver salão')),
          ]),
        ),
      ]),
    );
  }

  int _aba = 0;

  List<String> _idsConhecidos(List<Map<String, dynamic>> ultimos, Set<String> favoritas) => {
        ...favoritas,
        for (final u in ultimos)
          if (str(u['bid']).isNotEmpty) str(u['bid']),
      }.toList();

  /// Início da cliente (estilo Blyse): saudação, busca, destaque, categorias,
  /// serviços em destaque dos seus salões, agendamentos e os seus salões.
  Widget _inicio(List<AppConfig> conhecidas, Set<String> favoritas, List<Map<String, dynamic>> ultimos, Map<String, AppConfig> porId) {
    final uid = auth.currentUser!.uid;
    final nome = (str(widget.dados['nome']).isNotEmpty ? str(widget.dados['nome']) : str(auth.currentUser?.displayName)).trim().split(' ').first;
    _acompanharServicos(conhecidas.map((b) => b.id).take(8));
    final q = _busca.trim().toLowerCase();
    bool servicoValido(Doc d) =>
        d.data()['ativo'] != false && d.data()['agendavel'] != false && toDouble(d.data()['preco']) > 0 && str(d.data()['nome']).isNotEmpty;
    bool casa(Doc d) => q.isEmpty || str(d.data()['nome']).toLowerCase().contains(q) || categoriaDe(d.data()).toLowerCase().contains(q);
    final saloes = conhecidas
        .where((b) =>
            q.isEmpty ||
            b.nome.toLowerCase().contains(q) ||
            b.endereco.toLowerCase().contains(q) ||
            (_servPorBid[b.id] ?? const <Doc>[]).any((d) => servicoValido(d) && casa(d)))
        .toList();
    final destaques = <(AppConfig, Doc)>[
      for (final b in conhecidas)
        for (final d in _servPorBid[b.id] ?? const <Doc>[])
          if (servicoValido(d) && casa(d) && (_grupo.isEmpty || grupoDoServico(categoriaDe(d.data())) == _grupo)) (b, d),
    ];
    if (destaques.length > 12) destaques.removeRange(12, destaques.length);

    Widget titulo(String t, {VoidCallback? verTodos}) => Padding(
          padding: const EdgeInsets.only(top: 18, bottom: 8),
          child: Row(children: [
            Expanded(child: Text(t, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: textoApp))),
            if (verTodos != null)
              TextButton(onPressed: verTodos, child: Text('Ver todos', style: TextStyle(color: douradoTexto, fontWeight: FontWeight.w700))),
          ]),
        );

    return SafeArea(
      bottom: false,
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 10, 16, 24), children: [
        Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 720),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                Padding(
                  padding: const EdgeInsets.only(right: 12),
                  child: GestureDetector(onTap: () => setState(() => _aba = 5), child: AvatarCliente(dados: widget.dados, raio: 26)),
                ),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(nome.isEmpty ? 'Olá!' : 'Olá, $nome!', style: TextStyle(fontSize: 25, fontWeight: FontWeight.w900, color: textoApp)),
                    const SizedBox(height: 2),
                    Text('O que você deseja agendar hoje?', style: TextStyle(color: textoSuave, fontSize: 14.5)),
                  ]),
                ),
                BotaoLembretes(uid: uid, dados: widget.dados),
                const BotaoTrocarPerfilDestaque(),
              ]),
              const SizedBox(height: 14),
              TextField(
                onChanged: (v) => setState(() => _busca = v),
                textInputAction: TextInputAction.search,
                decoration: InputDecoration(
                  isDense: true,
                  filled: true,
                  fillColor: superficie,
                  hintText: 'Buscar serviço ou salão',
                  suffixIcon: Icon(Icons.search, color: textoApp),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(30), borderSide: BorderSide(color: linhaCor)),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(30), borderSide: BorderSide(color: linhaCor)),
                ),
              ),
              const SizedBox(height: 14),
              const DestaqueBlyse(),
              OrcamentoNoInicio(uid: uid, saloes: [for (final b in conhecidas.take(8)) (id: b.id, nome: b.nome)]),
              AvisosRespostas(uid: uid, todasBarbearias: true),
              const SizedBox(height: 16),
              Row(children: [
                for (final (i, g) in gruposServico.indexed) ...[
                  if (i > 0) const SizedBox(width: 10),
                  Expanded(
                    child: TileGrupo(
                      grupo: g,
                      selecionado: _grupo == g.nome,
                      onTap: () => setState(() => _grupo = _grupo == g.nome ? '' : g.nome),
                    ),
                  ),
                ],
              ]),
              if (destaques.isNotEmpty) ...[
                titulo(_grupo.isEmpty ? 'Serviços em destaque' : 'Serviços de $_grupo', verTodos: () => setState(() => _aba = 1)),
                SizedBox(
                  height: 178,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: destaques.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 12),
                    itemBuilder: (c, i) {
                      final (b, d) = destaques[i];
                      return CartaoServicoDestaque(
                        servico: d.data(),
                        salao: b.nome,
                        onTap: () => widget.aoAbrir(b.id, {'servicoId': d.id, 'aba': 1}),
                      );
                    },
                  ),
                ),
              ] else if (_grupo.isNotEmpty && conhecidas.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 14),
                  child: Text('Os salões ainda não têm serviços de $_grupo.', style: TextStyle(color: textoSuave)),
                ),
              if (saloes.isNotEmpty) ...[
                _tituloSaloes(_minhaPos != null ? 'Salões perto de você' : 'Salões no Blyse'),
                for (final b in saloes)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: CartaoSalaoCliente(
                      cfg: b,
                      distanciaKm: _distancia(b),
                      favorito: favoritas.contains(b.id),
                      onTap: () => widget.aoAbrir(b.id),
                      onFavoritar: () => favoritar(b.id, widget.dados, !favoritas.contains(b.id)),
                    ),
                  ),
              ] else if (q.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 18),
                  child: Text('Nada encontrado para "$_busca" nos salões.', textAlign: TextAlign.center, style: TextStyle(color: textoSuave)),
                ),
              const SizedBox(height: 4),
              _adicionarSalao(destaque: conhecidas.isEmpty),
            ]),
          ),
        ),
      ]),
    );
  }

  Widget _feed(List<AppConfig> conhecidas, Set<String> favoritas, List<Map<String, dynamic>> ultimos, Map<String, AppConfig> porId) {
    final nome = (str(widget.dados['nome']).isNotEmpty ? str(widget.dados['nome']) : str(auth.currentUser?.displayName)).trim().split(' ').first;
    final agendar = _aba == 1;
    final favs = conhecidas.where((b) => favoritas.contains(b.id)).toList();
    final outras = conhecidas.where((b) => !favoritas.contains(b.id)).toList();
    final perto = _minhaPos != null;
    return ListView(padding: const EdgeInsets.only(bottom: 24), children: [
      if (!agendar) AvisosRespostas(uid: auth.currentUser!.uid, todasBarbearias: true),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 2),
        child: Text(agendar ? 'Onde você quer agendar?' : 'Olá${nome.isEmpty ? '' : ', $nome'}!',
            style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
      ),
      if (conhecidas.isNotEmpty)
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: Text('Toque no preço do serviço para agendar: depois é só escolher a profissional, o dia e o horário.',
              style: TextStyle(color: textoSuave)),
        ),
      if (conhecidas.isEmpty) _adicionarSalao(destaque: true),
      _ultimos(ultimos, porId, favoritas),
      if (favs.isNotEmpty) ...[
        const Secao('⭐ Meus salões'),
        for (final b in favs) _item(b, true),
      ],
      if (outras.isNotEmpty) ...[
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: _tituloSaloes(perto ? 'Salões perto de você' : 'Outros salões no Blyse'),
        ),
        for (final b in outras) _item(b, false),
      ],
      if (conhecidas.isNotEmpty) _adicionarSalao(destaque: false),
    ]);
  }

  Widget _chats(List<String> ids, Map<String, AppConfig> porId) {
    final lista = ids.map((id) => porId[id]).whereType<AppConfig>().toList();
    if (lista.isEmpty) {
      return const Vazio('Converse com um salão depois de favoritá-la ou agendar com ela. Veja os salões em "Início".', icone: Icons.chat_bubble_outline);
    }
    return ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
      const Padding(padding: EdgeInsets.fromLTRB(16, 4, 16, 8), child: Text('Com qual salão você quer conversar?')),
      for (final b in lista)
        Card(
          child: ListTile(
            leading: _logo(b),
            title: Text(b.nome, style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: const Text('Abrir conversa'),
            trailing: const Icon(Icons.chat_bubble_outline),
            onTap: () => widget.aoAbrir(b.id, {'aba': 3}),
          ),
        ),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final favoritas = ((widget.dados['favoritas'] as List?) ?? const []).map((e) => str(e)).toSet();
    const titulos = ['Blyse', 'Agendar', 'Meus horários', 'Conversas', 'Meus pacotes', 'Meu perfil'];
    return Scaffold(
      // Início sem barra no topo (saudação, lembretes e troca de perfil ficam no próprio início)
      appBar: _aba == 0
          ? null
          : AppBar(
              title: Text(titulos[_aba]),
              actions: [
                if (auth.currentUser != null) BotaoLembretes(uid: auth.currentUser!.uid, dados: widget.dados),
                const BotaoTema(),
                const BotaoTrocarPerfilDestaque(),
              ],
            ),
      bottomNavigationBar: BarraCliente(aba: _aba, aoTocar: (i) => setState(() => _aba = i)),
      body: Builder(
        builder: (c) {
          final ultimosIds = ((widget.dados['ultimos'] as List?) ?? const []).whereType<Map>().map((e) => str(e['bid']));
          _acompanharSaloes({...favoritas, ...ultimosIds});
          final todas = _salaoPorId.values.where((b) => b.ativa).toList()..sort(_porProximidade);
          final porId = {for (final b in todas) b.id: b};
          final ultimos = ((widget.dados['ultimos'] as List?) ?? const [])
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
          final ids = _idsConhecidos(ultimos, favoritas);
          return switch (_aba) {
            2 => HistoricoClientePage(
                key: ValueKey(ids.join(',')),
                uid: auth.currentUser!.uid,
                embutido: true,
                limite: 5,
                barbearias: {for (final id in ids) id: porId[id]?.nome ?? ''},
              ),
            3 => _chats(ids, porId),
            4 => ListView(padding: const EdgeInsets.fromLTRB(12, 8, 12, 24), children: [
                MeusPacotesCliente(uid: auth.currentUser!.uid, barbearias: {for (final id in ids) id: porId[id]?.nome ?? ''}, mostrarVazio: true),
              ]),
            5 => _Perfil(uid: auth.currentUser!.uid, dados: widget.dados, barbearias: {for (final id in ids) id: porId[id]?.nome ?? ''}),
            0 => _inicio(todas, favoritas, ultimos, porId),
            _ => _feed(todas, favoritas, ultimos, porId),
          };
        },
      ),
    );
  }
}

/// Barra inferior do cliente: sempre visível (na lista de salões e dentro de cada uma).
/// A aba "Atendimento" (conversa com o salão) foi retirada do cliente; os índices internos das
/// outras abas continuam os mesmos (Pacotes = 4, Perfil = 5).
class BarraCliente extends StatelessWidget {
  final int aba;
  final ValueChanged<int> aoTocar;
  const BarraCliente({super.key, required this.aba, required this.aoTocar});
  static const _abas = [0, 1, 2, 4, 5];
  @override
  Widget build(BuildContext context) => NavigationBar(
        selectedIndex: _abas.contains(aba) ? _abas.indexOf(aba) : 0,
        backgroundColor: superficie,
        indicatorColor: azulMarinho.withAlpha(40),
        onDestinationSelected: (i) => aoTocar(_abas[i]),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Início'),
          NavigationDestination(icon: Icon(Icons.calendar_month_outlined), selectedIcon: Icon(Icons.calendar_month), label: 'Agendar'),
          NavigationDestination(icon: Icon(Icons.event_note_outlined), selectedIcon: Icon(Icons.event_note), label: 'Horários'),
          NavigationDestination(icon: Icon(Icons.card_giftcard_outlined), selectedIcon: Icon(Icons.card_giftcard), label: 'Pacotes'),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Perfil'),
        ],
      );
}

class ClienteShell extends StatefulWidget {
  final String uid;
  final Map<String, dynamic> dados;
  final VoidCallback aoVoltar;
  final Map<String, dynamic>? pre;
  const ClienteShell({super.key, required this.uid, required this.dados, required this.aoVoltar, this.pre});
  @override
  State<ClienteShell> createState() => _ClienteShellState();
}

class _ClienteShellState extends State<ClienteShell> {
  late int _aba = widget.pre == null ? 0 : (toInt(widget.pre!['aba']) > 0 ? toInt(widget.pre!['aba']) : 1);
  late Map<String, dynamic>? _pre = widget.pre;

  @override
  void initState() {
    super.initState();
    if (!emDemonstracaoCliente) registrarNotificacoes(widget.uid);
  }

  @override
  Widget build(BuildContext context) {
    final cfg = ConfigScope.of(context);
    final nome = str(widget.dados['nome']);
    final paginas = <Widget>[
      InicioSalaoCliente(
        irPara: (i) => setState(() => _aba = i),
        agendarServico: (id) => setState(() {
          _pre = {'servicoId': id, 'profissionalId': _pre?['profissionalId']};
          _aba = 1;
        }),
        uid: widget.uid,
        nome: nome,
        dados: widget.dados,
      ),
      _Agendar(key: ValueKey('ag${_pre?['servicoId']}'), uid: widget.uid, dados: widget.dados, pre: _pre, aoConcluir: () => setState(() {
        _pre = null;
        _aba = 2;
      })),
      _MeusHorarios(uid: widget.uid),
      ChatPage(clienteUid: widget.uid, titulo: cfg.nome, souAdmin: false, clienteNome: nome, comAppBar: false),
      ListView(padding: const EdgeInsets.fromLTRB(12, 8, 12, 24), children: [
        MeusPacotesCliente(uid: widget.uid, barbearias: {cfg.id: cfg.nome}, mostrarVazio: true),
      ]),
      _Perfil(uid: widget.uid, dados: widget.dados, aoVoltar: widget.aoVoltar),
    ];
    const titulos = ['', 'Agendar horário', 'Meus horários', 'Fale com o salão', 'Meus pacotes', 'Perfil'];
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(tooltip: 'Meus salões', icon: const Icon(Icons.arrow_back), onPressed: widget.aoVoltar),
        title: Row(children: [
          ClipRRect(borderRadius: BorderRadius.circular(8), child: const LogoBarbearia(tamanho: 32)),
          const SizedBox(width: 10),
          Expanded(child: Text(_aba == 0 ? cfg.nome : titulos[_aba], overflow: TextOverflow.ellipsis)),
        ]),

      ),
      body: paginas[_aba],
      bottomNavigationBar: BarraCliente(aba: _aba, aoTocar: (i) => setState(() => _aba = i)),
    );
  }
}

class _Agendar extends StatefulWidget {
  final String uid;
  final Map<String, dynamic> dados;
  final VoidCallback aoConcluir;
  final Map<String, dynamic>? pre;
  const _Agendar({super.key, required this.uid, required this.dados, required this.aoConcluir, this.pre});
  @override
  State<_Agendar> createState() => _AgendarState();
}

class _AgendarState extends State<_Agendar> {
  Doc? _servico;
  Doc? _prof;
  DateTime _dia = inicioDia(DateTime.now());
  DateTime? _hora;
  bool _salvando = false;
  Doc? _pacote; // pacote que o cliente quer comprar junto (paga no salão)
  int _passo = 0; // 0 serviço · 1 profissional · 2 data e horário · 3 resumo · 4 confirmado
  Map<String, dynamic>? _feito; // resumo do agendamento confirmado
  int _qtdProfs = 0;

  late final Future<List<List<Doc>>> _dados = Future.wait([
    col('servicos').orderBy('nome').get().then((s) => s.docs.where((d) => d.data()['ativo'] != false && d.data()['agendavel'] != false && toDouble(d.data()['preco']) > 0).toList()),
    col('profissionais').orderBy('nome').get().then((s) => s.docs.where((d) => d.data()['ativo'] != false).toList()),
    col('pacotes').get().then((s) => s.docs.where((d) => d.data()['ativo'] != false).toList()).catchError((_) => <Doc>[]),
  ]);

  @override
  void initState() {
    super.initState();
    // "Agendar de novo": já deixa marcados o serviço e a profissional da última vez
    final pre = widget.pre;
    _dados.then((l) {
      if (!mounted) return;
      setState(() {
        if (pre != null) {
          for (final d in l[0]) {
            if (d.id == str(pre['servicoId'])) _servico = d;
          }
          for (final d in l[1]) {
            if (d.id == str(pre['profissionalId'])) _prof = d;
          }
        }
        // só uma profissional: já deixa marcado
        if (_prof == null && l[1].length == 1) _prof = l[1].first;
        _qtdProfs = l[1].length;
        // veio de um serviço tocado no Início: pula para a próxima etapa
        if (_servico != null) _passo = _prof != null ? 2 : 1;
      });
    });
  }

  Future<void> _confirmar() async {
    if (_servico == null || _prof == null || _hora == null) return;
    final cfgB = ConfigScope.of(context);
    final nomeBarbearia = cfgB.nome;
    setState(() => _salvando = true);
    try {
      final agId = await AgendaService.criar(
        pagamentoExigido: cfgB.pagamentoApp == 'obrigatorio',
        clienteUid: widget.uid,
        clienteNome: str(widget.dados['nome']),
        clienteTelefone: str(widget.dados['telefone']),
        servico: _servico!.data(),
        servicoId: _servico!.id,
        profissional: _prof!.data(),
        profissionalId: _prof!.id,
        inicio: _hora!,
      );
      if (_pacote != null) {
        try {
          await PacotesService.pedirPeloApp(
            bid: barbeariaId,
            pacote: _pacote!,
            clienteUid: widget.uid,
            clienteNome: str(widget.dados['nome']),
            clienteTelefone: str(widget.dados['telefone']),
            agendamentoId: agId,
          );
        } catch (e) {
          if (mounted) aviso(context, 'Horário agendado, mas o pedido do pacote não foi registrado: $e');
        }
      }
      try {
        await favoritar(barbeariaId, widget.dados, true);
      } catch (_) {}
      try {
        await registrarUltimo(widget.uid, widget.dados, {
          'id': agId,
          'bid': barbeariaId,
          'barbeariaNome': nomeBarbearia,
          'servicoId': _servico!.id,
          'servicoNome': str(_servico!.data()['nome']),
          'profissionalId': _prof!.id,
          'profissionalNome': str(_prof!.data()['nome']),
          'data': Timestamp.fromDate(_hora!),
          'valor': toDouble(_servico!.data()['preco']),
        });
      } catch (_) {}
      if (!mounted) return;
      final comPacote = _pacote != null;
      final feito = {
        'servico': str(_servico!.data()['nome']),
        'profissional': str(_prof!.data()['nome']),
        'hora': _hora!,
        'valor': toDouble(_servico!.data()['preco']),
        'salao': nomeBarbearia,
        'endereco': cfgB.endereco,
      };
      if (comPacote) {
        aviso(context, 'Horário agendado! Pague o pacote no salão: os créditos aparecem aqui assim que ela confirmar.');
      } else if (cfgB.recebePeloApp) {
        final obrig = cfgB.pagamentoObrigatorio;
        final pagar = await showDialog<bool>(
          context: context,
          barrierDismissible: !obrig,
          builder: (c) => AlertDialog(
            title: Text(obrig ? 'Falta pagar para garantir o horário' : 'Horário agendado!'),
            content: Text(obrig
                ? 'Este salão pede o pagamento antecipado. Pague agora pelo Pix ou cartão — o horário fica reservado por $prazoPagamentoMin minutos.'
                : 'Quer já deixar pago pelo app (Pix ou cartão)? Você também pode pagar no salão.'),
            actions: [
              TextButton(onPressed: () => Navigator.pop(c, false), child: Text(obrig ? 'Pagar depois' : 'Pagar no salão')),
              FilledButton.icon(onPressed: () => Navigator.pop(c, true), icon: const Icon(Icons.pix), label: const Text('Pagar agora')),
            ],
          ),
        );
        if (pagar == true && mounted) await pagarAgendamento(context, agId);
      } else {
      }
      if (mounted) {
        setState(() {
          _feito = feito;
          _passo = 4;
          _hora = null;
          _pacote = null;
        });
      }
    } catch (e) {
      if (mounted) aviso(context, 'Não foi possível agendar: $e');
    } finally {
      if (mounted) setState(() => _salvando = false);
    }
  }

  /// Dia em que a profissional escolhida (ou o salão) atende.
  bool _atende(DateTime d, AppConfig cfg) =>
      _prof == null ? cfg.dias.contains(d.weekday) : periodosDoDia(_prof!.data(), cfg, d.weekday).isNotEmpty;

  /// Se o dia marcado não tem atendimento, pula para o próximo que tenha (até 60 dias).
  void _ajustarDia(AppConfig cfg) {
    if (_atende(_dia, cfg)) return;
    final hoje = inicioDia(DateTime.now());
    for (var i = 0; i <= 60; i++) {
      final d = DateTime(hoje.year, hoje.month, hoje.day + i);
      if (!d.isBefore(_dia) && _atende(d, cfg)) {
        _dia = d;
        return;
      }
    }
  }

  static const _meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  static const _semana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

  /// Título com voltar (estilo das telas do agendamento).
  Widget _topo(String titulo, {bool voltar = true}) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(children: [
          if (voltar)
            IconButton(
              tooltip: 'Voltar',
              icon: const Icon(Icons.arrow_back_ios_new, size: 20),
              onPressed: () => setState(() => _passo = (_passo == 2 && _qtdProfs <= 1) ? 0 : _passo - 1),
            )
          else
            const SizedBox(width: 12),
          Expanded(child: Text(titulo, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: textoApp))),
        ]),
      );

  Widget _cartao(List<Widget> filhos) => Container(
        decoration: BoxDecoration(
          color: superficie,
          borderRadius: BorderRadius.circular(22),
          boxShadow: const [BoxShadow(color: Color(0x1476003F), blurRadius: 18, offset: Offset(0, 6))],
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: filhos),
      );

  Widget _botao(String t, VoidCallback? f) => Padding(
        padding: const EdgeInsets.only(top: 18),
        child: FilledButton(onPressed: f, child: Text(t)),
      );

  /// Faixa da semana (Seg..Dom) com setas, como no calendário do Blyse.
  Widget _semanaDias(AppConfig cfg) {
    final hoje = inicioDia(DateTime.now());
    final limite = hoje.add(const Duration(days: 60));
    final seg = DateTime(_dia.year, _dia.month, _dia.day - (_dia.weekday - 1));
    final dias = [for (var i = 0; i < 7; i++) DateTime(seg.year, seg.month, seg.day + i)];
    void mover(int sem) {
      final alvo = DateTime(seg.year, seg.month, seg.day + 7 * sem);
      for (var i = 0; i < 7; i++) {
        final d = DateTime(alvo.year, alvo.month, alvo.day + i);
        if (!d.isBefore(hoje) && !d.isAfter(limite) && _atende(d, cfg)) {
          setState(() {
            _dia = d;
            _hora = null;
          });
          return;
        }
      }
      aviso(context, 'Sem horários nessa semana.');
    }

    return Column(children: [
      Row(children: [
        IconButton(tooltip: 'Semana anterior', icon: const Icon(Icons.chevron_left), onPressed: seg.isAfter(hoje) ? () => mover(-1) : null),
        Expanded(
          child: Text('${_meses[_dia.month - 1]} ${_dia.year}',
              textAlign: TextAlign.center, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: textoApp)),
        ),
        IconButton(tooltip: 'Próxima semana', icon: const Icon(Icons.chevron_right), onPressed: dias.last.isBefore(limite) ? () => mover(1) : null),
      ]),
      const SizedBox(height: 6),
      Row(children: [
        for (final d in dias)
          Expanded(
            child: Builder(builder: (context) {
              final ok = !d.isBefore(hoje) && !d.isAfter(limite) && _atende(d, cfg);
              final sel = mesmoDia(d, _dia);
              return Semantics(
                button: true,
                selected: sel,
                enabled: ok,
                label: '${_semana[d.weekday - 1]} ${d.day}',
                excludeSemantics: true,
                child: InkWell(
                  borderRadius: BorderRadius.circular(14),
                  onTap: ok
                      ? () => setState(() {
                            _dia = d;
                            _hora = null;
                          })
                      : null,
                  child: Container(
                    margin: const EdgeInsets.symmetric(horizontal: 2),
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    decoration: BoxDecoration(color: sel ? dourado : Colors.transparent, borderRadius: BorderRadius.circular(14)),
                    child: Column(children: [
                      Text(_semana[d.weekday - 1], style: TextStyle(fontSize: 12, color: sel ? corSobreAcao : textoSuave, fontWeight: FontWeight.w600)),
                      const SizedBox(height: 6),
                      Text('${d.day}',
                          style: TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w900,
                            color: sel ? corSobreAcao : (ok ? textoApp : textoSuave.withAlpha(90)),
                          )),
                    ]),
                  ),
                ),
              );
            }),
          ),
      ]),
    ]);
  }

  Widget _linhaResumo(IconData i, String rot, String valor) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(i, color: dourado, size: 24),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(rot, style: TextStyle(fontWeight: FontWeight.w800, color: textoApp, fontSize: 13.5)),
              Text(valor, style: TextStyle(color: textoMedio, fontSize: 14)),
            ]),
          ),
        ]),
      );

  String _dataLonga(DateTime h) {
    const nomes = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
    return '${nomes[h.weekday - 1]}, ${h.day} de ${_meses[h.month - 1].toLowerCase()} de ${h.year}';
  }

  Widget _passoServico(List<Doc> servicos, List<Doc> pacotes) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _topo('Escolher serviço', voltar: false),
        _cartao([
          for (var i = 0; i < servicos.length; i++) ...[
            if (i > 0) Divider(height: 1, indent: 16, endIndent: 16, color: linhaCor),
            Container(
              color: _servico?.id == servicos[i].id ? dourado.withAlpha(20) : null,
              child: LinhaServico(
                s: servicos[i].data(),
                onTap: () => setState(() {
                  _servico = servicos[i];
                  _hora = null;
                  _pacote = null;
                }),
              ),
            ),
          ],
        ]),
        if (_servico != null)
          _OfertaPacote(
            uid: widget.uid,
            servico: _servico!,
            pacotes: pacotes,
            escolhido: _pacote,
            aoEscolher: (p) => setState(() => _pacote = p),
          ),
        _botao('Continuar', _servico == null ? null : () => setState(() => _passo = _prof != null && _qtdProfs <= 1 ? 2 : 1)),
      ]);

  Widget _passoProfissional(List<Doc> profs, AppConfig cfg) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _topo('Selecionar profissional'),
        _cartao([
          for (var i = 0; i < profs.length; i++) ...[
            if (i > 0) Divider(height: 1, indent: 16, endIndent: 16, color: linhaCor),
            Semantics(
              selected: _prof?.id == profs[i].id,
              child: InkWell(
                onTap: () => setState(() {
                  _prof = profs[i];
                  _hora = null;
                  _ajustarDia(cfg);
                }),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  child: Row(children: [
                    AvatarProf(profs[i].data(), raio: 30, destaque: _prof?.id == profs[i].id),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(str(profs[i].data()['nome']), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5, color: textoApp)),
                        if (str(profs[i].data()['especialidade']).isNotEmpty)
                          Text(str(profs[i].data()['especialidade']), style: TextStyle(color: textoSuave, fontSize: 13)),
                      ]),
                    ),
                    Icon(_prof?.id == profs[i].id ? Icons.radio_button_checked : Icons.radio_button_unchecked,
                        color: _prof?.id == profs[i].id ? dourado : textoSuave),
                  ]),
                ),
              ),
            ),
          ],
        ]),
        _botao('Continuar', _prof == null ? null : () => setState(() => _passo = 2)),
      ]);

  Widget _passoHorario(AppConfig cfg) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _topo('Escolher data e horário'),
        _cartao([Padding(padding: const EdgeInsets.fromLTRB(6, 6, 6, 12), child: _semanaDias(cfg))]),
        const SizedBox(height: 18),
        Text('Horários disponíveis', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: textoApp)),
        const SizedBox(height: 8),
        SeletorHorario(
          profissionalId: _prof!.id,
          dia: _dia,
          duracaoMin: toInt(_servico!.data()['duracaoMin']) <= 0 ? 30 : toInt(_servico!.data()['duracaoMin']),
          selecionado: _hora,
          onSelect: (h) => setState(() => _hora = h),
        ),
        _botao(_hora == null ? 'Escolha um horário' : 'Confirmar agendamento', _hora == null ? null : () => setState(() => _passo = 3)),
      ]);

  Widget _passoResumo(AppConfig cfg) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _topo('Resumo do agendamento'),
        _cartao([
          Padding(
            padding: const EdgeInsets.all(14),
            child: Row(children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: SizedBox(
                  width: 64,
                  height: 64,
                  child: cfg.capa != null ? Image.memory(cfg.capa!, fit: BoxFit.cover) : const LogoBarbearia(tamanho: 64),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(cfg.nome, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: textoApp)),
                  if (cfg.endereco.isNotEmpty) Text(cfg.endereco, style: TextStyle(color: textoSuave, fontSize: 12.5)),
                ]),
              ),
            ]),
          ),
          Divider(height: 1, color: linhaCor),
          _linhaResumo(Icons.content_cut, 'Serviço', str(_servico!.data()['nome'])),
          _linhaResumo(Icons.person_outline, 'Profissional', str(_prof!.data()['nome'])),
          _linhaResumo(Icons.calendar_today_outlined, 'Data', _dataLonga(_hora!)),
          _linhaResumo(Icons.schedule, 'Horário', fmtHora(_hora!)),
          _linhaResumo(
            Icons.sell_outlined,
            'Valor',
            _pacote == null
                ? brl(toDouble(_servico!.data()['preco']))
                : 'Pacote "${_pacote!.data()['nome']}": ${brl(toDouble(_pacote!.data()['preco']))}, pago no salão (usa 1 crédito)',
          ),
        ]),
        _botao(_salvando ? 'Agendando...' : 'Confirmar e agendar', _salvando ? null : _confirmar),
      ]);

  Widget _passoConfirmado() {
    final f = _feito!;
    final h = f['hora'] as DateTime;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const SizedBox(height: 20),
      Center(
        child: Container(
          width: 96,
          height: 96,
          decoration: BoxDecoration(shape: BoxShape.circle, color: dourado, boxShadow: [BoxShadow(color: dourado.withAlpha(90), blurRadius: 24, offset: const Offset(0, 8))]),
          child: Icon(Icons.check_rounded, color: corSobreAcao, size: 58),
        ),
      ),
      const SizedBox(height: 18),
      Text('Agendamento\nconfirmado!', textAlign: TextAlign.center, style: TextStyle(fontSize: 26, height: 1.15, fontWeight: FontWeight.w900, color: textoApp)),
      const SizedBox(height: 8),
      Text('Seu horário está agendado. Você também receberá um lembrete.', textAlign: TextAlign.center, style: TextStyle(color: textoMedio)),
      const SizedBox(height: 18),
      _cartao([
        _linhaResumo(Icons.calendar_today_outlined, _dataLonga(h), '${f['servico']} com ${f['profissional']}'),
        _linhaResumo(Icons.schedule, fmtHora(h), brl(f['valor'] as double)),
        _linhaResumo(Icons.location_on_outlined, str(f['salao']), str(f['endereco']).isEmpty ? 'Até lá!' : str(f['endereco'])),
      ]),
      const SizedBox(height: 14),
      OutlinedButton.icon(
        onPressed: () => SharePlus.instance.share(ShareParams(
          text: 'Agendei ${f['servico']} no ${f['salao']}: ${_dataLonga(h)} às ${fmtHora(h)}. Agende você também: ${linkDoSalao(barbeariaId)}',
        )),
        icon: const Icon(Icons.ios_share),
        label: const Text('Compartilhar'),
      ),
      _botao('Ver meus agendamentos', widget.aoConcluir),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<List<Doc>>>(
      future: _dados,
      builder: (c, s) {
        if (s.hasError) return ErroTela(s.error);
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final servicos = s.data![0], profs = s.data![1], pacotes = s.data![2];
        if (servicos.isEmpty || profs.isEmpty) return const Vazio('Agendamento ainda não disponível neste salão.');
        final cfg = ConfigScope.of(context);
        _ajustarDia(cfg);
        var passo = _passo;
        if (passo >= 1 && _servico == null) passo = 0;
        if (passo >= 2 && _prof == null) passo = 1;
        if (passo == 3 && _hora == null) passo = 2;
        if (passo == 4 && _feito == null) passo = 0;
        final corpo = switch (passo) {
          0 => _passoServico(servicos, pacotes),
          1 => _passoProfissional(profs, cfg),
          2 => _passoHorario(cfg),
          3 => _passoResumo(cfg),
          _ => _passoConfirmado(),
        };
        return PopScope(
          canPop: passo == 0 || passo == 4,
          onPopInvokedWithResult: (pop, _) {
            if (!pop) setState(() => _passo = (passo == 2 && _qtdProfs <= 1) ? 0 : passo - 1);
          },
          child: ListView(padding: paddingFormulario(context), children: [
            Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: corpo)),
          ]),
        );
      },
    );
  }
}

/// No agendamento: mostra se o cliente já tem crédito para o serviço escolhido; se não tiver,
/// oferece os pacotes que incluem esse serviço (compra junto, paga no salão).
class _OfertaPacote extends StatelessWidget {
  final String uid;
  final Doc servico;
  final List<Doc> pacotes;
  final Doc? escolhido;
  final ValueChanged<Doc?> aoEscolher;
  const _OfertaPacote({required this.uid, required this.servico, required this.pacotes, required this.escolhido, required this.aoEscolher});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: PacotesService.vendas.where('clienteUid', isEqualTo: uid).snapshots(),
      builder: (c, s) {
        final meus = s.data?.docs ?? <Doc>[];
        // já tem crédito (ou pedido aguardando pagamento) para este serviço?
        for (final d in meus) {
          final m = d.data();
          final pend = m['status'] == 'pendente';
          if (!pend && !PacotesService.utilizavel(m)) continue;
          for (final it in PacotesService.itensDe(m)) {
            if (str(it['servicoId']) != servico.id) continue;
            final resta = toInt(it['qtd']) - toInt(it['usados']);
            if (resta <= 0) continue;
            return Card(
              margin: const EdgeInsets.only(top: 10),
              color: verdeOk.withAlpha(25),
              child: ListTile(
                leading: const Icon(Icons.confirmation_number_outlined, color: verdeOk),
                title: Text(pend ? 'Pacote "${m['pacoteNome']}" aguardando pagamento' : 'Você tem $resta crédito(s) de ${it['nome']}',
                    style: const TextStyle(fontWeight: FontWeight.w800)),
                subtitle: Text(pend
                    ? 'Pague no salão: este atendimento usa 1 crédito do pacote.'
                    : 'Do pacote "${m['pacoteNome']}". Este atendimento usa 1 crédito (sem custo na comanda).'),
              ),
            );
          }
        }
        final comServico = pacotes.where((p) => ((p.data()['itens'] as List?) ?? []).whereType<Map>().any((i) => str(i['servicoId']) == servico.id)).toList()
          ..sort((a, b) => toDouble(a.data()['preco']).compareTo(toDouble(b.data()['preco'])));
        if (comServico.isEmpty) return const SizedBox();
        final avulso = toDouble(servico.data()['preco']);
        return Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('Economize com um pacote (opcional)', style: TextStyle(fontWeight: FontWeight.w800, color: Theme.of(context).colorScheme.primary)),
            const SizedBox(height: 4),
            for (final p in comServico)
              Builder(builder: (c) {
                final m = p.data();
                final itens = ((m['itens'] as List?) ?? []).whereType<Map>().toList();
                final qtdServ = itens.where((i) => str(i['servicoId']) == servico.id).fold<int>(0, (a, i) => a + toInt(i['qtd']));
                final sel = escolhido?.id == p.id;
                final unico = itens.length == 1 && qtdServ > 0 ? toDouble(m['preco']) / qtdServ : null;
                return Card(
                  margin: const EdgeInsets.only(top: 6),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                    side: BorderSide(color: sel ? verdeOk : linhaCor, width: sel ? 2 : 1),
                  ),
                  child: CheckboxListTile(
                    value: sel,
                    activeColor: verdeOk,
                    onChanged: (v) => aoEscolher(v == true ? p : null),
                    title: Text('${m['nome']} — ${brl(toDouble(m['preco']))}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    subtitle: Text([
                      itens.map((i) => '${toInt(i['qtd'])}x ${i['nome']}').join(' + '),
                      if (unico != null && unico < avulso) 'sai ${brl(unico)} cada (avulso ${brl(avulso)})',
                      if (toInt(m['validadeDias']) > 0) 'validade ${toInt(m['validadeDias'])} dias',
                      'Comprar junto e pagar no salão',
                    ].join(' • ')),
                  ),
                );
              }),
          ]),
        );
      },
    );
  }
}

class _MeusHorarios extends StatelessWidget {
  final String uid;
  const _MeusHorarios({required this.uid});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: col('agendamentos').where('clienteUid', isEqualTo: uid).snapshots(),
      builder: (c, s) {
        if (s.hasError) return ErroTela(s.error);
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final agora = DateTime.now();
        final docs = s.data!.docs.where((d) => !ocultoDoCliente(d.data())).toList()..sort((a, b) => toDate(a.data()['data'])!.compareTo(toDate(b.data()['data'])!));
        final proximos = docs.where((d) => d.data()['status'] == 'agendado' && toDate(d.data()['data'])!.isAfter(agora)).toList();
        final historico = docs.reversed.where((d) => !proximos.contains(d)).take(30).toList();
        if (docs.isEmpty) return const Vazio('Você ainda não tem horários. Toque em "Agendar".', icone: Icons.event);
        return ListView(children: [
          AvisosRespostas(uid: uid),
          const Secao('Próximos'),
          if (proximos.isEmpty) const Padding(padding: EdgeInsets.all(16), child: Text('Nenhum horário marcado.')),
          for (final d in proximos)
            _CartaoHorario(d: d),
          const Secao('Histórico'),
          for (final d in historico)
            ListTile(
              dense: true,
              title: Text('${fmtData(toDate(d.data()['data'])!)} • ${d.data()['servicoNome']}'),
              subtitle: Text('${statusAgendamento[str(d.data()['status'])] ?? 'Pendente'}'
                  '${d.data()['reagendadoEm'] != null ? ' · reagendado' : ''}'
                  '${d.data()['status'] == 'cancelado' && d.data()['canceladoEm'] != null ? ' em ${fmtDataHora(toDate(d.data()['canceladoEm'])!)}' : ''}'
                  '${d.data()['status'] == 'recusado' && str(d.data()['motivoRecusa']).isNotEmpty ? ' — ${d.data()['motivoRecusa']}' : ''}'),
            ),
        ]);
      },
    );
  }
}

class _Perfil extends StatelessWidget {
  final String uid;
  final Map<String, dynamic> dados;
  final VoidCallback? aoVoltar;
  final Map<String, String> barbearias; // id → nome (para "Meus pacotes")
  const _Perfil({required this.uid, required this.dados, this.aoVoltar, this.barbearias = const {}});

  @override
  Widget build(BuildContext context) {
    final nome = TextEditingController(text: str(dados['nome']));
    final tel = TextEditingController(text: str(dados['telefone']));
    return ListView(padding: paddingFormulario(context), children: [
      FotoPerfilCliente(uid: uid, dados: dados),
      const SizedBox(height: 8),
      Text(str(dados['email']), textAlign: TextAlign.center, style: TextStyle(color: textoSuave)),
      espaco,
      TextField(
        controller: nome,
        textCapitalization: TextCapitalization.words,
        decoration: rotulo('Seu nome').copyWith(helperText: 'Aparece no início do app: "Olá, seu nome!"'),
      ),
      espaco,
      TextField(controller: tel, keyboardType: TextInputType.phone, decoration: rotulo('Telefone / WhatsApp')),
      espaco,
      ItemLembretes(uid: uid, dados: dados),
      const ItemTema(),
      espaco,
      FilledButton(
        onPressed: () async {
          await usersRef.doc(uid).update({'nome': nome.text.trim(), 'telefone': tel.text.trim()});
          // Atualiza o cadastro nos salões favoritos
          for (final bid in ((dados['favoritas'] as List?) ?? const []).map((e) => str(e))) {
            try {
              await db.collection('barbearias').doc(bid).collection('clientes').doc(uid).set(
                {'nome': nome.text.trim(), 'telefone': tel.text.trim()},
                SetOptions(merge: true),
              );
            } catch (_) {}
          }
          if (context.mounted) aviso(context, 'Dados salvos.');
        },
        child: const Text('Salvar'),
      ),
      const SizedBox(height: 24),
      if (aoVoltar != null) ...[
        OutlinedButton.icon(
          onPressed: aoVoltar,
          icon: const Icon(Icons.storefront),
          label: const Text('Ver todos os salões'),
        ),
        const SizedBox(height: 8),
      ],
      const ItensConta(),
      const SizedBox(height: 16),
      BotoesSairExcluir(dados: dados),
      const SizedBox(height: 16),
      Text('O app Blyse é grátis para clientes.', textAlign: TextAlign.center, style: TextStyle(color: textoSuave)),
    ]);
  }
}


/// Foto da cliente (guardada no cadastro dela, em tamanho pequeno). Toque para trocar ou tirar.
class FotoPerfilCliente extends StatefulWidget {
  final String uid;
  final Map<String, dynamic> dados;
  const FotoPerfilCliente({super.key, required this.uid, required this.dados});
  @override
  State<FotoPerfilCliente> createState() => _FotoPerfilClienteState();
}

class _FotoPerfilClienteState extends State<FotoPerfilCliente> {
  bool _salvando = false;

  Future<void> _escolher() async {
    final temFoto = str(widget.dados['foto']).isNotEmpty;
    final op = await showModalBottomSheet<String>(
      context: context,
      builder: (c) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(leading: const Icon(Icons.photo_library_outlined), title: const Text('Escolher da galeria'), onTap: () => Navigator.pop(c, 'galeria')),
          ListTile(leading: const Icon(Icons.photo_camera_outlined), title: const Text('Tirar uma foto'), onTap: () => Navigator.pop(c, 'camera')),
          if (temFoto) ListTile(leading: const Icon(Icons.delete_outline), title: const Text('Tirar a foto'), onTap: () => Navigator.pop(c, 'tirar')),
        ]),
      ),
    );
    if (op == null || !mounted) return;
    setState(() => _salvando = true);
    try {
      if (op == 'tirar') {
        await usersRef.doc(widget.uid).update({'foto': ''});
      } else {
        final img = await ImagePicker().pickImage(
          source: op == 'camera' ? ImageSource.camera : ImageSource.gallery,
          maxWidth: 480,
          maxHeight: 480,
          imageQuality: 72,
        );
        if (img == null) return;
        final b = await img.readAsBytes();
        if (b.length > 210000) {
          if (mounted) aviso(context, 'Essa foto ficou grande demais. Tente outra.');
          return;
        }
        await usersRef.doc(widget.uid).update({'foto': base64Encode(b)});
      }
      if (mounted) aviso(context, op == 'tirar' ? 'Foto removida.' : 'Foto salva.');
    } catch (e) {
      if (mounted) aviso(context, 'Não foi possível salvar a foto: $e');
    } finally {
      if (mounted) setState(() => _salvando = false);
    }
  }

  @override
  Widget build(BuildContext context) => Center(
        child: Semantics(
          button: true,
          label: 'Trocar a foto do perfil',
          excludeSemantics: true,
          child: GestureDetector(
            onTap: _salvando ? null : _escolher,
            child: Stack(clipBehavior: Clip.none, children: [
              AvatarCliente(dados: widget.dados, raio: 52),
              Positioned(
                right: -2,
                bottom: -2,
                child: CircleAvatar(
                  radius: 18,
                  backgroundColor: dourado,
                  child: _salvando
                      ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.photo_camera, color: Colors.white, size: 18),
                ),
              ),
            ]),
          ),
        ),
      );
}

/// Foto da cliente, ou a inicial do nome quando ela ainda não pôs foto.
class AvatarCliente extends StatelessWidget {
  final Map<String, dynamic> dados;
  final double raio;
  const AvatarCliente({super.key, required this.dados, this.raio = 22});
  @override
  Widget build(BuildContext context) {
    final foto = str(dados['foto']);
    final nome = str(dados['nome']).trim();
    if (foto.isNotEmpty) {
      try {
        return CircleAvatar(radius: raio, backgroundImage: MemoryImage(base64Decode(foto)));
      } catch (_) {}
    }
    return CircleAvatar(
      radius: raio,
      backgroundColor: dourado,
      child: nome.isEmpty
          ? Icon(Icons.person, color: Colors.white, size: raio)
          : Text(nome[0].toUpperCase(), style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: raio * .8)),
    );
  }
}

/// "Meus pacotes" do cliente: os pacotes de cada salão, ligados ao login do app e ao e-mail do cadastro,
/// com os créditos comprados, usados e disponíveis por serviço, a validade e a situação.
class MeusPacotesCliente extends StatelessWidget {
  final String uid;
  final Map<String, String> barbearias;
  final bool mostrarVazio; // aba "Pacotes": avisa quando ainda não há nenhum
  const MeusPacotesCliente({super.key, required this.uid, required this.barbearias, this.mostrarVazio = false});

  @override
  Widget build(BuildContext context) {
    final email = str(auth.currentUser?.email).trim().toLowerCase();
    final ref = <String, Stream<List<Doc>>>{for (final e in barbearias.entries) e.key: _pacotes(e.key, email)};
    return StreamBuilder<Map<String, List<Doc>>>(
      stream: _juntar(ref),
      builder: (c, s) {
        final porBarb = s.data ?? const <String, List<Doc>>{};
        final temAlgum = porBarb.values.any((l) => l.isNotEmpty);
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (mostrarVazio && s.hasData && !temAlgum)
            const Padding(
              padding: EdgeInsets.only(top: 40),
              child: Vazio('Você ainda não tem pacotes. Quando comprar um pacote num salão, os créditos aparecem aqui.',
                  icone: Icons.card_giftcard),
            ),
          for (final e in barbearias.entries)
            if ((porBarb[e.key] ?? const []).isNotEmpty) ...[
              Secao('Meus pacotes — ${e.value.isEmpty ? 'barbearia' : e.value}'),
              for (final d in porBarb[e.key]!) _CartaoMeuPacote(v: d.data()),
            ],
        ]);
      },
    );
  }

  /// Pacotes do cliente num salão: pelo login do app, pelo cadastro (mesmo id) e pelo e-mail.
  Stream<List<Doc>> _pacotes(String bid, String email) {
    final c = db.collection('barbearias').doc(bid).collection('pacotes_vendidos');
    final fontes = <Stream<List<Doc>>>[
      c.where('clienteUid', isEqualTo: uid).snapshots().map((q) => q.docs),
      c.where('clienteId', isEqualTo: uid).snapshots().map((q) => q.docs),
      if (email.isNotEmpty) c.where('clienteEmail', isEqualTo: email).snapshots().map((q) => q.docs),
    ];
    return _juntar({for (var k = 0; k < fontes.length; k++) '$k': fontes[k].handleError((_) {})}).map((m) {
      final porId = <String, Doc>{for (final l in m.values) for (final d in l) d.id: d};
      return porId.values.where((d) => d.data()['status'] != 'cancelado').toList()
        ..sort((a, b) {
          int ordem(Map<String, dynamic> v) => v['status'] == 'pendente' ? 0 : (PacotesService.encerrado(v) ? 2 : 1);
          final o = ordem(a.data()).compareTo(ordem(b.data()));
          if (o != 0) return o;
          final da = toDate(a.data()['pagoEm'] ?? a.data()['vendidoEm'] ?? a.data()['pedidoEm']) ?? DateTime(2000);
          final dbb = toDate(b.data()['pagoEm'] ?? b.data()['vendidoEm'] ?? b.data()['pedidoEm']) ?? DateTime(2000);
          return dbb.compareTo(da);
        });
    });
  }
}

/// Junta vários streams num mapa com o último valor de cada um (emite quando qualquer um muda).
Stream<Map<String, T>> _juntar<T>(Map<String, Stream<T>> fontes) {
  if (fontes.isEmpty) return Stream.value(<String, T>{});
  final atual = <String, T>{};
  late final StreamController<Map<String, T>> ctrl;
  final subs = <StreamSubscription<T>>[];
  ctrl = StreamController<Map<String, T>>(
    onListen: () {
      for (final e in fontes.entries) {
        subs.add(e.value.listen((v) {
          atual[e.key] = v;
          ctrl.add(Map.of(atual));
        }, onError: (_) {}));
      }
    },
    onCancel: () async {
      for (final s in subs) {
        await s.cancel();
      }
    },
  );
  return ctrl.stream;
}

class _CartaoMeuPacote extends StatelessWidget {
  final Map<String, dynamic> v;
  const _CartaoMeuPacote({required this.v});
  @override
  Widget build(BuildContext context) {
    final pend = v['status'] == 'pendente';
    final enc = !pend && PacotesService.encerrado(v);
    final total = PacotesService.creditosTotais(v);
    final disp = pend ? 0 : PacotesService.saldo(v);
    final usados = pend ? 0 : (total - disp).clamp(0, total);
    final comprado = toDate(v['pagoEm'] ?? v['vendidoEm'] ?? v['pedidoEm']);
    final validade = toDate(v['validadeAte']);
    final cor = pend ? laranja : (enc ? textoSuave : verdeOk);
    return Card(
      margin: const EdgeInsets.symmetric(vertical: 4),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Icon(pend ? Icons.hourglass_top : Icons.confirmation_number_outlined, color: cor),
            const SizedBox(width: 8),
            Expanded(child: Text(str(v['pacoteNome']), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(color: cor.withAlpha(30), borderRadius: BorderRadius.circular(12)),
              child: Text(PacotesService.statusTexto(v), style: TextStyle(color: cor, fontSize: 12, fontWeight: FontWeight.w700)),
            ),
          ]),
          const SizedBox(height: 6),
          Text([
            if (comprado != null) '${pend ? 'Pedido em' : 'Comprado em'} ${fmtData(comprado)}',
            if (validade != null && !pend) 'vale até ${fmtData(validade)}',
            if (toDouble(v['valorVenda']) > 0) brl(toDouble(v['valorVenda'])),
          ].join(' · '), style: TextStyle(color: textoSuave, fontSize: 12.5)),
          if (pend)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text('Pague no salão para liberar os $total crédito(s).', style: const TextStyle(color: laranja, fontWeight: FontWeight.w600)),
            )
          else ...[
            const SizedBox(height: 8),
            Row(children: [
              _Numero('Comprados', '$total'),
              _Numero('Usados', '$usados'),
              _Numero('Disponíveis', '$disp', cor: disp > 0 ? verdeOk : null),
            ]),
            const SizedBox(height: 6),
            for (final it in PacotesService.itensDe(v))
              Text('• ${str(it['nome'])}: ${(toInt(it['qtd']) - toInt(it['usados'])).clamp(0, toInt(it['qtd']))} de ${toInt(it['qtd'])} disponíveis',
                  style: const TextStyle(fontSize: 13)),
          ],
        ]),
      ),
    );
  }
}

class _Numero extends StatelessWidget {
  final String rotulo, valor;
  final Color? cor;
  const _Numero(this.rotulo, this.valor, {this.cor});
  @override
  Widget build(BuildContext context) => Expanded(
        child: Column(children: [
          Text(valor, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: cor)),
          Text(rotulo, style: TextStyle(color: textoSuave, fontSize: 11.5)),
        ]),
      );
}

/// Serviços com preço do salão, lado a lado (estilo cardápio): tocar no preço já começa o agendamento.
class ServicosPrecos extends StatelessWidget {
  final String bid;
  final ValueChanged<String> aoEscolher;
  const ServicosPrecos({super.key, required this.bid, required this.aoEscolher});
  static final _cache = <String, Future<List<Doc>>>{};

  Future<List<Doc>> _carregar() async {
    final q = await db.collection('barbearias').doc(bid).collection('servicos').limit(30).get();
    final l = q.docs.where((d) => d.data()['ativo'] != false && str(d.data()['nome']).isNotEmpty).toList()
      ..sort((a, b) => toDouble(a.data()['preco']).compareTo(toDouble(b.data()['preco'])));
    return l;
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Doc>>(
        future: _cache.putIfAbsent(bid, _carregar),
        builder: (c, s) {
          final l = s.data ?? const <Doc>[];
          if (l.isEmpty) return const SizedBox(height: 4);
          return SizedBox(
            height: 74,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(12, 4, 12, 4),
              itemCount: l.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (c, i) {
                final m = l[i].data();
                return Material(
                  color: superficie2,
                  borderRadius: BorderRadius.circular(14),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: () => aoEscolher(l[i].id),
                    child: Container(
                      constraints: const BoxConstraints(minWidth: 110, maxWidth: 170),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                        Text(str(m['nome']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                        const SizedBox(height: 2),
                        Text(brl(toDouble(m['preco'])), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: douradoTexto)),
                      ]),
                    ),
                  ),
                );
              },
            ),
          );
        },
      );
}

/// Histórico completo do cliente em todos os salões onde já agendou (lido do banco).
class HistoricoClientePage extends StatefulWidget {
  final String uid;
  final Map<String, String> barbearias; // id → nome
  final bool embutido; // dentro da aba "Horários" (sem barra de título própria)
  /// Mostra só os N agendamentos mais recentes, com o atalho para o histórico completo.
  final int? limite;
  const HistoricoClientePage({super.key, required this.uid, required this.barbearias, this.embutido = false, this.limite});
  @override
  State<HistoricoClientePage> createState() => _HistoricoClientePageState();
}

class _HistoricoClientePageState extends State<HistoricoClientePage> {
  String get uid => widget.uid;
  Map<String, String> get barbearias => widget.barbearias;
  late final Future<List<(String, Map<String, dynamic>)>> _futuro = _carregar();

  Future<List<(String, Map<String, dynamic>)>> _carregar() async {
    final out = <(String, Map<String, dynamic>)>[];
    await Future.wait(barbearias.keys.map((bid) async {
      try {
        final q = await db.collection('barbearias').doc(bid).collection('agendamentos').where('clienteUid', isEqualTo: uid).get();
        for (final d in q.docs) {
          out.add((bid, d.data()));
        }
      } catch (_) {}
    }));
    out.sort((a, b) => (toDate(b.$2['data']) ?? DateTime(2000)).compareTo(toDate(a.$2['data']) ?? DateTime(2000)));
    return out;
  }

  @override
  Widget build(BuildContext context) {
    final corpo = FutureBuilder<List<(String, Map<String, dynamic>)>>(
        future: _futuro,
        builder: (c, s) {
          if (!s.hasData) return const Center(child: CircularProgressIndicator());
          final agora = DateTime.now();
          final todos = s.data!.where((e) => e.$2['tipo'] != 'bloqueio' && !ocultoDoCliente(e.$2)).toList();
          if (todos.isEmpty) return const Vazio('Você ainda não tem agendamentos.', icone: Icons.event);
          final futuros = todos.where((e) => e.$2['status'] == 'agendado' && (toDate(e.$2['data'])?.isAfter(agora) ?? false)).toList().reversed.toList();
          final passados = todos.where((e) => !futuros.contains(e)).toList();
          Widget linha((String, Map<String, dynamic>) e) {
            final m = e.$2;
            final quando = toDate(m['data'])!;
            final st = switch (str(m['status'])) {
              'concluido' => ('Concluído', verdeOk),
              'cancelado' => ('Cancelado', vermelho),
              'recusado' => ('Recusado', vermelho),
              _ => quando.isAfter(agora)
                  ? (aguardandoResposta(m, agora) ? 'Aguardando confirmação' : 'Confirmado', douradoTexto)
                  : ('Não concluído', textoSuave),
            };
            return Card(
              child: ListTile(
                title: Text('${fmtData(quando)} às ${fmtHora(quando)} · ${barbearias[e.$1] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text('${str(m['servicoNome'])} com ${str(m['profissionalNome'])}'),
                trailing: Text(st.$1, style: TextStyle(color: st.$2, fontWeight: FontWeight.w700, fontSize: 12)),
              ),
            );
          }

          final limite = widget.limite;
          if (limite != null) {
            final recentes = todos.take(limite).toList();
            return ListView(padding: const EdgeInsets.only(bottom: 24), children: [
              Secao(recentes.length == 1 ? 'Último agendamento' : 'Últimos ${recentes.length} agendamentos'),
              for (final e in recentes) linha(e),
              if (todos.length > recentes.length)
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                  child: OutlinedButton.icon(
                    onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => HistoricoClientePage(uid: uid, barbearias: barbearias))),
                    icon: const Icon(Icons.history),
                    label: Text('Ver histórico completo (${todos.length})'),
                  ),
                ),
            ]);
          }
          return ListView(padding: const EdgeInsets.only(bottom: 24), children: [
            Secao('Próximos (${futuros.length})'),
            if (futuros.isEmpty) const Padding(padding: EdgeInsets.all(16), child: Text('Nenhum horário marcado.')),
            for (final e in futuros) linha(e),
            Secao('Realizados e anteriores (${passados.length})'),
            for (final e in passados) linha(e),
          ]);
        },
      );
    if (widget.embutido) return corpo;
    return Scaffold(appBar: AppBar(title: const Text('Meus agendamentos')), body: corpo);
  }
}


/// Próximo horário do cliente com Reagendar e Cancelar (respeitando a antecedência do salão).
class _CartaoHorario extends StatelessWidget {
  final Doc d;
  const _CartaoHorario({required this.d});
  @override
  Widget build(BuildContext context) {
    final cfg = ConfigScope.of(context);
    final m = d.data();
    final ini = toDate(m['data'])!;
    final limite = ini.subtract(Duration(hours: cfg.antecedenciaCancelHoras));
    final pode = DateTime.now().isBefore(limite);
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 8, 6),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${fmtData(ini)} às ${fmtHora(ini)}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          Text('${m['servicoNome']} com ${m['profissionalNome']} · ${toInt(m['duracaoMin'])} min'),
          Text(m['confirmado'] == true ? 'Aceito por ${str(m['profissionalNome']).split(' ').first}' : 'Aguardando ${str(m['profissionalNome']).split(' ').first} aceitar',
              style: TextStyle(color: m['confirmado'] == true ? verdeOk : douradoTexto, fontWeight: FontWeight.w600, fontSize: 13)),
          FaixaPagamentoCliente(agendamentoId: d.id, ag: m),
          if (!pode)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text('Para alterar com menos de ${cfg.antecedenciaCancelHoras}h, fale com o salão.',
                  style: TextStyle(color: textoSuave, fontSize: 12.5)),
            ),
          Row(mainAxisAlignment: MainAxisAlignment.end, children: [
            TextButton.icon(
              onPressed: !pode
                  ? null
                  : () => Navigator.push(context, MaterialPageRoute(builder: (_) => ConfigScope(config: cfg, child: ReagendarClientePage(ag: d)))),
              icon: const Icon(Icons.edit_calendar, size: 18),
              label: const Text('Reagendar'),
            ),
            TextButton.icon(
              onPressed: !pode
                  ? null
                  : () async {
                      if (!await confirmar(context, 'Cancelar o horário de ${fmtData(ini)} às ${fmtHora(ini)}?${agendamentoPago(m) ? '\nO valor pago pelo app volta para você automaticamente.' : ''}', ok: 'Cancelar horário')) return;
                      try {
                        await AgendaService.cancelar(d.id, por: 'cliente');
                        if (context.mounted) aviso(context, 'Horário cancelado.');
                      } catch (e) {
                        if (context.mounted) aviso(context, '$e');
                      }
                    },
              icon: const Icon(Icons.event_busy, size: 18, color: vermelho),
              label: const Text('Cancelar', style: TextStyle(color: vermelho)),
            ),
          ]),
        ]),
      ),
    );
  }
}

/// Reagendamento pelo cliente: nova data → só horários realmente livres → confirmar. Atualiza o mesmo agendamento.
class ReagendarClientePage extends StatefulWidget {
  final Doc ag;
  const ReagendarClientePage({super.key, required this.ag});
  @override
  State<ReagendarClientePage> createState() => _ReagendarClientePageState();
}

class _ReagendarClientePageState extends State<ReagendarClientePage> {
  late final m = widget.ag.data();
  late DateTime _dia = inicioDia(toDate(m['data'])!.isBefore(DateTime.now()) ? DateTime.now() : toDate(m['data'])!);
  DateTime? _hora;
  bool _salvando = false;

  @override
  Widget build(BuildContext context) {
    final cfg = ConfigScope.of(context);
    final dur = toDate(m['fim'])!.difference(toDate(m['data'])!).inMinutes;
    final hoje = inicioDia(DateTime.now());
    final dias = [for (var i = 0; i < 30; i++) hoje.add(Duration(days: i))].where((d) => cfg.dias.contains(d.weekday)).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('Reagendar')),
      body: ListView(padding: paddingFormulario(context), children: [
        Text('${m['servicoNome']} com ${m['profissionalNome']} · $dur min', style: const TextStyle(fontWeight: FontWeight.w700)),
        Text('Horário atual: ${fmtData(toDate(m['data'])!)} às ${fmtHora(toDate(m['data'])!)}', style: TextStyle(color: textoSuave)),
        const SizedBox(height: 16),
        const Text('1. Escolha a nova data', style: TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        SizedBox(
          height: 66,
          child: ListView(scrollDirection: Axis.horizontal, children: [
            for (final d in dias)
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text('${fmtDiaSemana(d)}\n${d.day}/${d.month}', textAlign: TextAlign.center),
                  selected: mesmoDia(d, _dia),
                  onSelected: (_) => setState(() {
                    _dia = d;
                    _hora = null;
                  }),
                ),
              ),
          ]),
        ),
        const SizedBox(height: 16),
        const Text('2. Escolha um horário livre', style: TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        SeletorHorario(
          key: ValueKey('r_${_dia.toIso8601String()}'),
          profissionalId: str(m['profissionalId']),
          dia: _dia,
          duracaoMin: dur,
          selecionado: _hora,
          ignorarId: widget.ag.id,
          onSelect: (h) => setState(() => _hora = h),
        ),
        const SizedBox(height: 20),
        FilledButton(
          onPressed: _hora == null || _salvando
              ? null
              : () async {
                  setState(() => _salvando = true);
                  try {
                    await AgendaService.reagendar(widget.ag, inicio: _hora!, por: 'cliente');
                    if (!context.mounted) return;
                    aviso(context, 'Reagendado para ${fmtData(_hora!)} às ${fmtHora(_hora!)}.');
                    Navigator.pop(context);
                  } catch (e) {
                    if (context.mounted) aviso(context, '$e');
                    setState(() => _salvando = false);
                  }
                },
          child: Text(_hora == null ? 'Escolha um horário' : '3. Confirmar ${fmtData(_hora!)} às ${fmtHora(_hora!)}'),
        ),
      ]),
    );
  }
}


/// Avisos ao cliente: a profissional aceitou ou recusou o agendamento. Some quando o cliente toca em "Ok".
class AvisosRespostas extends StatelessWidget {
  final String uid;
  final bool todasBarbearias; // na lista "Meus salões": avisos de qualquer salão
  const AvisosRespostas({super.key, required this.uid, this.todasBarbearias = false});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: (todasBarbearias ? db.collectionGroup('agendamentos') : col('agendamentos'))
          .where('clienteUid', isEqualTo: uid)
          .where('avisoCliente', isEqualTo: true)
          .snapshots(),
      builder: (c, s) {
        final docs = (s.data?.docs ?? <Doc>[]).where((d) => !ocultoDoCliente(d.data())).toList();
        if (docs.isEmpty) return const SizedBox();
        return Column(children: [
          for (final d in docs)
            Builder(builder: (context) {
              final m = d.data();
              final aceito = m['resposta'] == 'aceito';
              final quando = toDate(m['data'])!;
              final barbeiro = str(m['profissionalNome']).split(' ').first;
              return Container(
                margin: const EdgeInsets.fromLTRB(12, 10, 12, 0),
                padding: const EdgeInsets.fromLTRB(14, 12, 6, 8),
                decoration: BoxDecoration(
                  color: aceito ? tintVerde : tintVermelho,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: aceito ? verdeOk : vermelho),
                ),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Icon(aceito ? Icons.check_circle : Icons.cancel, color: aceito ? verdeOk : vermelho),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(aceito ? '$barbeiro aceitou seu horário!' : '$barbeiro não pôde aceitar seu horário',
                          style: TextStyle(fontWeight: FontWeight.w800, color: aceito ? verdeOk : vermelho)),
                      Text('${str(m['servicoNome'])} · ${fmtDiaSemana(quando)} ${fmtData(quando)} às ${fmtHora(quando)}'),
                      if (!aceito)
                        Text(
                          '${str(m['motivoRecusa']).isEmpty ? '' : 'Motivo: ${m['motivoRecusa']}. '}O horário foi liberado — agende outro quando quiser.',
                          style: TextStyle(color: textoSuave, fontSize: 13),
                        ),
                    ]),
                  ),
                  TextButton(
                    onPressed: () => d.reference.update({'avisoCliente': false}).catchError((_) {}),
                    child: const Text('Ok'),
                  ),
                ]),
              );
            }),
        ]);
      },
    );
  }
}

/// Login anônimo (demonstração) não recebe notificações.
bool get emDemonstracaoCliente => auth.currentUser?.isAnonymous == true;

/// Pacotes à venda, em destaque logo no início do salão (celular, tablet e computador):
/// o que vem no pacote, preço, quanto economiza em relação aos serviços avulsos e validade.
/// "Comprar (pagar no salão)" cria o pedido pendente; o salão marca como pago e libera os créditos.
/// Mostra também os créditos que o cliente já tem.
class VitrinePacotes extends StatelessWidget {
  final String uid;
  final String nome;
  const VitrinePacotes({super.key, required this.uid, required this.nome});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: col('pacotes').snapshots(),
      builder: (c, sp) => StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: col('servicos').snapshots(),
        builder: (c, ss) {
          final pacotes = (sp.data?.docs ?? <Doc>[]).where((d) => d.data()['ativo'] != false).toList()
            ..sort((a, b) => toDouble(a.data()['preco']).compareTo(toDouble(b.data()['preco'])));
          final precos = {for (final d in ss.data?.docs ?? <Doc>[]) d.id: toDouble(d.data()['preco'])};
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            _MeusCreditos(uid: uid),
            if (pacotes.isNotEmpty) ...[
              const Secao('Pacotes à venda'),
              SizedBox(
                height: 236,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  itemCount: pacotes.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 10),
                  itemBuilder: (c, i) => _cartao(context, pacotes[i], precos),
                ),
              ),
            ],
          ]);
        },
      ),
    );
  }

  Widget _cartao(BuildContext context, Doc d, Map<String, double> precos) {
    final m = d.data();
    final preco = toDouble(m['preco']);
    final itens = ((m['itens'] as List?) ?? []).whereType<Map>().toList();
    final avulso = itens.fold<double>(0, (a, e) => a + toInt(e['qtd']) * (precos[str(e['servicoId'])] ?? 0));
    final economia = avulso - preco;
    final dias = toInt(m['validadeDias']);
    final cor = Theme.of(context).colorScheme.primary;
    return SizedBox(
      width: 250,
      child: Card(
        margin: const EdgeInsets.symmetric(vertical: 4),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: BorderSide(color: cor.withAlpha(90))),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 10),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(Icons.card_giftcard, color: cor),
              const SizedBox(width: 8),
              Expanded(child: Text(str(m['nome']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5))),
            ]),
            const SizedBox(height: 6),
            Text(itens.map((e) => '${toInt(e['qtd'])}x ${e['nome']}').join(' + '), maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: textoMedio, fontSize: 13)),
            if (dias > 0) Text('Validade: $dias dias', style: TextStyle(color: textoSuave, fontSize: 12.5)),
            const Spacer(),
            if (economia > 0.009)
              Text('De ${brl(avulso)} • economize ${brl(economia)}', style: const TextStyle(color: Color(0xFF1E9E4A), fontWeight: FontWeight.w700, fontSize: 12.5)),
            Text(brl(preco), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 22)),
            const SizedBox(height: 6),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: () async {
                  if (!await confirmar(context, 'Comprar o pacote "${m['nome']}" por ${brl(preco)}?\n\nVocê paga no salão. Assim que ela confirmar o pagamento, os créditos aparecem aqui e são usados nos seus agendamentos.', ok: 'Comprar')) return;
                  try {
                    await PacotesService.pedirPeloApp(bid: barbeariaId, pacote: d, clienteUid: uid, clienteNome: nome);
                    try {
                      await enviarMensagem(clienteUid: uid, clienteNome: nome, souAdmin: false, texto: 'Olá! Comprei o pacote "${m['nome']}" (${brl(preco)}) pelo app e vou pagar aí no salão.');
                    } catch (_) {}
                    if (context.mounted) aviso(context, 'Pacote reservado! Pague no salão para liberar os créditos.');
                  } catch (e) {
                    if (context.mounted) aviso(context, 'Não foi possível pedir o pacote: $e');
                  }
                },
                child: const Text('Comprar (pagar no salão)'),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Créditos de pacotes do cliente neste salão (saldo por serviço e validade).
class _MeusCreditos extends StatelessWidget {
  final String uid;
  const _MeusCreditos({required this.uid});
  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: PacotesService.vendas.where('clienteUid', isEqualTo: uid).snapshots(),
      builder: (c, s) {
        final meus = (s.data?.docs ?? <Doc>[]).where((d) => PacotesService.utilizavel(d.data())).toList();
        final pend = (s.data?.docs ?? <Doc>[]).where((d) => d.data()['status'] == 'pendente').toList();
        if (meus.isEmpty && pend.isEmpty) return const SizedBox();
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Secao('Seus créditos'),
          for (final d in pend)
            Card(
              margin: const EdgeInsets.fromLTRB(12, 4, 12, 4),
              color: laranja.withAlpha(25),
              child: ListTile(
                leading: const Icon(Icons.hourglass_top, color: laranja),
                title: Text('${d.data()['pacoteNome']} — aguardando pagamento', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text('Pague ${brl(toDouble(d.data()['valorVenda']))} no salão. Os créditos ficam disponíveis assim que ela confirmar.'),
                trailing: TextButton(
                  onPressed: () async {
                    if (await confirmar(context, 'Cancelar o pedido do pacote "${d.data()['pacoteNome']}"?', ok: 'Cancelar pedido')) {
                      await PacotesService.cancelarPedido(d.reference);
                    }
                  },
                  child: const Text('Cancelar'),
                ),
              ),
            ),
          for (final d in meus)
            Card(
              margin: const EdgeInsets.fromLTRB(12, 4, 12, 4),
              child: ListTile(
                leading: const Icon(Icons.confirmation_number_outlined, color: Color(0xFF1E9E4A)),
                title: Text('${d.data()['pacoteNome']} — ${PacotesService.saldo(d.data())} de ${PacotesService.creditosTotais(d.data())}',
                    style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(PacotesService.resumoSaldo(d.data()) +
                    (toDate(d.data()['validadeAte']) != null ? '\nVale até ${fmtData(toDate(d.data()['validadeAte'])!)}' : '')),
              ),
            ),
        ]);
      },
    );
  }
}
