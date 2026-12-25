// Visual da cliente (estilo Blyse): início do salão com saudação, destaque, categorias,
// cartão do salão com abas Serviços / Profissionais / Sobre.
// O acesso continua pelo link do salão (sem busca pública).
import 'dart:convert';
import 'dart:typed_data';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';

import '../core/config.dart';
import '../core/link_salao.dart';
import '../core/localizacao.dart' show fmtDistancia;
import '../core/pacotes_service.dart';
import '../core/util.dart';
import '../core/widgets.dart';
import '../orcamento/orc_cliente.dart';
import 'cliente_app.dart';
import 'entrada_visual.dart';

const _icCategoria = <String, IconData>{
  'Cabelos': Icons.content_cut,
  'Unhas': Icons.back_hand_outlined,
  'Sobrancelhas': Icons.visibility_outlined,
  'Cílios': Icons.remove_red_eye_outlined,
  'Maquiagem': Icons.brush_outlined,
  'Estética facial': Icons.face_retouching_natural,
  'Estética corporal': Icons.spa_outlined,
  'Depilação': Icons.auto_fix_high_outlined,
  'Penteados': Icons.face_3_outlined,
  'Podologia': Icons.directions_walk,
};
const _corCategoria = [Color(0xFFFFE3EF), Color(0xFFF1E4FF), Color(0xFFDFF5F1), Color(0xFFFFF0DC), Color(0xFFE3EEFF)];

final _fotos = <int, Uint8List?>{};
Uint8List? fotoDe(String b64) {
  if (b64.isEmpty) return null;
  return _fotos[b64.hashCode] ??= (() {
    try {
      return base64Decode(b64);
    } catch (_) {
      return null;
    }
  })();
}

String categoriaDe(Map<String, dynamic> s) => str(s['categoria']).isEmpty ? 'Serviços' : str(s['categoria']);

/// Linha de serviço no estilo da lista do salão: nome, duração e preço.
class LinhaServico extends StatelessWidget {
  final Map<String, dynamic> s;
  final String? extra;
  final VoidCallback onTap;
  const LinhaServico({super.key, required this.s, required this.onTap, this.extra});
  @override
  Widget build(BuildContext context) {
    final foto = fotoDe(str(s['fotoB64']));
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(children: [
          if (foto != null) ...[
            ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(foto, width: 48, height: 48, fit: BoxFit.cover, gaplessPlayback: true)),
            const SizedBox(width: 12),
          ],
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(str(s['nome']), style: TextStyle(fontWeight: FontWeight.w800, color: textoApp, fontSize: 15)),
              const SizedBox(height: 3),
              Row(children: [
                Icon(Icons.schedule, size: 14, color: textoSuave),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(extra ?? '${toInt(s['duracaoMin'])} min',
                      overflow: TextOverflow.ellipsis, style: TextStyle(color: textoSuave, fontSize: 12.5)),
                ),
              ]),
            ]),
          ),
          const SizedBox(width: 8),
          Text(brl(toDouble(s['preco'])), style: TextStyle(fontWeight: FontWeight.w900, color: textoApp, fontSize: 15.5)),
        ]),
      ),
    );
  }
}

/// Início da cliente dentro do salão.
class InicioSalaoCliente extends StatefulWidget {
  final String uid;
  final String nome;
  final Map<String, dynamic> dados;
  final ValueChanged<int> irPara;
  final ValueChanged<String> agendarServico;
  const InicioSalaoCliente({super.key, required this.uid, required this.nome, required this.dados, required this.irPara, required this.agendarServico});
  @override
  State<InicioSalaoCliente> createState() => _InicioSalaoClienteState();
}

class _InicioSalaoClienteState extends State<InicioSalaoCliente> {
  String _categoria = '';
  int _aba = 0; // 0 serviços, 1 profissionais, 2 sobre

  Widget _categorias(List<String> cats) => SizedBox(
        height: 92,
        child: ListView(scrollDirection: Axis.horizontal, children: [
          for (var i = 0; i < cats.length; i++)
            Padding(
              padding: const EdgeInsets.only(right: 10),
              child: Semantics(
                button: true,
                selected: _categoria == cats[i],
                child: InkWell(
                  borderRadius: BorderRadius.circular(20),
                  onTap: () => setState(() {
                    _categoria = _categoria == cats[i] ? '' : cats[i];
                    _aba = 0;
                  }),
                  child: Container(
                    width: 96,
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    decoration: BoxDecoration(
                      color: _corCategoria[i % _corCategoria.length],
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: _categoria == cats[i] ? dourado : Colors.transparent, width: 2),
                    ),
                    child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                      Icon(_icCategoria[cats[i]] ?? Icons.spa_outlined, color: dourado, size: 30),
                      const SizedBox(height: 6),
                      Text(cats[i], maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5, color: textoApp)),
                    ]),
                  ),
                ),
              ),
            ),
        ]),
      );

  Widget _cartaoSalao(AppConfig cfg) {
    final fav = ((widget.dados['favoritas'] as List?) ?? const []).contains(cfg.id);
    Widget redondo(IconData ic, String dica, VoidCallback f, {Color? cor}) => Material(
          color: Colors.white,
          shape: const CircleBorder(),
          elevation: 2,
          child: IconButton(tooltip: dica, icon: Icon(ic, color: cor ?? textoApp, size: 20), onPressed: f),
        );
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: superficie,
        borderRadius: BorderRadius.circular(26),
        boxShadow: const [BoxShadow(color: Color(0x1A76003F), blurRadius: 22, offset: Offset(0, 8))],
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SizedBox(
          height: 170,
          child: Stack(fit: StackFit.expand, children: [
            if (cfg.capa != null)
              Image.memory(cfg.capa!, fit: BoxFit.cover, gaplessPlayback: true)
            else
              Container(
                decoration: BoxDecoration(gradient: LinearGradient(colors: [dourado, corSecundaria], begin: Alignment.topLeft, end: Alignment.bottomRight)),
                alignment: Alignment.center,
                child: ClipRRect(borderRadius: BorderRadius.circular(22), child: const LogoBarbearia(tamanho: 86)),
              ),
            Positioned(
              right: 10,
              top: 10,
              child: Row(children: [
                redondo(Icons.ios_share, 'Compartilhar o salão', () => SharePlus.instance.share(ShareParams(text: 'Agende no ${cfg.nome} pelo Blyse: ${linkDoSalao(cfg.id)}'))),
                const SizedBox(width: 8),
                redondo(fav ? Icons.favorite : Icons.favorite_border, fav ? 'Tirar dos favoritos' : 'Favoritar', () => favoritar(cfg.id, widget.dados, !fav),
                    cor: fav ? dourado : null),
              ]),
            ),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(cfg.nome, style: TextStyle(fontSize: 21, fontWeight: FontWeight.w900, color: textoApp)),
            if (cfg.endereco.isNotEmpty) ...[
              const SizedBox(height: 4),
              Row(children: [
                Icon(Icons.location_on_outlined, size: 16, color: dourado),
                const SizedBox(width: 4),
                Expanded(child: Text(cfg.endereco, style: TextStyle(color: textoSuave, fontSize: 13))),
              ]),
            ],
            const SizedBox(height: 8),
            SeloAberto(cfg: cfg),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
          child: Row(children: [
            for (final (i, t) in const [(0, 'Serviços'), (1, 'Profissionais'), (2, 'Sobre')])
              Expanded(
                child: InkWell(
                  onTap: () => setState(() => _aba = i),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 11),
                    decoration: BoxDecoration(border: Border(bottom: BorderSide(color: _aba == i ? dourado : linhaCor, width: _aba == i ? 2.5 : 1))),
                    child: Text(t,
                        textAlign: TextAlign.center,
                        style: TextStyle(fontWeight: FontWeight.w800, color: _aba == i ? dourado : textoSuave, fontSize: 14)),
                  ),
                ),
              ),
          ]),
        ),
        if (_aba == 0) _servicos(),
        if (_aba == 1) _profissionais(),
        if (_aba == 2) _sobre(cfg),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
          child: FilledButton(onPressed: () => widget.irPara(1), child: const Text('Agendar serviço')),
        ),
      ]),
    );
  }

  Widget _servicos() => StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: PacotesService.vendas.where('clienteUid', isEqualTo: widget.uid).snapshots(),
        builder: (c, sv) {
          final creditos = <String, int>{};
          for (final v in sv.data?.docs ?? <Doc>[]) {
            if (!PacotesService.utilizavel(v.data())) continue;
            for (final it in PacotesService.itensDe(v.data())) {
              final k = str(it['servicoId']);
              creditos[k] = (creditos[k] ?? 0) + toInt(it['qtd']) - toInt(it['usados']);
            }
          }
          return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
            stream: col('servicos').orderBy('nome').snapshots(),
            builder: (c, s) {
              // serviço com preço R$ 0 não aparece para a cliente (evita agendar sem pagar)
              final lista = (s.data?.docs ?? <Doc>[])
                  .where((d) => d.data()['ativo'] != false && d.data()['agendavel'] != false && toDouble(d.data()['preco']) > 0)
                  .where((d) => _categoria.isEmpty || categoriaDe(d.data()) == _categoria)
                  .toList();
              if (!s.hasData) return const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator()));
              if (lista.isEmpty) {
                return Padding(padding: const EdgeInsets.all(20), child: Text('Nenhum serviço disponível aqui ainda.', style: TextStyle(color: textoSuave)));
              }
              return Column(children: [
                for (var i = 0; i < lista.length; i++) ...[
                  if (i > 0) Divider(height: 1, indent: 16, endIndent: 16, color: linhaCor),
                  LinhaServico(
                    s: lista[i].data(),
                    extra: (creditos[lista[i].id] ?? 0) > 0
                        ? '${toInt(lista[i].data()['duracaoMin'])} min · coberto pelo seu pacote (${creditos[lista[i].id]})'
                        : null,
                    onTap: () => widget.agendarServico(lista[i].id),
                  ),
                ],
              ]);
            },
          );
        },
      );

  Widget _profissionais() => StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: col('profissionais').orderBy('nome').snapshots(),
        builder: (c, s) {
          final profs = (s.data?.docs ?? <Doc>[]).where((d) => d.data()['ativo'] != false).toList();
          if (profs.isEmpty) return Padding(padding: const EdgeInsets.all(20), child: Text('Nenhuma profissional cadastrada.', style: TextStyle(color: textoSuave)));
          return Column(children: [
            for (final p in profs)
              ListTile(
                leading: AvatarProf(p.data(), raio: 24),
                title: Text(str(p.data()['nome']), style: const TextStyle(fontWeight: FontWeight.w800)),
                subtitle: str(p.data()['especialidade']).isEmpty ? null : Text(str(p.data()['especialidade'])),
                trailing: Icon(Icons.chevron_right, color: textoSuave),
                onTap: () => widget.irPara(1),
              ),
          ]);
        },
      );

  Widget _sobre(AppConfig cfg) {
    const nomes = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
    final dias = [for (var d = 1; d <= 7; d++) if (cfg.dias.contains(d)) nomes[d - 1]];
    Widget linha(IconData i, String t) => ListTile(dense: true, leading: Icon(i, color: dourado), title: Text(t));
    return Column(children: [
      if (cfg.endereco.isNotEmpty) linha(Icons.location_on_outlined, cfg.endereco),
      if (cfg.telefone.isNotEmpty) linha(Icons.phone_outlined, cfg.telefone),
      linha(Icons.schedule, dias.isEmpty ? 'Horário não informado' : '${dias.join(', ')} · ${cfg.abre} às ${cfg.fecha}'),
      if (cfg.antecedenciaCancelHoras > 0) linha(Icons.event_busy_outlined, 'Cancelamento com até ${cfg.antecedenciaCancelHoras} h de antecedência'),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final cfg = ConfigScope.of(context);
    final primeiro = widget.nome.trim().split(' ').first;
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: col('servicos').snapshots(),
      builder: (c, s) {
        final cats = <String>{
          for (final d in s.data?.docs ?? <Doc>[])
            if (d.data()['ativo'] != false && d.data()['agendavel'] != false && toDouble(d.data()['preco']) > 0) categoriaDe(d.data()),
        }.toList()
          ..sort();
        return ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 28), children: [
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 720),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(primeiro.isEmpty ? 'Olá!' : 'Olá, $primeiro!', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: textoApp)),
                Text('O que você deseja agendar hoje?', style: TextStyle(color: textoSuave, fontSize: 14.5)),
                const SizedBox(height: 14),
                const DestaqueBlyse(),
                AvisosRespostas(uid: widget.uid),
                BotaoOrcamento(uid: widget.uid),
                if (cats.length > 1) ...[
                  const SizedBox(height: 16),
                  _categorias(cats),
                ],
                const SizedBox(height: 16),
                _cartaoSalao(cfg),
                const SizedBox(height: 8),
                VitrinePacotes(uid: widget.uid, nome: widget.nome),
              ]),
            ),
          ),
        ]);
      },
    );
  }
}

/// Grupos do início da cliente (Beleza / Estética / Bem-estar) a partir da categoria do serviço.
class GrupoServico {
  final String nome;
  final IconData icone;
  final Color fundo;
  const GrupoServico(this.nome, this.icone, this.fundo);
}

const gruposServico = [
  GrupoServico('Beleza', Icons.content_cut, Color(0xFFFFE3EF)),
  GrupoServico('Estética', Icons.local_florist_outlined, Color(0xFFF1E4FF)),
  GrupoServico('Bem-estar', Icons.self_improvement, Color(0xFFDFF5F1)),
];

String grupoDoServico(String categoria) {
  final c = categoria.toLowerCase();
  if (c.contains('estét') || c.contains('estet') || c.contains('depila') || c.contains('limpeza de pele')) return 'Estética';
  if (c.contains('podolog') || c.contains('massag') || c.contains('bem-estar') || c.contains('bem estar') || c.contains('spa') ||
      c.contains('terap') || c.contains('relax')) {
    return 'Bem-estar';
  }
  return 'Beleza';
}

/// Cartão de categoria do início (ícone sobre fundo pastel).
class TileGrupo extends StatelessWidget {
  final GrupoServico grupo;
  final bool selecionado;
  final VoidCallback onTap;
  const TileGrupo({super.key, required this.grupo, required this.selecionado, required this.onTap});
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        selected: selecionado,
        label: 'Serviços de ${grupo.nome}',
        excludeSemantics: true,
        child: Material(
          color: grupo.fundo,
          borderRadius: BorderRadius.circular(20),
          child: InkWell(
            borderRadius: BorderRadius.circular(20),
            onTap: onTap,
            child: Container(
              height: 92,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: selecionado ? dourado : Colors.transparent, width: 2),
              ),
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                Icon(grupo.icone, color: dourado, size: 32),
                const SizedBox(height: 6),
                Text(grupo.nome, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5, color: Color(0xFF8A0A4C))),
              ]),
            ),
          ),
        ),
      );
}

/// Serviço em destaque: foto (ou cor da categoria), nome, salão e preço.
class CartaoServicoDestaque extends StatelessWidget {
  final Map<String, dynamic> servico;
  final String salao;
  final VoidCallback onTap;
  const CartaoServicoDestaque({super.key, required this.servico, required this.salao, required this.onTap});
  @override
  Widget build(BuildContext context) {
    final foto = fotoDe(str(servico['fotoB64']));
    final cat = categoriaDe(servico);
    final g = gruposServico.firstWhere((x) => x.nome == grupoDoServico(cat));
    return SizedBox(
      width: 156,
      child: Material(
        color: superficie,
        borderRadius: BorderRadius.circular(18),
        clipBehavior: Clip.antiAlias,
        elevation: 0,
        child: InkWell(
          onTap: onTap,
          child: Container(
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(18), border: Border.all(color: linhaCor)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              SizedBox(
                height: 92,
                child: foto != null
                    ? Image.memory(foto, fit: BoxFit.cover, gaplessPlayback: true)
                    : Container(
                        color: g.fundo,
                        alignment: Alignment.center,
                        child: Icon(_icCategoria[cat] ?? g.icone, color: dourado, size: 38),
                      ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(str(servico['nome']),
                      maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w800, color: textoApp, fontSize: 14)),
                  Text(salao, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: textoSuave, fontSize: 12)),
                  const SizedBox(height: 2),
                  Text(brl(toDouble(servico['preco'])), style: TextStyle(fontWeight: FontWeight.w900, color: douradoTexto, fontSize: 14.5)),
                ]),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Cartão de um salão da cliente: capa (ou logo), nome, endereço, aberto/fechado e favorito.
class CartaoSalaoCliente extends StatelessWidget {
  final AppConfig cfg;
  final bool favorito;
  final VoidCallback onTap;
  final VoidCallback onFavoritar;
  /// Distância até a cliente (null quando a cliente ou o salão não têm localização).
  final double? distanciaKm;
  const CartaoSalaoCliente(
      {super.key, required this.cfg, required this.favorito, required this.onTap, required this.onFavoritar, this.distanciaKm});
  @override
  Widget build(BuildContext context) {
    final img = cfg.capa ?? cfg.logo;
    final iniciais = cfg.nome.split(' ').where((x) => x.isNotEmpty).take(2).map((x) => x[0].toUpperCase()).join();
    return Material(
      color: superficie,
      borderRadius: BorderRadius.circular(20),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: linhaCor),
            boxShadow: const [BoxShadow(color: Color(0x1276003F), blurRadius: 16, offset: Offset(0, 6))],
          ),
          child: Row(children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: SizedBox(
                width: 104,
                height: 84,
                child: img != null
                    ? Image.memory(img, fit: BoxFit.cover, gaplessPlayback: true)
                    : Container(
                        decoration: BoxDecoration(gradient: LinearGradient(colors: [dourado, corSecundaria], begin: Alignment.topLeft, end: Alignment.bottomRight)),
                        alignment: Alignment.center,
                        child: Text(iniciais, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 26)),
                      ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(cfg.nome, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: textoApp)),
                if (cfg.endereco.isNotEmpty) ...[
                  const SizedBox(height: 3),
                  Row(children: [
                    Icon(Icons.location_on_outlined, size: 14, color: dourado),
                    const SizedBox(width: 3),
                    Expanded(child: Text(cfg.endereco, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: textoSuave, fontSize: 12.5))),
                  ]),
                ],
                const SizedBox(height: 6),
                Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  SeloAberto(cfg: cfg),
                  if (distanciaKm != null)
                    Text(fmtDistancia(distanciaKm!), style: TextStyle(color: douradoTexto, fontWeight: FontWeight.w800, fontSize: 12.5)),
                ]),
              ]),
            ),
            IconButton(
              tooltip: favorito ? 'Tirar dos favoritos' : 'Favoritar',
              onPressed: onFavoritar,
              icon: Icon(favorito ? Icons.favorite : Icons.favorite_border, color: dourado),
            ),
          ]),
        ),
      ),
    );
  }
}
